/*
 * SmartOffice Hub - ESP32 DevKit V1 Firmware (Arduino Core 2.x & 3.x)
 * He thong Van phong Thong minh tich hop Wi-Fi, MQTT HiveMQ & HTTP LAN
 *
 * Danh sach chinh thuc dung 10 linh kien:
 *  1. ESP32 DevKit V1
 *  2. LCD 16x2 I2C (0x27 / 0x3F)    -> SDA: GPIO 21, SCL: GPIO 22
 *  3. Cam bien DHT11               -> DATA: GPIO 15
 *  4. Cam bien sieu am HC-SR04      -> TRIG: GPIO 16, ECHO: GPIO 17 (chia ap
 * 5V->3.3V!)
 *  5. RFID RC522 (SPI)              -> SS: GPIO 5, RST: GPIO 4, SCK:18,
 * MOSI:23, MISO:19 (nguon 3.3V!)
 *  6. Dong co Servo SG90            -> SIG: GPIO 14 (PWM 50Hz - mo phong cua
 * van phong, nguon 5V)
 *  7. Module Relay 1 kenh 5V        -> IN: GPIO 26 (Dieu khien he thong chieu
 * sang)
 *  8. Den LED don (+ tro 220 Ohm)   -> GPIO 27 (MO PHONG trang thai quat)
 *  9. Den LED RGB 4 chan (+3x220)   -> R: GPIO 32, G: GPIO 33, B: GPIO 12
 * 10. Coi chip Buzzer thu dong      -> (+): GPIO 25 (xung PWM/LEDC tan so cong
 * huong)
 *
 * Luu y quan trong:
 *  - LED don (GPIO 27) chi MO PHONG trang thai hoat dong cua quat.
 *  - Truong `lux` trong JSON Telemetry la gia tri quy uoc theo trang thai den
 * Relay (800 / 0), khong phai so do anh sang thuc te.
 */

#include <DHT.h>
#include <Preferences.h>
#include <PubSubClient.h>
#include <SPI.h>
#include <WebServer.h>
#include <WiFi.h>
#include <Wire.h>

// Phai #include truc tiep <MFRC522.h> (khong boc trong __has_include) de Arduino
// IDE / arduino-cli phat hien va lien ket dung thu vien MFRC522 khi bien dich.
#include <MFRC522.h>
#define HAS_MFRC522 1

// ======== CAU HINH WI-FI 2.4GHz (SUA HOAC GUI QUA SERIAL:
// WIFI:TenWiFi,MatKhau) ========
String wifiSsid = "ZONE FOURT";
String wifiPass = "12345678";
const char *NODE_ID = "ESP32-DEVKIT-V1";
const char *FW_VER = "v4.0.0-mqtt-smartoffice";

// ======== CAU HINH MQTT BROKER (GIU NGUYEN THEO HE THONG) ========
const char *MQTT_BROKER = "broker.hivemq.com";
const int MQTT_PORT = 1883;
const char *MQTT_TOPIC_TELEMETRY = "smartoffice_vn_2026/telemetry";
const char *MQTT_TOPIC_CONTROL = "smartoffice_vn_2026/control";
const char *MQTT_TOPIC_ALERT = "smartoffice_vn_2026/alert";

// ======== DANH SACH MA THE RFID HOP LE ========
// Them UID the that cua ban vao day, hoac quet the 1 lan roi go 'RFID:ADD'
// trong Serial Monitor (115200)
const char *AUTHORIZED_UIDS[] = {"A3:9F:12:C4", "7B:41:E8:09"};
const int NUM_AUTH_UIDS = 2;
#define RFID_ALLOW_ANY_CARD                                                    \
  false // Doi thanh true neu muon quet bat ky the RFID nao cung mo cua SG90

// ======== KHAI BAO CHAN GPIO CO DINH ========
#define PIN_DHT 15
#define DHT_TYPE DHT11 // Doi thanh DHT22 neu dung cam bien DHT22

#define PIN_TRIG 16
#define PIN_ECHO 17 // Luu y: chan ECHO 5V can mach chia ap xuong 3.3V!

#define PIN_LCD_SDA 21
#define PIN_LCD_SCL 22
#define PIN_RFID_SS 5
#define PIN_RFID_RST 4 // Tach khoi LCD SCL GPIO 22 de tranh xung dot I2C

#define PIN_LED 27 // LED don: MO PHONG trang thai quat
#define PIN_RGB_R 32
#define PIN_RGB_G 33
#define PIN_RGB_B 12  // Luu y strapping pin MTDI khi khoi dong
#define PIN_RELAY 26  // Relay 5V: dieu khien chieu sang
#define PIN_SERVO 14  // Servo SG90: mo phong cua
#define PIN_BUZZER 25 // Buzzer thu dong (phat xung tone PWM qua LEDC)

// Doi thanh true neu Relay kich muc THAP (Active-LOW), RGB loai Common Anode,
// hoac Buzzer loai thu dong
#define RELAY_ACTIVE_LOW false
#define RGB_COMMON_ANODE false
#define BUZZER_IS_PASSIVE                                                      \
  true // Dang bat cho coi thu dong; doi thanh false neu dung coi chu dong 5V

// ======== NGUONG TU DONG HOA & AN TOAN ========
const float TEMP_FAN_ON_C = 28.0f;  // Bat LED mo phong quat khi >= 28 C
const float TEMP_FAN_OFF_C = 26.5f; // Tat LED mo phong quat khi < 26.5 C
const int MOTION_ON_CM = 100;       // Co nguoi khi khoang cach HC-SR04 < 100cm
const int MOTION_OFF_CM = 120;      // Trong phong khi khoang cach > 120cm
const unsigned long EMPTY_LIGHT_DELAY_MS =
    8000; // Tre 8s khong nguoi moi tat den Auto
const unsigned long DOOR_AUTO_CLOSE_MS =
    5000; // Tu dong dong cua sau 5s mo RFID/App
const unsigned long RFID_DEBOUNCE_MS = 1500; // Chong quet trung lap 1 the

// ======== DRIVER LCD 16x2 I2C PCF8574 TICH HOP SAN ========
uint8_t lcdAddr = 0x27;
bool lcdFound = false;

void lcdWriteExpander(uint8_t data) {
  if (!lcdFound)
    return;
  Wire.beginTransmission(lcdAddr);
  Wire.write(data | 0x08);
  Wire.endTransmission();
}

void lcdPulseEnable(uint8_t data) {
  lcdWriteExpander(data | 0x04);
  delayMicroseconds(1);
  lcdWriteExpander(data & ~0x04);
  delayMicroseconds(50);
}

void lcdWriteNibble(uint8_t nibble, uint8_t mode) {
  uint8_t val = (nibble & 0xF0) | mode;
  lcdWriteExpander(val);
  lcdPulseEnable(val);
}

void lcdSendByte(uint8_t value, uint8_t mode) {
  lcdWriteNibble(value & 0xF0, mode);
  lcdWriteNibble((value << 4) & 0xF0, mode);
}

void lcdCmd(uint8_t cmd) { lcdSendByte(cmd, 0x00); }

void lcdChar(char c) { lcdSendByte((uint8_t)c, 0x01); }

void lcdInitNative() {
  Wire.begin(PIN_LCD_SDA, PIN_LCD_SCL);
  uint8_t candidates[2] = {0x27, 0x3F};
  for (int i = 0; i < 2; i++) {
    Wire.beginTransmission(candidates[i]);
    if (Wire.endTransmission() == 0) {
      lcdAddr = candidates[i];
      lcdFound = true;
      break;
    }
  }
  if (!lcdFound)
    return;

  delay(50);
  lcdWriteNibble(0x30, 0);
  delay(5);
  lcdWriteNibble(0x30, 0);
  delayMicroseconds(150);
  lcdWriteNibble(0x30, 0);
  lcdWriteNibble(0x20, 0);

  lcdCmd(0x28);
  lcdCmd(0x0C);
  lcdCmd(0x06);
  lcdCmd(0x01);
  delay(2);
}

