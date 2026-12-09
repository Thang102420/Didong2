import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { OfficeColors, OfficePalette } from '@/constants/office-theme';
import {
  createInitialOfficeState,
  DEMO_USERS,
  TELEMETRY_STALE_MS,
} from '@/data/mock-office';
import {
  buildEsp32WsUrl,
  Esp32AlertPayload,
  Esp32ControlCommand,
  Esp32StatusPayload,
  fetchEsp32Status,
  normalizeEsp32Snapshot,
  safeParseJson,
  sendEsp32Control,
} from '@/services/esp32-client';
import { SmartOfficeMqttClient } from '@/services/mqtt-client';
import {
  ActivityHistoryItem,
  AlertCategoryType,
  AlertSeverity,
  DeviceType,
  Esp32Node,
  Esp32TelemetryLog,
  IoTConnectionMode,
  MaintenanceTicket,
  MqttBrokerStatus,
  MqttConfig,
  OfficePersistedState,
  OfficeZone,
  RfidAccessEvent,
  RoomBooking,
  SensorHistoryPoint,
  SmartAlertItem,
  SmartDevice,
  ThemePreference,
  UserRole,
  VisitorPass,
} from '@/types/office';

const STORAGE_KEY = '@smartoffice_hub_v6';

interface NewDeviceInput {
  name: string;
  type: DeviceType;
  zoneId: string;
  esp32NodeId?: string;
  gpioPin?: number;
}

interface NewEsp32Input {
  name: string;
  boardModel: string;
  zoneId: string;
  ipAddress: string;
  httpPort: number;
  wsPort: number;
  sensors: string[];
}

interface NewBookingInput {
  roomId: string;
  title: string;
  dateLabel: 'Hôm nay' | 'Ngày mai';
  timeSlot: string;
  attendees: number;
  preCool: boolean;
}

interface NewVisitorInput {
  guestName: string;
  company: string;
  visitTime: string;
  hostRoom: string;
}

interface NewTicketInput {
  title: string;
  location: string;
  category: string;
  priority: 'Thấp' | 'Trung bình' | 'Cao';
}

export type DemoSpikeKind =
  | 'heat'
  | 'empty'
  | 'intruder'
  | 'rfid_ok'
  | 'rfid_bad'
  | 'normal';

interface OfficeContextValue {
  state: OfficePersistedState;
  isHydrated: boolean;
  isDark: boolean;
  palette: OfficePalette;
  unreadCount: number;
  unresolvedAlertCount: number;
  activeZone: OfficeZone;
  totalLiveWatts: number;
  telemetryLogs: Esp32TelemetryLog[];
  mqttStatus: MqttBrokerStatus;
  mqttError?: string;
  hasLiveData: boolean;
  isTelemetryStale: boolean;
  triggerHaptic: (kind?: 'light' | 'medium' | 'success') => void;
  login: (role: UserRole, customEmail?: string) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  setActiveZoneId: (zoneId: string) => void;
  toggleCheckIn: () => void;
  toggleWorkMode: () => void;
  toggleSecurityArmed: () => void;
  setAutoMode: (enabled: boolean) => void;
  sendLcdMessage: (text: string) => void;
  activateScene: (sceneId: string) => void;
  toggleDevice: (deviceId: string) => { ok: boolean; reason?: string };
  updateDevice: (deviceId: string, patch: Partial<SmartDevice>) => { ok: boolean; reason?: string };
  addDevice: (input: NewDeviceInput) => void;
  turnOffZoneDevices: (zoneId: string) => void;
  setConnectionMode: (mode: IoTConnectionMode) => void;
  setPollingIntervalSec: (sec: number) => void;
  updateMqttConfig: (patch: Partial<MqttConfig>) => void;
  reconnectMqtt: () => void;
  testEsp32Node: (nodeId: string) => Promise<{ ok: boolean; message: string }>;
  syncAllEsp32Nodes: () => Promise<void>;
  updateEsp32Node: (nodeId: string, patch: Partial<Esp32Node>) => void;
  addEsp32Node: (input: NewEsp32Input) => void;
  toggleAutomationRule: (ruleId: string) => void;
  simulateSensorSpike: (kind: DemoSpikeKind) => void;
  clearTelemetryLogs: () => void;
  resolveAlert: (alertId: string) => void;
  resolveAllAlerts: () => void;
  clearResolvedAlerts: () => void;
  clearHistory: () => void;
  bookRoom: (input: NewBookingInput) => void;
  cancelBooking: (bookingId: string) => void;
  checkInBooking: (bookingId: string) => void;
  toggleDeskReservation: (deskId: string) => void;
  applyEnergyOptimization: (tipId: string) => void;
  addVisitorPass: (input: NewVisitorInput) => void;
  toggleVisitorStatus: (visitorId: string) => void;
  addMaintenanceTicket: (input: NewTicketInput) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  setThemePreference: (pref: ThemePreference) => void;
  toggleHaptics: () => void;
  toggleSmartAlerts: () => void;
  resetDemoData: () => Promise<void>;
}

const OfficeContext = createContext<OfficeContextValue | null>(null);

function formatCurrentTime(withSeconds = false): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  if (!withSeconds) return `${hh}:${mm}`;
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatDateTime(ts = Date.now()): string {
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${mi}:${ss}`;
}

function recalculateZonePower(zones: OfficeZone[], devices: SmartDevice[]): OfficeZone[] {
  return zones.map((zone) => {
    const activeWatts = devices
      .filter((d) => d.zoneId === zone.id && d.isOn)
      .reduce((sum, d) => sum + d.powerWatts, 0);
    const boardBaseWatts = 5;
    const computedKw = Number(((boardBaseWatts + activeWatts) / 1000).toFixed(3));
    return {
      ...zone,
      powerKw: computedKw,
    };
  });
}

function resolveRfidUserName(uid: string): { name: string; valid: boolean } {
  const clean = uid.trim().toUpperCase();
  if (clean === DEMO_USERS.employee.rfidUid) {
    return { name: DEMO_USERS.employee.name, valid: true };
  }
  if (clean === DEMO_USERS.admin.rfidUid) {
    return { name: DEMO_USERS.admin.name, valid: true };
  }
  return { name: 'Thẻ lạ chưa đăng ký', valid: false };
}

function createAlertEntry(
  type: AlertCategoryType,
  severity: AlertSeverity,
  title: string,
  message: string,
  uid?: string
): SmartAlertItem {
  const ts = Date.now();
  return {
    id: `alt-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    severity,
    title,
    message,
    timestampMs: ts,
    timeLabel: formatDateTime(ts),
    resolved: severity === 'info',
    uid,
  };
}

