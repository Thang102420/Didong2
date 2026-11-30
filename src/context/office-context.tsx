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
import { createInitialOfficeState, DEMO_USERS } from '@/data/mock-office';
import {
  buildEsp32WsUrl,
  Esp32ControlCommand,
  Esp32StatusPayload,
  fetchEsp32Status,
  normalizeEsp32Snapshot,
  sendEsp32Control,
} from '@/services/esp32-client';
import {
  DeviceType,
  Esp32Node,
  Esp32TelemetryLog,
  IoTConnectionMode,
  MaintenanceTicket,
  OfficePersistedState,
  OfficeZone,
  RoomBooking,
  SmartDevice,
  ThemePreference,
  UserRole,
  VisitorPass,
} from '@/types/office';

const STORAGE_KEY = '@smartoffice_hub_v3';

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

interface OfficeContextValue {
  state: OfficePersistedState;
  isHydrated: boolean;
  isDark: boolean;
  palette: OfficePalette;
  unreadCount: number;
  activeZone: OfficeZone;
  totalLiveWatts: number;
  telemetryLogs: Esp32TelemetryLog[];
  triggerHaptic: (kind?: 'light' | 'medium' | 'success') => void;
  login: (role: UserRole, customEmail?: string) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  setActiveZoneId: (zoneId: string) => void;
  toggleCheckIn: () => void;
  toggleWorkMode: () => void;
  activateScene: (sceneId: string) => void;
  toggleDevice: (deviceId: string) => void;
  updateDevice: (deviceId: string, patch: Partial<SmartDevice>) => void;
  addDevice: (input: NewDeviceInput) => void;
  turnOffZoneDevices: (zoneId: string) => void;
  setConnectionMode: (mode: IoTConnectionMode) => void;
  setPollingIntervalSec: (sec: number) => void;
  testEsp32Node: (nodeId: string) => Promise<{ ok: boolean; message: string }>;
  syncAllEsp32Nodes: () => Promise<void>;
  updateEsp32Node: (nodeId: string, patch: Partial<Esp32Node>) => void;
  addEsp32Node: (input: NewEsp32Input) => void;
  toggleAutomationRule: (ruleId: string) => void;
  simulateSensorSpike: (kind: 'heat' | 'co2' | 'empty' | 'normal') => void;
  clearTelemetryLogs: () => void;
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

function recalculateZonePower(zones: OfficeZone[], devices: SmartDevice[]): OfficeZone[] {
  return zones.map((zone) => {
    const activeWatts = devices
      .filter((d) => d.zoneId === zone.id && d.isOn)
      .reduce((sum, d) => sum + d.powerWatts, 0);
    const standbyKw = 0.05;
    const computedKw = Number((standbyKw + activeWatts / 1000).toFixed(2));
    return {
      ...zone,
      powerKw: computedKw,
    };
  });
}

function applyAutomationOnSnapshot(
  prev: OfficePersistedState,
  _zoneId: string,
  temp: number,
  co2Ppm: number,
  motionDetected: boolean
): { devices: SmartDevice[]; rules: OfficePersistedState['automationRules']; triggeredMsg?: string } {
  let devices = prev.devices;
  let triggeredMsg: string | undefined;
  const nowStr = formatCurrentTime(true);

  const rules = prev.automationRules.map((rule) => {
    if (!rule.enabled) return rule;

    if (rule.sensorType === 'temperature' && temp > rule.threshold) {
      const target = devices.find((d) => d.id === rule.targetDeviceId);
      if (target && (!target.isOn || (target.temperature ?? 23) > 23)) {
        devices = devices.map((d) =>
          d.id === rule.targetDeviceId ? { ...d, isOn: true, temperature: 23, acMode: 'cool' } : d
        );
        triggeredMsg = `Luật "${rule.name}": DHT22=${temp}°C -> Đã bật ${target.name} (GPIO ${target.gpioPin ?? 27})`;
        return { ...rule, lastTriggered: nowStr };
      }
    }

    if (rule.sensorType === 'co2' && co2Ppm > rule.threshold) {
      const target = devices.find((d) => d.id === rule.targetDeviceId);
      if (target && (!target.isOn || target.purifierSpeed !== 'turbo')) {
        devices = devices.map((d) =>
          d.id === rule.targetDeviceId ? { ...d, isOn: true, purifierSpeed: 'turbo' } : d
        );
        triggeredMsg = `Luật "${rule.name}": MQ-135=${co2Ppm} ppm -> Bật lọc khí Turbo (GPIO ${target.gpioPin ?? 25})`;
        return { ...rule, lastTriggered: nowStr };
      }
    }

    if (rule.sensorType === 'motion' && !motionDetected) {
      const target = devices.find((d) => d.id === rule.targetDeviceId);
      if (target && target.isOn) {
        devices = devices.map((d) =>
          d.id === rule.targetDeviceId ? { ...d, isOn: false } : d
        );
        triggeredMsg = `Luật "${rule.name}": PIR=0 -> Tự tắt ${target.name} (GPIO ${target.gpioPin ?? 26})`;
        return { ...rule, lastTriggered: nowStr };
      }
    }

    return rule;
  });

  return { devices, rules, triggeredMsg };
}

export function OfficeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [state, setState] = useState<OfficePersistedState>(() => createInitialOfficeState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [telemetryLogs, setTelemetryLogs] = useState<Esp32TelemetryLog[]>([
    {
      id: 'log-init-1',
      timestamp: formatCurrentTime(true),
      direction: 'SYS',
      nodeName: 'ESP32-GATEWAY',
      message: 'Khởi tạo hệ thống cảm biến DHT22, MQ-135, BH1750, PIR HC-SR501.',
    },
  ]);

  const wsMapRef = useRef<Record<string, WebSocket>>({});
  const lastCommandAtRef = useRef<number>(0);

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
        ...prev.slice(0, 29),
      ]);
    },
    []
  );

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
            esp32Nodes: Array.isArray(parsed.esp32Nodes) ? parsed.esp32Nodes : base.esp32Nodes,
            automationRules: Array.isArray(parsed.automationRules)
              ? parsed.automationRules
              : base.automationRules,
            zones: Array.isArray(parsed.zones)
              ? parsed.zones.map((z, idx) => ({ ...base.zones[idx % base.zones.length], ...z }))
              : base.zones,
          });
        }
      })
      .catch(() => {
        // Fallback smoothly to initial mock state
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

  const applyNodePayload = useCallback(
    (nodeId: string, raw: Esp32StatusPayload, latencyMs?: number) => {
      const nowTime = formatCurrentTime(true);
      let automationNote: string | undefined;
      let nodeTitle = nodeId;

      setState((prev) => {
        const targetNode = prev.esp32Nodes.find((n) => n.id === nodeId);
        if (!targetNode) return prev;
        nodeTitle = targetNode.name;

        const nextSnapshot = normalizeEsp32Snapshot(raw, targetNode.latestReading);
        const updatedNodes = prev.esp32Nodes.map((n) =>
          n.id === nodeId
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

        const updatedZones = prev.zones.map((z) =>
          z.id === targetNode.zoneId
            ? {
                ...z,
                temperature: nextSnapshot.temperature,
                humidity: nextSnapshot.humidity,
                aqi: nextSnapshot.aqi,
                co2Ppm: nextSnapshot.co2Ppm,
                lux: nextSnapshot.lux,
                motionDetected: nextSnapshot.motionDetected,
              }
            : z
        );

        const shouldSyncRelays =
          Boolean(raw.relays) &&
          Date.now() - lastCommandAtRef.current > 1200;

        const syncedDevices = shouldSyncRelays
          ? prev.devices.map((dev) => {
              if (dev.esp32NodeId && dev.esp32NodeId !== nodeId) return dev;
              const relays = raw.relays ?? {};
              if (dev.type === 'light' && relays.light !== undefined) {
                return {
                  ...dev,
                  isOn: Boolean(relays.light),
                  level:
                    typeof raw.lightLevel === 'number' ? raw.lightLevel : dev.level,
                };
              }
              if (dev.type === 'ac' && relays.ac !== undefined) {
                return {
                  ...dev,
                  isOn: Boolean(relays.ac),
                  temperature:
                    typeof raw.acTemp === 'number' ? raw.acTemp : dev.temperature,
                };
              }
              if (dev.type === 'purifier' && relays.purifier !== undefined) {
                return { ...dev, isOn: Boolean(relays.purifier) };
              }
              if (dev.type === 'projector' && relays.projector !== undefined) {
                return { ...dev, isOn: Boolean(relays.projector) };
              }
              if (dev.type === 'lock' && relays.lock !== undefined) {
                return { ...dev, isLocked: Boolean(relays.lock) };
              }
              if (dev.type === 'curtain' && typeof raw.curtainLevel === 'number') {
                return {
                  ...dev,
                  level: raw.curtainLevel,
                  isOn: raw.curtainLevel > 0,
                };
              }
              return dev;
            })
          : prev.devices;

        const auto = applyAutomationOnSnapshot(
          { ...prev, devices: syncedDevices },
          targetNode.zoneId,
          nextSnapshot.temperature,
          nextSnapshot.co2Ppm,
          nextSnapshot.motionDetected
        );
        automationNote = auto.triggeredMsg;

        return {
          ...prev,
          esp32Nodes: updatedNodes,
          zones: recalculateZonePower(updatedZones, auto.devices),
          rooms: prev.rooms.map((r) => ({ ...r, temperature: nextSnapshot.temperature })),
          devices: auto.devices,
          automationRules: auto.rules,
        };
      });

      appendLog(
        'RX',
        nodeTitle,
        `T:${raw.temperature ?? '-'}°C H:${raw.humidity ?? '-'}% CO2:${raw.co2 ?? raw.co2Ppm ?? '-'}ppm Lux:${raw.lux ?? '-'}`
      );
      if (automationNote) {
        appendLog('SYS', 'AUTOMATION', automationNote);
      }
    },
    [appendLog]
  );

  // Dispatch hardware control frame to ESP32 when toggling or adjusting devices
  const dispatchHardwareCommand = useCallback(
    (device: SmartDevice, nextState: boolean, value?: number, mode?: string) => {
      lastCommandAtRef.current = Date.now();
      const command: Esp32ControlCommand = {
        deviceId: device.id,
        deviceType: device.type,
        pin: device.gpioPin,
        state: nextState,
        value,
        mode,
      };
      const node = state.esp32Nodes.find((n) => n.id === device.esp32NodeId);
      const nodeName = node?.name ?? 'ESP32-LOCAL';

      appendLog(
        'TX',
        nodeName,
        `POST /api/control ${JSON.stringify({ pin: command.pin, state: command.state, val: command.value })}`
      );

      if (!node) return;

      if (state.connectionMode === 'http') {
        sendEsp32Control(node, command).then((res) => {
          if (!res.ok && res.error) {
            appendLog('SYS', node.name, `Lỗi gửi HTTP: ${res.error}`);
          }
        });
      } else if (state.connectionMode === 'websocket') {
        const ws = wsMapRef.current[node.id];
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(command));
        } else {
          appendLog('SYS', node.name, 'WebSocket chưa kết nối — lệnh lưu cục bộ.');
        }
      }
    },
    [state.connectionMode, state.esp32Nodes, appendLog]
  );

  // Simulation or HTTP polling loop
  const nodesRef = useRef(state.esp32Nodes);
  useEffect(() => {
    nodesRef.current = state.esp32Nodes;
  }, [state.esp32Nodes]);

  useEffect(() => {
    if (!isHydrated || !state.isAuthenticated) return;

    if (state.connectionMode === 'simulation') {
      const interval = setInterval(() => {
        setState((prev) => {
          const jitter = (val: number, step: number, min: number, max: number) =>
            Number(Math.min(max, Math.max(min, val + (Math.random() - 0.5) * step)).toFixed(1));

          const updatedNodes = prev.esp32Nodes.map((node) => {
            const nextTemp = jitter(node.latestReading.temperature, 0.4, 20.5, 31.0);
            const nextHum = Math.round(jitter(node.latestReading.humidity, 2, 42, 74));
            const nextCo2 = Math.round(jitter(node.latestReading.co2Ppm, 24, 390, 1250));
            const nextLux = Math.round(jitter(node.latestReading.lux, 18, 120, 750));
            const nextAqi = Math.max(15, Math.round(nextCo2 / 16));

            return {
              ...node,
              status: 'online' as const,
              lastSync: `${formatCurrentTime(true)} (Mô phỏng)`,
              latestReading: {
                ...node.latestReading,
                temperature: nextTemp,
                humidity: nextHum,
                co2Ppm: nextCo2,
                lux: nextLux,
                aqi: nextAqi,
              },
            };
          });

          const updatedZones = prev.zones.map((z) => {
            const match = updatedNodes.find((n) => n.zoneId === z.id);
            if (!match) return z;
            return {
              ...z,
              temperature: match.latestReading.temperature,
              humidity: match.latestReading.humidity,
              co2Ppm: match.latestReading.co2Ppm,
              lux: match.latestReading.lux,
              aqi: match.latestReading.aqi,
              motionDetected: match.latestReading.motionDetected,
            };
          });

          return {
            ...prev,
            esp32Nodes: updatedNodes,
            zones: updatedZones,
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
              applyNodePayload(node.id, result.data, result.latencyMs);
            } else {
              setState((prev) => ({
                ...prev,
                esp32Nodes: prev.esp32Nodes.map((n) =>
                  n.id === node.id
                    ? {
                        ...n,
                        status: 'offline',
                        lastError: result.error,
                      }
                    : n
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

  // WebSocket real-time connection loop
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
          try {
            const payload = JSON.parse(String(event.data)) as Esp32StatusPayload;
            applyNodePayload(node.id, payload);
          } catch {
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
              n.id === node.id && n.status === 'online'
                ? { ...n, status: 'offline' }
                : n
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

  const toggleCheckIn = useCallback(() => {
    triggerHaptic('success');
    const nowTime = formatCurrentTime();
    setState((prev) => {
      const nextCheckedIn = !prev.attendance.checkedIn;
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
        notifications: [
          {
            id: `noti-${Date.now()}`,
            title: nextCheckedIn ? 'Chấm công vào thành công' : 'Đã xác nhận Check-out',
            body: nextCheckedIn
              ? `Ghi nhận lúc ${nowTime} qua ${prev.attendance.gateName}.`
              : `Kết thúc ca làm việc lúc ${nowTime}. Chúc bạn buổi tối vui vẻ!`,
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
        workMode:
          prev.attendance.workMode === 'Văn phòng' ? 'Làm việc từ xa' : 'Văn phòng',
      },
    }));
  }, [triggerHaptic]);

  const activateScene = useCallback(
    (sceneId: string) => {
      triggerHaptic('success');
      appendLog('TX', 'ESP32-BROADCAST', `Kích hoạt ngữ cảnh phần cứng: ${sceneId.toUpperCase()}`);
      const nextDevices = state.devices.map((dev) => {
        if (sceneId === 'focus') {
          if (dev.type === 'light') return { ...dev, isOn: true, level: 85, lightTone: 'cool' as const };
          if (dev.type === 'ac') return { ...dev, isOn: true, temperature: 23, acMode: 'cool' as const };
          if (dev.type === 'curtain') return { ...dev, isOn: true, level: 70 };
          if (dev.type === 'purifier') return { ...dev, isOn: true, purifierSpeed: 'auto' as const };
          if (dev.type === 'projector') return { ...dev, isOn: false };
        } else if (sceneId === 'meeting') {
          if (dev.type === 'light') return { ...dev, isOn: true, level: 55, lightTone: 'neutral' as const };
          if (dev.type === 'projector') return { ...dev, isOn: true };
          if (dev.type === 'curtain') return { ...dev, isOn: true, level: 30 };
          if (dev.type === 'ac') return { ...dev, isOn: true, temperature: 22, acMode: 'cool' as const };
        } else if (sceneId === 'lunch') {
          if (dev.type === 'light') return { ...dev, isOn: false, level: 0 };
          if (dev.type === 'ac') return { ...dev, isOn: true, temperature: 26, acMode: 'eco' as const };
          if (dev.type === 'curtain') return { ...dev, isOn: false, level: 15 };
          if (dev.type === 'projector') return { ...dev, isOn: false };
        } else if (sceneId === 'away') {
          if (dev.type === 'lock') return { ...dev, isOn: true, isLocked: true, lastActivity: `Khóa tự động lúc ${formatCurrentTime()}` };
          if (dev.type === 'purifier') return { ...dev, isOn: false };
          return { ...dev, isOn: false, level: dev.type === 'curtain' ? 0 : dev.level };
        }
        return dev;
      });

      nextDevices.forEach((dev, idx) => {
        const prevDev = state.devices[idx];
        const nextBool = dev.type === 'lock' ? Boolean(dev.isLocked) : dev.isOn;
        const prevBool = prevDev.type === 'lock' ? Boolean(prevDev.isLocked) : prevDev.isOn;
        if (nextBool !== prevBool || dev.level !== prevDev.level) {
          dispatchHardwareCommand(dev, nextBool, dev.level ?? dev.temperature);
        }
      });

      setState((prev) => ({
        ...prev,
        activeSceneId: sceneId,
        devices: nextDevices,
        zones: recalculateZonePower(prev.zones, nextDevices),
      }));
    },
    [triggerHaptic, appendLog, state.devices, dispatchHardwareCommand]
  );

  const toggleDevice = useCallback(
    (deviceId: string) => {
      triggerHaptic('light');
      const target = state.devices.find((d) => d.id === deviceId);
      if (target) {
        const nextBool = target.type === 'lock' ? !target.isLocked : !target.isOn;
        dispatchHardwareCommand(target, nextBool, target.level ?? target.temperature);
      }
      setState((prev) => {
        const updatedDevices = prev.devices.map((dev) => {
          if (dev.id !== deviceId) return dev;
          if (dev.type === 'lock') {
            const nextLocked = !dev.isLocked;
            return {
              ...dev,
              isLocked: nextLocked,
              lastActivity: `${nextLocked ? 'Đã khóa' : 'Đã mở'} qua GPIO ${dev.gpioPin ?? 13} lúc ${formatCurrentTime()}`,
            };
          }
          return { ...dev, isOn: !dev.isOn };
        });

        return {
          ...prev,
          activeSceneId: null,
          devices: updatedDevices,
          zones: recalculateZonePower(prev.zones, updatedDevices),
        };
      });
    },
    [triggerHaptic, state.devices, dispatchHardwareCommand]
  );

  const updateDevice = useCallback(
    (deviceId: string, patch: Partial<SmartDevice>) => {
      triggerHaptic('light');
      const target = state.devices.find((d) => d.id === deviceId);
      if (target) {
        const merged = { ...target, ...patch };
        dispatchHardwareCommand(
          merged,
          merged.isOn,
          merged.level ?? merged.temperature,
          merged.acMode ?? merged.lightTone ?? merged.purifierSpeed
        );
      }
      setState((prev) => {
        const updatedDevices = prev.devices.map((dev) =>
          dev.id === deviceId ? { ...dev, ...patch } : dev
        );
        return {
          ...prev,
          activeSceneId: null,
          devices: updatedDevices,
          zones: recalculateZonePower(prev.zones, updatedDevices),
        };
      });
    },
    [triggerHaptic, state.devices, dispatchHardwareCommand]
  );

  const addDevice = useCallback(
    (input: NewDeviceInput) => {
      triggerHaptic('success');
      setState((prev) => {
        const zone = prev.zones.find((z) => z.id === input.zoneId) ?? prev.zones[0];
        const node =
          prev.esp32Nodes.find((n) => n.id === input.esp32NodeId) ??
          prev.esp32Nodes.find((n) => n.zoneId === zone.id) ??
          prev.esp32Nodes[0];
        const pin = input.gpioPin ?? 26;
        const baseWatts: Record<DeviceType, number> = {
          light: 90,
          ac: 1400,
          curtain: 35,
          lock: 15,
          purifier: 45,
          projector: 220,
        };
        const newDevice: SmartDevice = {
          id: `dev-${Date.now()}`,
          name: input.name.trim(),
          type: input.type,
          zoneId: zone.id,
          zoneName: `${zone.floor} • ${zone.name}`,
          isOn: true,
          powerWatts: baseWatts[input.type],
          level: input.type === 'light' || input.type === 'curtain' ? 80 : undefined,
          lightTone: input.type === 'light' ? 'neutral' : undefined,
          temperature: input.type === 'ac' ? 24 : undefined,
          acMode: input.type === 'ac' ? 'auto' : undefined,
          isLocked: input.type === 'lock' ? true : undefined,
          lastActivity: input.type === 'lock' ? 'Vừa ghép nối GPIO' : undefined,
          pm25: input.type === 'purifier' ? 14 : undefined,
          purifierSpeed: input.type === 'purifier' ? 'auto' : undefined,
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
      appendLog('TX', 'ESP32-ROOM', `Ngắt toàn bộ Relay trong phòng (${zoneId})`);
      const nextDevices = state.devices.map((dev) => {
        if (zoneId !== 'all' && dev.zoneId !== zoneId) return dev;
        if (dev.type === 'lock') return dev;
        return { ...dev, isOn: false };
      });

      nextDevices.forEach((dev, idx) => {
        if (state.devices[idx].isOn && !dev.isOn) {
          dispatchHardwareCommand(dev, false, dev.level ?? dev.temperature);
        }
      });

      setState((prev) => ({
        ...prev,
        activeSceneId: null,
        devices: nextDevices,
        zones: recalculateZonePower(prev.zones, nextDevices),
      }));
    },
    [triggerHaptic, appendLog, state.devices, dispatchHardwareCommand]
  );

  const setConnectionMode = useCallback(
    (mode: IoTConnectionMode) => {
      triggerHaptic('medium');
      appendLog(
        'SYS',
        'GATEWAY',
        mode === 'simulation'
          ? 'Chuyển sang chế độ Mô phỏng cảm biến ESP32.'
          : mode === 'http'
            ? 'Chuyển sang chế độ Wi-Fi LAN HTTP (GET /api/status).'
            : 'Chuyển sang chế độ Real-time WebSocket (ws://IP:81).'
      );
      setState((prev) => ({ ...prev, connectionMode: mode }));
    },
    [triggerHaptic, appendLog]
  );

  const setPollingIntervalSec = useCallback((sec: number) => {
    setState((prev) => ({ ...prev, pollingIntervalSec: sec }));
  }, []);

  const testEsp32Node = useCallback(
    async (nodeId: string): Promise<{ ok: boolean; message: string }> => {
      const node = state.esp32Nodes.find((n) => n.id === nodeId);
      if (!node) return { ok: false, message: 'Không tìm thấy Node ESP32' };
      triggerHaptic('light');
      appendLog('TX', node.name, `GET http://${node.ipAddress}:${node.httpPort}${node.endpointPath}`);

      const res = await fetchEsp32Status(node);
      if (res.ok) {
        applyNodePayload(node.id, res.data, res.latencyMs);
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
    await Promise.all(state.esp32Nodes.map((n) => testEsp32Node(n.id)));
  }, [state.esp32Nodes, testEsp32Node, triggerHaptic]);

  const updateEsp32Node = useCallback(
    (nodeId: string, patch: Partial<Esp32Node>) => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        esp32Nodes: prev.esp32Nodes.map((n) =>
          n.id === nodeId ? { ...n, ...patch } : n
        ),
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
          boardModel: input.boardModel || 'ESP32-WROOM-32',
          zoneId: zone.id,
          zoneName: `${zone.floor} • ${zone.name}`,
          ipAddress: input.ipAddress.trim(),
          httpPort: input.httpPort || 80,
          wsPort: input.wsPort || 81,
          endpointPath: '/api/status',
          status: prev.connectionMode === 'simulation' ? 'online' : 'connecting',
          rssiDbm: -55,
          firmwareVersion: 'v2.4.0-smartoffice',
          sensors: input.sensors.length > 0 ? input.sensors : ['DHT22', 'PIR HC-SR501'],
          lastSync: 'Vừa thêm',
          latestReading: {
            temperature: zone.temperature,
            humidity: zone.humidity,
            aqi: zone.aqi,
            co2Ppm: zone.co2Ppm,
            lux: zone.lux,
            motionDetected: true,
            powerWatts: 150,
            pm25: 12,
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
    (kind: 'heat' | 'co2' | 'empty' | 'normal') => {
      triggerHaptic('medium');
      const payload: Esp32StatusPayload =
        kind === 'heat'
          ? { temperature: 30.4, humidity: 64, co2: 520, lux: 480, motion: true }
          : kind === 'co2'
            ? { temperature: 25.0, humidity: 58, co2: 1180, aqi: 96, lux: 410, motion: true }
            : kind === 'empty'
              ? { temperature: 24.0, humidity: 55, co2: 430, lux: 260, motion: false }
              : { temperature: 23.5, humidity: 56, co2: 465, aqi: 28, lux: 430, motion: true };

      const targetNodeId = state.esp32Nodes[0]?.id ?? 'esp-room-1';
      applyNodePayload(targetNodeId, payload, 12);
    },
    [triggerHaptic, applyNodePayload, state.esp32Nodes]
  );

  const clearTelemetryLogs = useCallback(() => {
    setTelemetryLogs([]);
  }, []);

  const bookRoom = useCallback(
    (input: NewBookingInput) => {
      triggerHaptic('success');
      setState((prev) => {
        const room = prev.rooms.find((r) => r.id === input.roomId);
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
      setState((prev) => {
        const tip = prev.energyTips.find((t) => t.id === tipId);
        if (!tip || tip.applied) return prev;

        const updatedDevices = prev.devices.map((dev) => {
          if (dev.id !== tip.targetDeviceId) return dev;
          if (dev.type === 'ac') {
            return { ...dev, isOn: true, temperature: 24, acMode: 'eco' as const, powerWatts: 1180 };
          }
          if (dev.type === 'light') {
            return { ...dev, isOn: true, level: 65, powerWatts: 130 };
          }
          return dev;
        });

        return {
          ...prev,
          devices: updatedDevices,
          zones: recalculateZonePower(prev.zones, updatedDevices),
          energyTips: prev.energyTips.map((t) =>
            t.id === tipId ? { ...t, applied: true } : t
          ),
          notifications: [
            {
              id: `noti-${Date.now()}`,
              title: 'Đã tối ưu hóa năng lượng',
              body: `${tip.title} • Dự kiến tiết kiệm ${tip.savingKwh}.`,
              time: 'Vừa xong',
              category: 'energy',
              read: false,
            },
            ...prev.notifications,
          ],
        };
      });
    },
    [triggerHaptic]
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
        hostRoom: input.hostRoom.trim() || 'Sảnh Lễ tân T1',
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
        location: input.location.trim() || 'Tầng 8',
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
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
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

  const activeZone = useMemo(
    () => state.zones.find((z) => z.id === state.activeZoneId) ?? state.zones[0],
    [state.zones, state.activeZoneId]
  );

  const totalLiveWatts = useMemo(
    () =>
      state.devices
        .filter((d) => d.isOn)
        .reduce((sum, d) => sum + d.powerWatts, 0),
    [state.devices]
  );

  const value = useMemo<OfficeContextValue>(
    () => ({
      state,
      isHydrated,
      isDark,
      palette,
      unreadCount,
      activeZone,
      totalLiveWatts,
      telemetryLogs,
      triggerHaptic,
      login,
      logout,
      switchRole,
      setActiveZoneId,
      toggleCheckIn,
      toggleWorkMode,
      activateScene,
      toggleDevice,
      updateDevice,
      addDevice,
      turnOffZoneDevices,
      setConnectionMode,
      setPollingIntervalSec,
      testEsp32Node,
      syncAllEsp32Nodes,
      updateEsp32Node,
      addEsp32Node,
      toggleAutomationRule,
      simulateSensorSpike,
      clearTelemetryLogs,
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
      activeZone,
      totalLiveWatts,
      telemetryLogs,
      triggerHaptic,
      login,
      logout,
      switchRole,
      setActiveZoneId,
      toggleCheckIn,
      toggleWorkMode,
      activateScene,
      toggleDevice,
      updateDevice,
      addDevice,
      turnOffZoneDevices,
      setConnectionMode,
      setPollingIntervalSec,
      testEsp32Node,
      syncAllEsp32Nodes,
      updateEsp32Node,
      addEsp32Node,
      toggleAutomationRule,
      simulateSensorSpike,
      clearTelemetryLogs,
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
