/*
 * SmartOffice Hub - ESP32 IoT Node Firmware (HTTP REST JSON API)
 * Phien ban danh cho 1 Phong Van phong Thong minh (ESP32-ROOM-01)
 * Tuong thich truc tiep voi App di dong Expo Go (che do Wi-Fi HTTP)
 *
 * Phan cung ho tro:
 *  - DHT22 (Nhiet do & Do am)       -> GPIO 4
 *  - MQ-135 (Chat luong khi / CO2)  -> GPIO 34 (Analog ADC1)
 *  - PIR HC-SR501 (Chuyen dong)     -> GPIO 33
 *  - BH1750 (Anh sang Lux - I2C)    -> SDA GPIO 21, SCL GPIO 22
 *  - Relay 1: Den tran PWM / Relay  -> GPIO 26
 *  - Relay 2: Dieu hoa / Quat       -> GPIO 27
 *  - Relay 3: May loc khong khi     -> GPIO 25
 *  - Relay 4: Khoa cua dien tu      -> GPIO 13
 *  - Relay 5: May chieu phong hop   -> GPIO 32
 *  - Servo  : Rem cua tu dong       -> GPIO 14
 */

#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <DHT.h>
#include <BH1750.h>
#include <ESP32Servo.h>

// ======== CAU HINH WI-FI ========
const char* WIFI_SSID = "TEN_WIFI_CUA_BAN";
const char* WIFI_PASS = "MAT_KHAU_WIFI";
const char* NODE_ID   = "ESP32-ROOM-01";
const char* FW_VER    = "v2.4.0-smartroom";

// ======== KHAI BAO CHAN GPIO ========
#define PIN_DHT       4
#define DHT_TYPE      DHT22
#define PIN_MQ135     34
#define PIN_PIR       33

#define PIN_LIGHT     26
#define PIN_AC_RELAY  27
#define PIN_PURIFIER  25
#define PIN_LOCK      13
#define PIN_PROJECTOR 32
#define PIN_SERVO     14

// Neu Relay kich muc THAP (Active-LOW), doi thanh true
#define RELAY_ACTIVE_LOW false

DHT dht(PIN_DHT, DHT_TYPE);
BH1750 lightMeter;
Servo curtainServo;
WebServer server(80);

bool hasBH1750 = false;
bool stateLight = true;
bool stateAc = false;
bool statePurifier = false;
bool stateProjector = false;
bool stateLocked = true;
int lightLevel = 85;      // 0 - 100%
int curtainLevel = 65;    // 0 - 100%
int acTemp = 23;          // 16 - 30 C

float lastTemp = 24.0;
float lastHum = 56.0;
int lastCo2 = 460;
int lastAqi = 28;
int lastLux = 420;
bool lastMotion = false;
unsigned long lastSensorReadMs = 0;

void writeRelay(int pin, bool on) {
  int level = RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW);
  digitalWrite(pin, level);
}

void addCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Access-Control-Allow-Private-Network", "true");
}

void handleCorsPreflight() {
  addCorsHeaders();
  server.send(204, "text/plain", "");
}

void readAllSensors() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && t > -10 && t < 70) lastTemp = t;
  if (!isnan(h) && h >= 0 && h <= 100) lastHum = h;

  int mqRaw = analogRead(PIN_MQ135); // 0 - 4095
  lastCo2 = map(constrain(mqRaw, 200, 3500), 200, 3500, 400, 1800);
  lastAqi = constrain(lastCo2 / 14, 15, 300);

  lastMotion = digitalRead(PIN_PIR) == HIGH;

  if (hasBH1750) {
    float luxVal = lightMeter.readLightLevel();
    if (luxVal >= 0) lastLux = (int)luxVal;
  }
}

void handleStatus() {
  addCorsHeaders();
  int powerWatts = (stateLight ? 120 : 0)
    + (stateAc ? 1550 : 0)
    + (statePurifier ? 45 : 0)
    + (stateProjector ? 220 : 0)
    + 12;

  char json[520];
  snprintf(
    json,
    sizeof(json),
    "{\"nodeId\":\"%s\",\"firmwareVersion\":\"%s\",\"temperature\":%.1f,\"humidity\":%.0f,"
    "\"aqi\":%d,\"co2\":%d,\"lux\":%d,\"motion\":%s,\"powerWatts\":%d,\"pm25\":12,"
    "\"rssi\":%d,\"lightLevel\":%d,\"curtainLevel\":%d,\"acTemp\":%d,"
    "\"relays\":{\"light\":%s,\"ac\":%s,\"purifier\":%s,\"projector\":%s,\"lock\":%s}}",
    NODE_ID,
    FW_VER,
    lastTemp,
    lastHum,
    lastAqi,
    lastCo2,
    lastLux,
    lastMotion ? "true" : "false",
    powerWatts,
    WiFi.RSSI(),
    lightLevel,
    curtainLevel,
    acTemp,
    stateLight ? "true" : "false",
    stateAc ? "true" : "false",
    statePurifier ? "true" : "false",
    stateProjector ? "true" : "false",
    stateLocked ? "true" : "false"
  );

  server.send(200, "application/json", json);
}

