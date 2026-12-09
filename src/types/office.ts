export type UserRole = 'employee' | 'admin';

export type ThemePreference = 'system' | 'light' | 'dark';

export type IoTConnectionMode = 'mqtt' | 'http' | 'websocket' | 'simulation';

export type Esp32NodeStatus = 'online' | 'offline' | 'connecting' | 'error';

export type MqttBrokerStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface MqttConfig {
  brokerHost: string;
  tcpPort: number;
  wsPort: number;
  useTls: boolean;
  clientId: string;
  telemetryTopic: string;
  controlTopic: string;
  alertTopic: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleTitle: string;
  department: string;
  floor: string;
  deskCode: string;
  badgeCode: string;
  rfidUid: string;
  avatarInitials: string;
}

export interface OfficeZone {
  id: string;
  name: string;
  floor: string;
  temperature: number;
  humidity: number;
  distanceCm: number;
  motionDetected: boolean;
  /** % góc xoay Biến trở GPIO 34 (0..100%) dùng chỉnh ngưỡng nhiệt độ 20..35°C */
  potentiometerPercent: number;
  potThresholdTemp: number;
  /** Giá trị quy ước theo trạng thái đèn Relay hiện tại (800 hoặc 0), không phải số đo ánh sáng thực */
  luxValue: number;
  lightPercent: number;
  autoMode: boolean;
  lightOn: boolean;
  fanOn: boolean;
  doorOpen: boolean;
  sensorFault: boolean;
  lastTelemetryAt: number | null;
  lastRfidUid: string;
  lastRfidName: string;
  lastRfidValid: boolean;
  lastRfidTime: string;
  lcdLine1: string;
  lcdLine2: string;
  securityArmed: boolean;
  alarmActive: boolean;
  occupancyPercent: number;
  powerKw: number;
}

export type DeviceType = 'led' | 'rgb' | 'relay' | 'servo' | 'buzzer' | 'lcd';

export interface SmartDevice {
  id: string;
  name: string;
  type: DeviceType;
  zoneId: string;
  zoneName: string;
  isOn: boolean;
  powerWatts: number;
  /** LED PWM duty (0-100) or Servo angle (0-180) */
  level?: number;
  /** LED RGB Hex color */
  rgbColor?: string;
  /** LCD 16x2 custom message line 2 */
  lcdText?: string;
  /** Latest operational note */
  lastActivity?: string;
  /** Hardware mapping to ESP32 board & GPIO */
  esp32NodeId?: string;
  gpioPin?: number;
  hardwareTag?: string;
}

export interface Esp32SensorSnapshot {
  temperature: number;
  humidity: number;
  distanceCm: number;
  motionDetected: boolean;
  potentiometerPercent: number;
  potThresholdTemp: number;
  luxValue: number;
  lightPercent: number;
  autoMode: boolean;
  lightOn: boolean;
  fanOn: boolean;
  doorOpen: boolean;
  sensorFault: boolean;
  lastRfidUid: string;
  lastRfidValid: boolean;
  alarmActive: boolean;
  powerWatts: number;
}

export interface Esp32Node {
  id: string;
  name: string;
  boardModel: string;
  zoneId: string;
  zoneName: string;
  ipAddress: string;
  httpPort: number;
  wsPort: number;
  endpointPath: string;
  status: Esp32NodeStatus;
  rssiDbm: number;
  firmwareVersion: string;
  sensors: string[];
  lastSync: string;
  lastError?: string;
  latestReading: Esp32SensorSnapshot;
}

export interface Esp32TelemetryLog {
  id: string;
  timestamp: string;
  direction: 'RX' | 'TX' | 'SYS';
  nodeName: string;
  message: string;
}

export interface RfidAccessEvent {
  id: string;
  uid: string;
  userName: string;
  granted: boolean;
  method: 'RFID RC522' | 'App / Web' | 'HC-SR04';
  time: string;
  timestampMs?: number;
  deviceName?: string;
  doorOpened?: boolean;
  note: string;
}

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertCategoryType =
  | 'rfid_invalid'
  | 'esp32_offline'
  | 'mqtt_offline'
  | 'sensor_error'
  | 'intruder'
  | 'system';

