export type UserRole = 'employee' | 'admin';

export type ThemePreference = 'system' | 'light' | 'dark';

export type IoTConnectionMode = 'simulation' | 'http' | 'websocket';

export type Esp32NodeStatus = 'online' | 'offline' | 'connecting' | 'error';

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
  avatarInitials: string;
}

export interface OfficeZone {
  id: string;
  name: string;
  floor: string;
  temperature: number;
  humidity: number;
  aqi: number;
  co2Ppm: number;
  lux: number;
  motionDetected: boolean;
  occupancyPercent: number;
  powerKw: number;
}

export type DeviceType = 'light' | 'ac' | 'curtain' | 'lock' | 'purifier' | 'projector';

export type LightTone = 'warm' | 'neutral' | 'cool';
export type AcMode = 'cool' | 'auto' | 'eco' | 'fan';
export type PurifierSpeed = 'quiet' | 'auto' | 'turbo';

export interface SmartDevice {
  id: string;
  name: string;
  type: DeviceType;
  zoneId: string;
  zoneName: string;
  isOn: boolean;
  powerWatts: number;
  /** Light brightness (0-100) or Curtain open percent (0-100) */
  level?: number;
  lightTone?: LightTone;
  /** Target temperature for AC (16-30°C) */
  temperature?: number;
  acMode?: AcMode;
  /** Smart lock status */
  isLocked?: boolean;
  lastActivity?: string;
  /** Air purifier PM2.5 and fan speed */
  pm25?: number;
  purifierSpeed?: PurifierSpeed;
  /** Hardware mapping to ESP32 board & GPIO */
  esp32NodeId?: string;
  gpioPin?: number;
  hardwareTag?: string;
}

export interface Esp32SensorSnapshot {
  temperature: number;
  humidity: number;
  aqi: number;
  co2Ppm: number;
  lux: number;
  motionDetected: boolean;
  powerWatts: number;
  pm25: number;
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

export interface AutomationRule {
  id: string;
  name: string;
  triggerSummary: string;
  actionSummary: string;
  enabled: boolean;
  sensorType: 'temperature' | 'co2' | 'motion' | 'lux';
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
  activeZoneId: string;
  activeSceneId: string | null;
  attendance: AttendanceRecord;
  zones: OfficeZone[];
  devices: SmartDevice[];
  esp32Nodes: Esp32Node[];
  automationRules: AutomationRule[];
  rooms: MeetingRoom[];
  bookings: RoomBooking[];
  desks: HotDesk[];
  energyTips: EnergyTip[];
  visitors: VisitorPass[];
  tickets: MaintenanceTicket[];
  notifications: OfficeNotification[];
}
