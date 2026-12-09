/**
 * Virtual ESP32 DevKit V1 Simulator (HTTP LAN :8090 + MQTT TCP broker.hivemq.com:1883)
 * Giúp kiểm thử đồng bộ Mobile App <-> ESP32 khi chưa cắm mạch thật.
 * Hỗ trợ cờ `--http-only` nếu chỉ chạy mạng LAN HTTP nội bộ.
 */
const http = require('http');
const net = require('net');

const PORT = Number(process.env.ESP32_PORT || 8090);
const MQTT_HOST = process.env.MQTT_BROKER || 'broker.hivemq.com';
const MQTT_PORT = Number(process.env.MQTT_PORT || 1883);
const TOPIC_TELEMETRY = 'smartoffice_vn_2026/telemetry';
const TOPIC_CONTROL = 'smartoffice_vn_2026/control';
const TOPIC_ALERT = 'smartoffice_vn_2026/alert';
const ENABLE_MQTT = !process.argv.includes('--http-only');

const state = {
  nodeId: 'ESP32-DEVKIT-V1',
  firmwareVersion: 'v4.0.0-virtual-mqtt',
  temp: 26.2,
  hum: 62.0,
  dist: 52,
  motion: true,
  pot: 55,    // % Biến trở xoay GPIO 34
  potTemp: 28, // Ngưỡng nhiệt độ (20..35 C) từ Biến trở
  lux: 800,   // Quy ước theo trạng thái Relay light (800 / 0)
  auto: true,
  light: true, // Relay 5V (Chiếu sáng)
  fan: false,  // LED đơn (Mô phỏng quạt)
  door: false, // Servo SG90 (Cửa)
  alarm: false,
  security: false,
  uid: 'A3:9F:12:C4',
  rfidValid: true,
  lcd1: 'T:26C H:62% AUTO',
  lcd2: 'C:DG D:ON Q:OF',
  rssi: -48,
  rgbColor: '#0066FF',
  servoAngle: 0,
};

let mqttSocket = null;
let mqttConnected = false;
let mqttRxBuf = Buffer.alloc(0);
let mqttPingTimer = null;

function encodeUtf8(str) {
  const b = Buffer.from(str, 'utf8');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(b.length, 0);
  return Buffer.concat([len, b]);
}

function encodeRemLen(len) {
  const out = [];
  let x = len;
  do {
    let byte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) byte |= 128;
    out.push(byte);
  } while (x > 0);
  return Buffer.from(out);
}

function mqttPacket(typeByte, bodyBuf) {
  return Buffer.concat([Buffer.from([typeByte]), encodeRemLen(bodyBuf.length), bodyBuf]);
}

function buildTelemetryPayload() {
  state.potTemp = Math.round(20 + (state.pot * 15) / 100);
  state.lux = state.light ? 800 : 0;
  state.lcd1 = `T:${Math.round(state.temp)}C H:${Math.round(state.hum)}% ${state.auto ? 'AUTO' : 'MAN '}`.slice(0, 16);
  state.lcd2 = `C:${state.door ? 'MO ' : 'DG '} D:${state.light ? 'ON ' : 'OF '} Q:${state.fan ? 'ON' : 'OF'}`;

  const powerWatts =
    (state.light ? 60 : 0) +
    (state.fan ? 35 : 0) +
    (state.door ? 8 : 0) +
    (state.alarm ? 4 : 0) +
    9;

  return {
    temp: state.temp,
    hum: state.hum,
    pot: state.pot,
    potTemp: state.potTemp,
    lux: state.lux,
    motion: state.motion,
    auto: state.auto,
    light: state.light,
    fan: state.fan,
    door: state.door,
    dist: state.dist,
    uid: state.uid,
    rfidValid: state.rfidValid,
    alarm: state.alarm,
    security: state.security,
    lcd1: state.lcd1,
    lcd2: state.lcd2,
    rssi: state.rssi,
    nodeId: state.nodeId,
    // Backward compatibility aliases for HTTP consumers
    firmwareVersion: state.firmwareVersion,
    temperature: state.temp,
    humidity: state.hum,
    distanceCm: state.dist,
    potentiometerPercent: state.pot,
    potThresholdTemp: state.potTemp,
    lastRfidUid: state.uid,
    lastRfidValid: state.rfidValid,
    alarmActive: state.alarm,
    securityArmed: state.security,
    lcdLine1: state.lcd1,
    lcdLine2: state.lcd2,
    rgbColor: state.rgbColor,
    servoAngle: state.servoAngle,
    powerWatts,
    relays: {
      light: state.light,
      fan: state.fan,
      relay: state.light,
      led: state.fan,
      rgb: true,
      servo: state.door,
      buzzer: state.alarm,
    },
  };
}

function publishMqtt(topic, obj) {
  if (!mqttConnected || !mqttSocket || mqttSocket.destroyed) return;
  const body = Buffer.concat([encodeUtf8(topic), Buffer.from(JSON.stringify(obj), 'utf8')]);
  mqttSocket.write(mqttPacket(0x30, body));
}

