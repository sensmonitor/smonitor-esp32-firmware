# SensMonitor IoT firmware 0.3.0-dev

Prebuilt firmware for ESP32 cellular boards that send sensor data to
[SensMonitor](https://app.sensmonitor.com/).

| | |
| --- | --- |
| Firmware version | 0.3.0-dev |
| ESP-IDF | 5.5.6 |
| Source | [smonitor-iot](https://github.com/sensmonitor/smonitor-iot), commit `cbb0520` (2026-12-07) |

This folder always holds the latest version; earlier versions are in the
history of the repository.

**The easiest way to install is the web installer:
[sensmonitor.com/flash](https://sensmonitor.com/flash/).** It runs in Chrome or
Edge, needs no tools and writes your network and sensor settings together with
the firmware. It uses the same files as this folder. Use the files directly to
flash with [esptool](#flash-with-esptool), [PlatformIO](#flash-with-platformio)
or [another flash tool](#other-flash-tools).

## Contents

```text
README.md              this file
settings.csv           network and sensor settings, turned into nvs.bin
SHA256SUMS             checksums of all files
boards/<brand>/<board>/
  merged.bin           complete image, flashed at 0x0
  bootloader.bin       the same image as separate parts,
  partition-table.bin  for updates and other flash tools
  ota_data_initial.bin
  smonitor_iot.bin     the application
  manifest.json        web installer (ESP Web Tools) manifest
  board.webp           board photo, shown by the web installer
boards.json            boards, versions and pins, read by the web installer
sensors.json           sensors offered by the web installer
installer/             web installer files served at sensmonitor.com/firmware/
```

| Folder | Board | Modem | Chip | Flash | Sensor I2C | Status |
| --- | --- | --- | --- | --- | --- | --- |
| [`boards/lilygo/lilygo-t-sim7000g/`](boards/lilygo/lilygo-t-sim7000g/) | [LilyGO T-SIM7000G](https://sensmonitor.com/lilygo-iot-integrations/lilygo-t-sim7000g/) | SIM7000G | ESP32 | 4MB | SDA 21, SCL 22 | hardware-tested |
| [`boards/lilygo/lilygo-t-sim7080-s3/`](boards/lilygo/lilygo-t-sim7080-s3/) | [LilyGO T-SIM7080G S3](https://sensmonitor.com/lilygo-iot-integrations/lilygo-t-sim7080g-s3/) | SIM7080G | ESP32-S3 | 4MB | SDA 13, SCL 21 | build-tested |
| [`boards/lilygo/lilygo-t-sim7670-s3/`](boards/lilygo/lilygo-t-sim7670-s3/) | [LilyGO T-SIM7670G S3](https://sensmonitor.com/lilygo-iot-integrations/lilygo-t-sim7670g-s3-sensmonitor/) | SIM7670G | ESP32-S3 | 16MB | SDA 3, SCL 2 | build-tested |
| [`boards/makerfabs/makerfabs-esp32s3-a7670x/`](boards/makerfabs/makerfabs-esp32s3-a7670x/) | [Makerfabs ESP32-S3 4G LTE CAT1 A7670X](https://sensmonitor.com/makerfabs-iot-integrations/makerfabs-esp32-s3-4g-lte-cat1-a7670x/) | A7670E / A7670SA | ESP32-S3 | 16MB | SDA 17, SCL 18 | build-tested |
| [`boards/makerfabs/makerfabs-esp32s3-sim7670g/`](boards/makerfabs/makerfabs-esp32s3-sim7670g/) | [Makerfabs ESP32-S3 4G LTE CAT1 SIM7670G](https://sensmonitor.com/makerfabs-iot-integrations/makerfabs-esp32s3-4g-lte-cat1-sim7670g/) | SIM7670G | ESP32-S3 | 16MB | SDA 17, SCL 18 | build-tested |
| [`boards/waveshare/waveshare-esp32s3-a7670e/`](boards/waveshare/waveshare-esp32s3-a7670e/) | [Waveshare ESP32-S3-A7670E-4G](https://sensmonitor.com/waveshare-iot-integrations/waveshare-esp32-s3-a7670e-4g/) | A7670E | ESP32-S3 | 16MB | - | build-tested |
| [`boards/waveshare/waveshare-esp32s3-sim7670g/`](boards/waveshare/waveshare-esp32s3-sim7670g/) | [Waveshare ESP32-S3-SIM7670G-4G](https://sensmonitor.com/waveshare-iot-integrations/waveshare-esp32-s3-sim7670g-4g/) | SIM7670G | ESP32-S3 | 16MB | - | build-tested |
| [`boards/custom/custom-sm101/`](boards/custom/custom-sm101/) | [Custom SM-101](https://sensmonitor.com/devices/) | A7670E | ESP32-S3 | 8MB | SDA 3, SCL 2 | build-tested |

*hardware-tested*: runs on the real board. *build-tested*: builds, not yet
verified on hardware. The last part of the board folder is also the PlatformIO
environment name.
Sensor I2C lists the GPIO pins the sensor is wired to; `-` means the sensor
pins of this board are not confirmed yet: leave `profile` empty in
`settings.csv`.

## What you need

- The board, a USB data cable and a SIM card with mobile data.
- The APN of your SIM card (from your mobile operator).
- Python 3 with esptool and the NVS generator:

  ```bash
  pip install esptool esp-idf-nvs-partition-gen
  ```

- The serial port of the board: `/dev/ttyACM0` or `/dev/ttyUSB0` on Linux,
  `/dev/cu.usbmodem…` or `/dev/cu.usbserial…` on macOS, `COM3` or similar on
  Windows (Device Manager > Ports). Boards with a CH340 or CP210x USB chip may
  need its driver on Windows and macOS.
- Linux: access to the serial port. Run once, then unplug and plug in the
  board:

  ```bash
  curl -fsSL https://sensmonitor.com/firmware/installer/70-sensmonitor-serial.rules \
    | sudo tee /etc/udev/rules.d/70-sensmonitor-serial.rules >/dev/null
  sudo udevadm control --reload-rules && sudo udevadm trigger
  ```

  On systems without systemd, add your user to the `dialout` group instead
  (`sudo usermod -aG dialout $USER`) and log in again.

In the commands below, replace `PORT` with your port and `boards/lilygo/lilygo-t-sim7000g` with
your board folder.

## Device settings

The firmware contains no APN or sensor selection. It reads them at boot from
the `nvs` partition (0x9000, size 0x6000), which you write as
`nvs.bin`. Without settings the device does not connect and logs
`Invalid network settings` every 10 seconds.

1. Edit `settings.csv`: set `apn`, and `profile` if a sensor is connected.

   | Key | Value |
   | --- | --- |
   | `apn` | APN of the SIM card, required, up to 63 characters |
   | `auth` | `0` no authentication, `1` PAP |
   | `user`, `pass` | PAP username and password, up to 63 characters |
   | `net` | `0` auto, `1` LTE, `2` LTE-M, `3` NB-IoT, `4` GPRS |
   | `profile` | sensor, see below; empty = no sensor |
   | `addr` | I2C address as a decimal number; `0` = sensor default |

   Keep `schema` and `transport` as they are. Use printable ASCII characters
   only. Choose a network mode the modem supports; `0` (auto) works on all
   boards.

   | Sensor | `profile` | Measures | `addr` |
   | --- | --- | --- | --- |
   | BME280 | `bme280` | temperature, humidity, pressure | `0` (0x76), or `119` (0x77) |
   | BMP280 | `bmp280` | temperature, pressure | `0` (0x76), or `119` (0x77) |
   | SHT31 | `sht31` | temperature, humidity | `0` (0x44), or `69` (0x45) |
   | AHT20 | `aht20` | temperature, humidity | `0` (0x38) |

2. Generate `nvs.bin`:

   ```bash
   python -m esp_idf_nvs_partition_gen generate settings.csv nvs.bin 0x6000
   ```

Keep `nvs.bin` for the next devices with the same SIM operator and sensor.

## Flash with esptool

esptool resets the board into download mode by itself. If it reports
`Failed to connect`, hold the BOOT button, press and release RESET (or plug in
the cable), release BOOT and run the command again. On Windows use `py`
instead of `python` if `python` is not found.

**New installation** (firmware and settings):

```bash
python -m esptool --port PORT write_flash 0x0 boards/lilygo/lilygo-t-sim7000g/merged.bin
python -m esptool --port PORT write_flash 0x9000 nvs.bin
```

`merged.bin` also clears the settings area, so always write `nvs.bin` after
it. To remove everything a previous firmware left on the board, run
`python -m esptool --port PORT erase_flash` first.

**Update the firmware, keep the settings:**

```bash
python -m esptool --port PORT write_flash 0xf000 boards/lilygo/lilygo-t-sim7000g/ota_data_initial.bin 0x20000 boards/lilygo/lilygo-t-sim7000g/smonitor_iot.bin
```

**Change only the settings:** generate a new `nvs.bin` and write it to
0x9000 as above. `python -m esptool --port PORT erase_region 0x9000 0x6000`
removes the settings.

**Watch the log** (press RESET on the board if it did not restart; exit with
Ctrl+]):

```bash
python -m serial.tools.miniterm PORT 115200
```

A healthy start shows the device serial, the modem connecting and
`WebSocket connected`. Register the serial (`SM-ESP32-…`) in the
[SensMonitor app](https://app.sensmonitor.com/); until then the log shows
`DEVICE_NOT_REGISTERED`.

To check the downloaded files: `sha256sum -c SHA256SUMS` (Linux),
`shasum -a 256 -c SHA256SUMS` (macOS).

## Flash with PlatformIO

### Prebuilt images

PlatformIO includes esptool. Generate `nvs.bin` as described in
[Device settings](#device-settings), then:

```bash
pio pkg exec -p tool-esptoolpy -- esptool.py --port PORT write_flash 0x0 boards/lilygo/lilygo-t-sim7000g/merged.bin
pio pkg exec -p tool-esptoolpy -- esptool.py --port PORT write_flash 0x9000 nvs.bin
pio device monitor -p PORT -b 115200
```

If the package is not installed yet (no ESP32 project was built before), run
`pio pkg install -g -t platformio/tool-esptoolpy` first. The update and
settings commands from [Flash with esptool](#flash-with-esptool) work the same
way after `pio pkg exec -p tool-esptoolpy -- esptool.py`.

### Build from source

```bash
git clone https://github.com/sensmonitor/smonitor-iot.git
cd smonitor-iot
git checkout cbb0520   # the source of these images
cp sdkconfig.defaults.local.example sdkconfig.defaults.local
# set CONFIG_SMONITOR_MODEM_APN and the sensor in sdkconfig.defaults.local
pio run -e lilygo-t-sim7000g -t upload -t monitor
```

A source build takes the settings from `sdkconfig.defaults.local`, but only
while the board holds no settings in NVS. If the board was flashed with
`nvs.bin` or the web installer, erase it first:
`pio run -e lilygo-t-sim7000g -t erase`.

The supported ESP-IDF version is 5.5.6; the images in this folder are built
with it. PlatformIO is the exception: it uses the newest ESP-IDF 5.5 release
packaged for PlatformIO, which can be an earlier patch version. The repository
README describes building with ESP-IDF (`idf.py`).

## Other flash tools

Any ESP32 flash tool works, for example the browser-based
[esptool-js](https://espressif.github.io/esptool-js/) or the
Espressif Flash Download Tool on Windows. Write `merged.bin` at `0x0`, then
`nvs.bin` at 0x9000. Or write the separate parts:

| File | ESP32 | ESP32-S3 |
| --- | --- | --- |
| `bootloader.bin` | `0x1000` | `0x0` |
| `partition-table.bin` | `0x8000` | `0x8000` |
| `ota_data_initial.bin` | `0xf000` | `0xf000` |
| `smonitor_iot.bin` | `0x20000` | `0x20000` |
| `nvs.bin` (settings) | `0x9000` | `0x9000` |

Leave flash mode, frequency and size at their defaults ("keep"): the images
already contain them.

## Troubleshooting

- **Port not found or access denied:** use a data cable, try another USB port,
  install the USB driver (Windows, macOS) or the udev rule (Linux). Close other
  programs that use the port, such as a serial monitor.
- **`Failed to connect`:** start download mode by hand with the BOOT and RESET
  buttons (see [Flash with esptool](#flash-with-esptool)).
- **`Invalid network settings in NVS: APN is empty`:** `apn` in
  `settings.csv` was empty. Fix it, generate `nvs.bin` again and write it.
- **`DEVICE_NOT_REGISTERED`:** register the logged serial in the SensMonitor
  app.
- More help: the [smonitor-iot README](https://github.com/sensmonitor/smonitor-iot#troubleshooting)
  and the board pages linked in the table above.
