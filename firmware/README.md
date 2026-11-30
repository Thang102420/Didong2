# Hướng dẫn phần cứng ESP32 & Cảm biến (SmartOffice Hub)

Thư mục này chứa mã nguồn firmware [esp32_smart_office.ino](file:///e:/LapTrinhDiDongg/DuAnCuoiKy/firmware/esp32_smart_office/esp32_smart_office.ino) dành cho bo mạch **ESP32-WROOM-32 / ESP32-S3** để kết nối trực tiếp với ứng dụng di động **Expo Go** qua Wi-Fi LAN (HTTP JSON REST API).

## 1. Sơ đồ nối chân (GPIO Mapping)

| Linh kiện | Chức năng | Chân ESP32 |
|---|---|---|
| **DHT22** | Cảm biến Nhiệt độ & Độ ẩm | `GPIO 4` (DATA) |
| **MQ-135** | Cảm biến chất lượng không khí / CO₂ | `GPIO 34` (AO - ADC1) |
| **PIR HC-SR501** | Cảm biến chuyển động / hiện diện | `GPIO 33` (OUT) |
| **BH1750 (I2C)** | Cảm biến cường độ ánh sáng (Lux) | `GPIO 21` (SDA), `GPIO 22` (SCL) |
| **Relay 1 / LED** | Đèn chiếu sáng khu làm việc | `GPIO 26` |
| **Relay 2 / IR** | Điều hòa / Quạt làm mát | `GPIO 27` |
| **Relay 3** | Máy lọc không khí HEPA | `GPIO 25` |
| **Relay 4 / Solenoid** | Khóa cửa điện từ | `GPIO 13` |
| **Relay 5** | Máy chiếu phòng họp | `GPIO 32` |
| **Servo SG90/MG996R** | Điều khiển rèm cửa tự động | `GPIO 14` (PWM) |

## 2. Thư viện cần cài trong Arduino IDE

Mở **Library Manager** trong Arduino IDE và cài:
- `DHT sensor library` (by Adafruit) + `Adafruit Unified Sensor`
- `BH1750` (by Christopher Laws)
- `ESP32Servo` (by Kevin Harrington)

## 3. Các bước nạp & kết nối với Expo Go

1. Mở file `esp32_smart_office.ino`, sửa `WIFI_SSID` và `WIFI_PASS` trùng với mạng Wi-Fi của máy tính và điện thoại.
2. Chọn Board **ESP32 Dev Module** và nạp code lên mạch.
3. Mở **Serial Monitor** (`115200 baud`) để xem địa chỉ IP LAN của ESP32 (ví dụ `192.168.1.101`).
4. Trên app **SmartOffice Hub (Expo Go)**:
   - Vào tab **Thiết bị** → chọn mục **ESP32 & Cảm biến**.
   - Nhấn **Cấu hình IP** ở `ESP32-ROOM-01` → nhập IP vừa xem trong Serial Monitor.
   - Chuyển chế độ giao thức sang **Wi-Fi HTTP** và nhấn **Ping / Test HTTP** để bắt đầu đọc cảm biến thực tế và bật/tắt Relay trực tiếp từ điện thoại.
