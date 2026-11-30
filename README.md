# SmartOffice Hub — Ứng dụng Di động Hệ thống Văn phòng Thông minh

Ứng dụng di động đa nền tảng (Android / iOS) xây dựng bằng **React Native + Expo SDK 58 + Expo Router**, điều khiển tập trung **1 Phòng Văn phòng Thông minh (P.301)** thông qua bo mạch **ESP32 & Cảm biến**, tối ưu chạy trực tiếp trên **Expo Go trên điện thoại**.

## Tính năng chính

1. **Đăng nhập & Phân quyền Demo (`src/components/login-screen.tsx`)**
   - Hỗ trợ đăng nhập nhanh 1 chạm với vai trò **Nhân viên** hoặc **Quản lý tòa nhà (Admin)**.
2. **Tổng quan & Chấm công QR (`src/app/(tabs)/index.tsx`)**
   - Thẻ ra vào QR động (làm mới mỗi 30 giây), chấm công Check-in / Check-out, chuyển đổi chế độ làm việc tại văn phòng / từ xa.
   - Theo dõi cảm biến môi trường thời gian thực theo từng tầng: Nhiệt độ, Độ ẩm, AQI, CO₂, công suất điện, mật độ hiện diện.
   - Ngữ cảnh tự động 1 chạm (*Tập trung*, *Họp nhóm*, *Nghỉ trưa*, *Ra về*) đồng bộ trực tiếp tới các thiết bị IoT.
3. **Điều khiển Thiết bị IoT & Mạch ESP32 (`src/app/(tabs)/devices.tsx`, `src/components/ui/esp32-panel.tsx`)**
   - Tìm kiếm, lọc theo khu vực và loại thiết bị, hiển thị ánh xạ chân `GPIO` tương ứng trên từng bo mạch ESP32.
   - Hỗ trợ **3 chế độ kết nối ESP32**: *Mô phỏng cảm biến*, *Wi-Fi LAN HTTP (`GET /api/status`, `POST /api/control`)* và *Real-time WebSocket (`ws://IP:81`)*.
   - Đọc dữ liệu cảm biến **DHT22** (nhiệt độ/độ ẩm), **MQ-135** (CO₂/AQI), **BH1750** (ánh sáng Lux), **PIR HC-SR501** (chuyển động), **PZEM-004T** (công suất), kèm luật tự động hóa Cảm biến → GPIO và Console Log RX/TX trực tiếp.
   - Đi kèm mã nguồn Arduino firmware chuẩn tại `firmware/esp32_smart_office/esp32_smart_office.ino` và hướng dẫn đấu nối tại `firmware/README.md`.
4. **Đặt lịch phòng & Chỗ ngồi (`src/app/(tabs)/booking.tsx`)**
   - Đặt lịch sử dụng Phòng Thông minh P.301 theo khung giờ, tùy chọn tự bật điều hòa/đèn trước 10 phút, check-in/hủy lịch.
   - Sơ đồ 6 chỗ ngồi trong phòng trực quan để chọn hoặc trả vị trí làm việc.
5. **Quản lý Năng lượng & Tối ưu AI (`src/app/(tabs)/energy.tsx`)**
   - Hiển thị tải công suất tức thời, điểm hiệu suất xanh, biểu đồ cột tương tác theo ngày / tuần và phân bổ điện năng theo hệ thống.
   - Gợi ý tối ưu hóa tự động bằng 1 chạm tác động trực tiếp lên thiết bị.
6. **Tiện ích & Cá nhân (`src/app/(tabs)/profile.tsx`)**
   - Đăng ký khách đến (Visitor Pass kèm mã QR), gửi báo cáo sự cố/bảo trì, chuyển đổi giao diện Sáng / Tối / Theo hệ thống, lưu trạng thái bền vững qua `AsyncStorage`.

## Cách chạy trên Expo Go bằng điện thoại

1. Cài ứng dụng **Expo Go** trên điện thoại (Google Play / App Store).
2. Đảm bảo điện thoại và máy tính kết nối **cùng mạng Wi-Fi** (hoặc dùng `--tunnel` nếu khác mạng).
3. Chạy lệnh khởi động server:

```bash
npm start
```

Hoặc nếu mạng chặn kết nối LAN (ví dụ Wi-Fi trường học / công ty):

```bash
npx expo start --tunnel
```

4. Dùng ứng dụng **Expo Go** (Android) hoặc **Camera** (iPhone) để quét mã QR hiển thị trên terminal.

## Điều khiển đồng bộ cả Điện thoại (Expo Go) và Web

- **Mở giao diện Web**: Khi server đang chạy (`npm start`), bấm phím `w` trên terminal hoặc truy cập `http://localhost:8081` trên trình duyệt.
- **Khi có mạch ESP32 thật**: Cả app Điện thoại và trình duyệt Web nhập cùng **IP LAN của ESP32** (cổng `80`), bật chế độ **Wi-Fi HTTP**. Khi một bên bật/tắt thiết bị, bên còn lại sẽ tự đồng bộ trạng thái từ ESP32.
- **Khi test ĐT ↔ Web chưa cần mạch ESP32**: Chạy thêm bridge giả lập ESP32 trong một terminal mới:

```bash
npm run virtual-esp32
```

Sau đó trên cả ĐT và Web vào **Thiết bị → ESP32 & Cảm biến → Cấu hình IP → Điền nhanh IP máy tính Virtual ESP32 (:8090)** và chuyển sang **Wi-Fi HTTP**.
