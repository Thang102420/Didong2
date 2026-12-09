import { Esp32Node, Esp32SensorSnapshot } from '@/types/office';

export interface Esp32StatusPayload {
  // Chuẩn MQTT Telemetry (smartoffice_vn_2026/telemetry)
  temp?: number;
  hum?: number;
  pot?: number;
  potTemp?: number;
  lux?: number;
  motion?: boolean | number;
  auto?: boolean;
  light?: boolean;
  fan?: boolean;
  door?: boolean;
  dist?: number;
  uid?: string;
  rfidValid?: boolean;
  alarm?: boolean;
  security?: boolean;
  sensorFault?: boolean;
  lcd1?: string;

  // Trường tương thích HTTP LAN (/api/status)
  nodeId?: string;
  temperature?: number;
  humidity?: number;
  distanceCm?: number;
  motionDetected?: boolean;
  potentiometerPercent?: number;
  potPercent?: number;
  potThresholdTemp?: number;
  lightPercent?: number;
  lastRfidUid?: string;
  rfidUid?: string;
  lastRfidValid?: boolean;
  alarmActive?: boolean;
  securityArmed?: boolean;
  lcdLine1?: string;
  lcdLine2?: string;
  powerWatts?: number;
  rssi?: number;
  firmwareVersion?: string;
  ledBrightness?: number;
  rgbColor?: string;
  servoAngle?: number;
  mqttConnected?: boolean;
  relays?: {
    light?: boolean | number;
    fan?: boolean | number;
    led?: boolean | number;
    rgb?: boolean | number;
    relay?: boolean | number;
    servo?: boolean | number;
    buzzer?: boolean | number;
  };
}

export interface Esp32AlertPayload {
  type?: string;
  severity?: 'info' | 'warning' | 'danger' | 'critical';
  message?: string;
  uid?: string;
  valid?: boolean;
  access?: 'granted' | 'denied';
  door?: boolean;
  pot?: number;
  potTemp?: number;
  temp?: number;
  dist?: number;
  device?: string;
  uptimeMs?: number;
}

export interface Esp32ControlCommand {
  // Định dạng MQTT chuẩn (smartoffice_vn_2026/control)
  auto?: boolean;
  light?: boolean;
  fan?: boolean;
  door?: boolean;
  lcd?: string;
  security?: boolean;

  // Trường mở rộng tương thích HTTP LAN
  deviceId?: string;
  deviceType?: string;
  pin?: number;
  state?: boolean;
  value?: number;
  color?: string;
  text?: string;
  mode?: string;
}

const DEFAULT_TIMEOUT_MS = 3200;

export function safeParseJson<T>(raw: string): T | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
      return null;
    }
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export function buildEsp32HttpBase(node: Esp32Node): string {
  const cleanIp = node.ipAddress.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return `http://${cleanIp}:${node.httpPort}`;
}