bool extractJsonBool(const String& body, const char* key, bool fallback) {
  String pattern = String("\"") + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0) return fallback;
  int colon = body.indexOf(':', idx);
  if (colon < 0) return fallback;
  String tail = body.substring(colon + 1);
  tail.trim();
  if (tail.startsWith("true")) return true;
  if (tail.startsWith("false")) return false;
  return fallback;
}

int extractJsonInt(const String& body, const char* key, int fallback) {
  String pattern = String("\"") + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0) return fallback;
  int colon = body.indexOf(':', idx);
  if (colon < 0) return fallback;
  String tail = body.substring(colon + 1);
  tail.trim();
  int endIdx = 0;
  while (endIdx < (int)tail.length() && (isDigit(tail[endIdx]) || tail[endIdx] == '-')) {
    endIdx++;
  }
  if (endIdx == 0) return fallback;
  return tail.substring(0, endIdx).toInt();
}

void handleControl() {
  addCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(204, "text/plain", "");
    return;
  }

  String body = server.arg("plain");
  int pin = extractJsonInt(body, "pin", -1);
  bool nextState = extractJsonBool(body, "state", true);
  int val = extractJsonInt(body, "value", -1);

  if (pin == PIN_LIGHT) {
    stateLight = nextState;
    if (val >= 0 && val <= 100) lightLevel = val;
    writeRelay(PIN_LIGHT, stateLight);
  } else if (pin == PIN_AC_RELAY) {
    stateAc = nextState;
    if (val >= 16 && val <= 30) acTemp = val;
    writeRelay(PIN_AC_RELAY, stateAc);
  } else if (pin == PIN_PURIFIER) {
    statePurifier = nextState;
    writeRelay(PIN_PURIFIER, statePurifier);
  } else if (pin == PIN_PROJECTOR) {
    stateProjector = nextState;
    writeRelay(PIN_PROJECTOR, stateProjector);
  } else if (pin == PIN_LOCK) {
    stateLocked = nextState;
    writeRelay(PIN_LOCK, !stateLocked);
  } else if (pin == PIN_SERVO) {
    if (val >= 0 && val <= 100) {
      curtainLevel = val;
    } else {
      curtainLevel = nextState ? 100 : 0;
    }
    int angle = map(curtainLevel, 0, 100, 0, 180);
    curtainServo.write(angle);
  }

  Serial.printf("[CTRL] pin=%d state=%s val=%d\n", pin, nextState ? "true" : "false", val);
  server.send(200, "application/json", "{\"ok\":true}");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_PIR, INPUT);
  pinMode(PIN_LIGHT, OUTPUT);
  pinMode(PIN_AC_RELAY, OUTPUT);
  pinMode(PIN_PURIFIER, OUTPUT);
  pinMode(PIN_LOCK, OUTPUT);
  pinMode(PIN_PROJECTOR, OUTPUT);

  writeRelay(PIN_LIGHT, stateLight);
  writeRelay(PIN_AC_RELAY, stateAc);
  writeRelay(PIN_PURIFIER, statePurifier);
  writeRelay(PIN_PROJECTOR, stateProjector);
  writeRelay(PIN_LOCK, !stateLocked);

  dht.begin();
  Wire.begin(21, 22);
  hasBH1750 = lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  curtainServo.attach(PIN_SERVO);
  curtainServo.write(map(curtainLevel, 0, 100, 0, 180));

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Dang ket noi WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }

  Serial.println("\nWiFi da ket noi!");
  Serial.print("Dia chi IP ESP32 (nhap vao App Expo Go): ");
  Serial.println(WiFi.localIP());

  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/status", HTTP_OPTIONS, handleCorsPreflight);
  server.on("/api/control", HTTP_POST, handleControl);
  server.on("/api/control", HTTP_OPTIONS, handleCorsPreflight);
  server.begin();
  Serial.println("HTTP Server san sang tren cong 80");
}

void loop() {
  server.handleClient();

  unsigned long now = millis();
  if (now - lastSensorReadMs >= 2000) {
    lastSensorReadMs = now;
    readAllSensors();
  }
}