void lcdPrintLine(uint8_t row, const String &text) {
  if (!lcdFound)
    return;
  lcdCmd(row == 0 ? 0x80 : 0xC0);
  for (int i = 0; i < 16; i++) {
    char ch = i < (int)text.length() ? text.charAt(i) : ' ';
    lcdChar(ch);
  }
}

// ======== PWM / SERVO SG90 HO TRO CA ESP32 CORE 2.x & 3.x ========
void setupPwmChannels() {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(PIN_LED, 5000, 8);
  ledcAttach(PIN_RGB_R, 5000, 8);
  ledcAttach(PIN_RGB_G, 5000, 8);
  ledcAttach(PIN_RGB_B, 5000, 8);
  ledcAttach(PIN_SERVO, 50, 16);
#if BUZZER_IS_PASSIVE
  ledcAttach(PIN_BUZZER, 2700, 10);
#endif
#else
  ledcSetup(0, 5000, 8);
  ledcAttachPin(PIN_LED, 0);
  ledcSetup(1, 5000, 8);
  ledcAttachPin(PIN_RGB_R, 1);
  ledcSetup(2, 5000, 8);
  ledcAttachPin(PIN_RGB_G, 2);
  ledcSetup(3, 5000, 8);
  ledcAttachPin(PIN_RGB_B, 3);
  ledcSetup(4, 50, 16);
  ledcAttachPin(PIN_SERVO, 4);
#if BUZZER_IS_PASSIVE
  ledcSetup(5, 2700, 10);
  ledcAttachPin(PIN_BUZZER, 5);
#endif
#endif
}

void writePwm8(uint8_t pin, uint8_t ch, uint8_t val) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  (void)ch;
  ledcWrite(pin, val);
#else
  (void)pin;
  ledcWrite(ch, val);
#endif
}

void writeServoAngle(int angle) {
  int clamped = constrain(angle, 0, 180);
  uint32_t duty = (uint32_t)map(clamped, 0, 180, 1638, 7864);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(PIN_SERVO, duty);
#else
  ledcWrite(4, duty);
#endif
}

// ======== DOI TUONG PHAN CUNG & MANG ========
Preferences rfidPrefs;
String savedRfidUids = "";
DHT dht(PIN_DHT, DHT_TYPE);
DHT dht22Fallback(PIN_DHT, DHT22);
bool dhtUse22Fallback = false;
#if HAS_MFRC522
MFRC522 rfid(PIN_RFID_SS, PIN_RFID_RST);
#endif
WebServer server(80);
WiFiClient wifiClient;
PubSubClient mqttClient(wifiClient);
bool serverStarted = false;
String mqttClientId = "";

// ======== TRANG THAI HE THONG & THIET BI ========
bool autoMode = true;
bool stateLight = false; // Relay GPIO 26 (he thong chieu sang)
bool stateFan = false;   // LED don GPIO 27 (mo phong quat)
int fanLedDutyPct = 100; // Do sang LED mo phong quat (0-100%)
bool stateDoor =
    false; // Servo SG90 GPIO 14 (true = mo 90 do, false = dong 0 do)
int servoAngle = 0;
int targetServoAngle = 0;
unsigned long lastServoStepMs = 0;
bool stateRgb = true;
String rgbColor = "#3B82F6"; // Xanh duong = cho / binh thuong
bool stateBuzzer = false;
int buzzerToneHz =
    2700; // Tan so cong huong keu to nhat cho coi thu dong (2000-3500Hz)
unsigned long lastSirenStepMs = 0;
bool sirenHighTone = true;
bool securityArmed = false;
bool alarmActive = false; // Tong hop canh bao (xam nhap / the la)

// ======== DU LIEU CAM BIEN ========
float lastTemp = 26.0;
float lastHum = 62.0;
int lastDistCm = 60;
bool lastMotion = true;
int lastLuxConv =
    0; // Quy uoc theo trang thai den Relay (800 khi bat, 0 khi tat)
String lastRfidUid = "A3:9F:12:C4";
bool lastRfidValid = true;
bool hasScannedPhysicalCard = false;

String lcdLine1 = "T:26C H:62% AUTO";
String lcdLine2 = "C:DG D:OF Q:OF";
String lcdCustomText = "";

// ======== TIMERS & ERROR COUNTERS ========
unsigned long lastSensorMs = 0;
unsigned long lastTelemetryMs = 0;
unsigned long lastWifiRetryMs = 0;
unsigned long lastMqttRetryMs = 0;
unsigned long lastDiagLogMs = 0;
unsigned long buzzerOffAtMs = 0;
unsigned long doorAutoCloseAtMs = 0;
unsigned long lastPresenceMs = 0;
unsigned long statusBannerUntilMs = 0;
unsigned long rgbOverrideUntilMs = 0;
unsigned long lastRfidScanMs = 0;
unsigned long lastRfidProbeMs = 0;
unsigned long lastRfidPollMs = 0;
unsigned long lastRfidHealthMs = 0;

bool wifiConnectPending = false;
bool rfidHardwareOk = false;
byte rfidVersionByte = 0x00;
byte rfidBootVer = 0x00;
byte rfidTxCtrl = 0x00;
byte rfidTMode = 0x00;
byte rfidSlowSpiVer = 0x00;
String rfidRstSense = "?";
String rfidMisoSense = "?";

int dhtFailCount = 0;
int ultrasonicFailCount = 0;
bool sensorFault = false;
bool dhtFaultAlertSent = false;
bool usFaultAlertSent = false;

// ======== HAM DIEU KHIEN PHAN CUNG ========
void writeRelayLight(bool on) {
  stateLight = on;
  lastLuxConv = stateLight ? 800 : 0;
  digitalWrite(PIN_RELAY,
               RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW));
}

void writeFanSimulatedLed(bool on) {
  stateFan = on;
  uint8_t pwm =
      stateFan ? (uint8_t)map(constrain(fanLedDutyPct, 10, 100), 0, 100, 0, 255)
               : 0;
  writePwm8(PIN_LED, 0, pwm);
}

void writeDoorServo(bool openDoor, int customAngle = -1) {
  if (customAngle >= 0 && customAngle <= 180) {
    targetServoAngle = customAngle;
  } else {
    targetServoAngle = openDoor ? 90 : 0;
  }
  stateDoor = targetServoAngle > 10;
  if (stateDoor) {
    doorAutoCloseAtMs = millis() + DOOR_AUTO_CLOSE_MS;
  } else {
    doorAutoCloseAtMs = 0;
  }
}

void updateDoorServoMotion() {
  if (servoAngle == targetServoAngle)
    return;
  unsigned long now = millis();
  if (now - lastServoStepMs < 15)
    return;
  lastServoStepMs = now;
  const int stepDeg = 3;
  if (servoAngle < targetServoAngle) {
    servoAngle = min(targetServoAngle, servoAngle + stepDeg);
  } else {
    servoAngle = max(targetServoAngle, servoAngle - stepDeg);
  }
  writeServoAngle(servoAngle);
}

void applyRgbHex(const String &hex, bool on) {
  int r = 0, g = 0, b = 0;
  if (on && hex.length() == 7 && hex.charAt(0) == '#') {
    long rgbVal = strtol(hex.substring(1).c_str(), NULL, 16);
    r = (rgbVal >> 16) & 0xFF;
    g = (rgbVal >> 8) & 0xFF;
    b = rgbVal & 0xFF;
  }
  if (RGB_COMMON_ANODE) {
    r = 255 - r;
    g = 255 - g;
    b = 255 - b;
  }
  writePwm8(PIN_RGB_R, 1, (uint8_t)r);
  writePwm8(PIN_RGB_G, 2, (uint8_t)g);
  writePwm8(PIN_RGB_B, 3, (uint8_t)b);
}

