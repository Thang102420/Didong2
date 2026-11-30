import { Esp32Node, Esp32SensorSnapshot } from '@/types/office';

export interface Esp32StatusPayload {
  nodeId?: string;
  temperature?: number;
  humidity?: number;
  aqi?: number;
  co2?: number;
  co2Ppm?: number;
  lux?: number;
  motion?: boolean | number;
  motionDetected?: boolean;
  powerWatts?: number;
  pm25?: number;
  rssi?: number;
  firmwareVersion?: string;
  lightLevel?: number;
  curtainLevel?: number;
  acTemp?: number;
  relays?: Record<string, boolean | number>;
}

export interface Esp32ControlCommand {
  deviceId: string;
  deviceType: string;
  pin?: number;
  state: boolean;
  value?: number;
  mode?: string;
}

const DEFAULT_TIMEOUT_MS = 3200;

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
  const num = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(1)) : fb;

  const motionVal =
    typeof raw.motionDetected === 'boolean'
      ? raw.motionDetected
      : typeof raw.motion === 'boolean'
        ? raw.motion
        : typeof raw.motion === 'number'
          ? raw.motion > 0
          : fallback.motionDetected;

  return {
    temperature: num(raw.temperature, fallback.temperature),
    humidity: Math.round(num(raw.humidity, fallback.humidity)),
    aqi: Math.round(num(raw.aqi, fallback.aqi)),
    co2Ppm: Math.round(num(raw.co2Ppm ?? raw.co2, fallback.co2Ppm)),
    lux: Math.round(num(raw.lux, fallback.lux)),
    motionDetected: motionVal,
    powerWatts: Math.round(num(raw.powerWatts, fallback.powerWatts)),
    pm25: Math.round(num(raw.pm25, fallback.pm25)),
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
    const data = (await response.json()) as Esp32StatusPayload;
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
