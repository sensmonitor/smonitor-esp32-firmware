// Minimal ESP-IDF NVS partition image generator (format version 2), for the
// SensMonitor web installer. Produces the same bytes as ESP-IDF
// nvs_partition_gen.py for namespaces, u8 values and strings.
//
// Usage:
//   const image = buildNvsImage([
//     { namespace: 'smonitor', entries: [{ key: 'schema', type: 'u8', value: 1 }] },
//     { namespace: 'sm_cell', entries: [{ key: 'apn', type: 'string', value: 'internet' }] },
//   ], 0x6000);

const PAGE_SIZE = 4096;
const ENTRY_SIZE = 32;
const ENTRIES_PER_PAGE = 126;
const FIRST_ENTRY_OFFSET = 64;
const PAGE_STATE_ACTIVE = 0xfffffffe;
const PAGE_VERSION_2 = 0xfe;
const KEY_MAX = 15;
const STRING_MAX = 4000;

const TYPE_U8 = 0x01;
const TYPE_STRING = 0x21;
const CHUNK_ANY = 0xff;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

// zlib.crc32(data, 0xFFFFFFFF), as used by nvs_partition_gen.py.
function crc32(bytes) {
  // zlib inverts the start value (0xFFFFFFFF -> 0) and the result.
  let crc = 0x00000000;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return ~crc >>> 0;
}

function writeU32(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}

function asciiBytes(text, what) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length !== text.length || /[^\x20-\x7e]/.test(text)) {
    throw new Error(`${what} must contain printable ASCII characters only`);
  }
  return bytes;
}

class Page {
  constructor(buffer, offset, seq) {
    this.bytes = new Uint8Array(buffer, offset, PAGE_SIZE);
    this.view = new DataView(buffer, offset, PAGE_SIZE);
    this.nextEntry = 0;
    writeU32(this.view, 0, PAGE_STATE_ACTIVE);
    writeU32(this.view, 4, seq);
    this.bytes[8] = PAGE_VERSION_2;
    writeU32(this.view, 28, crc32(this.bytes.subarray(4, 28)));
  }

  freeEntries() {
    return ENTRIES_PER_PAGE - this.nextEntry;
  }

  markWritten(index) {
    const bit = index * 2;
    this.bytes[32 + (bit >> 3)] &= ~(1 << (bit & 7));
  }

  // Writes the header entry plus `data` (already padded) in the following
  // entries. Returns the header entry bytes for the caller to fill.
  writeItem(header, data) {
    const span = 1 + data.length / ENTRY_SIZE;
    const start = FIRST_ENTRY_OFFSET + this.nextEntry * ENTRY_SIZE;
    header[2] = span;
    // Entry CRC covers bytes 0..3 and 8..31.
    const crcInput = new Uint8Array(28);
    crcInput.set(header.subarray(0, 4), 0);
    crcInput.set(header.subarray(8, 32), 4);
    new DataView(header.buffer, header.byteOffset).setUint32(4, crc32(crcInput), true);

    this.bytes.set(header, start);
    this.bytes.set(data, start + ENTRY_SIZE);
    for (let i = 0; i < span; i++) {
      this.markWritten(this.nextEntry + i);
    }
    this.nextEntry += span;
  }
}

function newHeader(nsIndex, type, key) {
  const header = new Uint8Array(ENTRY_SIZE).fill(0xff);
  header[0] = nsIndex;
  header[1] = type;
  header[3] = CHUNK_ANY;
  const keyBytes = asciiBytes(key, `NVS key "${key}"`);
  if (keyBytes.length === 0 || keyBytes.length > KEY_MAX) {
    throw new Error(`NVS key "${key}" must be 1-${KEY_MAX} characters`);
  }
  header.fill(0, 8, 24);
  header.set(keyBytes, 8);
  return header;
}

function u8Item(nsIndex, key, value) {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new Error(`NVS value "${key}" must be 0-255`);
  }
  const header = newHeader(nsIndex, TYPE_U8, key);
  header[24] = value;
  return { header, data: new Uint8Array(0) };
}

function stringItem(nsIndex, key, value) {
  const text = asciiBytes(String(value), `NVS value "${key}"`);
  const size = text.length + 1; // with the terminating NUL
  if (size > STRING_MAX) {
    throw new Error(`NVS value "${key}" is too long`);
  }
  const raw = new Uint8Array(size);
  raw.set(text, 0);
  raw[size - 1] = 0;
  const padded = new Uint8Array(Math.ceil(size / ENTRY_SIZE) * ENTRY_SIZE).fill(0xff);
  padded.set(raw, 0);

  const header = newHeader(nsIndex, TYPE_STRING, key);
  const view = new DataView(header.buffer);
  view.setUint16(24, size, true);
  view.setUint16(26, 0xffff, true);
  view.setUint32(28, crc32(raw), true);
  return { header, data: padded };
}

/**
 * Build an NVS partition image.
 * @param {{namespace: string, entries: {key: string, type: 'u8'|'string', value: number|string}[]}[]} namespaces
 * @param {number} partitionSize multiple of 4096, at least 3 pages
 * @returns {Uint8Array}
 */
export function buildNvsImage(namespaces, partitionSize) {
  if (partitionSize % PAGE_SIZE !== 0 || partitionSize < 3 * PAGE_SIZE) {
    throw new Error('NVS partition size must be a multiple of 4096 and at least 12 KB');
  }
  const buffer = new ArrayBuffer(partitionSize);
  new Uint8Array(buffer).fill(0xff);

  // One page always stays free for NVS garbage collection.
  const maxPages = partitionSize / PAGE_SIZE - 1;
  const pages = [new Page(buffer, 0, 0)];
  const write = (item) => {
    const span = 1 + item.data.length / ENTRY_SIZE;
    let page = pages[pages.length - 1];
    if (page.freeEntries() < span) {
      if (pages.length >= maxPages) {
        throw new Error('Settings do not fit in the NVS partition');
      }
      page = new Page(buffer, pages.length * PAGE_SIZE, pages.length);
      pages.push(page);
    }
    page.writeItem(item.header, item.data);
  };

  namespaces.forEach((ns, index) => {
    const nsIndex = index + 1;
    write(u8Item(0, ns.namespace, nsIndex));
    for (const entry of ns.entries) {
      if (entry.type === 'u8') {
        write(u8Item(nsIndex, entry.key, entry.value));
      } else if (entry.type === 'string') {
        write(stringItem(nsIndex, entry.key, entry.value));
      } else {
        throw new Error(`Unsupported NVS type ${entry.type}`);
      }
    }
  });

  return new Uint8Array(buffer);
}