void syncStatusLedRgb() {
  if (alarmActive) {
    rgbColor = "#EF4444"; // Do = Canh bao / the khong hop le
    stateRgb = true;
  } else if (millis() < rgbOverrideUntilMs) {
    // Giu mau trang thai tam thoi (VD: Xanh la khi RFID hop le)
    stateRgb = true;
  } else {
    rgbColor = "#0066FF"; // Xanh duong = cho / binh thuong
    stateRgb = true;
  }
  applyRgbHex(rgbColor, stateRgb);
}

void applyBuzzerHardware(bool on, uint32_t freqHz = 0) {
#if BUZZER_IS_PASSIVE
  uint32_t f =
      on ? (freqHz > 0 ? freqHz : (uint32_t)constrain(buzzerToneHz, 300, 8000))
         : 0;
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWriteTone(PIN_BUZZER, f);
#else
  ledcWriteTone(5, f);
#endif
#else
  (void)freqHz;
  digitalWrite(PIN_BUZZER, on ? HIGH : LOW);
#endif
}

void beepShort(unsigned long durationMs, uint32_t customFreq = 0) {
  stateBuzzer = true;
  applyBuzzerHardware(true, customFreq);
  buzzerOffAtMs = millis() + durationMs;
}

void setBuzzerContinuous(bool on) {
  stateBuzzer = on;
  buzzerOffAtMs = 0;
  sirenHighTone = true;
  lastSirenStepMs = millis();
  applyBuzzerHardware(on);
}

void updateLcdScreen() {
  char line1Buf[17];
  snprintf(line1Buf, sizeof(line1Buf), "T:%dC H:%d%% %s", (int)round(lastTemp),
           (int)round(lastHum), autoMode ? "AUTO" : "MAN ");
  lcdLine1 = String(line1Buf);

  if (millis() < statusBannerUntilMs && lcdLine2.length() > 0) {
    // Giu thong bao tam thoi (RFID hoac canh bao dot nhap)
  } else if (lcdCustomText.length() > 0) {
    lcdLine2 = lcdCustomText.substring(0, 16);
  } else {
    char line2Buf[17];
    snprintf(line2Buf, sizeof(line2Buf), "C:%s D:%s Q:%s",
             stateDoor ? "MO " : "DG ", stateLight ? "ON " : "OF ",
             stateFan ? "ON" : "OF");
    lcdLine2 = String(line2Buf);
  }

  lcdPrintLine(0, lcdLine1);
  lcdPrintLine(1, lcdLine2);
}

// ======== MQTT PUBLISH ========
void publishTelemetry() {
  if (!mqttClient.connected())
    return;

  String cleanLcd2 = lcdLine2;
  cleanLcd2.replace("\"", "'");
  String cleanLcd1 = lcdLine1;
  cleanLcd1.replace("\"", "'");

  char payload[460];
  snprintf(payload, sizeof(payload),
           "{\"temp\":%.1f,\"hum\":%.1f,\"lux\":%d,\"motion\":%s,"
           "\"auto\":%s,\"light\":%s,\"fan\":%s,\"door\":%s,"
           "\"dist\":%d,\"uid\":\"%s\",\"rfidValid\":%s,\"alarm\":%s,"
           "\"security\":%s,\"sensorFault\":%s,\"lcd1\":\"%s\",\"lcd2\":\"%s\","
           "\"rssi\":%d,\"nodeId\":\"%s\"}",
           lastTemp, lastHum, lastLuxConv, lastMotion ? "true" : "false",
           autoMode ? "true" : "false", stateLight ? "true" : "false",
           stateFan ? "true" : "false", stateDoor ? "true" : "false",
           lastDistCm, lastRfidUid.c_str(), lastRfidValid ? "true" : "false",
           alarmActive ? "true" : "false", securityArmed ? "true" : "false",
           sensorFault ? "true" : "false", cleanLcd1.c_str(), cleanLcd2.c_str(),
           WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : -99, NODE_ID);

  mqttClient.publish(MQTT_TOPIC_TELEMETRY, payload);
}

void publishAlert(const char *alertType, const char *severity,
                  const char *message, const char *extraUid = "") {
  if (!mqttClient.connected())
    return;
  char payload[400];
  snprintf(payload, sizeof(payload),
           "{\"type\":\"%s\",\"severity\":\"%s\",\"message\":\"%s\","
           "\"uid\":\"%s\",\"valid\":%s,\"access\":\"%s\",\"door\":%s,"
           "\"temp\":%.1f,"
           "\"dist\":%d,\"device\":\"%s\",\"uptimeMs\":%lu}",
           alertType, severity, message, extraUid,
           lastRfidValid ? "true" : "false",
           lastRfidValid ? "granted" : "denied", stateDoor ? "true" : "false",
           lastTemp, lastDistCm, NODE_ID, millis());
  mqttClient.publish(MQTT_TOPIC_ALERT, payload);
}

// ======== DOC CAM BIEN & AN TOAN / TU DONG HOA ========
int readUltrasonicCm() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  long duration = pulseIn(PIN_ECHO, HIGH, 25000);
  if (duration <= 0) {
    ultrasonicFailCount++;
    return -1;
  }
  ultrasonicFailCount = 0;
  int cm = (int)(duration * 0.034 / 2.0);
  return constrain(cm, 2, 400);
}

void runLocalSafetyAndAutomation() {
  unsigned long now = millis();

  // 1. Che do Bao ve an ninh ngoai gio
  if (securityArmed && lastMotion && lastDistCm < 90) {
    if (!alarmActive) {
      Serial.printf("[ALARM] Phat hien chuyen dong %dcm trong che do Bao ve!\n",
                    lastDistCm);
      publishAlert("intruder", "critical",
                   "HC-SR04 phat hien nguoi trong che do Bao ve!");
    }
    alarmActive = true;
    setBuzzerContinuous(true);
    lcdLine2 = "CANH BAO DOTNHAP";
    statusBannerUntilMs = now + 4000;
    syncStatusLedRgb();
  }

  // 2. Tu dong hoa khi o AUTO MODE (khong chay khi dang bao dong xam nhap)
  if (autoMode && !securityArmed) {
    // HC-SR04 -> Relay 5V (He thong chieu sang)
    if (lastMotion) {
      lastPresenceMs = now;
      if (!stateLight) {
        writeRelayLight(true);
        Serial.printf(
            "[AUTO] HC-SR04=%dcm (<%dcm) -> Bat Relay Den (GPIO 26)\n",
            lastDistCm, MOTION_ON_CM);
      }
    } else if (lastDistCm > MOTION_OFF_CM && stateLight &&
               (now - lastPresenceMs >= EMPTY_LIGHT_DELAY_MS)) {
      writeRelayLight(false);
      Serial.printf("[AUTO] Phong trong %dcm -> Tat Relay Den (GPIO 26)\n",
                    lastDistCm);
    }

    // DHT11 -> LED don GPIO 27 (Mo phong quat theo nguong co dinh 28 C / 26.5
    // C)
    if (!stateFan && lastTemp >= TEMP_FAN_ON_C) {
      writeFanSimulatedLed(true);
      Serial.printf(
          "[AUTO] DHT11=%.1fC >= %.1fC -> Bat LED mo phong quat (GPIO 27)\n",
          lastTemp, TEMP_FAN_ON_C);
    } else if (stateFan && lastTemp < TEMP_FAN_OFF_C) {
      writeFanSimulatedLed(false);
      Serial.printf(
          "[AUTO] DHT11=%.1fC < %.1fC -> Tat LED mo phong quat (GPIO 27)\n",
          lastTemp, TEMP_FAN_OFF_C);
    }
  }

  syncStatusLedRgb();
}