function createActivityEntry(
  category: ActivityHistoryItem['category'],
  title: string,
  detail: string,
  source: ActivityHistoryItem['source']
): ActivityHistoryItem {
  const ts = Date.now();
  return {
    id: `act-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    timestampMs: ts,
    timeLabel: formatDateTime(ts),
    category,
    title,
    detail,
    source,
  };
}

function applySimulationAutomationOnSnapshot(
  prev: OfficePersistedState,
  temp: number,
  potThresholdTemp: number,
  distanceCm: number,
  motionDetected: boolean,
  securityArmed: boolean,
  autoMode: boolean
): {
  devices: SmartDevice[];
  rules: OfficePersistedState['automationRules'];
  triggeredMsgs: string[];
  alarmTriggered: boolean;
} {
  let devices = prev.devices;
  const triggeredMsgs: string[] = [];
  const nowStr = formatCurrentTime(true);
  let alarmTriggered = false;

  const rules = prev.automationRules.map((rule) => {
    if (!rule.enabled) return rule;

    if (autoMode && !securityArmed && rule.sensorType === 'ultrasonic') {
      const target = devices.find((d) => d.type === 'relay');
      if (target && !motionDetected && distanceCm > 120 && target.isOn) {
        devices = devices.map((d) => (d.id === target.id ? { ...d, isOn: false } : d));
        triggeredMsgs.push(`HC-SR04=${distanceCm}cm (Trống) -> Tắt ${target.name}`);
        return { ...rule, lastTriggered: nowStr };
      }
      if (target && motionDetected && distanceCm < 100 && !target.isOn) {
        devices = devices.map((d) => (d.id === target.id ? { ...d, isOn: true } : d));
        triggeredMsgs.push(`HC-SR04=${distanceCm}cm (Có người) -> Bật ${target.name}`);
        return { ...rule, lastTriggered: nowStr };
      }
    }

    if (autoMode && !securityArmed && rule.sensorType === 'temperature') {
      const target = devices.find((d) => d.type === 'led');
      const offThreshold = potThresholdTemp - 1.5;
      if (target && temp >= potThresholdTemp && !target.isOn) {
        devices = devices.map((d) => (d.id === target.id ? { ...d, isOn: true } : d));
        triggeredMsgs.push(
          `DHT11=${temp}°C >= Ngưỡng ${potThresholdTemp}°C -> Bật LED mô phỏng quạt (GPIO 27)`
        );
        return { ...rule, lastTriggered: nowStr };
      }
      if (target && temp < offThreshold && target.isOn) {
        devices = devices.map((d) => (d.id === target.id ? { ...d, isOn: false } : d));
        triggeredMsgs.push(
          `DHT11=${temp}°C < ${offThreshold.toFixed(1)}°C -> Tắt LED mô phỏng quạt (GPIO 27)`
        );
        return { ...rule, lastTriggered: nowStr };
      }
    }

    if (rule.sensorType === 'security' && securityArmed && distanceCm < 90) {
      alarmTriggered = true;
      devices = devices.map((d) => {
        if (d.type === 'buzzer') return { ...d, isOn: true, lastActivity: `Báo động HC-SR04 lúc ${nowStr}` };
        if (d.type === 'rgb') return { ...d, isOn: true, rgbColor: '#EF4444' };
        return d;
      });
      triggeredMsgs.push(`AN NINH HC-SR04=${distanceCm}cm -> Hú Buzzer + RGB Đỏ`);
      return { ...rule, lastTriggered: nowStr };
    }

    return rule;
  });

  return { devices, rules, triggeredMsgs, alarmTriggered };
}

export function OfficeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [state, setState] = useState<OfficePersistedState>(() => createInitialOfficeState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [mqttStatus, setMqttStatus] = useState<MqttBrokerStatus>('disconnected');
  const [mqttError, setMqttError] = useState<string | undefined>(undefined);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [telemetryLogs, setTelemetryLogs] = useState<Esp32TelemetryLog[]>([
    {
      id: 'log-init-1',
      timestamp: formatCurrentTime(true),
      direction: 'SYS',
      nodeName: 'SMARTOFFICE',
      message: 'Khởi tạo kết nối MQTT (broker.hivemq.com) & sẵn sàng nhận dữ liệu ESP32.',
    },
  ]);

  const wsMapRef = useRef<Record<string, WebSocket>>({});
  const mqttClientRef = useRef<SmartOfficeMqttClient | null>(null);
  const lastCommandAtRef = useRef<number>(0);
  const lastHistorySampleMsRef = useRef<number>(0);
  const lastOfflineAlertAtRef = useRef<number>(0);
  const lastMqttAlertAtRef = useRef<number>(0);

  const appendLog = useCallback(
    (direction: Esp32TelemetryLog['direction'], nodeName: string, message: string) => {
      setTelemetryLogs((prev) => [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: formatCurrentTime(true),
          direction,
          nodeName,
          message,
        },
        ...prev.slice(0, 39),
      ]);
    },
    []
  );

  // Hydrate state from AsyncStorage safely
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw) as Partial<OfficePersistedState>;
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.devices)) {
          const base = createInitialOfficeState();
          setState({
            ...base,
            ...parsed,
            mqttConfig: parsed.mqttConfig
              ? { ...base.mqttConfig, ...parsed.mqttConfig }
              : base.mqttConfig,
            esp32Nodes: Array.isArray(parsed.esp32Nodes)
              ? parsed.esp32Nodes.map((n, idx) => ({
                  ...base.esp32Nodes[idx % base.esp32Nodes.length],
                  ...n,
                  status: parsed.connectionMode === 'simulation' ? 'online' : 'offline',
                }))
              : base.esp32Nodes,
            rfidLogs: Array.isArray(parsed.rfidLogs) ? parsed.rfidLogs : [],
            alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
            sensorHistory: Array.isArray(parsed.sensorHistory) ? parsed.sensorHistory : [],
            activityHistory: Array.isArray(parsed.activityHistory) ? parsed.activityHistory : [],
            automationRules: Array.isArray(parsed.automationRules)
              ? parsed.automationRules
              : base.automationRules,
            zones: Array.isArray(parsed.zones)
              ? parsed.zones.map((z, idx) => ({
                  ...base.zones[idx % base.zones.length],
                  ...z,
                  lastTelemetryAt:
                    parsed.connectionMode === 'simulation' ? z.lastTelemetryAt : null,
                }))
              : base.zones,
          });
        }
      })
      .catch(() => {
        // Fallback smoothly to initial state
      })
      .finally(() => {
        if (mounted) setIsHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {
      // Ignore transient storage write errors
    });
  }, [state, isHydrated]);

  // Ticker every 3s for staleness & offline detection
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTickMs(Date.now());
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const resolvedScheme: 'light' | 'dark' =
    state.themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : state.themePreference;

  const isDark = resolvedScheme === 'dark';
  const palette = OfficeColors[resolvedScheme];

  const triggerHaptic = useCallback(
    (kind: 'light' | 'medium' | 'success' = 'light') => {
      if (!state.hapticsEnabled) return;
      if (kind === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } else if (kind === 'medium') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    },
    [state.hapticsEnabled]
  );

  // Apply unified telemetry snapshot (from MQTT, HTTP, WebSocket, or Simulation spike)
  const applyNodePayload = useCallback(
    (nodeId: string, raw: Esp32StatusPayload, latencyMs?: number, sourceMode?: IoTConnectionMode) => {
      const nowMs = Date.now();
      const nowTime = formatCurrentTime(true);
      let automationNotes: string[] = [];
      let nodeTitle = raw.nodeId ?? nodeId;

      setState((prev) => {
        const targetNode = prev.esp32Nodes.find((n) => n.id === nodeId) ?? prev.esp32Nodes[0];
        if (!targetNode) return prev;
        nodeTitle = raw.nodeId ?? targetNode.name;

        const prevZone = prev.zones[0];
        const nextSnapshot = normalizeEsp32Snapshot(raw, targetNode.latestReading);
        const mode = sourceMode ?? prev.connectionMode;

        const updatedNodes = prev.esp32Nodes.map((n) =>
          n.id === targetNode.id
            ? {
                ...n,
                status: 'online' as const,
                rssiDbm: typeof raw.rssi === 'number' ? raw.rssi : n.rssiDbm,
                firmwareVersion: raw.firmwareVersion ?? n.firmwareVersion,
                lastSync: latencyMs !== undefined ? `${nowTime} (${latencyMs}ms)` : nowTime,
                lastError: undefined,
                latestReading: nextSnapshot,
              }
            : n
        );

        const withinCommandDebounce = nowMs - lastCommandAtRef.current < 900;
        let nextDevices = prev.devices;

        // Đồng bộ trạng thái thật từ ESP32 Telemetry (ưu tiên các trường chuẩn MQTT: auto/light/fan/door/pot/potTemp)
        if (!withinCommandDebounce) {
          nextDevices = prev.devices.map((dev) => {
            if (dev.esp32NodeId && dev.esp32NodeId !== targetNode.id) return dev;
            if (dev.type === 'relay') {
              return {
                ...dev,
                isOn: nextSnapshot.lightOn,
                lastActivity: nextSnapshot.lightOn
                  ? 'Relay đóng mạch — Đèn chiếu sáng BẬT'
                  : 'Relay ngắt — Đèn chiếu sáng TẮT',
              };
            }
            if (dev.type === 'led') {
              return {
                ...dev,
                isOn: nextSnapshot.fanOn,
                level: nextSnapshot.fanOn ? 100 : 0,
                lastActivity: nextSnapshot.fanOn
                  ? 'LED đơn SÁNG (Mô phỏng quạt đang bật)'
                  : 'LED đơn TẮT (Mô phỏng quạt đang tắt)',
              };
            }
            if (dev.type === 'servo') {
              const angle =
                typeof raw.servoAngle === 'number'
                  ? raw.servoAngle
                  : nextSnapshot.doorOpen
                    ? 90
                    : 0;
              return {
                ...dev,
                isOn: nextSnapshot.doorOpen,
                level: angle,
                lastActivity: nextSnapshot.doorOpen
                  ? `Cửa ĐANG MỞ (${angle}°)`
                  : `Cửa ĐÃ ĐÓNG (${angle}°)`,
              };
            }
            if (dev.type === 'buzzer') {
              const bzOn =
                raw.relays?.buzzer !== undefined
                  ? Boolean(raw.relays.buzzer)
                  : nextSnapshot.alarmActive;
              return {
                ...dev,
                isOn: bzOn,
                lastActivity: bzOn ? 'Còi Buzzer ĐANG BÁO ĐỘNG!' : 'Còi Buzzer chờ an ninh',
              };
            }
            if (dev.type === 'rgb') {
              const inferredColor =
                raw.rgbColor ??
                (nextSnapshot.alarmActive
                  ? '#EF4444'
                  : raw.rfidValid === true && prevZone?.lastRfidUid !== nextSnapshot.lastRfidUid
                    ? '#10B981'
                    : '#0066FF');
              return {
                ...dev,
                isOn: true,
                rgbColor: inferredColor,
              };
            }
            if (dev.type === 'lcd' && typeof raw.lcdLine2 === 'string') {
              return { ...dev, lcdText: raw.lcdLine2 };
            }
            return dev;
          });
        }

        // Trong simulation mode có thể chạy thêm automation nội bộ cho kịch bản thử nhanh
        let nextRules = prev.automationRules;
        let finalAlarm = nextSnapshot.alarmActive;

        if (mode === 'simulation') {
          const simAuto = applySimulationAutomationOnSnapshot(
            { ...prev, devices: nextDevices },
            nextSnapshot.temperature,
            nextSnapshot.potThresholdTemp,
            nextSnapshot.distanceCm,
            nextSnapshot.motionDetected,
            prevZone?.securityArmed ?? false,
            nextSnapshot.autoMode
          );
          nextDevices = simAuto.devices;
          nextRules = simAuto.rules;
          automationNotes = simAuto.triggeredMsgs;
          finalAlarm = finalAlarm || simAuto.alarmTriggered;
        }

        // Xử lý RFID khi nhận qua Telemetry (trường hợp HTTP/Simulation không có kênh Alert riêng)
        let nextRfidLogs = prev.rfidLogs;
        let nextRfidName = prevZone?.lastRfidName ?? 'Chưa có dữ liệu';
        let nextRfidTime = prevZone?.lastRfidTime ?? '--:--';
        let nextRfidValid = prevZone?.lastRfidValid ?? true;
        let nextAlerts = prev.alerts;
        let nextNotifications = prev.notifications;
        let nextActivities = prev.activityHistory;

        const incomingUid = raw.uid ?? raw.lastRfidUid ?? raw.rfidUid;
        if (incomingUid && incomingUid !== '--') {
          const resolved = resolveRfidUserName(incomingUid);
          nextRfidValid = nextSnapshot.lastRfidValid;
          nextRfidName = resolved.name;
          nextRfidTime = nowTime;

          // Nếu UID thay đổi (hoặc nguồn HTTP/sim không dùng topic alert riêng)
          if (incomingUid !== prevZone?.lastRfidUid || (mode === 'simulation' && raw.rfidValid !== undefined)) {
            const rfidEvent: RfidAccessEvent = {
              id: `rfid-${nowMs}-${Math.random().toString(36).slice(2, 5)}`,
              uid: incomingUid,
              userName: nextRfidName,
              granted: nextRfidValid,
              method: 'RFID RC522',
              time: nowTime,
              timestampMs: nowMs,
              deviceName: nodeTitle,
              doorOpened: nextRfidValid,
              note: nextRfidValid
                ? 'Hợp lệ — Mở cửa Servo SG90 (tự đóng theo cấu hình)'
                : 'Từ chối — Thẻ không hợp lệ, Buzzer cảnh báo & RGB Đỏ',
            };
            nextRfidLogs = [rfidEvent, ...prev.rfidLogs.slice(0, 49)];
            nextActivities = [
              createActivityEntry(
                'rfid',
                nextRfidValid ? `RFID hợp lệ (${incomingUid})` : `RFID bị từ chối (${incomingUid})`,
                rfidEvent.note,
                'ESP32'
              ),
              ...nextActivities.slice(0, 249),
            ];
            if (!nextRfidValid) {
              nextAlerts = [
                createAlertEntry(
                  'rfid_invalid',
                  'critical',
                  `Thẻ RFID không hợp lệ: ${incomingUid}`,
                  'Hệ thống từ chối mở cửa Servo SG90, bật RGB Đỏ và còi Buzzer.',
                  incomingUid
                ),
                ...nextAlerts.slice(0, 99),
              ];
            }
          }
        }

        // Ghi nhận thay đổi trạng thái thiết bị vào Activity History
        const changedLabels: string[] = [];
        if (prevZone && prevZone.autoMode !== nextSnapshot.autoMode) {
          changedLabels.push(`Chế độ -> ${nextSnapshot.autoMode ? 'AUTO' : 'MANUAL'}`);
        }
        if (prevZone && prevZone.lightOn !== nextSnapshot.lightOn) {
          changedLabels.push(`Đèn Relay -> ${nextSnapshot.lightOn ? 'BẬT' : 'TẮT'}`);
        }
        if (prevZone && prevZone.fanOn !== nextSnapshot.fanOn) {
          changedLabels.push(`LED mô phỏng quạt -> ${nextSnapshot.fanOn ? 'BẬT' : 'TẮT'}`);
        }
        if (prevZone && prevZone.doorOpen !== nextSnapshot.doorOpen) {
          changedLabels.push(`Cửa Servo -> ${nextSnapshot.doorOpen ? 'MỞ' : 'ĐÓNG'}`);
        }
        if (changedLabels.length > 0 && prevZone?.lastTelemetryAt !== null) {
          nextActivities = [
            createActivityEntry(
              'device',
              changedLabels.join(' • '),
              `Đồng bộ từ ${nodeTitle} (${nextSnapshot.autoMode ? 'Auto' : 'Manual'})`,
              nextSnapshot.autoMode ? 'Auto' : 'ESP32'
            ),
            ...nextActivities.slice(0, 249),
          ];
        }

        // Ghi lịch sử cảm biến thực tế (mỗi >= 2000ms 1 điểm)
        let nextSensorHistory = prev.sensorHistory;
        if (nowMs - lastHistorySampleMsRef.current >= 2000) {
          lastHistorySampleMsRef.current = nowMs;
          const pt: SensorHistoryPoint = {
            id: `sh-${nowMs}`,
            timestampMs: nowMs,
            timeLabel: formatCurrentTime(true),
            temp: nextSnapshot.temperature,
            hum: nextSnapshot.humidity,
            potPercent: nextSnapshot.potentiometerPercent,
            potThresholdTemp: nextSnapshot.potThresholdTemp,
            lux: nextSnapshot.luxValue,
            motion: nextSnapshot.motionDetected,
          };
          nextSensorHistory = [...prev.sensorHistory.slice(-299), pt];
        }

        const nextLcd1 =
          raw.lcd1 ??
          raw.lcdLine1 ??
          `T:${Math.round(nextSnapshot.temperature)}C H:${nextSnapshot.humidity}% ${
            nextSnapshot.autoMode ? 'AUTO' : 'MAN '
          }`;
        const nextLcd2 =
          raw.lcdLine2 ??
          (raw as { lcd2?: string }).lcd2 ??
          `C:${nextSnapshot.doorOpen ? 'MO ' : 'DG '} D:${nextSnapshot.lightOn ? 'ON ' : 'OF '} Q:${
            nextSnapshot.fanOn ? 'ON' : 'OF'
          }`;

        if (prevZone?.sensorFault && !nextSnapshot.sensorFault) {
          nextAlerts = nextAlerts.map((a) =>
            a.type === 'sensor_error' && !a.resolved
              ? { ...a, resolved: true, resolvedAt: nowTime }
              : a
          );
        }

        const updatedZones = prev.zones.map((z) =>
          z.id === targetNode.zoneId
            ? {
                ...z,
                temperature: nextSnapshot.temperature,
                humidity: nextSnapshot.humidity,
                distanceCm: nextSnapshot.distanceCm,
                motionDetected: nextSnapshot.motionDetected,
                potentiometerPercent: nextSnapshot.potentiometerPercent,
                potThresholdTemp: nextSnapshot.potThresholdTemp,
                luxValue: nextSnapshot.luxValue,
                lightPercent: nextSnapshot.lightPercent,
                autoMode: nextSnapshot.autoMode,
                lightOn: nextSnapshot.lightOn,
                fanOn: nextSnapshot.fanOn,
                doorOpen: nextSnapshot.doorOpen,
                sensorFault: nextSnapshot.sensorFault,
                lastTelemetryAt: nowMs,
                lastRfidUid: nextSnapshot.lastRfidUid,
                lastRfidName: nextRfidName,
                lastRfidValid: nextRfidValid,
                lastRfidTime: nextRfidTime,
                lcdLine1: nextLcd1.slice(0, 16),
                lcdLine2: nextLcd2.slice(0, 16),
                securityArmed:
                  typeof raw.security === 'boolean'
                    ? raw.security
                    : typeof raw.securityArmed === 'boolean'
                      ? raw.securityArmed
                      : z.securityArmed,
                alarmActive: finalAlarm,
              }
            : z
        );

        return {
          ...prev,
          esp32Nodes: updatedNodes,
          zones: recalculateZonePower(updatedZones, nextDevices),
          rooms: prev.rooms.map((r) => ({ ...r, temperature: nextSnapshot.temperature })),
          devices: nextDevices,
          rfidLogs: nextRfidLogs,
          alerts: nextAlerts,
          sensorHistory: nextSensorHistory,
          activityHistory: nextActivities,
          automationRules: nextRules,
          notifications: nextNotifications,
        };
      });

      appendLog(
        'RX',
        nodeTitle,
        `T:${raw.temp ?? raw.temperature ?? '-'}°C H:${raw.hum ?? raw.humidity ?? '-'}% Pot:${raw.pot ?? '-'}%(${raw.potTemp ?? '-'}C) Dist:${raw.dist ?? raw.distanceCm ?? '-'}cm Auto:${raw.auto ?? '-'} Light:${raw.light ?? '-'} Fan:${raw.fan ?? '-'} Door:${raw.door ?? '-'}`
      );
      automationNotes.forEach((msg) => appendLog('SYS', 'AUTOMATION', msg));
    },
    [appendLog]
  );

  // Apply MQTT alert message (smartoffice_vn_2026/alert)
  const applyMqttAlertPayload = useCallback(
    (payload: Esp32AlertPayload) => {
      const nowMs = Date.now();
      const nowTime = formatCurrentTime(true);
      const alertType = payload.type ?? 'system';
      const devName = payload.device ?? 'ESP32-DEVKIT-V1';

      appendLog('RX', `${devName} [ALERT]`, `${alertType}: ${payload.message ?? ''}`);

      setState((prev) => {
        let nextRfidLogs = prev.rfidLogs;
        let nextAlerts = prev.alerts;
        let nextNotifications = prev.notifications;
        let nextActivities = prev.activityHistory;
        let nextZones = prev.zones;

        if (alertType === 'rfid' && payload.uid) {
          const resolved = resolveRfidUserName(payload.uid);
          const valid = typeof payload.valid === 'boolean' ? payload.valid : resolved.valid;
          const rfidEvent: RfidAccessEvent = {
            id: `rfid-${nowMs}-${Math.random().toString(36).slice(2, 5)}`,
            uid: payload.uid,
            userName: resolved.name,
            granted: valid,
            method: 'RFID RC522',
            time: nowTime,
            timestampMs: nowMs,
            deviceName: devName,
            doorOpened: typeof payload.door === 'boolean' ? payload.door : valid,
            note:
              payload.message ??
              (valid ? 'Thẻ hợp lệ — Mở cửa Servo SG90' : 'Từ chối — Thẻ RFID lạ!'),
          };
          nextRfidLogs = [rfidEvent, ...prev.rfidLogs.slice(0, 49)];
          nextActivities = [
            createActivityEntry(
              'rfid',
              valid ? `Quẹt thẻ hợp lệ (${payload.uid})` : `Từ chối thẻ lạ (${payload.uid})`,
              rfidEvent.note,
              'ESP32'
            ),
            ...nextActivities.slice(0, 249),
          ];
          nextZones = prev.zones.map((z) => ({
            ...z,
            lastRfidUid: payload.uid!,
            lastRfidName: resolved.name,
            lastRfidValid: valid,
            lastRfidTime: nowTime,
          }));
          if (!valid) {
            nextAlerts = [
              createAlertEntry(
                'rfid_invalid',
                'critical',
                `Thẻ RFID không hợp lệ (${payload.uid})`,
                payload.message ?? 'Truy cập bị từ chối, còi Buzzer & LED RGB Đỏ được kích hoạt.',
                payload.uid
              ),
              ...nextAlerts.slice(0, 99),
            ];
          }
          nextNotifications = [
            {
              id: `noti-rfid-${nowMs}`,
              title: valid ? `RFID ${payload.uid} mở cửa thành công` : `CẢNH BÁO: Thẻ RFID lạ ${payload.uid}`,
              body: `${resolved.name} • ${rfidEvent.note}`,
              time: nowTime,
              category: 'security',
              read: false,
            },
            ...nextNotifications.slice(0, 24),
          ];
        } else {
          const mappedType: AlertCategoryType =
            alertType === 'sensor_error'
              ? 'sensor_error'
              : alertType === 'intruder'
                ? 'intruder'
                : 'system';
          const mappedSeverity: AlertSeverity =
            payload.severity === 'critical' || payload.severity === 'danger'
              ? 'critical'
              : payload.severity === 'warning'
                ? 'warning'
                : 'info';

          const alertTitle =
            alertType === 'sensor_error'
              ? 'Lỗi cảm biến trên ESP32'
              : alertType === 'intruder'
                ? 'Cảnh báo an ninh Smart Office'
                : 'Thông báo từ ESP32';
          const alertMsg = payload.message ?? 'Sự kiện cảnh báo từ ESP32.';
          const existingIdx = nextAlerts.findIndex(
            (a) =>
              !a.resolved &&
              a.type === mappedType &&
              (a.type === 'sensor_error' || a.message === alertMsg)
          );

          if (existingIdx >= 0) {
            const updatedItem: SmartAlertItem = {
              ...nextAlerts[existingIdx],
              title: alertTitle,
              message: alertMsg,
              severity: mappedSeverity,
              timestampMs: nowMs,
              timeLabel: formatDateTime(nowMs),
            };
            nextAlerts = [
              updatedItem,
              ...nextAlerts.filter((_, i) => i !== existingIdx),
            ];
          } else {
            nextAlerts = [
              createAlertEntry(mappedType, mappedSeverity, alertTitle, alertMsg),
              ...nextAlerts.slice(0, 99),
            ];
          }

          nextActivities = [
            createActivityEntry('alert', alertType.toUpperCase(), payload.message ?? '', 'ESP32'),
            ...nextActivities.slice(0, 249),
          ];
        }

        return {
          ...prev,
          zones: nextZones,
          rfidLogs: nextRfidLogs,
          alerts: nextAlerts,
          activityHistory: nextActivities,
          notifications: nextNotifications,
        };
      });
    },
    [appendLog]
  );

  // Publish control frame via active transport (MQTT or HTTP or WebSocket)
  const publishControlPayload = useCallback(
    (payload: Esp32ControlCommand, humanLabel: string) => {
      lastCommandAtRef.current = Date.now();
      const jsonStr = JSON.stringify(payload);
      const node = state.esp32Nodes[0];

      appendLog('TX', node?.name ?? 'ESP32', jsonStr);

      setState((prev) => ({
        ...prev,
        activityHistory: [
          createActivityEntry('device', humanLabel, jsonStr, 'Mobile'),
          ...prev.activityHistory.slice(0, 249),
        ],
      }));

      if (state.connectionMode === 'mqtt') {
        const sent = mqttClientRef.current?.publish(state.mqttConfig.controlTopic, jsonStr);
        if (!sent) {
          appendLog('SYS', 'MQTT', 'Chưa kết nối MQTT Broker — không thể gửi lệnh điều khiển.');
        }
      } else if (state.connectionMode === 'http' && node) {
        sendEsp32Control(node, payload).then((res) => {
          if (!res.ok && res.error) {
            appendLog('SYS', node.name, `Lỗi gửi HTTP: ${res.error}`);
          }
        });
      } else if (state.connectionMode === 'websocket' && node) {
        const ws = wsMapRef.current[node.id];
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(jsonStr);
        } else {
          appendLog('SYS', node.name, 'WebSocket chưa kết nối — lệnh lưu cục bộ.');
        }
      }
    },
    [state.connectionMode, state.esp32Nodes, state.mqttConfig.controlTopic, appendLog]
  );

  const nodesRef = useRef(state.esp32Nodes);
  useEffect(() => {
    nodesRef.current = state.esp32Nodes;
  }, [state.esp32Nodes]);

  // Manage single MQTT connection lifecycle
  const [mqttNonce, setMqttNonce] = useState(0);
  useEffect(() => {
    if (mqttClientRef.current) {
      mqttClientRef.current.disconnect();
      mqttClientRef.current = null;
    }

    if (!isHydrated || !state.isAuthenticated || state.connectionMode !== 'mqtt') {
      return;
    }

    const cfg = state.mqttConfig;
    const client = new SmartOfficeMqttClient({
      brokerHost: cfg.brokerHost,
      wsPort: cfg.wsPort,
      useTls: cfg.useTls,
      path: '/mqtt',
      clientId: cfg.clientId,
      keepAliveSec: 25,
      topics: [cfg.telemetryTopic, cfg.alertTopic],
      onStatusChange: (status, error) => {
        setMqttStatus(status);
        setMqttError(error);
        if (status === 'connected') {
          appendLog(
            'SYS',
            'MQTT',
            `Đã kết nối ${cfg.useTls ? 'wss' : 'ws'}://${cfg.brokerHost}:${cfg.wsPort}/mqtt`
          );
        } else if (status === 'error' && error) {
          appendLog('SYS', 'MQTT', error);
          const nowMs = Date.now();
          if (nowMs - lastMqttAlertAtRef.current > 20000) {
            lastMqttAlertAtRef.current = nowMs;
            setState((prev) => ({
              ...prev,
              alerts: [
                createAlertEntry('mqtt_offline', 'warning', 'Mất kết nối MQTT Broker', error),
                ...prev.alerts.slice(0, 99),
              ],
            }));
          }
        }
      },
      onMessage: (topic, rawText) => {
        if (topic === cfg.telemetryTopic) {
          const parsed = safeParseJson<Esp32StatusPayload>(rawText);
          if (!parsed) {
            appendLog('SYS', 'MQTT', `Bỏ qua gói Telemetry JSON lỗi: ${rawText.slice(0, 80)}`);
            return;
          }
          applyNodePayload(nodesRef.current[0]?.id ?? 'esp-room-1', parsed, undefined, 'mqtt');
        } else if (topic === cfg.alertTopic) {
          const parsedAlert = safeParseJson<Esp32AlertPayload>(rawText);
          if (!parsedAlert) {
            appendLog('SYS', 'MQTT', `Bỏ qua gói Alert JSON lỗi: ${rawText.slice(0, 80)}`);
            return;
          }
          applyMqttAlertPayload(parsedAlert);
        }
      },
    });

    mqttClientRef.current = client;
    client.connect();

    return () => {
      client.disconnect();
      if (mqttClientRef.current === client) {
        mqttClientRef.current = null;
      }
    };
  }, [
    isHydrated,
    state.isAuthenticated,
    state.connectionMode,
    state.mqttConfig,
    mqttNonce,
    appendLog,
    applyNodePayload,
    applyMqttAlertPayload,
  ]);

  // Detect stale ESP32 telemetry in real modes
  useEffect(() => {
    if (state.connectionMode === 'simulation') return;
    const z = state.zones[0];
    if (!z?.lastTelemetryAt) return;
    const ageMs = nowTickMs - z.lastTelemetryAt;
    const primaryNode = state.esp32Nodes[0];

    if (ageMs > TELEMETRY_STALE_MS && primaryNode?.status === 'online') {
      const nowMs = Date.now();
      setState((prev) => {
        const shouldLogAlert = nowMs - lastOfflineAlertAtRef.current > 20000;
        if (shouldLogAlert) lastOfflineAlertAtRef.current = nowMs;
        return {
          ...prev,
          esp32Nodes: prev.esp32Nodes.map((n, idx) =>
            idx === 0
              ? {
                  ...n,
                  status: 'offline',
                  lastError: `Quá ${Math.round(ageMs / 1000)}s chưa nhận Telemetry mới`,
                }
              : n
          ),
          alerts: shouldLogAlert
            ? [
                createAlertEntry(
                  'esp32_offline',
                  'warning',
                  'Mất tín hiệu dữ liệu ESP32',
                  `Đã quá ${Math.round(ageMs / 1000)}s không nhận Telemetry mới từ mạch ESP32.`
                ),
                ...prev.alerts.slice(0, 99),
              ]
            : prev.alerts,
        };
      });
    }
  }, [nowTickMs, state.connectionMode, state.zones, state.esp32Nodes]);

  // Simulation & HTTP polling loops
  useEffect(() => {
    if (!isHydrated || !state.isAuthenticated) return;

    if (state.connectionMode === 'simulation') {
      const interval = setInterval(() => {
        setState((prev) => {
          const jitter = (val: number, step: number, min: number, max: number) =>
            Number(Math.min(max, Math.max(min, val + (Math.random() - 0.5) * step)).toFixed(1));

          const prevZone = prev.zones[0];
          const baseTemp = prevZone?.temperature && prevZone.temperature > 0 ? prevZone.temperature : 26.2;
          const baseHum = prevZone?.humidity && prevZone.humidity > 0 ? prevZone.humidity : 62;
          const baseDist = prevZone?.distanceCm && prevZone.distanceCm > 0 ? prevZone.distanceCm : 52;
          const basePot =
            prevZone?.potentiometerPercent && prevZone.potentiometerPercent > 0
              ? prevZone.potentiometerPercent
              : 55;

          const nextTemp = jitter(baseTemp, 0.4, 22.0, 32.0);
          const nextHum = Math.round(jitter(baseHum, 2, 48, 76));
          const nextDist = Math.round(jitter(baseDist, 8, 30, 145));
          const nextPot = Math.round(jitter(basePot, 4, 20, 85));
          const nextPotTemp = Math.round(20 + (nextPot * 15) / 100);
          const motion = nextDist < 100;
          const nowMs = Date.now();
          const nowStr = formatCurrentTime(true);

          const simAuto = applySimulationAutomationOnSnapshot(
            prev,
            nextTemp,
            nextPotTemp,
            nextDist,
            motion,
            prevZone?.securityArmed ?? false,
            prevZone?.autoMode ?? true
          );

          const relayDev = simAuto.devices.find((d) => d.type === 'relay');
          const ledDev = simAuto.devices.find((d) => d.type === 'led');
          const servoDev = simAuto.devices.find((d) => d.type === 'servo');
          const lightOn = relayDev?.isOn ?? false;
          const fanOn = ledDev?.isOn ?? false;
          const doorOpen = servoDev?.isOn ?? false;
          const luxConv = lightOn ? 800 : 0;

          const updatedNodes = prev.esp32Nodes.map((node) => ({
            ...node,
            status: 'online' as const,
            lastSync: `${nowStr} (Mô phỏng)`,
            latestReading: {
              ...node.latestReading,
              temperature: nextTemp,
              humidity: nextHum,
              distanceCm: nextDist,
              motionDetected: motion,
              potentiometerPercent: nextPot,
              potThresholdTemp: nextPotTemp,
              luxValue: luxConv,
              lightPercent: lightOn ? 100 : 0,
              lightOn,
              fanOn,
              doorOpen,
            },
          }));

        const updatedZones = prev.zones.map((z) => ({
            ...z,
            temperature: nextTemp,
            humidity: nextHum,
            distanceCm: nextDist,
            motionDetected: motion,
            potentiometerPercent: nextPot,
            potThresholdTemp: nextPotTemp,
            luxValue: luxConv,
            lightPercent: lightOn ? 100 : 0,
            lightOn,
            fanOn,
            doorOpen,
            lastTelemetryAt: nowMs,
            lcdLine1: `T:${Math.round(nextTemp)}C H:${nextHum}% ${z.autoMode ? 'AUTO' : 'MAN '}`.slice(0, 16),
            lcdLine2: `C:${doorOpen ? 'MO ' : 'DG '} D:${lightOn ? 'ON ' : 'OF '} Q:${fanOn ? 'ON' : 'OF'}`,
          }));

          const pt: SensorHistoryPoint = {
            id: `sh-${nowMs}`,
            timestampMs: nowMs,
            timeLabel: nowStr,
            temp: nextTemp,
            hum: nextHum,
            potPercent: nextPot,
            potThresholdTemp: nextPotTemp,
            lux: luxConv,
            motion,
          };

          return {
            ...prev,
            esp32Nodes: updatedNodes,
            devices: simAuto.devices,
            automationRules: simAuto.rules,
            zones: recalculateZonePower(updatedZones, simAuto.devices),
            sensorHistory: [...prev.sensorHistory.slice(-299), pt],
          };
        });
      }, Math.max(3, state.pollingIntervalSec) * 1000);

      return () => clearInterval(interval);
    }

    if (state.connectionMode === 'http') {
      const pollOnce = async () => {
        const list = nodesRef.current;
        await Promise.all(
          list.map(async (node) => {
            const result = await fetchEsp32Status(node);
            if (result.ok) {
              applyNodePayload(node.id, result.data, result.latencyMs, 'http');
            } else {
              setState((prev) => ({
                ...prev,
                esp32Nodes: prev.esp32Nodes.map((n) =>
                  n.id === node.id ? { ...n, status: 'offline', lastError: result.error } : n
                ),
              }));
            }
          })
        );
      };

      pollOnce();
      const interval = setInterval(pollOnce, Math.max(2, state.pollingIntervalSec) * 1000);
      return () => clearInterval(interval);
    }
  }, [
    isHydrated,
    state.isAuthenticated,
    state.connectionMode,
    state.pollingIntervalSec,
    applyNodePayload,
  ]);

  // Direct WebSocket mode (LAN)
  useEffect(() => {
    const activeSockets = wsMapRef.current;
    Object.values(activeSockets).forEach((ws) => {
      try {
        ws.close();
      } catch {}
    });
    wsMapRef.current = {};

    if (!isHydrated || !state.isAuthenticated || state.connectionMode !== 'websocket') {
      return;
    }

    nodesRef.current.forEach((node) => {
      const wsUrl = buildEsp32WsUrl(node);
      try {
        const ws = new WebSocket(wsUrl);
        wsMapRef.current[node.id] = ws;

        setState((prev) => ({
          ...prev,
          esp32Nodes: prev.esp32Nodes.map((n) =>
            n.id === node.id ? { ...n, status: 'connecting', lastError: undefined } : n
          ),
        }));

        ws.onopen = () => {
          appendLog('SYS', node.name, `Đã mở kết nối WebSocket (${wsUrl})`);
          setState((prev) => ({
            ...prev,
            esp32Nodes: prev.esp32Nodes.map((n) =>
              n.id === node.id ? { ...n, status: 'online', lastSync: formatCurrentTime(true) } : n
            ),
          }));
        };

        ws.onmessage = (event) => {
          const payload = safeParseJson<Esp32StatusPayload>(String(event.data));
          if (payload) {
            applyNodePayload(node.id, payload, undefined, 'websocket');
          } else {
            appendLog('RX', node.name, String(event.data));
          }
        };

        ws.onerror = () => {
          setState((prev) => ({
            ...prev,
            esp32Nodes: prev.esp32Nodes.map((n) =>
              n.id === node.id
                ? { ...n, status: 'error', lastError: `Không thể kết nối ${wsUrl}` }
                : n
            ),
          }));
        };

        ws.onclose = () => {
          setState((prev) => ({
            ...prev,
            esp32Nodes: prev.esp32Nodes.map((n) =>
              n.id === node.id && n.status === 'online' ? { ...n, status: 'offline' } : n
            ),
          }));
        };
      } catch {
        // Ignore invalid WS URL error
      }
    });

    return () => {
      Object.values(wsMapRef.current).forEach((ws) => {
        try {
          ws.close();
        } catch {}
      });
      wsMapRef.current = {};
    };
  }, [isHydrated, state.isAuthenticated, state.connectionMode, appendLog, applyNodePayload]);

  const login = useCallback(
    (role: UserRole, customEmail?: string) => {
      triggerHaptic('success');
      const baseUser = DEMO_USERS[role];
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        user: customEmail?.trim()
          ? { ...baseUser, email: customEmail.trim().toLowerCase() }
          : baseUser,
      }));
    },
    [triggerHaptic]
  );

  const logout = useCallback(() => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      isAuthenticated: false,
    }));
  }, [triggerHaptic]);

  const switchRole = useCallback(
    (role: UserRole) => {
      triggerHaptic('medium');
      setState((prev) => ({
        ...prev,
        user: DEMO_USERS[role],
      }));
    },
    [triggerHaptic]
  );

  const setActiveZoneId = useCallback(
    (zoneId: string) => {
      triggerHaptic('light');
      setState((prev) => ({ ...prev, activeZoneId: zoneId }));
    },
    [triggerHaptic]
  );

  const setAutoMode = useCallback(
    (enabled: boolean) => {
      triggerHaptic('medium');
      publishControlPayload({ auto: enabled }, `Chuyển chế độ -> ${enabled ? 'AUTO' : 'MANUAL'}`);
      setState((prev) => ({
        ...prev,
        activeSceneId: enabled ? 'focus' : null,
        zones: prev.zones.map((z) => ({
          ...z,
          autoMode: enabled,
          lcdLine1: `T:${Math.round(z.temperature)}C H:${Math.round(z.humidity)}% ${enabled ? 'AUTO' : 'MAN '}`.slice(
            0,
            16
          ),
        })),
      }));
    },
    [triggerHaptic, publishControlPayload]
  );

  const toggleCheckIn = useCallback(() => {
    triggerHaptic('success');
    const nowTime = formatCurrentTime();
    setState((prev) => {
      const nextCheckedIn = !prev.attendance.checkedIn;
      const rfidEntry: RfidAccessEvent = {
        id: `rfid-${Date.now()}`,
        uid: prev.user.rfidUid,
        userName: prev.user.name,
        granted: true,
        method: 'App / Web',
        time: formatCurrentTime(true),
        timestampMs: Date.now(),
        note: nextCheckedIn ? 'Check-in & Mở Servo SG90' : 'Check-out kết thúc ca',
      };
      return {
        ...prev,
        attendance: {
          ...prev.attendance,
          checkedIn: nextCheckedIn,
          checkInTime: nextCheckedIn ? nowTime : prev.attendance.checkInTime,
          checkOutTime: nextCheckedIn ? null : nowTime,
          weeklyHours: nextCheckedIn
            ? prev.attendance.weeklyHours
            : Number((prev.attendance.weeklyHours + 0.5).toFixed(1)),
        },
        rfidLogs: [rfidEntry, ...prev.rfidLogs.slice(0, 49)],
        notifications: [
          {
            id: `noti-${Date.now()}`,
            title: nextCheckedIn ? 'Chấm công vào thành công' : 'Đã xác nhận Check-out',
            body: nextCheckedIn
              ? `Ghi nhận lúc ${nowTime} qua ${prev.attendance.gateName}.`
              : `Kết thúc ca làm việc lúc ${nowTime}.`,
            time: 'Vừa xong',
            category: 'security',
            read: false,
          },
          ...prev.notifications,
        ],
      };
    });
  }, [triggerHaptic]);

  const toggleWorkMode = useCallback(() => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        workMode: prev.attendance.workMode === 'Văn phòng' ? 'Làm việc từ xa' : 'Văn phòng',
      },
    }));
  }, [triggerHaptic]);

  const toggleSecurityArmed = useCallback(() => {
    triggerHaptic('medium');
    const nextArmed = !(state.zones[0]?.securityArmed ?? false);
    const nextMsg = nextArmed ? 'AN NINH: BAT' : 'P.301 SAN SANG';
    publishControlPayload(
      { security: nextArmed, lcd: nextMsg },
      nextArmed ? 'Bật chế độ Bảo vệ an ninh' : 'Tắt chế độ Bảo vệ an ninh'
    );
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => {
        if (d.type === 'lcd') return { ...d, lcdText: nextMsg };
        if (!nextArmed && d.type === 'buzzer') {
          return { ...d, isOn: false };
        }
        return d;
      }),
      zones: prev.zones.map((z) => ({
        ...z,
        securityArmed: nextArmed,
        alarmActive: nextArmed ? z.alarmActive : false,
        lcdLine2: nextMsg,
      })),
    }));
  }, [triggerHaptic, state.zones, publishControlPayload]);

  const sendLcdMessage = useCallback(
    (text: string) => {
      triggerHaptic('success');
      const clean = text.trim().slice(0, 16) || 'P.301 SAN SANG';
      publishControlPayload({ lcd: clean, deviceType: 'lcd', pin: 21, state: true, text: clean }, `Gửi LCD: ${clean}`);
      setState((prev) => ({
        ...prev,
        devices: prev.devices.map((d) =>
          d.type === 'lcd' ? { ...d, isOn: true, lcdText: clean } : d
        ),
        zones: prev.zones.map((z) => ({ ...z, lcdLine2: clean })),
      }));
    },
    [triggerHaptic, publishControlPayload]
  );

  const activateScene = useCallback(
    (sceneId: string) => {
      triggerHaptic('success');
      let nextLcd2 = 'P.301 SAN SANG';
      let nextArmed = false;
      let nextAuto = false;

      if (sceneId === 'focus') {
        nextAuto = true;
        nextLcd2 = 'CHE DO AUTO';
        publishControlPayload({ auto: true, security: false, lcd: nextLcd2 }, 'Ngữ cảnh Tự động (Auto)');
      } else if (sceneId === 'meeting') {
        nextAuto = false;
        nextLcd2 = 'DANG HOP P.301';
        publishControlPayload(
          { auto: false, light: true, door: false, security: false, lcd: nextLcd2 },
          'Ngữ cảnh Họp nhóm (Manual)'
        );
      } else if (sceneId === 'lunch') {
        nextAuto = false;
        nextLcd2 = 'NGHI TRUA P.301';
        publishControlPayload(
          { auto: false, light: false, fan: false, security: false, lcd: nextLcd2 },
          'Ngữ cảnh Nghỉ trưa (Manual)'
        );
      } else if (sceneId === 'away') {
        nextAuto = false;
        nextArmed = true;
        nextLcd2 = 'CHE DO BAO VE';
        publishControlPayload(
          { auto: false, light: false, fan: false, door: false, security: true, lcd: nextLcd2 },
          'Ngữ cảnh Ra về & Bảo vệ'
        );
      }

      setState((prev) => {
        const nextDevices = prev.devices.map((dev) => {
          if (sceneId === 'meeting') {
            if (dev.type === 'relay') return { ...dev, isOn: true };
            if (dev.type === 'servo') return { ...dev, isOn: false, level: 0 };
            if (dev.type === 'rgb') return { ...dev, isOn: true, rgbColor: '#8B5CF6' };
            if (dev.type === 'lcd') return { ...dev, isOn: true, lcdText: nextLcd2 };
          } else if (sceneId === 'lunch') {
            if (dev.type === 'relay') return { ...dev, isOn: false };
            if (dev.type === 'led') return { ...dev, isOn: false, level: 0 };
            if (dev.type === 'rgb') return { ...dev, isOn: true, rgbColor: '#10B981' };
            if (dev.type === 'lcd') return { ...dev, isOn: true, lcdText: nextLcd2 };
          } else if (sceneId === 'away') {
            if (dev.type === 'relay') return { ...dev, isOn: false };
            if (dev.type === 'led') return { ...dev, isOn: false, level: 0 };
            if (dev.type === 'servo') return { ...dev, isOn: false, level: 0 };
            if (dev.type === 'rgb') return { ...dev, isOn: true, rgbColor: '#EF4444' };
            if (dev.type === 'lcd') return { ...dev, isOn: true, lcdText: nextLcd2 };
          } else if (sceneId === 'focus') {
            if (dev.type === 'rgb') return { ...dev, isOn: true, rgbColor: '#3B82F6' };
            if (dev.type === 'lcd') return { ...dev, isOn: true, lcdText: nextLcd2 };
          }
          return dev;
        });

        const updatedZones = prev.zones.map((z) => ({
          ...z,
          autoMode: nextAuto,
          securityArmed: nextArmed,
          alarmActive: false,
          lcdLine2: nextLcd2,
          lightOn: nextDevices.find((d) => d.type === 'relay')?.isOn ?? z.lightOn,
          fanOn: nextDevices.find((d) => d.type === 'led')?.isOn ?? z.fanOn,
          doorOpen: nextDevices.find((d) => d.type === 'servo')?.isOn ?? z.doorOpen,
        }));

        return {
          ...prev,
          activeSceneId: sceneId,
          devices: nextDevices,
          zones: recalculateZonePower(updatedZones, nextDevices),
        };
      });
    },
    [triggerHaptic, publishControlPayload]
  );

  const toggleDevice = useCallback(
    (deviceId: string): { ok: boolean; reason?: string } => {
      const target = state.devices.find((d) => d.id === deviceId);
      if (!target) return { ok: false, reason: 'Không tìm thấy thiết bị.' };
      const zone = state.zones[0];

      // Không gửi lệnh điều khiển đèn Relay hoặc LED mô phỏng quạt gây xung đột khi đang ở Auto Mode
      if (zone?.autoMode && (target.type === 'relay' || target.type === 'led')) {
        triggerHaptic('medium');
        return {
          ok: false,
          reason:
            'Đang bật chế độ Tự động (Auto Mode). Hãy chuyển sang Manual Mode trước khi bật/tắt Đèn hoặc LED mô phỏng quạt.',
        };
      }

      const nextBool = !target.isOn;

      triggerHaptic('light');

      if (target.type === 'relay') {
        publishControlPayload({ auto: false, light: nextBool }, `${nextBool ? 'Bật' : 'Tắt'} Đèn chiếu sáng (Relay)`);
      } else if (target.type === 'led') {
        publishControlPayload({ auto: false, fan: nextBool }, `${nextBool ? 'Bật' : 'Tắt'} LED mô phỏng quạt`);
      } else if (target.type === 'servo') {
        publishControlPayload({ door: nextBool }, `${nextBool ? 'Mở' : 'Đóng'} Cửa Servo SG90`);
      } else {
        publishControlPayload(
          {
            deviceId: target.id,
            deviceType: target.type,
            pin: target.gpioPin,
            state: nextBool,
            value: target.level,
            color: target.rgbColor,
            text: target.lcdText,
          },
          `${nextBool ? 'Bật' : 'Tắt'} ${target.name}`
        );
      }

      setState((prev) => {
        const updatedDevices = prev.devices.map((dev) => {
          if (dev.id !== deviceId) return dev;
          if (dev.type === 'servo') {
            return {
              ...dev,
              isOn: nextBool,
              level: nextBool ? 90 : 0,
              lastActivity: `${nextBool ? 'Mở (90°)' : 'Đóng (0°)'} từ app lúc ${formatCurrentTime()}`,
            };
          }
          if (dev.type === 'buzzer') {
            return {
              ...dev,
              isOn: nextBool,
              lastActivity: nextBool ? `Đang phát còi lúc ${formatCurrentTime()}` : 'Đã tắt còi',
            };
          }
          return { ...dev, isOn: nextBool };
        });

        const updatedZones = prev.zones.map((z) => ({
          ...z,
          lightOn: target.type === 'relay' ? nextBool : z.lightOn,
          luxValue: target.type === 'relay' ? (nextBool ? 800 : 0) : z.luxValue,
          fanOn: target.type === 'led' ? nextBool : z.fanOn,
          doorOpen: target.type === 'servo' ? nextBool : z.doorOpen,
        }));

        return {
          ...prev,
          activeSceneId: null,
          devices: updatedDevices,
          zones: recalculateZonePower(updatedZones, updatedDevices),
        };
      });

      return { ok: true };
    },
    [triggerHaptic, state.devices, state.zones, publishControlPayload]
  );

  const updateDevice = useCallback(
    (deviceId: string, patch: Partial<SmartDevice>): { ok: boolean; reason?: string } => {
      const target = state.devices.find((d) => d.id === deviceId);
      if (!target) return { ok: false, reason: 'Không tìm thấy thiết bị.' };
      const zone = state.zones[0];

      if (zone?.autoMode && (target.type === 'relay' || target.type === 'led')) {
        return {
          ok: false,
          reason: 'Đang ở Auto Mode — chuyển sang Manual để chỉnh tay thiết bị này.',
        };
      }

      const merged = { ...target, ...patch };

      triggerHaptic('light');

      if (target.type === 'relay') {
        publishControlPayload({ auto: false, light: merged.isOn }, `Cập nhật Đèn Relay -> ${merged.isOn ? 'Bật' : 'Tắt'}`);
      } else if (target.type === 'led') {
        publishControlPayload(
          { auto: false, fan: merged.isOn, deviceType: 'led', pin: 27, state: merged.isOn, value: merged.level },
          `Cập nhật LED mô phỏng quạt -> ${merged.isOn ? `${merged.level ?? 100}%` : 'Tắt'}`
        );
      } else if (target.type === 'servo') {
        publishControlPayload(
          { door: merged.isOn, deviceType: 'servo', pin: 14, state: merged.isOn, value: merged.level },
          `Đặt góc Servo SG90 -> ${merged.level ?? 0}°`
        );
      } else {
        publishControlPayload(
          {
            deviceId: merged.id,
            deviceType: merged.type,
            pin: merged.gpioPin,
            state: merged.isOn,
            value: merged.level,
            color: merged.rgbColor,
            text: merged.lcdText,
          },
          `Điều chỉnh ${merged.name}`
        );
      }

      setState((prev) => {
        const updatedDevices = prev.devices.map((dev) =>
          dev.id === deviceId ? merged : dev
        );

        const updatedZones = prev.zones.map((z) => ({
          ...z,
          lcdLine2: patch.lcdText ? patch.lcdText.slice(0, 16) : z.lcdLine2,
          lightOn: target.type === 'relay' ? merged.isOn : z.lightOn,
          fanOn: target.type === 'led' ? merged.isOn : z.fanOn,
          doorOpen: target.type === 'servo' ? merged.isOn : z.doorOpen,
        }));
        return {
          ...prev,
          activeSceneId: null,
          devices: updatedDevices,
          zones: recalculateZonePower(updatedZones, updatedDevices),
        };
      });

      return { ok: true };
    },
    [triggerHaptic, state.devices, state.zones, publishControlPayload]
  );

  const addDevice = useCallback(
    (input: NewDeviceInput) => {
      triggerHaptic('success');
      setState((prev) => {
        const zone = prev.zones.find((z) => z.id === input.zoneId) ?? prev.zones[0];
        const node = prev.esp32Nodes[0];
        const pin = input.gpioPin ?? 27;
        const baseWatts: Record<DeviceType, number> = {
          led: 35,
          rgb: 5,
          relay: 60,
          servo: 8,
          buzzer: 4,
          lcd: 4,
        };
        const newDevice: SmartDevice = {
          id: `dev-${Date.now()}`,
          name: input.name.trim(),
          type: input.type,
          zoneId: zone.id,
          zoneName: zone.floor,
          isOn: false,
          powerWatts: baseWatts[input.type],
          level: input.type === 'led' ? 100 : input.type === 'servo' ? 0 : undefined,
          rgbColor: input.type === 'rgb' ? '#3B82F6' : undefined,
          lcdText: input.type === 'lcd' ? 'P.301 SAN SANG' : undefined,
          esp32NodeId: node?.id,
          gpioPin: pin,
          hardwareTag: node ? `${node.name} • GPIO ${pin}` : `GPIO ${pin}`,
        };
        const updatedDevices = [newDevice, ...prev.devices];
        return {
          ...prev,
          devices: updatedDevices,
          zones: recalculateZonePower(prev.zones, updatedDevices),
        };
      });
    },
    [triggerHaptic]
  );

  const turnOffZoneDevices = useCallback(
    (zoneId: string) => {
      triggerHaptic('medium');
      publishControlPayload(
        { auto: false, light: false, fan: false, door: false },
        'Tắt toàn bộ Đèn Relay, LED quạt & Đóng cửa Manual'
      );
      setState((prev) => {
        const nextDevices = prev.devices.map((dev) => {
          if (zoneId !== 'all' && dev.zoneId !== zoneId) return dev;
          if (dev.type === 'lcd') return dev;
          if (dev.type === 'servo') return { ...dev, isOn: false, level: 0 };
          return { ...dev, isOn: false };
        });
        return {
          ...prev,
          activeSceneId: null,
          devices: nextDevices,
          zones: recalculateZonePower(
            prev.zones.map((z) => ({
              ...z,
              autoMode: false,
              lightOn: false,
              luxValue: 0,
              fanOn: false,
              doorOpen: false,
            })),
            nextDevices
          ),
        };
      });
    },
    [triggerHaptic, publishControlPayload]
  );

  const setConnectionMode = useCallback(
    (mode: IoTConnectionMode) => {
      triggerHaptic('medium');
      appendLog(
        'SYS',
        'GATEWAY',
        mode === 'mqtt'
          ? 'Chuyển sang MQTT Broker (broker.hivemq.com).'
          : mode === 'http'
            ? 'Chuyển sang Wi-Fi LAN HTTP (GET /api/status).'
            : mode === 'websocket'
              ? 'Chuyển sang WebSocket LAN (ws://IP:81).'
              : 'Chuyển sang chế độ Mô phỏng ESP32.'
      );
      setState((prev) => ({
        ...prev,
        connectionMode: mode,
        esp32Nodes: prev.esp32Nodes.map((n) => ({
          ...n,
          status: mode === 'simulation' ? 'online' : 'offline',
        })),
      }));
    },
    [triggerHaptic, appendLog]
  );

  const setPollingIntervalSec = useCallback((sec: number) => {
    setState((prev) => ({ ...prev, pollingIntervalSec: sec }));
  }, []);

  const updateMqttConfig = useCallback(
    (patch: Partial<MqttConfig>) => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        mqttConfig: { ...prev.mqttConfig, ...patch },
      }));
      setMqttNonce((n) => n + 1);
    },
    [triggerHaptic]
  );

  const reconnectMqtt = useCallback(() => {
    triggerHaptic('medium');
    setMqttNonce((n) => n + 1);
  }, [triggerHaptic]);

  const testEsp32Node = useCallback(
    async (nodeId: string): Promise<{ ok: boolean; message: string }> => {
      const node = state.esp32Nodes.find((n) => n.id === nodeId);
      if (!node) return { ok: false, message: 'Không tìm thấy mạch ESP32' };
      triggerHaptic('light');
      appendLog('TX', node.name, `GET http://${node.ipAddress}:${node.httpPort}${node.endpointPath}`);

      const res = await fetchEsp32Status(node);
      if (res.ok) {
        applyNodePayload(node.id, res.data, res.latencyMs, 'http');
        triggerHaptic('success');
        return {
          ok: true,
          message: `Kết nối ${node.name} thành công (${res.latencyMs}ms)`,
        };
      }

      appendLog('SYS', node.name, `Không phản hồi: ${res.error}`);
      setState((prev) => ({
        ...prev,
        esp32Nodes: prev.esp32Nodes.map((n) =>
          n.id === nodeId ? { ...n, status: 'offline', lastError: res.error } : n
        ),
      }));
      return { ok: false, message: res.error };
    },
    [state.esp32Nodes, triggerHaptic, appendLog, applyNodePayload]
  );

  const syncAllEsp32Nodes = useCallback(async () => {
    triggerHaptic('medium');
    if (state.connectionMode === 'mqtt') {
      reconnectMqtt();
      return;
    }
    await Promise.all(state.esp32Nodes.map((n) => testEsp32Node(n.id)));
  }, [state.connectionMode, state.esp32Nodes, reconnectMqtt, testEsp32Node, triggerHaptic]);

  const updateEsp32Node = useCallback(
    (nodeId: string, patch: Partial<Esp32Node>) => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        esp32Nodes: prev.esp32Nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      }));
    },
    [triggerHaptic]
  );

  const addEsp32Node = useCallback(
    (input: NewEsp32Input) => {
      triggerHaptic('success');
      setState((prev) => {
        const zone = prev.zones.find((z) => z.id === input.zoneId) ?? prev.zones[0];
        const newNode: Esp32Node = {
          id: `esp-node-${Date.now()}`,
          name: input.name.trim().toUpperCase(),
          boardModel: input.boardModel || 'ESP32 DevKit V1',
          zoneId: zone.id,
          zoneName: `${zone.floor} • ${zone.name}`,
          ipAddress: input.ipAddress.trim(),
          httpPort: input.httpPort || 80,
          wsPort: input.wsPort || 81,
          endpointPath: '/api/status',
          status: prev.connectionMode === 'simulation' ? 'online' : 'offline',
          rssiDbm: -55,
          firmwareVersion: 'v4.0.0-mqtt-smartoffice',
          sensors: input.sensors.length > 0 ? input.sensors : ['DHT11 (GPIO 15)', 'HC-SR04 (16/17)'],
          lastSync: 'Vừa thêm',
          latestReading: {
            temperature: zone.temperature,
            humidity: zone.humidity,
            distanceCm: zone.distanceCm,
            motionDetected: zone.motionDetected,
            potentiometerPercent: zone.potentiometerPercent,
            potThresholdTemp: zone.potThresholdTemp,
            luxValue: zone.luxValue,
            lightPercent: zone.lightPercent,
            autoMode: zone.autoMode,
            lightOn: zone.lightOn,
            fanOn: zone.fanOn,
            doorOpen: zone.doorOpen,
            sensorFault: zone.sensorFault,
            lastRfidUid: zone.lastRfidUid,
            lastRfidValid: zone.lastRfidValid,
            alarmActive: false,
            powerWatts: 9,
          },
        };
        return {
          ...prev,
          esp32Nodes: [newNode, ...prev.esp32Nodes],
        };
      });
    },
    [triggerHaptic]
  );

  const toggleAutomationRule = useCallback(
    (ruleId: string) => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        automationRules: prev.automationRules.map((r) =>
          r.id === ruleId ? { ...r, enabled: !r.enabled } : r
        ),
      }));
    },
    [triggerHaptic]
  );

  const simulateSensorSpike = useCallback(
    (kind: DemoSpikeKind) => {
      triggerHaptic('medium');
      const targetNodeId = state.esp32Nodes[0]?.id ?? 'esp-room-1';

      if (kind === 'intruder') {
        setState((prev) => ({
          ...prev,
          zones: prev.zones.map((z) => ({ ...z, securityArmed: true })),
        }));
      } else if (kind === 'normal') {
        setState((prev) => ({
          ...prev,
          zones: prev.zones.map((z) => ({ ...z, securityArmed: false })),
        }));
      }

      const payload: Esp32StatusPayload =
        kind === 'heat'
          ? { temp: 31.2, hum: 68, dist: 45, motion: true, pot: 55, potTemp: 28, auto: true, light: true, fan: true, door: false }
          : kind === 'empty'
            ? { temp: 25.0, hum: 60, dist: 185, motion: false, pot: 55, potTemp: 28, auto: true, light: false, fan: false, door: false }
            : kind === 'intruder'
              ? { temp: 26.0, hum: 60, dist: 35, motion: true, pot: 55, potTemp: 28, alarm: true, security: true }
              : kind === 'rfid_ok'
                ? {
                    temp: 26.0,
                    hum: 60,
                    dist: 40,
                    motion: true,
                    pot: 55,
                    potTemp: 28,
                    uid: DEMO_USERS.admin.rfidUid,
                    rfidValid: true,
                    door: true,
                    servoAngle: 90,
                    lcdLine2: 'MO CUA: HOP LE',
                  }
                : kind === 'rfid_bad'
                  ? {
                      temp: 26.0,
                      hum: 60,
                      dist: 32,
                      motion: true,
                      pot: 55,
                      potTemp: 28,
                      uid: 'FF:19:00:8A',
                      rfidValid: false,
                      door: false,
                      alarm: true,
                      lcdLine2: 'THE KHONG HOP LE',
                    }
                  : {
                      temp: 26.0,
                      hum: 62,
                      dist: 48,
                      motion: true,
                      pot: 55,
                      potTemp: 28,
                      auto: true,
                      light: true,
                      fan: false,
                      door: false,
                      alarm: false,
                      lcdLine2: 'C:DG D:ON Q:OF',
                    };

      applyNodePayload(targetNodeId, payload, 10, 'simulation');
    },
    [triggerHaptic, applyNodePayload, state.esp32Nodes]
  );

  const clearTelemetryLogs = useCallback(() => {
    setTelemetryLogs([]);
  }, []);

  const resolveAlert = useCallback(
    (alertId: string) => {
      triggerHaptic('light');
      const nowLabel = formatDateTime();
      setState((prev) => ({
        ...prev,
        alerts: prev.alerts.map((a) =>
          a.id === alertId ? { ...a, resolved: true, resolvedAt: nowLabel } : a
        ),
      }));
    },
    [triggerHaptic]
  );

  const resolveAllAlerts = useCallback(() => {
    triggerHaptic('medium');
    const nowLabel = formatDateTime();
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.resolved ? a : { ...a, resolved: true, resolvedAt: nowLabel })),
    }));
  }, [triggerHaptic]);

  const clearResolvedAlerts = useCallback(() => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.filter((a) => !a.resolved),
    }));
  }, [triggerHaptic]);

  const clearHistory = useCallback(() => {
    triggerHaptic('medium');
    setState((prev) => ({
      ...prev,
      sensorHistory: [],
      activityHistory: [],
    }));
  }, [triggerHaptic]);

  const bookRoom = useCallback(
    (input: NewBookingInput) => {
      triggerHaptic('success');
      setState((prev) => {
        const room = prev.rooms.find((r) => r.id === input.roomId) ?? prev.rooms[0];
        if (!room) return prev;
        const newBooking: RoomBooking = {
          id: `bk-${Date.now()}`,
          roomId: room.id,
          roomName: room.name,
          title: input.title.trim() || 'Cuộc họp nhóm',
          dateLabel: input.dateLabel,
          timeSlot: input.timeSlot,
          attendees: input.attendees,
          preCool: input.preCool,
          checkedIn: false,
          organizer: prev.user.name,
        };
        const updatedRooms = prev.rooms.map((r) =>
          r.id === room.id && input.dateLabel === 'Hôm nay'
            ? {
                ...r,
                status: 'upcoming' as const,
                currentMeeting: `${newBooking.title} (${newBooking.timeSlot})`,
              }
            : r
        );
        return {
          ...prev,
          rooms: updatedRooms,
          bookings: [newBooking, ...prev.bookings],
          notifications: [
            {
              id: `noti-${Date.now()}`,
              title: `Đã đặt ${room.name}`,
              body: `${newBooking.title} • ${newBooking.dateLabel} (${newBooking.timeSlot}).`,
              time: 'Vừa xong',
              category: 'meeting',
              read: false,
            },
            ...prev.notifications,
          ],
        };
      });
    },
    [triggerHaptic]
  );

  const cancelBooking = useCallback(
    (bookingId: string) => {
      triggerHaptic('medium');
      setState((prev) => {
        const target = prev.bookings.find((b) => b.id === bookingId);
        const remaining = prev.bookings.filter((b) => b.id !== bookingId);
        const updatedRooms = prev.rooms.map((r) =>
          target && r.id === target.roomId && r.status !== 'occupied'
            ? { ...r, status: 'available' as const, currentMeeting: undefined }
            : r
        );
        return {
          ...prev,
          rooms: updatedRooms,
          bookings: remaining,
        };
      });
    },
    [triggerHaptic]
  );

  const checkInBooking = useCallback(
    (bookingId: string) => {
      triggerHaptic('success');
      setState((prev) => {
        const target = prev.bookings.find((b) => b.id === bookingId);
        return {
          ...prev,
          bookings: prev.bookings.map((b) =>
            b.id === bookingId ? { ...b, checkedIn: true } : b
          ),
          rooms: prev.rooms.map((r) =>
            target && r.id === target.roomId
              ? { ...r, status: 'occupied' as const, currentMeeting: `${target.title} (Đang diễn ra)` }
              : r
          ),
        };
      });
    },
    [triggerHaptic]
  );

  const toggleDeskReservation = useCallback(
    (deskId: string) => {
      triggerHaptic('medium');
      setState((prev) => {
        const clicked = prev.desks.find((d) => d.id === deskId);
        if (!clicked || clicked.status === 'occupied') return prev;

        let nextDeskCode = prev.user.deskCode;
        const updatedDesks = prev.desks.map((desk) => {
          if (clicked.status === 'mine') {
            if (desk.id === deskId) {
              nextDeskCode = 'Chưa chọn';
              return { ...desk, status: 'available' as const, occupantName: undefined };
            }
            return desk;
          }
          if (desk.id === deskId) {
            nextDeskCode = desk.code;
            return { ...desk, status: 'mine' as const, occupantName: 'Bạn' };
          }
          if (desk.status === 'mine') {
            return { ...desk, status: 'available' as const, occupantName: undefined };
          }
          return desk;
        });

        return {
          ...prev,
          desks: updatedDesks,
          user: { ...prev.user, deskCode: nextDeskCode },
        };
      });
    },
    [triggerHaptic]
  );

  const applyEnergyOptimization = useCallback(
    (tipId: string) => {
      triggerHaptic('success');
      const tip = state.energyTips.find((t) => t.id === tipId);
      if (!tip || tip.applied) return;

      if (tip.targetDeviceId === 'dev-3') {
        publishControlPayload({ auto: true }, 'Tối ưu: Bật Auto Mode theo HC-SR04');
      } else if (tip.targetDeviceId === 'dev-1') {
        publishControlPayload({ auto: false, fan: false }, 'Tối ưu: Tắt LED mô phỏng quạt');
      }

      setState((prev) => ({
        ...prev,
        energyTips: prev.energyTips.map((t) => (t.id === tipId ? { ...t, applied: true } : t)),
        notifications: [
          {
            id: `noti-${Date.now()}`,
            title: 'Đã áp dụng tối ưu năng lượng',
            body: `${tip.title} • Dự kiến ${tip.savingKwh}.`,
            time: 'Vừa xong',
            category: 'energy',
            read: false,
          },
          ...prev.notifications,
        ],
      }));
    },
    [triggerHaptic, state.energyTips, publishControlPayload]
  );

  const addVisitorPass = useCallback(
    (input: NewVisitorInput) => {
      triggerHaptic('success');
      const code = `VIS-${Math.floor(1000 + Math.random() * 9000)}`;
      const pass: VisitorPass = {
        id: `vis-${Date.now()}`,
        guestName: input.guestName.trim(),
        company: input.company.trim() || 'Đối tác',
        visitTime: input.visitTime.trim() || 'Hôm nay',
        hostRoom: input.hostRoom.trim() || 'Phòng 301',
        passCode: code,
        status: 'pending',
      };
      setState((prev) => ({
        ...prev,
        visitors: [pass, ...prev.visitors],
      }));
    },
    [triggerHaptic]
  );

  const toggleVisitorStatus = useCallback(
    (visitorId: string) => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === visitorId
            ? { ...v, status: v.status === 'pending' ? 'checked_in' : 'pending' }
            : v
        ),
      }));
    },
    [triggerHaptic]
  );

  const addMaintenanceTicket = useCallback(
    (input: NewTicketInput) => {
      triggerHaptic('success');
      const ticket: MaintenanceTicket = {
        id: `tk-${Date.now()}`,
        title: input.title.trim(),
        location: input.location.trim() || 'Phòng 301',
        category: input.category,
        priority: input.priority,
        status: 'Đang chờ',
        createdAt: `Hôm nay, ${formatCurrentTime()}`,
      };
      setState((prev) => ({
        ...prev,
        tickets: [ticket, ...prev.tickets],
      }));
    },
    [triggerHaptic]
  );

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, [triggerHaptic]);

  const setThemePreference = useCallback(
    (pref: ThemePreference) => {
      triggerHaptic('light');
      setState((prev) => ({ ...prev, themePreference: pref }));
    },
    [triggerHaptic]
  );

  const toggleHaptics = useCallback(() => {
    setState((prev) => ({ ...prev, hapticsEnabled: !prev.hapticsEnabled }));
  }, []);

  const toggleSmartAlerts = useCallback(() => {
    triggerHaptic('light');
    setState((prev) => ({ ...prev, smartAlertsEnabled: !prev.smartAlertsEnabled }));
  }, [triggerHaptic]);

  const resetDemoData = useCallback(async () => {
    triggerHaptic('medium');
    const fresh = { ...createInitialOfficeState(), isAuthenticated: true };
    setState(fresh);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fresh)).catch(() => {});
  }, [triggerHaptic]);

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const unresolvedAlertCount = useMemo(
    () => state.alerts.filter((a) => !a.resolved).length,
    [state.alerts]
  );

  const activeZone = useMemo(
    () => state.zones.find((z) => z.id === state.activeZoneId) ?? state.zones[0],
    [state.zones, state.activeZoneId]
  );

  const hasLiveData = useMemo(
    () => activeZone.lastTelemetryAt !== null,
    [activeZone.lastTelemetryAt]
  );

  const isTelemetryStale = useMemo(() => {
    if (state.connectionMode === 'simulation') return false;
    if (!activeZone.lastTelemetryAt) return true;
    return nowTickMs - activeZone.lastTelemetryAt > TELEMETRY_STALE_MS;
  }, [state.connectionMode, activeZone.lastTelemetryAt, nowTickMs]);

  const totalLiveWatts = useMemo(
    () => state.devices.filter((d) => d.isOn).reduce((sum, d) => sum + d.powerWatts, 0),
    [state.devices]
  );

  const effectiveMqttStatus: MqttBrokerStatus =
    !isHydrated || !state.isAuthenticated || state.connectionMode !== 'mqtt'
      ? 'disconnected'
      : mqttStatus;
  const effectiveMqttError =
    state.connectionMode === 'mqtt' ? mqttError : undefined;

  const value = useMemo<OfficeContextValue>(
    () => ({
      state,
      isHydrated,
      isDark,
      palette,
      unreadCount,
      unresolvedAlertCount,
      activeZone,
      totalLiveWatts,
      telemetryLogs,
      mqttStatus: effectiveMqttStatus,
      mqttError: effectiveMqttError,
      hasLiveData,
      isTelemetryStale,
      triggerHaptic,
      login,
      logout,
      switchRole,
      setActiveZoneId,
      toggleCheckIn,
      toggleWorkMode,
      toggleSecurityArmed,
      setAutoMode,
      sendLcdMessage,
      activateScene,
      toggleDevice,
      updateDevice,
      addDevice,
      turnOffZoneDevices,
      setConnectionMode,
      setPollingIntervalSec,
      updateMqttConfig,
      reconnectMqtt,
      testEsp32Node,
      syncAllEsp32Nodes,
      updateEsp32Node,
      addEsp32Node,
      toggleAutomationRule,
      simulateSensorSpike,
      clearTelemetryLogs,
      resolveAlert,
      resolveAllAlerts,
      clearResolvedAlerts,
      clearHistory,
      bookRoom,
      cancelBooking,
      checkInBooking,
      toggleDeskReservation,
      applyEnergyOptimization,
      addVisitorPass,
      toggleVisitorStatus,
      addMaintenanceTicket,
      markNotificationRead,
      markAllNotificationsRead,
      setThemePreference,
      toggleHaptics,
      toggleSmartAlerts,
      resetDemoData,
    }),
    [
      state,
      isHydrated,
      isDark,
      palette,
      unreadCount,
      unresolvedAlertCount,
      activeZone,
      totalLiveWatts,
      telemetryLogs,
      effectiveMqttStatus,
      effectiveMqttError,
      hasLiveData,
      isTelemetryStale,
      triggerHaptic,
      login,
      logout,
      switchRole,
      setActiveZoneId,
      toggleCheckIn,
      toggleWorkMode,
      toggleSecurityArmed,
      setAutoMode,
      sendLcdMessage,
      activateScene,
      toggleDevice,
      updateDevice,
      addDevice,
      turnOffZoneDevices,
      setConnectionMode,
      setPollingIntervalSec,
      updateMqttConfig,
      reconnectMqtt,
      testEsp32Node,
      syncAllEsp32Nodes,
      updateEsp32Node,
      addEsp32Node,
      toggleAutomationRule,
      simulateSensorSpike,
      clearTelemetryLogs,
      resolveAlert,
      resolveAllAlerts,
      clearResolvedAlerts,
      clearHistory,
      bookRoom,
      cancelBooking,
      checkInBooking,
      toggleDeskReservation,
      applyEnergyOptimization,
      addVisitorPass,
      toggleVisitorStatus,
      addMaintenanceTicket,
      markNotificationRead,
      markAllNotificationsRead,
      setThemePreference,
      toggleHaptics,
      toggleSmartAlerts,
      resetDemoData,
    ]
  );

  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>;
}

export function useOffice() {
  const ctx = useContext(OfficeContext);
  if (!ctx) {
    throw new Error('useOffice must be used inside OfficeProvider');
  }
  return ctx;
}
