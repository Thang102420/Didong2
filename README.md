# SmartOffice Hub — Hệ thống Văn phòng Thông minh (ESP32 DevKit V1 + MQTT + Expo React Native)

Ứng dụng di động Android & Web kế thừa từ nền tảng **React Native (`0.88.1`) + Expo SDK 58 + Expo Router**, kết nối thời gian thực với **ESP32 DevKit V1** thông qua **Wi-Fi và MQTT Broker (`broker.hivemq.com`)**.

## 1. Kiến trúc hệ thống

```text
[11 Linh kiện Phần cứng]
   (DHT11, HC-SR04, RC522, Potentiometer, Servo SG90, Relay 5V, LED đơn, RGB, Buzzer, LCD I2C)
           │
           ▼ GPIO / SPI / I2C / ADC
   [ESP32 DevKit V1]  ──(LAN HTTP :80 dự phòng)──┐
           │                                     │
           ▼ Wi-Fi STA + PubSubClient (:1883)    │
   [MQTT Broker: broker.hivemq.com]              │
     ├─ smartoffice_vn_2026/telemetry  (ESP32 → App)
     ├─ smartoffice_vn_2026/alert      (ESP32 → App)
     └─ smartoffice_vn_2026/control    (App → ESP32)
           │                                     │
           ▼ MQTT over WebSocket (:8884 WSS / :8000 WS)
   [Mobile App: Expo React Native (Android / Web)]
     └─ Lưu cấu hình & lịch sử thực tế bằng AsyncStorage (không dùng Backend/DB ngoài)
```

## 2. Chức năng phần cứng chính thức (Đúng 11 thiết bị)

1. **ESP32 DevKit V1**: Kết nối Wi-Fi, giao tiếp MQTT, xử lý Auto/Manual và an toàn khẩn cấp tại chỗ.
2. **LCD 16x2 I2C (`GPIO 21/22`)**: Hiển thị nhiệt độ, độ ẩm, Auto/Manual, trạng thái cửa/đèn/quạt, thông báo RFID và cảnh báo.
3. **DHT11 (`GPIO 15`)**: Đo nhiệt độ và độ ẩm; hỗ trợ tự bật/tắt LED mô phỏng quạt ở Auto Mode.
4. **HC-SR04 (`TRIG 16 / ECHO 17`)**: Đo khoảng cách, phát hiện người (`< 100cm`), hỗ trợ tự bật Relay chiếu sáng ở Auto Mode.
5. **RFID RC522 (`SS 5 / RST 4`)**: Quét UID thẻ, mở Servo SG90 khi hợp lệ, từ chối và báo động khi thẻ lạ, gửi sự kiện lên Mobile App.
6. **Potentiometer (`GPIO 34`)**: Đọc giá trị analog (`0–4095`) quy đổi `0–100%` để **điều chỉnh ngưỡng nhiệt độ bật LED đơn mô phỏng quạt** (`20°C–35°C`) trong chế độ Auto.
7. **Servo SG90 (`GPIO 14`)**: Mô phỏng cửa văn phòng, mở khi RFID hợp lệ và tự đóng sau `5s`, hoặc đóng/mở từ Mobile App.
8. **Module Relay 1 kênh 5V (`GPIO 26`)**: Điều khiển bật/tắt hệ thống **chiếu sáng** (`light`), hoạt động theo Auto/Manual.
9. **LED đơn + 220Ω (`GPIO 27`)**: **Mô phỏng trạng thái quạt** (`fan`), *không phải quạt điện thực tế*.
10. **LED RGB 4 chân + 3×220Ω (`GPIO 32/33/12`)**: Xanh dương = chờ/bình thường; Xanh lá = RFID hợp lệ; Đỏ = RFID lạ hoặc có cảnh báo.
11. **Buzzer chủ động (`GPIO 25`)**: Báo truy cập RFID thành công/từ chối và cảnh báo an ninh.

## 3. Các màn hình trên Mobile App (Light & Dark Mode)