void readSensors() {
  // Doc DHT11 (co fallback tu dong sang DHT22 neu dung cam bien trang DHT22)
  float t = dhtUse22Fallback ? dht22Fallback.readTemperature(false, true)
                             : dht.readTemperature(false, true);
  float h = dhtUse22Fallback ? dht22Fallback.readHumidity(false)
                             : dht.readHumidity(false);

  if (isnan(t) || isnan(h) || t < 0 || t > 60 || h < 0 || h > 100) {
    dhtFailCount++;
    int pinLvl = digitalRead(PIN_DHT);
    if (!dhtUse22Fallback && dhtFailCount == 3) {
      delay(60);
      float t22 = dht22Fallback.readTemperature(false, true);
      float h22 = dht22Fallback.readHumidity(false);
      if (!isnan(t22) && !isnan(h22) && t22 >= 10 && t22 <= 55 && h22 >= 15 &&
          h22 <= 98) {
        dhtUse22Fallback = true;
        dhtFailCount = 0;
        dhtFaultAlertSent = false;
        lastTemp = t22;
        lastHum = h22;
        Serial.printf("[DHT] Phat hien cam bien loai DHT22 -> Tu dong doc "
                      "T=%.1fC H=%.0f%%\n",
                      t22, h22);
      }
    }
    if (dhtFailCount > 0) {
      if (dhtFailCount == 1 || dhtFailCount % 5 == 0) {
        Serial.printf("[DHT] Loi doc cam bien (GPIO %d idle=%d)! Kiem tra "
                      "DATA/VCC/GND hoac dien tro keo len 4.7k-10k\n",
                      PIN_DHT, pinLvl);
      }
      if (dhtFailCount >= 3 && !dhtFaultAlertSent) {
        dhtFaultAlertSent = true;
        publishAlert("sensor_error", "warning",
                     "Loi doc du lieu DHT11 (kiem tra chan DATA GPIO 15, nguon "
                     "3.3V hoac keo len 4.7k-10k).");
      }
    }
  } else {
    dhtFailCount = 0;
    dhtFaultAlertSent = false;
    lastTemp = t;
    lastHum = h;
  }

  // Doc HC-SR04 co timeout an toan
  int dist = readUltrasonicCm();
  if (dist > 0) {
    usFaultAlertSent = false;
    lastDistCm = dist;
    lastMotion = lastDistCm < MOTION_ON_CM;
  } else {
    if (ultrasonicFailCount == 1 || ultrasonicFailCount % 5 == 0) {
      Serial.println("[HC-SR04] Timeout ECHO=0! Kiem tra TRIG=GPIO 16, "
                     "ECHO=GPIO 17 va nguon 5V");
    }
    if (ultrasonicFailCount >= 5 && !usFaultAlertSent) {
      usFaultAlertSent = true;
      publishAlert("sensor_error", "warning",
                   "HC-SR04 timeout qua 5 chu ky (kiem tra ECHO GPIO 17).");
    }
  }

  sensorFault = (dhtFailCount >= 3 || ultrasonicFailCount >= 5);

  runLocalSafetyAndAutomation();
  updateLcdScreen();

  if (millis() - lastDiagLogMs >= 4000) {
    lastDiagLogMs = millis();
    if (rfidHardwareOk) {
      Serial.printf("[DIAG] T=%.1fC H=%.0f%% Dist=%dcm Auto=%d Light=%d "
                    "FanLED=%d Door=%d LCD=%s(0x%02X) "
                    "RFID=OK(0x%02X,TxC=0x%02X,TM=0x%02X,RST=%d)\n",
                    lastTemp, lastHum, lastDistCm, autoMode, stateLight,
                    stateFan, stateDoor, lcdFound ? "OK" : "ERR", lcdAddr,
                    rfidVersionByte, rfidTxCtrl, rfidTMode, PIN_RFID_RST);
    } else {
      Serial.printf("[DIAG] T=%.1fC H=%.0f%% Dist=%dcm Auto=%d Light=%d "
                    "FanLED=%d Door=%d LCD=%s(0x%02X) "
                    "RFID=ERR(0x%02X,boot=0x%02X,RST=%d,R4=%s,MISO=%s,BB=0x%02X)\n",
                    lastTemp, lastHum, lastDistCm, autoMode, stateLight,
                    stateFan, stateDoor, lcdFound ? "OK" : "ERR", lcdAddr,
                    rfidVersionByte, rfidBootVer, PIN_RFID_RST,
                    rfidRstSense.c_str(), rfidMisoSense.c_str(),
                    rfidSlowSpiVer);
    }
  }
}

bool isUidAuthorized(const String &uidUpper) {
#if RFID_ALLOW_ANY_CARD
  (void)uidUpper;
  return true;
#else
  for (int i = 0; i < NUM_AUTH_UIDS; i++) {
    if (uidUpper == String(AUTHORIZED_UIDS[i]))
      return true;
  }
  if (savedRfidUids.length() > 0 &&
      savedRfidUids.indexOf("|" + uidUpper + "|") >= 0) {
    return true;
  }
  return false;
#endif
}

bool addAuthorizedUid(String uidRaw) {
  uidRaw.trim();
  uidRaw.toUpperCase();
  if (uidRaw.length() < 4 || uidRaw == "--")
    return false;
  if (savedRfidUids.indexOf("|" + uidRaw + "|") < 0) {
    if (savedRfidUids.length() == 0)
      savedRfidUids = "|";
    savedRfidUids += uidRaw + "|";
    rfidPrefs.begin("smartoffice", false);
    rfidPrefs.putString("uids", savedRfidUids);
    rfidPrefs.end();
  }
  return true;
}

String classifyInputPull(uint8_t pin) {
  pinMode(pin, INPUT_PULLDOWN);
  delay(2);
  int pd = digitalRead(pin);
  pinMode(pin, INPUT_PULLUP);
  delay(2);
  int pu = digitalRead(pin);
  if (pd == 0 && pu == 0)
    return "GND";
  if (pd == 0 && pu == 1)
    return "FLT";
  if (pd == 1 && pu == 1)
    return "HI";
  return "INV";
}

uint8_t softSpiTransfer(uint8_t tx) {
  uint8_t rx = 0;
  for (int bit = 7; bit >= 0; bit--) {
    digitalWrite(23, (tx >> bit) & 1);
    delayMicroseconds(6);
    digitalWrite(18, HIGH);
    delayMicroseconds(6);
    rx = (uint8_t)((rx << 1) | (digitalRead(19) ? 1 : 0));
    delayMicroseconds(6);
    digitalWrite(18, LOW);
  }
  return rx;
}

byte softSpiReadVersionReg() {
  SPI.end();
  pinMode(PIN_RFID_SS, OUTPUT);
  digitalWrite(PIN_RFID_SS, HIGH);
  rfidMisoSense = classifyInputPull(19);
  rfidRstSense = classifyInputPull(PIN_RFID_RST);

  pinMode(PIN_RFID_RST, OUTPUT);
  digitalWrite(PIN_RFID_RST, HIGH);
  pinMode(18, OUTPUT);
  digitalWrite(18, LOW);
  pinMode(23, OUTPUT);
  digitalWrite(23, LOW);
  pinMode(19, INPUT);
  delayMicroseconds(50);

  // Doc VersionReg (0x37 << 1 | 0x80 = 0xEE) o toc do ~40 kHz
  digitalWrite(PIN_RFID_SS, LOW);
  delayMicroseconds(10);
  softSpiTransfer(0xEE);
  byte ver = softSpiTransfer(0x00);
  digitalWrite(PIN_RFID_SS, HIGH);

  SPI.begin(18, 19, 23, PIN_RFID_SS);
  return ver;
}