function applyControl(cmd) {
  if (!cmd || typeof cmd !== 'object') return;
  if (typeof cmd.auto === 'boolean') state.auto = cmd.auto;
  if (typeof cmd.light === 'boolean' && !state.auto) state.light = cmd.light;
  if (typeof cmd.fan === 'boolean' && !state.auto) state.fan = cmd.fan;
  if (typeof cmd.door === 'boolean') {
    state.door = cmd.door;
    state.servoAngle = cmd.door ? 90 : 0;
  }
  if (typeof cmd.lcd === 'string' && cmd.lcd.trim()) {
    state.lcd2 = cmd.lcd.trim().slice(0, 16);
  }
  if (typeof cmd.security === 'boolean') state.security = cmd.security;

  const pin = Number(cmd.pin);
  const type = String(cmd.deviceType || '');
  const nextState = Boolean(cmd.state);
  const val = typeof cmd.value === 'number' ? cmd.value : undefined;

  if (type === 'relay' || pin === 26) {
    state.auto = false;
    state.light = nextState;
  } else if (type === 'led' || pin === 27) {
    state.auto = false;
    state.fan = nextState;
  } else if (type === 'servo' || pin === 14) {
    state.servoAngle = val !== undefined ? val : nextState ? 90 : 0;
    state.door = state.servoAngle > 10;
  } else if (type === 'rgb' || pin === 32) {
    if (typeof cmd.color === 'string' && cmd.color.startsWith('#')) {
      state.rgbColor = cmd.color;
    }
  } else if (type === 'buzzer' || pin === 25) {
    state.alarm = nextState;
  } else if (type === 'lcd' || pin === 21) {
    if (typeof cmd.text === 'string' && cmd.text.trim()) {
      state.lcd2 = cmd.text.trim().slice(0, 16);
    }
  }
}

function connectVirtualMqtt() {
  if (!ENABLE_MQTT) return;
  const clientId = `Virtual_ESP32_${Math.random().toString(16).slice(2, 6)}`;
  const sock = net.connect(MQTT_PORT, MQTT_HOST);
  mqttSocket = sock;
  mqttRxBuf = Buffer.alloc(0);

  sock.on('connect', () => {
    const connBody = Buffer.concat([
      encodeUtf8('MQTT'),
      Buffer.from([0x04, 0x02, 0x00, 0x1e]),
      encodeUtf8(clientId),
    ]);
    sock.write(mqttPacket(0x10, connBody));
  });

  sock.on('data', (chunk) => {
    mqttRxBuf = Buffer.concat([mqttRxBuf, chunk]);
    while (mqttRxBuf.length >= 2) {
      const header = mqttRxBuf[0];
      let mult = 1;
      let rem = 0;
      let lb = 0;
      let ok = true;
      for (let i = 1; i <= 4; i++) {
        if (i >= mqttRxBuf.length) {
          ok = false;
          break;
        }
        const b = mqttRxBuf[i];
        rem += (b & 127) * mult;
        lb++;
        if ((b & 128) === 0) break;
        mult *= 128;
      }
      if (!ok || mqttRxBuf.length < 1 + lb + rem) break;
      const body = mqttRxBuf.subarray(1 + lb, 1 + lb + rem);
      mqttRxBuf = mqttRxBuf.subarray(1 + lb + rem);

      const pType = (header >> 4) & 0x0f;
      if (pType === 2 && body[1] === 0) {
        mqttConnected = true;
        console.log(`[VIRTUAL-ESP32 MQTT] Connected ${MQTT_HOST}:${MQTT_PORT} as ${clientId}`);
        const subBody = Buffer.concat([
          Buffer.from([0x00, 0x01]),
          encodeUtf8(TOPIC_CONTROL),
          Buffer.from([0x00]),
        ]);
        sock.write(mqttPacket(0x82, subBody));
        publishMqtt(TOPIC_TELEMETRY, buildTelemetryPayload());
        clearInterval(mqttPingTimer);
        mqttPingTimer = setInterval(() => {
          if (mqttConnected && !sock.destroyed) sock.write(Buffer.from([0xc0, 0x00]));
        }, 20000);
      } else if (pType === 3) {
        const tLen = body.readUInt16BE(0);
        const topic = body.subarray(2, 2 + tLen).toString('utf8');
        const msg = body.subarray(2 + tLen).toString('utf8');
        if (topic === TOPIC_CONTROL) {
          try {
            const cmd = JSON.parse(msg);
            console.log(`[VIRTUAL-ESP32 MQTT RX] ${msg}`);
            applyControl(cmd);
            publishMqtt(TOPIC_TELEMETRY, buildTelemetryPayload());
          } catch {
            console.log('[VIRTUAL-ESP32 MQTT] Ignored invalid JSON');
          }
        }
      }
    }
  });

  sock.on('error', (err) => {
    mqttConnected = false;
    console.log(`[VIRTUAL-ESP32 MQTT] Error: ${err.message}`);
  });

  sock.on('close', () => {
    mqttConnected = false;
    clearInterval(mqttPingTimer);
    setTimeout(connectVirtualMqtt, 5000);
  });
}

setInterval(() => {
  const deltaT = (Math.random() - 0.5) * 0.4;
  state.temp = Number(Math.min(33, Math.max(22, state.temp + deltaT)).toFixed(1));
  state.hum = Math.round(Math.min(76, Math.max(48, state.hum + (Math.random() - 0.5) * 2)));
  state.dist = Math.round(Math.min(140, Math.max(30, state.dist + (Math.random() - 0.5) * 8)));
  state.motion = state.dist < 100;

  if (state.auto && !state.security) {
    state.light = state.motion;
    if (state.temp >= state.potTemp) state.fan = true;
    else if (state.temp < state.potTemp - 1.5) state.fan = false;
  }

  publishMqtt(TOPIC_TELEMETRY, buildTelemetryPayload());
}, 2500);

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

const server = http.createServer((req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(buildTelemetryPayload()));
    return;
  }

  if (req.method === 'POST' && req.url === '/api/control') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        const cmd = JSON.parse(raw || '{}');
        applyControl(cmd);
        publishMqtt(TOPIC_TELEMETRY, buildTelemetryPayload());
        console.log(`[VIRTUAL-ESP32 HTTP] ${raw}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Virtual ESP32 HTTP listening on http://0.0.0.0:${PORT}/api/status`);
  connectVirtualMqtt();
});