- **Splash & Login** (`src/app/_layout.tsx`, `src/components/login-screen.tsx`): Khởi động nhanh, đăng nhập và giữ phiên làm việc.
- **Dashboard Tổng quan** (`src/app/(tabs)/index.tsx`): Cảm biến, thiết bị, Auto/Manual, trạng thái kết nối ESP32/MQTT, thời gian cập nhật gần nhất, cảnh báo quá hạn dữ liệu (>12s), biểu đồ T/H thực tế, LCD 16x2 preview và ngữ cảnh 1 chạm.
- **Điều khiển Thiết bị & ESP32** (`src/app/(tabs)/devices.tsx`, `src/components/ui/device-card.tsx`, `src/components/ui/esp32-panel.tsx`): Chuyển đổi **Auto / Manual** (chặn xung đột lệnh Đèn/Quạt khi đang Auto), điều khiển Relay đèn, LED mô phỏng quạt, Servo cửa, RGB, Buzzer, LCD và cấu hình MQTT Broker / HTTP LAN.
- **Màn hình Cảm biến** (`src/app/sensors.tsx`): Hiển thị chi tiết DHT11, Potentiometer (ngưỡng nhiệt độ quạt `20–35°C`), HC-SR04 (khoảng cách & phát hiện người) kèm đơn vị, trạng thái và thời gian cập nhật.
- **Màn hình RFID** (`src/app/rfid.tsx`): Hiển thị UID gần nhất, kết quả xác thực, trạng thái Servo và lịch sử quét thẻ thực tế.
- **Màn hình Cảnh báo** (`src/app/alerts.tsx`): Tập trung cảnh báo RFID lạ, an ninh ngoài giờ, mất kết nối ESP32/MQTT, lỗi cảm biến và nút đánh dấu đã xử lý.
- **Màn hình Lịch sử** (`src/app/history.tsx`): Biểu đồ và danh sách lịch sử cảm biến/thiết bị/RFID/cảnh báo lưu bằng AsyncStorage, hỗ trợ lọc **Hôm nay / Tuần / Tháng** (không bịa dữ liệu lịch sử giả).
- **Lịch phòng & Chỗ ngồi / Năng lượng / Cài đặt** (`src/app/(tabs)/booking.tsx`, `energy.tsx`, `profile.tsx`): Giữ nguyên các tiện ích văn phòng cũ, tích hợp trạng thái MQTT, thông tin ESP32 và đồng bộ Dark/Light Mode.

## 4. Hướng dẫn cài đặt & chạy dự án

### Chạy Mobile App (Android Expo Go & Web)

```bash
npm install
npm start
```

- Quét mã QR bằng **Expo Go** trên điện thoại Android (chỉ cần kết nối Internet để giao tiếp qua `broker.hivemq.com`, hoặc cùng Wi-Fi LAN nếu dùng chế độ `Wi-Fi HTTP`).
- Kiểm tra tĩnh: `npx tsc --noEmit` và `npm run lint`.

### Chạy Virtual ESP32 khi chưa cắm mạch thật

```bash
npm run virtual-esp32
```

Script [virtual-esp32.js](file:///e:/LapTrinhDiDongg/DuAnCuoiKy/scripts/virtual-esp32.js) giả lập mạch ESP32 kết nối đồng thời **MQTT TCP `broker.hivemq.com:1883`** và **HTTP LAN `:8090`**.

### Nạp Firmware ESP32 trong Arduino IDE

Xem chi tiết sơ đồ đấu nối, thư viện và kiểm tra an toàn mạch tại [firmware/README.md](file:///e:/LapTrinhDiDongg/DuAnCuoiKy/firmware/README.md).

> **Lưu ý bảo mật:** Broker công khai `broker.hivemq.com` không mã hóa tại cổng TCP `1883` chỉ phù hợp cho demo học tập; khi triển khai sản phẩm thực tế cần cấu hình Broker riêng với TLS, xác thực người dùng và phân quyền ACL theo topic.