void ensureRfidAntennaReady(bool logRecovery) {
  rfidVersionByte = rfid.PCD_ReadRegister(rfid.VersionReg);
  if (rfidVersionByte == 0x00 || rfidVersionByte == 0xFF) {
    rfidHardwareOk = false;
    rfidTxCtrl = 0x00;
    rfidTMode = 0x00;
    return;
  }
  rfidTxCtrl = rfid.PCD_ReadRegister(rfid.TxControlReg);
  rfidTMode = rfid.PCD_ReadRegister(rfid.TModeReg);
  if ((rfidTxCtrl & 0x03) != 0x03 || rfidTMode != 0x80) {
    byte prevTx = rfidTxCtrl;
    byte prevTm = rfidTMode;
    rfid.PCD_Init();
    pinMode(PIN_RFID_RST, OUTPUT);
    digitalWrite(PIN_RFID_RST, HIGH);
    delay(20);
    rfidTxCtrl = rfid.PCD_ReadRegister(rfid.TxControlReg);
    rfidTMode = rfid.PCD_ReadRegister(rfid.TModeReg);
    if (logRecovery) {
      Serial.printf("[RFID] Khoi phuc anten RC522 (TxC:0x%02X->0x%02X, "
                    "TM:0x%02X->0x%02X)\n",
                    prevTx, rfidTxCtrl, prevTm, rfidTMode);
    }
  }
  rfidHardwareOk = true;
}

void checkRfidCard() {
#if HAS_MFRC522
  if (!rfidHardwareOk) {
    if (millis() - lastRfidProbeMs >= 4000) {
      lastRfidProbeMs = millis();
      rfid.PCD_Init();
      pinMode(PIN_RFID_RST, OUTPUT);
      digitalWrite(PIN_RFID_RST, HIGH);
      delay(50);
      rfidVersionByte = rfid.PCD_ReadRegister(rfid.VersionReg);
      if (rfidVersionByte == 0x00 || rfidVersionByte == 0xFF) {
        digitalWrite(PIN_RFID_RST, LOW);
        delay(5);
        rfid.PCD_Init();
        pinMode(PIN_RFID_RST, OUTPUT);
        digitalWrite(PIN_RFID_RST, HIGH);
        delay(60);
        rfidVersionByte = rfid.PCD_ReadRegister(rfid.VersionReg);
      }
      if (rfidVersionByte == 0x00 || rfidVersionByte == 0xFF) {
        rfidSlowSpiVer = softSpiReadVersionReg();
      }
      rfidHardwareOk = (rfidVersionByte != 0x00 && rfidVersionByte != 0xFF);
      if (rfidHardwareOk) {
        rfidTxCtrl = rfid.PCD_ReadRegister(rfid.TxControlReg);
        rfidTMode = rfid.PCD_ReadRegister(rfid.TModeReg);
        Serial.printf("[RFID] Da phat hien lai MFRC522 (Ver=0x%02X, "
                      "TxC=0x%02X, TM=0x%02X) -> San sang quet the!\n",
                      rfidVersionByte, rfidTxCtrl, rfidTMode);
      }
    }
    return;
  }
  unsigned long now = millis();
  if (now - lastRfidHealthMs >= 2000) {
    lastRfidHealthMs = now;
    ensureRfidAntennaReady(true);
    if (!rfidHardwareOk)
      return;
  }
  if (now - lastRfidScanMs < RFID_DEBOUNCE_MS)
    return;
  if (now - lastRfidPollMs < 35)
    return;
  lastRfidPollMs = now;
  if (!rfid.PICC_IsNewCardPresent()) {
    return;
  }
  if (!rfid.PICC_ReadCardSerial()) {
    Serial.println("[RFID] Phat hien tin hieu the nhung doc UID that bai - "
                   "giu sat the vao giua anten ~1s!");
    return;
  }
  lastRfidScanMs = now;

  String uidStr = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (i > 0)
      uidStr += ":";
    if (rfid.uid.uidByte[i] < 0x10)
      uidStr += "0";
    uidStr += String(rfid.uid.uidByte[i], HEX);
  }
  uidStr.toUpperCase();
  lastRfidUid = uidStr;
  hasScannedPhysicalCard = true;

  bool matched = isUidAuthorized(uidStr);
  lastRfidValid = matched;

  Serial.printf("[RFID] UID=%s -> %s\n", uidStr.c_str(),
                matched ? "HOP LE (MO CUA SERVO)" : "CHUA DANG KY (TU CHOI)");
  if (!matched) {
    Serial.printf("[RFID] Muon the '%s' mo duoc cua, go 'RFID:ADD' vao Serial "
                  "Monitor (115200)!\n",
                  uidStr.c_str());
  }

  if (matched) {
    securityArmed = false;
    alarmActive = false;
    setBuzzerContinuous(false);
    writeDoorServo(true);
    rgbColor = "#10B981"; // Xanh la = RFID hop le
    rgbOverrideUntilMs = millis() + 3000;
    applyRgbHex(rgbColor, true);
    lcdLine2 = "MO CUA: HOP LE  ";
    statusBannerUntilMs = millis() + 3000;
    beepShort(220);
    publishAlert("rfid", "info", "The RFID hop le - Da mo cua Servo SG90.",
                 uidStr.c_str());
  } else {
    alarmActive = true;
    rgbColor = "#EF4444"; // Do = RFID khong hop le
    rgbOverrideUntilMs = millis() + 3000;
    applyRgbHex(rgbColor, true);
    lcdLine2 = ("LA:" + uidStr).substring(0, 16);
    statusBannerUntilMs = millis() + 3000;
    beepShort(1500);
    publishAlert("rfid", "danger",
                 "Phat hien the RFID chua dang ky - Tu choi mo cua!",
                 uidStr.c_str());
  }

  updateLcdScreen();
  publishTelemetry();
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
#endif
}

// ======== PARSER JSON AN TOAN ========
bool isJsonEnvelope(const String &raw) {
  String s = raw;
  s.trim();
  return s.startsWith("{") && s.endsWith("}");
}

bool hasJsonKey(const String &body, const char *key) {
  String pattern = String("\"") + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0)
    return false;
  return body.indexOf(':', idx + pattern.length()) >= 0;
}

bool extractJsonBool(const String &body, const char *key, bool fallback) {
  String pattern = String("\"") + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0)
    return fallback;
  int colon = body.indexOf(':', idx + pattern.length());
  if (colon < 0)
    return fallback;
  String tail = body.substring(colon + 1);
  tail.trim();
  if (tail.startsWith("true"))
    return true;
  if (tail.startsWith("false"))
    return false;
  return fallback;
}

int extractJsonInt(const String &body, const char *key, int fallback) {
  String pattern = String("\"") + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0)
    return fallback;
  int colon = body.indexOf(':', idx + pattern.length());
  if (colon < 0)
    return fallback;
  String tail = body.substring(colon + 1);
  tail.trim();
  int endIdx = 0;
  while (endIdx < (int)tail.length() &&
         (isDigit(tail[endIdx]) || (endIdx == 0 && tail[endIdx] == '-'))) {
    endIdx++;
  }
  if (endIdx == 0)
    return fallback;
  return tail.substring(0, endIdx).toInt();
}

String extractJsonString(const String &body, const char *key,
                         const String &fallback) {
  String pattern = String("\"") + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0)
    return fallback;
  int colon = body.indexOf(':', idx + pattern.length());
  if (colon < 0)
    return fallback;
  int q1 = body.indexOf('"', colon + 1);
  if (q1 < 0)
    return fallback;
  int q2 = body.indexOf('"', q1 + 1);
  if (q2 < 0)
    return fallback;
  return body.substring(q1 + 1, q2);
}

