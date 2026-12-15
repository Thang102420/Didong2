# Firmware ESP32 DevKit V1 — SmartOffice Hub (MQTT HiveMQ + HTTP LAN)

Thư mục này chứa firmware [esp32_smart_office.ino](file:///e:/LapTrinhDiDongg/DuAnCuoiKy/firmware/esp32_smart_office/esp32_smart_office.ino) (phiên bản `v4.0.0-mqtt-smartoffice`) tương thích cả **ESP32 Arduino Core 2.x và 3.x** (`3.3.11`).

## 1. Bảng nối chân GPIO chính thức (Đúng 10 linh kiện)

| STT | Linh kiện chính thức | Chân kết nối trên ESP32 DevKit V1 | Vai trò trong hệ thống |
|---|---|---|---|
| 1 | **ESP32 DevKit V1** | Trung tâm xử lý, Wi-Fi STA, MQTT Client | Đọc cảm biến, xử lý Auto/Manual, an toàn tại chỗ |
| 2 | **LCD 16x2 I2C** (`0x27`/`0x3F`) | `SDA → GPIO 21`, `SCL → GPIO 22`, `VCC → 5V`, `GND → GND` | Hiển thị T/H, Auto/Manual, cửa/đèn/quạt, RFID, cảnh báo |
| 3 | **DHT11** | `DATA → GPIO 15`, `VCC → 3V3`, `GND → GND` | Đo nhiệt độ/độ ẩm (`>= 28°C` bật LED quạt, `< 26.5°C` tắt) |
| 4 | **HC-SR04** | `TRIG → GPIO 16`, `ECHO → GPIO 17 (qua chia áp)`, `VCC → 5V` | Đo khoảng cách & phát hiện người (`< 100cm`) |
| 5 | **RFID RC522** (SPI) | `SS → GPIO 5`, `RST → GPIO 4`, `SCK → 18`, `MOSI → 23`, `MISO → 19`, `3.3V → 3V3` | Đọc UID thẻ, điều khiển Servo, báo trạng thái RGB/Buzzer |
| 6 | **Động cơ Servo SG90** | `SIG → GPIO 14` (PWM 50Hz), `VCC → 5V`, `GND → GND` | Mô phỏng cửa văn phòng, tự động đóng sau `5s` |
| 7 | **Module Relay 1 kênh 5V** | `IN → GPIO 26`, `VCC → 5V`, `GND → GND` | Điều khiển bật/tắt hệ thống **chiếu sáng** (`light`) |
| 8 | **Đèn LED đơn (+ trở 220Ω)** | `(+) → GPIO 27`, `(-) → GND` | **Mô phỏng trạng thái quạt** (`fan`), không phải quạt thực |
| 9 | **Đèn LED RGB 4 chân (+ 3×220Ω)** | `R → GPIO 32`, `G → GPIO 33`, `B → GPIO 12`, `Chung → GND` | Xanh dương: chờ • Xanh lá: RFID hợp lệ • Đỏ: RFID lạ / Cảnh báo |
| 10 | **Còi chíp Buzzer thụ động** | `(+) → GPIO 25`, `(-) → GND` | Phát xung PWM LEDC (`2700 Hz` + báo động 2 âm) cho RFID & an ninh |

> **Lưu ý phần cứng:**
> - Không sử dụng thêm cảm biến ngoài 10 linh kiện trên (đã bỏ Potentiometer). Trường `"lux"` trong JSON Telemetry (`800` khi bật đèn Relay / `0` khi tắt) là giá trị quy ước trạng thái chiếu sáng, không phải cảm biến đo sáng thực.

## 2. Kiểm tra an toàn phần cứng bắt buộc trước khi cấp nguồn

1. **Chân ECHO của HC-SR04 xuất mức 5V**: Bắt buộc dùng **mạch chia áp điện trở** (ví dụ `1kΩ` từ ECHO vào GPIO 17 và `2kΩ` từ GPIO 17 xuống GND) để hạ mức tín hiệu về `~3.3V`. Nếu nối thẳng `5V → GPIO 17` lâu dài có thể làm hỏng GPIO ESP32.
2. **Nguồn Servo SG90 (`GPIO 14`)**: Không cấp nguồn Servo từ chân `3.3V` của ESP32. Dùng nguồn `5V` đủ dòng và **nối chung GND** với ESP32 để tránh sụt áp reset mạch khi Servo quay.
3. **Nguồn RFID RC522**: Chỉ cấp đúng **`3.3V`** vào chân `3.3V` (tuyệt đối không nối `5V`; trên sơ đồ mạch vẽ trước đó cần kiểm tra đã cắm dây `3.3V` trên mạch thật).
4. **Relay 1 kênh 5V (`GPIO 26`)**: Kiểm tra bo Relay loại kích mức HIGH (`RELAY_ACTIVE_LOW false`) hay kích mức LOW (`true`) để tránh trạng thái ngược.
5. **LED RGB 4 chân (`GPIO 32/33/12`)**: Kiểm tra cực chung là Âm chung (`RGB_COMMON_ANODE false` nối `GND`) hay Dương chung (`true` nối `3V3`). Lưu ý `GPIO 12` là chân strapping boot — không kéo lên `3.3V` lúc khởi động/nạp code.

## 3. Thư viện Arduino IDE

- **Đã có sẵn trên máy**:
  - `DHT sensor library` (`1.4.7`) + `Adafruit Unified Sensor` (`1.1.15`)
  - `PubSubClient` (`2.8`) — dùng kết nối MQTT `broker.hivemq.com:1883`
- **Cần cài thêm trong Library Manager (để đọc thẻ RFID thực tế)**:
  - `MFRC522` (by GithubCommunity)
- Driver LCD 16x2 I2C PCF8574 và điều khiển Servo SG90 PWM 50Hz đã được tích hợp trực tiếp trong file `.ino`.

## 4. Cấu hình Wi-Fi, Tự kiểm tra phần cứng & Nạp code

- Sửa `wifiSsid` / `wifiPass` ở dòng `40–41` file `.ino` (mặc định `"Lavender Coffee"` / `"lavendercamon"`, hoặc gửi qua Serial Monitor `115200`: `WIFI:TenWiFi,MatKhau`).
- **Tự kiểm tra & Đăng ký thẻ RFID qua Serial Monitor (`115200`)**:
  - Gửi `TEST`: nháy thử LED đơn (`GPIO 27`), đổi 3 màu LED RGB (`32/33/12`), bíp Buzzer (`GPIO 25`), xoay thử Servo SG90 (`GPIO 14`: `0° → 90° → 0°`) và in trạng thái kết nối `LCD` / `RFID` (`VersionReg=0x91`/`0x92`).
  - Gửi `DOOR:OPEN` / `DOOR:CLOSE` (hoặc `SERVO:TEST`): xoay thử Servo SG90 mở cửa `90°` (tự đóng sau `5s`) hoặc đóng `0°`.
  - **Đăng ký thẻ RFID thật**: quẹt thẻ vào RC522 (Serial/LCD sẽ hiện mã UID thật của thẻ), sau đó gõ `RFID:ADD` để lưu thẻ vào bộ nhớ Flash và mở cửa ngay; dùng `RFID:LIST` / `RFID:CLEAR` để xem/xóa danh sách lưu thêm *(hoặc bật `#define RFID_ALLOW_ANY_CARD true` ở đầu file `.ino` nếu muốn quẹt mọi thẻ đều mở cửa)*.
  - Gửi `PASSIVE_TEST`: quét thử 6 tần số (`1500Hz → 3600Hz`) trên `GPIO 25` để chọn tần số cộng hưởng kêu to nhất.
  - Gửi `BUZZ:<tan_so>` (ví dụ `BUZZ:2700` hoặc `BUZZ:3100`): đặt và lưu tần số kêu chính cho còi thụ động vào Flash.
  - Gửi `IP` hoặc `STATUS`: in nhanh trạng thái Wi-Fi, IP, MQTT, cảm biến và RFID.
  - Hệ thống tự in dòng chẩn đoán `[DIAG]` mỗi `4s` kèm thông số cảm biến và `RFID=OK/ERR(0x..)`.
- **Xử lý lỗi nạp code `Unable to verify flash chip connection` (`GPIO 12` & tốc độ COM)**:
  - Trên ESP32 DevKit V1, `GPIO 12` là chân strapping `VDD_SDIO` chọn điện áp Flash khi boot/nạp code. Nếu gặp lỗi `A fatal error occurred: Unable to verify flash chip connection`, hãy rút tạm dây nối vào `GPIO 12` (hoặc giữ nút `BOOT` lúc đang `Connecting....`), hạ `Tools → Upload Speed` trong Arduino IDE xuống `115200`, nạp xong mới cắm lại `GPIO 12` và nhấn `EN`.
- MQTT Broker: `broker.hivemq.com` (`Port 1883`):
  - Publish Telemetry (mỗi 2.5s & ngay khi điều khiển): `smartoffice_vn_2026/telemetry`
  - Publish Cảnh báo & RFID: `smartoffice_vn_2026/alert`
  - Subscribe Lệnh điều khiển: `smartoffice_vn_2026/control`
- Song song giữ nguyên WebServer LAN cổng `80` (`/api/status`, `/api/control`) để tương thích chế độ Wi-Fi HTTP.
