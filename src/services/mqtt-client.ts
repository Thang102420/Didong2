/**
 * MQTT 3.1.1 over WebSocket client (pure TypeScript - tương thích Android Expo Go, iOS & Web)
 * Kết nối cùng HiveMQ Broker (broker.hivemq.com) với ESP32 (PubSubClient port 1883).
 * WebSocket ports chuẩn HiveMQ: ws://broker.hivemq.com:8000/mqtt | wss://broker.hivemq.com:8884/mqtt
 */

export type MqttConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export interface MqttClientOptions {
  brokerHost: string;
  wsPort: number;
  useTls: boolean;
  path?: string;
  clientId: string;
  username?: string;
  password?: string;
  keepAliveSec?: number;
  topics: string[];
  onStatusChange?: (status: MqttConnectionStatus, error?: string) => void;
  onMessage?: (topic: string, payload: string) => void;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeUtf8String(value: string): Uint8Array {
  const utf8 = textEncoder.encode(value);
  const out = new Uint8Array(2 + utf8.length);
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

function encodeRemainingLength(length: number): number[] {
  const bytes: number[] = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) {
      encodedByte |= 128;
    }
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function buildMqttPacket(fixedHeaderByte: number, payloadParts: Uint8Array[]): Uint8Array {
  const body = concatUint8Arrays(payloadParts);
  const remBytes = encodeRemainingLength(body.length);
  const packet = new Uint8Array(1 + remBytes.length + body.length);
  packet[0] = fixedHeaderByte;
  for (let i = 0; i < remBytes.length; i += 1) {
    packet[1 + i] = remBytes[i];
  }
  packet.set(body, 1 + remBytes.length);
  return packet;
}

function buildConnectPacket(opts: MqttClientOptions): Uint8Array {
  const protocolName = encodeUtf8String('MQTT');
  const protocolLevel = new Uint8Array([0x04]); // MQTT 3.1.1

  const hasUser = Boolean(opts.username && opts.username.length > 0);
  const hasPass = Boolean(opts.password && opts.password.length > 0 && hasUser);

  let connectFlags = 0x02; // Clean session
  if (hasUser) connectFlags |= 0x80;
  if (hasPass) connectFlags |= 0x40;

  const keepAlive = opts.keepAliveSec ?? 25;
  const keepAliveBytes = new Uint8Array([
    (keepAlive >> 8) & 0xff,
    keepAlive & 0xff,
  ]);

  const parts: Uint8Array[] = [
    protocolName,
    protocolLevel,
    new Uint8Array([connectFlags]),
    keepAliveBytes,
    encodeUtf8String(opts.clientId),
  ];

  if (hasUser && opts.username) parts.push(encodeUtf8String(opts.username));
  if (hasPass && opts.password) parts.push(encodeUtf8String(opts.password));

  return buildMqttPacket(0x10, parts);
}

function buildSubscribePacket(packetId: number, topics: string[]): Uint8Array {
  const pidBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const parts: Uint8Array[] = [pidBytes];
  for (const topic of topics) {
    parts.push(encodeUtf8String(topic));
    parts.push(new Uint8Array([0x00])); // QoS 0
  }
  return buildMqttPacket(0x82, parts);
}

function buildPublishPacket(topic: string, payload: string): Uint8Array {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = textEncoder.encode(payload);
  return buildMqttPacket(0x30, [topicBytes, payloadBytes]); // QoS 0
}

function buildPubAckPacket(packetId: number): Uint8Array {
  return new Uint8Array([0x40, 0x02, (packetId >> 8) & 0xff, packetId & 0xff]);
}

function buildPingReqPacket(): Uint8Array {
  return new Uint8Array([0xc0, 0x00]);
}

function buildDisconnectPacket(): Uint8Array {
  return new Uint8Array([0xe0, 0x00]);
}

export class SmartOfficeMqttClient {
  private opts: MqttClientOptions;
  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private rxBuffer: Uint8Array = new Uint8Array(0);
  private packetCounter = 1;
  private reconnectAttempts = 0;
  private manuallyStopped = false;
  private status: MqttConnectionStatus = 'disconnected';
  private brokerHandshakeDone = false;

  constructor(opts: MqttClientOptions) {
    this.opts = opts;
  }

  public getStatus(): MqttConnectionStatus {
    return this.status;
  }

  public updateOptions(next: Partial<MqttClientOptions>): void {
    this.opts = { ...this.opts, ...next };
  }

  private setStatus(status: MqttConnectionStatus, error?: string): void {
    this.status = status;
    this.opts.onStatusChange?.(status, error);
  }

  private buildWsUrl(): string {
    const scheme = this.opts.useTls ? 'wss' : 'ws';
    const host = this.opts.brokerHost
      .trim()
      .replace(/^(wss?|mqtts?):\/\//i, '')
      .replace(/\/.*$/, '');
    const rawPath = this.opts.path ?? '/mqtt';
    const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    return `${scheme}://${host}:${this.opts.wsPort}${path}`;
  }

  public connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.CONNECTING ||
        this.ws.readyState === WebSocket.OPEN)
    ) {
      // Không tạo kết nối trùng lặp
      return;
    }

    this.manuallyStopped = false;
    this.clearTimers();
    this.rxBuffer = new Uint8Array(0);
    this.brokerHandshakeDone = false;

    const url = this.buildWsUrl();
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        try {
          ws.send(buildConnectPacket(this.opts));
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi gửi gói MQTT CONNECT';
          this.setStatus('error', msg);
        }
      };

      ws.onmessage = (event: MessageEvent) => {
        if (this.ws !== ws) return;
        this.handleBinaryFrame(event.data);
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.setStatus('error', `Không thể kết nối MQTT Broker (${url})`);
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.brokerHandshakeDone = false;
        this.clearPing();
        if (!this.manuallyStopped) {
          this.setStatus('disconnected', 'Mất kết nối MQTT — đang tự kết nối lại...');
          this.scheduleReconnect();
        } else {
          this.setStatus('disconnected');
        }
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Khởi tạo WebSocket MQTT thất bại';
      this.setStatus('error', msg);
      if (!this.manuallyStopped) {
        this.scheduleReconnect();
      }
    }
  }

  public disconnect(): void {
    this.manuallyStopped = true;
    this.clearTimers();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(buildDisconnectPacket());
        }
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.brokerHandshakeDone = false;
    this.setStatus('disconnected');
  }

  public publish(topic: string, payload: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.brokerHandshakeDone) {
      return false;
    }
    try {
      this.ws.send(buildPublishPacket(topic, payload));
      return true;
    } catch {
      return false;
    }
  }

  private clearPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private startKeepAlive(): void {
    this.clearPing();
    const sec = Math.max(10, Math.min(45, (this.opts.keepAliveSec ?? 25) - 5));
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.brokerHandshakeDone) {
        try {
          this.ws.send(buildPingReqPacket());
        } catch {
          // Will trigger onclose reconnect
        }
      }
    }, sec * 1000);
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.manuallyStopped) return;
    this.reconnectAttempts += 1;
    const delayMs = Math.min(15000, 2000 * Math.pow(1.6, Math.min(this.reconnectAttempts - 1, 4)));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manuallyStopped) {
        this.connect();
      }
    }, Math.round(delayMs));
  }

  private handleBinaryFrame(rawData: unknown): void {
    let chunk: Uint8Array;
    if (rawData instanceof ArrayBuffer) {
      chunk = new Uint8Array(rawData);
    } else if (ArrayBuffer.isView(rawData)) {
      chunk = new Uint8Array(rawData.buffer, rawData.byteOffset, rawData.byteLength);
    } else if (typeof rawData === 'string') {
      chunk = textEncoder.encode(rawData);
    } else {
      return;
    }

    this.rxBuffer = concatUint8Arrays([this.rxBuffer, chunk]);
    this.drainPackets();
  }

  private drainPackets(): void {
    while (this.rxBuffer.length >= 2) {
      const header = this.rxBuffer[0];
      let multiplier = 1;
      let remLen = 0;
      let lenBytes = 0;
      let completeLengthHeader = true;

      for (let i = 1; i <= 4; i += 1) {
        if (i >= this.rxBuffer.length) {
          completeLengthHeader = false;
          break;
        }
        const encodedByte = this.rxBuffer[i];
        remLen += (encodedByte & 127) * multiplier;
        lenBytes += 1;
        if ((encodedByte & 128) === 0) break;
        multiplier *= 128;
      }

      if (!completeLengthHeader) break;
      const totalPacketLen = 1 + lenBytes + remLen;
      if (this.rxBuffer.length < totalPacketLen) break;

      const body = this.rxBuffer.slice(1 + lenBytes, totalPacketLen);
      this.rxBuffer = this.rxBuffer.slice(totalPacketLen);

      this.handlePacket(header, body);
    }
  }

  private handlePacket(header: number, body: Uint8Array): void {
    const packetType = (header >> 4) & 0x0f;

    if (packetType === 2) {
      // CONNACK
      const returnCode = body.length >= 2 ? body[1] : 255;
      if (returnCode === 0) {
        this.brokerHandshakeDone = true;
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        this.startKeepAlive();
        if (this.opts.topics.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
          this.packetCounter = (this.packetCounter % 65000) + 1;
          this.ws.send(buildSubscribePacket(this.packetCounter, this.opts.topics));
        }
      } else {
        this.setStatus('error', `MQTT Broker từ chối kết nối (mã ${returnCode})`);
        this.ws?.close();
      }
      return;
    }

    if (packetType === 3) {
      // PUBLISH
      if (body.length < 2) return;
      const topicLen = (body[0] << 8) | body[1];
      let offset = 2 + topicLen;
      if (offset > body.length) return;

      const topic = textDecoder.decode(body.slice(2, offset));
      const qos = (header >> 1) & 0x03;

      if (qos > 0) {
        if (offset + 2 > body.length) return;
        const pid = (body[offset] << 8) | body[offset + 1];
        offset += 2;
        if (qos === 1 && this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(buildPubAckPacket(pid));
        }
      }

      const payloadText = textDecoder.decode(body.slice(offset));
      this.opts.onMessage?.(topic, payloadText);
    }
  }
}