// ======== XU LY LENH DIEU KHIEN CHUNG (MQTT & HTTP) ========
void applyControlJson(const String &body, const char *sourceTag) {
  if (!isJsonEnvelope(body)) {
    Serial.printf("[%s] Bo qua JSON khong hop le\n", sourceTag);
    return;
  }

  bool changed = false;

  // 1. Chuyen che do Auto/Manual
  if (hasJsonKey(body, "auto")) {
    bool nextAuto = extractJsonBool(body, "auto", autoMode);
    if (nextAuto != autoMode) {
      autoMode = nextAuto;
      changed = true;
      Serial.printf("[%s] Chuyen che do -> %s\n", sourceTag,
                    autoMode ? "AUTO" : "MANUAL");
      if (autoMode) {
        runLocalSafetyAndAutomation();
      }
    }
  }

  // 2. Dinh dang MQTT chuan (smartoffice_vn_2026/control): light, fan, door,
  // lcd, security
  if (hasJsonKey(body, "light")) {
    bool nextLight = extractJsonBool(body, "light", stateLight);
    if (!autoMode) {
      writeRelayLight(nextLight);
      changed = true;
    } else {
      Serial.printf("[%s] Bo qua lenh light vi dang o AUTO mode\n", sourceTag);
    }
  }

  if (hasJsonKey(body, "fan")) {
    bool nextFan = extractJsonBool(body, "fan", stateFan);
    if (!autoMode) {
      writeFanSimulatedLed(nextFan);
      changed = true;
    } else {
      Serial.printf("[%s] Bo qua lenh fan vi dang o AUTO mode\n", sourceTag);
    }
  }

  if (hasJsonKey(body, "door")) {
    bool nextDoor = extractJsonBool(body, "door", stateDoor);
    writeDoorServo(nextDoor);
    changed = true;
  }

  if (hasJsonKey(body, "lcd")) {
    String msg = extractJsonString(body, "lcd", "");
    msg.trim();
    lcdCustomText = msg.substring(0, 16);
    changed = true;
  }

  if (hasJsonKey(body, "security")) {
    securityArmed = extractJsonBool(body, "security", securityArmed);
    if (!securityArmed) {
      alarmActive = false;
      setBuzzerContinuous(false);
    }
    changed = true;
  }

  // 3. Tuong thich nguoc format HTTP cu (deviceType / pin / state / value /
  // color / text)
  String devType = extractJsonString(body, "deviceType", "");
  if (devType.length() > 0 || hasJsonKey(body, "pin")) {
    int pin = extractJsonInt(body, "pin", -1);
    bool nextState = extractJsonBool(body, "state", true);
    int val = extractJsonInt(body, "value", -1);
    String cmdMode = extractJsonString(body, "mode", "");

    if (cmdMode == "security" || devType == "security") {
      securityArmed = nextState;
      if (!securityArmed) {
        alarmActive = false;
        setBuzzerContinuous(false);
      }
      changed = true;
    } else if (devType == "relay" || pin == PIN_RELAY || devType == "light") {
      autoMode = false;
      writeRelayLight(nextState);
      changed = true;
    } else if (devType == "led" || pin == PIN_LED || devType == "fan") {
      autoMode = false;
      if (val > 0 && val <= 100)
        fanLedDutyPct = val;
      writeFanSimulatedLed(nextState);
      changed = true;
    } else if (devType == "servo" || pin == PIN_SERVO || devType == "door") {
      writeDoorServo(nextState, val);
      changed = true;
    } else if (devType == "buzzer" || pin == PIN_BUZZER) {
      setBuzzerContinuous(nextState);
      alarmActive = nextState;
      changed = true;
    } else if (devType == "rgb" || pin == PIN_RGB_R) {
      stateRgb = nextState;
      String col = extractJsonString(body, "color", "");
      if (col.length() == 7) {
        rgbColor = col;
        rgbOverrideUntilMs = millis() + 4000;
      }
      applyRgbHex(rgbColor, stateRgb);
      changed = true;
    } else if (devType == "lcd" || pin == 21) {
      String msg = extractJsonString(body, "text", "");
      msg.trim();
      lcdCustomText = msg.substring(0, 16);
      changed = true;
    }
  }

  if (changed) {
    updateLcdScreen();
    publishTelemetry(); // Xac nhan trang thai thuc te sau khi nhan lenh
  }
}

void mqttCallback(char *topic, byte *payload, unsigned int length) {
  String msg = "";
  msg.reserve(length + 1);
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }
  Serial.printf("[MQTT RX] %s -> %s\n", topic, msg.c_str());
  if (String(topic) == String(MQTT_TOPIC_CONTROL)) {
    applyControlJson(msg, "MQTT");
  }
}

void ensureMqttConnected() {
  if (WiFi.status() != WL_CONNECTED)
    return;
  if (mqttClient.connected())
    return;
  if (millis() - lastMqttRetryMs < 10000)
    return;
  lastMqttRetryMs = millis();

  if (mqttClientId.length() == 0) {
    uint32_t chipTail = (uint32_t)(ESP.getEfuseMac() & 0xFFFF);
    mqttClientId = String("SmartOffice_ESP32_") + String(chipTail, HEX);
  }

  Serial.printf("[MQTT] Ket noi toi %s:%d (%s)... ", MQTT_BROKER, MQTT_PORT,
                mqttClientId.c_str());
  if (mqttClient.connect(mqttClientId.c_str())) {
    Serial.println("THANH CONG");
    mqttClient.subscribe(MQTT_TOPIC_CONTROL);
    publishTelemetry();
  } else {
    Serial.printf("THAT BAI (rc=%d)\n", mqttClient.state());
  }
}

// ======== HTTP LAN SERVER (GIU NGUYEN TUONG THICH CHE DO HTTP) ========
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

void handleStatus() {
  addCorsHeaders();
  int powerWatts = (stateLight ? 60 : 0) + (stateFan ? 35 : 0) +
                   (stateRgb ? 5 : 0) + (stateDoor ? 8 : 0) +
                   (stateBuzzer ? 4 : 0) + 4;

  char json[820];
  snprintf(json, sizeof(json),
           "{\"nodeId\":\"%s\",\"firmwareVersion\":\"%s\","
           "\"temp\":%.1f,\"hum\":%.1f,\"lux\":%d,\"motion\":%s,"
           "\"auto\":%s,\"light\":%s,\"fan\":%s,\"door\":%s,"
           "\"temperature\":%.1f,\"humidity\":%.0f,\"distanceCm\":%d,"
           "\"lightPercent\":%d,"
           "\"lastRfidUid\":\"%s\",\"lastRfidValid\":%s,\"securityArmed\":%s,"
           "\"alarmActive\":%s,\"sensorFault\":%s,\"lcdLine1\":\"%s\","
           "\"lcdLine2\":\"%s\","
           "\"powerWatts\":%d,\"rssi\":%d,\"mqttConnected\":%s,"
           "\"ledBrightness\":%d,\"rgbColor\":\"%s\",\"servoAngle\":%d,"
           "\"relays\":{\"light\":%s,\"fan\":%s,\"relay\":%s,\"led\":%s,"
           "\"rgb\":%s,\"servo\":%s,\"buzzer\":%s}}",
           NODE_ID, FW_VER, lastTemp, lastHum, lastLuxConv,
           lastMotion ? "true" : "false", autoMode ? "true" : "false",
           stateLight ? "true" : "false", stateFan ? "true" : "false",
           stateDoor ? "true" : "false", lastTemp, lastHum, lastDistCm,
           stateLight ? 100 : 0, lastRfidUid.c_str(),
           lastRfidValid ? "true" : "false", securityArmed ? "true" : "false",
           alarmActive ? "true" : "false", sensorFault ? "true" : "false",
           lcdLine1.c_str(), lcdLine2.c_str(), powerWatts,
           WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : -99,
           mqttClient.connected() ? "true" : "false", fanLedDutyPct,
           rgbColor.c_str(), servoAngle, stateLight ? "true" : "false",
           stateFan ? "true" : "false", stateLight ? "true" : "false",
           stateFan ? "true" : "false", stateRgb ? "true" : "false",
           stateDoor ? "true" : "false", stateBuzzer ? "true" : "false");

  server.send(200, "application/json", json);
}

