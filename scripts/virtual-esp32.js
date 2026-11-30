const http = require('http');

const PORT = Number(process.env.ESP32_PORT || 8090);

const state = {
  nodeId: 'ESP32-ROOM-01',
  firmwareVersion: 'v2.4.0-virtual',
  temperature: 23.5,
  humidity: 56,
  aqi: 28,
  co2: 465,
  lux: 430,
  motion: true,
  pm25: 11,
  rssi: -48,
  lightLevel: 85,
  curtainLevel: 65,
  acTemp: 23,
  relays: {
    light: true,
    ac: true,
    purifier: true,
    projector: false,
    lock: true,
  },
};

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

setInterval(() => {
  const deltaT = (Math.random() - 0.5) * 0.4;
  state.temperature = Number(Math.min(30, Math.max(20, state.temperature + deltaT)).toFixed(1));
  state.humidity = Math.round(Math.min(72, Math.max(44, state.humidity + (Math.random() - 0.5) * 2)));
  state.co2 = Math.round(Math.min(1150, Math.max(400, state.co2 + (Math.random() - 0.5) * 20)));
  state.aqi = Math.max(15, Math.round(state.co2 / 16));
}, 3000);

const server = http.createServer((req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    const powerWatts =
      (state.relays.light ? 120 : 0) +
      (state.relays.ac ? 1550 : 0) +
      (state.relays.purifier ? 45 : 0) +
      (state.relays.projector ? 220 : 0) +
      12;

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ...state, powerWatts }));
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
        const pin = Number(cmd.pin);
        const nextState = Boolean(cmd.state);
        const val = typeof cmd.value === 'number' ? cmd.value : undefined;

        if (pin === 26 || cmd.deviceType === 'light') {
          state.relays.light = nextState;
          if (val !== undefined && val >= 0 && val <= 100) state.lightLevel = val;
        } else if (pin === 27 || cmd.deviceType === 'ac') {
          state.relays.ac = nextState;
          if (val !== undefined && val >= 16 && val <= 30) state.acTemp = val;
        } else if (pin === 25 || cmd.deviceType === 'purifier') {
          state.relays.purifier = nextState;
        } else if (pin === 32 || cmd.deviceType === 'projector') {
          state.relays.projector = nextState;
        } else if (pin === 13 || cmd.deviceType === 'lock') {
          state.relays.lock = nextState;
        } else if (pin === 14 || cmd.deviceType === 'curtain') {
          state.curtainLevel = val !== undefined ? val : nextState ? 100 : 0;
        }

        console.log(`[VIRTUAL-ESP32] pin=${pin} type=${cmd.deviceType} state=${nextState} val=${val ?? '-'}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, relays: state.relays }));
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
  console.log(`Virtual ESP32 Bridge listening on http://0.0.0.0:${PORT}/api/status`);
});