export interface SmartAlertItem {
  id: string;
  type: AlertCategoryType;
  title: string;
  message: string;
  severity: AlertSeverity;
  timestampMs: number;
  timeLabel: string;
  resolved: boolean;
  resolvedAt?: string;
  uid?: string;
}

export interface SensorHistoryPoint {
  id: string;
  timestampMs: number;
  timeLabel: string;
  temp: number;
  hum: number;
  potPercent: number;
  potThresholdTemp: number;
  lux: number;
  motion: boolean;
}

export interface ActivityHistoryItem {
  id: string;
  timestampMs: number;
  timeLabel: string;
  category: 'device' | 'rfid' | 'alert' | 'mode';
  title: string;
  detail: string;
  source: 'ESP32' | 'Mobile' | 'Auto';
}

export interface AutomationRule {
  id: string;
  name: string;
  triggerSummary: string;
  actionSummary: string;
  enabled: boolean;
  sensorType: 'temperature' | 'ultrasonic' | 'security' | 'rfid';
  threshold: number;
  targetDeviceId: string;
  lastTriggered?: string;
}

export interface SmartScene {
  id: string;
  name: string;
  subtitle: string;
  icon: string;
  accentColor: string;
  deviceSummary: string;
}

export type RoomStatus = 'available' | 'occupied' | 'upcoming';

export interface MeetingRoom {
  id: string;
  name: string;
  floor: string;
  capacity: number;
  status: RoomStatus;
  amenities: string[];
  currentMeeting?: string;
  nextAvailable: string;
  temperature: number;
}

export interface RoomBooking {
  id: string;
  roomId: string;
  roomName: string;
  title: string;
  dateLabel: 'Hôm nay' | 'Ngày mai';
  timeSlot: string;
  attendees: number;
  preCool: boolean;
  checkedIn: boolean;
  organizer: string;
}

export interface HotDesk {
  id: string;
  code: string;
  zoneLabel: string;
  features: string[];
  status: 'available' | 'occupied' | 'mine';
  occupantName?: string;
}

export interface EnergyPoint {
  label: string;
  kwh: number;
  costVnd: number;
  detail: string;
}

export interface EnergyCategory {
  id: string;
  name: string;
  kwh: number;
  percent: number;
  color: string;
}

export interface EnergyTip {
  id: string;
  title: string;
  description: string;
  savingKwh: string;
  targetDeviceId: string;
  applied: boolean;
}

export interface VisitorPass {
  id: string;
  guestName: string;
  company: string;
  visitTime: string;
  hostRoom: string;
  passCode: string;
  status: 'pending' | 'checked_in';
}

export interface MaintenanceTicket {
  id: string;
  title: string;
  location: string;
  category: string;
  priority: 'Thấp' | 'Trung bình' | 'Cao';
  status: 'Đang chờ' | 'Đang xử lý' | 'Hoàn tất';
  createdAt: string;
}

export interface OfficeNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  category: 'meeting' | 'iot' | 'security' | 'energy';
  read: boolean;
}

export interface AttendanceRecord {
  checkedIn: boolean;
  checkInTime: string | null;
  checkOutTime: string | null;
  workMode: 'Văn phòng' | 'Làm việc từ xa';
  gateName: string;
  weeklyHours: number;
}

export interface OfficePersistedState {
  isAuthenticated: boolean;
  user: UserProfile;
  themePreference: ThemePreference;
  hapticsEnabled: boolean;
  smartAlertsEnabled: boolean;
  connectionMode: IoTConnectionMode;
  pollingIntervalSec: number;
  mqttConfig: MqttConfig;
  activeZoneId: string;
  activeSceneId: string | null;
  attendance: AttendanceRecord;
  zones: OfficeZone[];
  devices: SmartDevice[];
  esp32Nodes: Esp32Node[];
  rfidLogs: RfidAccessEvent[];
  alerts: SmartAlertItem[];
  sensorHistory: SensorHistoryPoint[];
  activityHistory: ActivityHistoryItem[];
  automationRules: AutomationRule[];
  rooms: MeetingRoom[];
  bookings: RoomBooking[];
  desks: HotDesk[];
  energyTips: EnergyTip[];
  visitors: VisitorPass[];
  tickets: MaintenanceTicket[];
  notifications: OfficeNotification[];
}