void handleControl() {
  addCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(204, "text/plain", "");
    return;
  }
  String body = server.arg("plain");
  applyControlJson(body, "HTTP");
  server.send(200, "application/json", "{\"ok\":true}");
}

// ======== WI-FI (NON-BLOCKING), TEST PHAN CUNG & SERIAL ========
void runHardwareSelfTest(bool verbose) {
  if (verbose)
    Serial.println("[TEST] Bat dau kiem tra LED don, RGB & Buzzer...");

  // 1. Chop tat LED don (GPIO 27)
  writePwm8(PIN_LED, 0, 255);
  delay(250);
  writeFanSimulatedLed(stateFan);

  // 2. Thu 3 mau RGB (Red -> Green -> Blue)
  applyRgbHex("#FF0000", true);
  delay(200);
  applyRgbHex("#00FF00", true);
  delay(200);
  applyRgbHex("#0000FF", true);
  delay(200);
  syncStatusLedRgb();

  // 3. Bip coi Buzzer (GPIO 25)
  applyBuzzerHardware(true);
  delay(220);
  applyBuzzerHardware(false);

  // 4. Xoay thu Servo SG90 (GPIO 14) muot nhu mo/dong cua: 0 -> 90 -> 0 do
  if (verbose)
    Serial.println("[TEST] Xoay thu Servo SG90 (GPIO 14: 0 -> 90 -> 0 do)...");
  for (int a = 0; a <= 90; a += 3) {
    writeServoAngle(a);
    delay(15);
  }
  delay(250);
  int restAngle = stateDoor ? 90 : 0;
  for (int a = 90; a >= restAngle; a -= 3) {
    writeServoAngle(a);
    delay(15);
  }
  servoAngle = restAngle;
  targetServoAngle = restAngle;

  if (verbose) {
    Serial.printf("[TEST] LCD=%s (0x%02X) | RFID=%s (VersionReg=0x%02X) | "
                  "Buzzer=%s(%dHz)\n",
                  lcdFound ? "OK" : "NOT_FOUND", lcdAddr,
                  rfidHardwareOk ? "OK" : "LOI_KET_NOI", rfidVersionByte,
                  BUZZER_IS_PASSIVE ? "THU_DONG" : "CHU_DONG", buzzerToneHz);
    Serial.println("[TEST] Lenh: TEST | PASSIVE_TEST | BUZZ:2700 | DOOR:OPEN | "
                   "RFID:ADD | STATUS");
  }
}

void onWiFiConnectedServices() {
  Serial.println("\n[WIFI] Da ket noi!");
  Serial.print("[WIFI] IP ESP32: ");
  Serial.println(WiFi.localIP());
  lcdLine2 = WiFi.localIP().toString().substring(0, 16);
  statusBannerUntilMs = millis() + 3000;
  updateLcdScreen();

  if (!serverStarted) {
    server.on("/api/status", HTTP_GET, handleStatus);
    server.on("/api/status", HTTP_OPTIONS, handleCorsPreflight);
    server.on("/api/control", HTTP_POST, handleControl);
    server.on("/api/control", HTTP_OPTIONS, handleCorsPreflight);
    server.begin();
    serverStarted = true;
    Serial.println("[HTTP] Server san sang tren cong 80");
  }

  wifiClient.setTimeout(5);
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setSocketTimeout(5);
  mqttClient.setBufferSize(512);
  mqttClient.setCallback(mqttCallback);
}

void startWiFiAndServer() {
  if (wifiSsid == "TEN_WIFI_CUA_BAN") {
    Serial.println("[WIFI] Chua doi WIFI_SSID/WIFI_PASS (van quet RFID/cam "
                   "bien binh thuong). Gui Serial: WIFI:TenWiFi,MatKhau");
    lcdLine2 = "CHUA CAI WI-FI  ";
    updateLcdScreen();
    wifiConnectPending = false;
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
  wifiConnectPending = true;
  Serial.printf("[WIFI] Dang ket noi nen toi '%s'...\n", wifiSsid.c_str());
}

void handleSerialCommands() {
  if (!Serial.available())
    return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line.startsWith("WIFI:")) {
    String rest = line.substring(5);
    int comma = rest.indexOf(',');
    if (comma > 0) {
      wifiSsid = rest.substring(0, comma);
      wifiPass = rest.substring(comma + 1);
      wifiSsid.trim();
      wifiPass.trim();
      Serial.printf("[SERIAL] Cap nhat Wi-Fi: %s\n", wifiSsid.c_str());
      WiFi.disconnect(true);
      serverStarted = false;
      startWiFiAndServer();
    }
  } else if (line == "TEST") {
    runHardwareSelfTest(true);
  } else if (line == "PASSIVE_TEST") {
    Serial.println("[TEST] Quet tan so coi thu dong (nghe xem tan so nao keu "
                   "TO NHAT roi go BUZZ:<tan_so>)...");
    const int freqs[] = {1500, 2000, 2400, 2700, 3100, 3600};
    for (int i = 0; i < 6; i++) {
      Serial.printf("[TEST] Dang phat %d Hz...\n", freqs[i]);
      applyBuzzerHardware(true, freqs[i]);
      delay(350);
      applyBuzzerHardware(false);
      delay(90);
    }
    applyBuzzerHardware(stateBuzzer);
  } else if (line.startsWith("BUZZ:")) {
    int f = constrain(line.substring(5).toInt(), 300, 8000);
    buzzerToneHz = f;
    rfidPrefs.begin("smartoffice", false);
    rfidPrefs.putInt("buzzHz", buzzerToneHz);
    rfidPrefs.end();
    Serial.printf("[BUZZER] Da dat & luu tan so coi thu dong = %d Hz\n",
                  buzzerToneHz);
    beepShort(350, buzzerToneHz);
  } else if (line == "DOOR:OPEN" || line == "SERVO:TEST") {
    Serial.println("[SERVO] Mo cua SG90 (90 do, tu dong sau 5s)...");
    writeDoorServo(true);
    updateLcdScreen();
    publishTelemetry();
  } else if (line == "DOOR:CLOSE") {
    Serial.println("[SERVO] Dong cua SG90 (0 do)...");
    writeDoorServo(false);
    updateLcdScreen();
    publishTelemetry();
  } else if (line == "RFID:ADD") {
    if (hasScannedPhysicalCard && addAuthorizedUid(lastRfidUid)) {
      Serial.printf("[RFID] Da luu UID '%s' vao Flash -> Mo cua SG90!\n",
                    lastRfidUid.c_str());
      alarmActive = false;
      setBuzzerContinuous(false);
      writeDoorServo(true);
      rgbColor = "#10B981";
      rgbOverrideUntilMs = millis() + 3000;
      applyRgbHex(rgbColor, true);
      lcdLine2 = "DA LUU & MO CUA ";
      statusBannerUntilMs = millis() + 3000;
      beepShort(150);
      updateLcdScreen();
      publishTelemetry();
    } else {
      Serial.println("[RFID] Chua co the nao duoc quet! Hay quet the vao RC522 "
                     "truoc roi go RFID:ADD");
    }
  } else if (line.startsWith("RFID:ADD:")) {
    String uid = line.substring(9);
    if (addAuthorizedUid(uid)) {
      uid.trim();
      uid.toUpperCase();
      Serial.printf("[RFID] Da luu UID '%s' vao Flash!\n", uid.c_str());
    } else {
      Serial.println("[RFID] UID khong hop le (vi du: RFID:ADD:A3:9F:12:C4)");
    }
  } else if (line == "RFID:LIST") {
    Serial.print("[RFID] Mac dinh: ");
    for (int i = 0; i < NUM_AUTH_UIDS; i++) {
      Serial.print(AUTHORIZED_UIDS[i]);
      Serial.print(" ");
    }
    Serial.printf("\n[RFID] Da luu them: %s\n", savedRfidUids.length() > 0
                                                    ? savedRfidUids.c_str()
                                                    : "(trong)");
  } else if (line == "RFID:CLEAR") {
    savedRfidUids = "";
    rfidPrefs.begin("smartoffice", false);
    rfidPrefs.remove("uids");
    rfidPrefs.end();
    Serial.println("[RFID] Da xoa danh sach UID luu them.");
  } else if (line == "IP" || line == "STATUS") {
    Serial.printf("[INFO] WiFi=%d IP=%s MQTT=%d T=%.1f H=%.1f Dist=%dcm "
                  "Auto=%d Light=%d Fan=%d Door=%d LCD=%s(0x%02X) "
                  "RFID=%s(0x%02X,boot=0x%02X,RST=%d)\n",
                  WiFi.status(), WiFi.localIP().toString().c_str(),
                  mqttClient.connected(), lastTemp, lastHum, lastDistCm,
                  autoMode, stateLight, stateFan, stateDoor,
                  lcdFound ? "OK" : "ERR", lcdAddr,
                  rfidHardwareOk ? "OK" : "ERR", rfidVersionByte, rfidBootVer,
                  PIN_RFID_RST);
  }
}