export function buildEsp32WsUrl(node: Esp32Node): string {
  const cleanIp = node.ipAddress.trim().replace(/^wss?:\/\//i, '').replace(/\/+$/, '');
  return `ws://${cleanIp}:${node.wsPort}`;
}

export function normalizeEsp32Snapshot(
  raw: Esp32StatusPayload,
  fallback: Esp32SensorSnapshot
): Esp32SensorSnapshot {
  const num = (v: unknown, fb: number, decimals = 1) =>
    typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(decimals)) : fb;

  const temperature = num(raw.temp ?? raw.temperature, fallback.temperature, 1);
  const humidity = Math.round(num(raw.hum ?? raw.humidity, fallback.humidity, 0));
  const distanceCm = Math.round(num(raw.dist ?? raw.distanceCm, fallback.distanceCm, 0));

  const motionDetected =
    typeof raw.motionDetected === 'boolean'
      ? raw.motionDetected
      : typeof raw.motion === 'boolean'
        ? raw.motion
        : typeof raw.motion === 'number'
          ? raw.motion > 0
          : distanceCm > 0 && distanceCm < 100;

  const potentiometerPercent = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        num(
          raw.pot ?? raw.potentiometerPercent ?? raw.potPercent,
          fallback.potentiometerPercent,
          0
        )
      )
    )
  );

  const potThresholdTemp = Math.round(
    num(
      raw.potTemp ?? raw.potThresholdTemp,
      20 + (potentiometerPercent * 15) / 100,
      0
    )
  );

  const autoMode =
    typeof raw.auto === 'boolean' ? raw.auto : fallback.autoMode;

  const lightOn =
    typeof raw.light === 'boolean'
      ? raw.light
      : raw.relays?.light !== undefined
        ? Boolean(raw.relays.light)
        : raw.relays?.relay !== undefined
          ? Boolean(raw.relays.relay)
          : fallback.lightOn;

  const fanOn =
    typeof raw.fan === 'boolean'
      ? raw.fan
      : raw.relays?.fan !== undefined
        ? Boolean(raw.relays.fan)
        : raw.relays?.led !== undefined
          ? Boolean(raw.relays.led)
          : fallback.fanOn;

  const doorOpen =
    typeof raw.door === 'boolean'
      ? raw.door
      : raw.relays?.servo !== undefined
        ? Boolean(raw.relays.servo)
        : typeof raw.servoAngle === 'number'
          ? raw.servoAngle > 10
          : fallback.doorOpen;

  const luxValue =
    typeof raw.lux === 'number' && Number.isFinite(raw.lux)
      ? Math.round(raw.lux)
      : lightOn
        ? 800
        : 0;

  const rfidUid = raw.uid ?? raw.lastRfidUid ?? raw.rfidUid ?? fallback.lastRfidUid;
  const rfidValid =
    typeof raw.rfidValid === 'boolean'
      ? raw.rfidValid
      : typeof raw.lastRfidValid === 'boolean'
        ? raw.lastRfidValid
        : fallback.lastRfidValid;

  const alarmActive =
    typeof raw.alarm === 'boolean'
      ? raw.alarm
      : typeof raw.alarmActive === 'boolean'
        ? raw.alarmActive
        : fallback.alarmActive;

  const computedWatts =
    (lightOn ? 60 : 0) +
    (fanOn ? 35 : 0) +
    (doorOpen ? 8 : 0) +
    (alarmActive ? 4 : 0) +
    9;

  return {
    temperature,
    humidity,
    distanceCm,
    motionDetected,
    potentiometerPercent,
    potThresholdTemp,
    luxValue,
    lightPercent: lightOn ? 100 : 0,
    autoMode,
    lightOn,
    fanOn,
    doorOpen,
    sensorFault: typeof raw.sensorFault === 'boolean' ? raw.sensorFault : fallback.sensorFault,
    lastRfidUid: rfidUid,
    lastRfidValid: rfidValid,
    alarmActive,
    powerWatts:
      typeof raw.powerWatts === 'number' && Number.isFinite(raw.powerWatts)
        ? Math.round(raw.powerWatts)
        : computedWatts,
  };
}

export async function fetchEsp32Status(
  node: Esp32Node,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<{ ok: true; data: Esp32StatusPayload; latencyMs: number } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  const baseUrl = buildEsp32HttpBase(node);
  const path = node.endpointPath.startsWith('/') ? node.endpointPath : `/${node.endpointPath}`;

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }
    const text = await response.text();
    const data = safeParseJson<Esp32StatusPayload>(text);
    if (!data) {
      return { ok: false, error: 'Dữ liệu JSON từ ESP32 không hợp lệ' };
    }
    return {
      ok: true,
      data,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Hết thời gian chờ (${timeoutMs}ms)`
          : err.message
        : 'Không kết nối được tới ESP32';
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendEsp32Control(
  node: Esp32Node,
  command: Esp32ControlCommand,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<{ ok: boolean; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const baseUrl = buildEsp32HttpBase(node);

  try {
    const response = await fetch(`${baseUrl}/api/control`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Timeout gửi lệnh ESP32'
          : err.message
        : 'Lỗi mạng LAN';
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}