// ======== SETUP & LOOP ========
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== KHOI DONG SMARTOFFICE ESP32 ===");

  // Khoi tao RC522 ngay dau setup: thu thu tu giong het sketch test truoc,
  // neu chua nhan moi xung reset cung RST va do chan SPI cham
  SPI.begin(18, 19, 23, PIN_RFID_SS);
#if HAS_MFRC522
  rfid.PCD_Init();
  pinMode(PIN_RFID_RST, OUTPUT);
  digitalWrite(PIN_RFID_RST, HIGH);
  delay(100);
  rfidVersionByte = rfid.PCD_ReadRegister(rfid.VersionReg);
  if (rfidVersionByte == 0x00 || rfidVersionByte == 0xFF) {
    digitalWrite(PIN_RFID_RST, LOW);
    delay(10);
    rfid.PCD_Init();
    pinMode(PIN_RFID_RST, OUTPUT);
    digitalWrite(PIN_RFID_RST, HIGH);
    delay(100);
    rfidVersionByte = rfid.PCD_ReadRegister(rfid.VersionReg);
  }
  if (rfidVersionByte == 0x00 || rfidVersionByte == 0xFF) {
    rfid.PCD_Reset();
    delay(50);
    rfidVersionByte = rfid.PCD_ReadRegister(rfid.VersionReg);
  }
  if (rfidVersionByte == 0x00 || rfidVersionByte == 0xFF) {
    rfidSlowSpiVer = softSpiReadVersionReg();
  }
  rfidBootVer = rfidVersionByte;
  rfidHardwareOk = (rfidVersionByte != 0x00 && rfidVersionByte != 0xFF);
  if (rfidHardwareOk) {
    rfidTxCtrl = rfid.PCD_ReadRegister(rfid.TxControlReg);
    rfidTMode = rfid.PCD_ReadRegister(rfid.TModeReg);
    Serial.printf("[RFID] MFRC522 san sang! Ver=0x%02X TxC=0x%02X TM=0x%02X "
                  "(SS=%d, RST=%d)\n",
                  rfidVersionByte, rfidTxCtrl, rfidTMode, PIN_RFID_SS,
                  PIN_RFID_RST);
  } else {
    Serial.printf(
        "[RFID] LOI: Khong giao tiep duoc MFRC522 (VersionReg=0x%02X)! Kiem "
        "tra day 3.3V, GND, SS=%d, SCK=18, MOSI=23, MISO=19, RST=%d\n",
        rfidVersionByte, PIN_RFID_SS, PIN_RFID_RST);
  }
#else
  Serial.println("[RFID] Chua cai thu vien MFRC522 (cai trong Library Manager "
                 "de doc the)");
#endif

  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_RELAY, OUTPUT);
#if !BUZZER_IS_PASSIVE
  pinMode(PIN_BUZZER, OUTPUT);
#endif

  setupPwmChannels();
  writeRelayLight(false);
  writeFanSimulatedLed(false);
  applyBuzzerHardware(false);
  servoAngle = 0;
  targetServoAngle = 0;
  writeServoAngle(0);
  stateDoor = false;
  doorAutoCloseAtMs = 0;
  syncStatusLedRgb();

  dht.begin();
  dht22Fallback.begin();
  lcdInitNative();
  if (lcdFound) {
    Serial.printf("[LCD] Tim thay LCD 16x2 I2C tai 0x%02X\n", lcdAddr);
    lcdPrintLine(0, "SmartOffice P301");
    lcdPrintLine(1, "Khoi dong...    ");
  } else {
    Serial.println(
        "[LCD] Chua phat hien LCD I2C (kiem tra SDA=21, SCL=22, nguon 5V)");
  }

  rfidPrefs.begin("smartoffice", true);
  savedRfidUids = rfidPrefs.getString("uids", "");
  int savedHz = rfidPrefs.getInt("buzzHz", 2700);
  if (savedHz >= 300 && savedHz <= 8000)
    buzzerToneHz = savedHz;
  rfidPrefs.end();

  // Tu kiem tra nhanh LED don + LED RGB + Buzzer khi vua bat nguon
  runHardwareSelfTest(true);

#if HAS_MFRC522
  ensureRfidAntennaReady(true);
#endif

  lastPresenceMs = millis();
  startWiFiAndServer();
}

void loop() {
  unsigned long now = millis();

  handleSerialCommands();
  if (serverStarted) {
    server.handleClient();
  }

  if (wifiSsid != "TEN_WIFI_CUA_BAN") {
    if (WiFi.status() == WL_CONNECTED) {
      if (wifiConnectPending) {
        wifiConnectPending = false;
        onWiFiConnectedServices();
      }
      ensureMqttConnected();
      mqttClient.loop();
    } else if (now - lastWifiRetryMs >= 15000) {
      lastWifiRetryMs = now;
      startWiFiAndServer();
    }
  }

  checkRfidCard();
  updateDoorServoMotion();

  // Hieu ung coi 2 tan so (ti-te) khi dang bao dong xam nhap / the la
  if (stateBuzzer && alarmActive && (now - lastSirenStepMs >= 180)) {
    lastSirenStepMs = now;
    sirenHighTone = !sirenHighTone;
    uint32_t lowHz = buzzerToneHz > 700 ? (uint32_t)(buzzerToneHz - 600)
                                        : (uint32_t)buzzerToneHz;
    applyBuzzerHardware(true, sirenHighTone ? (uint32_t)buzzerToneHz : lowHz);
  }

  // Tu dong tat coi sau khoang beep ngan (khong tat neu dang bao dong xam nhap)
  if (buzzerOffAtMs > 0 && now >= buzzerOffAtMs) {
    buzzerOffAtMs = 0;
    if (!(securityArmed && lastMotion)) {
      stateBuzzer = false;
      alarmActive = false;
      applyBuzzerHardware(false);
      syncStatusLedRgb();
    }
  }

  // Tu dong dong cua Servo SG90 sau thoi gian cau hinh
  if (doorAutoCloseAtMs > 0 && now >= doorAutoCloseAtMs) {
    doorAutoCloseAtMs = 0;
    if (stateDoor) {
      writeDoorServo(false);
      updateLcdScreen();
      publishTelemetry();
      Serial.println(
          "[DOOR] Het thoi gian cho -> Tu dong dong cua Servo SG90 (0 do)");
    }
  }

  // Doc cam bien & chay logic tu dong moi 2.5s (tranh trung moc MIN_INTERVAL
  // 2000ms cua DHT)
  if (now - lastSensorMs >= 2500) {
    lastSensorMs = now;
    readSensors();
  }

  // Gui MQTT Telemetry dinh ky moi 2.5s
  if (mqttClient.connected() && (now - lastTelemetryMs >= 2500)) {
    lastTelemetryMs = now;
    publishTelemetry();
  }
}
