import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { RGB_COLOR_PRESETS } from '@/data/mock-office';
import { SmartDevice } from '@/types/office';
import { showAlert } from '@/utils/alert';
import { StatusBadge } from './badge';
import { Card } from './card';

interface DeviceCardProps {
  device: SmartDevice;
}

const DEVICE_META: Record<
  SmartDevice['type'],
  {
    icon: keyof typeof Ionicons.glyphMap;
    colorKey: 'warning' | 'cyan' | 'purple' | 'success' | 'primary' | 'danger';
  }
> = {
  relay: { icon: 'bulb-outline', colorKey: 'warning' },
  led: { icon: 'aperture-outline', colorKey: 'cyan' },
  rgb: { icon: 'color-palette-outline', colorKey: 'purple' },
  servo: { icon: 'sync-circle-outline', colorKey: 'success' },
  buzzer: { icon: 'volume-high-outline', colorKey: 'danger' },
  lcd: { icon: 'tv-outline', colorKey: 'primary' },
};

export function DeviceCard({ device }: DeviceCardProps) {
  const { state, palette, toggleDevice, updateDevice, setAutoMode, sendLcdMessage } = useOffice();
  const [lcdDraft, setLcdDraft] = useState(device.lcdText ?? 'P.301 SAN SANG');

  const meta = DEVICE_META[device.type];
  const accentColor =
    device.type === 'rgb' && device.rgbColor
      ? device.rgbColor === '#F8FAFC'
        ? palette.primary
        : device.rgbColor
      : palette[meta.colorKey];

  const zone = state.zones[0];
  const isAutoControlled = Boolean(zone?.autoMode) && (device.type === 'relay' || device.type === 'led');

  const handleToggle = () => {
    const res = toggleDevice(device.id);
    if (!res.ok && res.reason) {
      showAlert('Không thể thực hiện thao tác', res.reason);
    }
  };

  const handleUpdate = (patch: Partial<SmartDevice>) => {
    const res = updateDevice(device.id, patch);
    if (!res.ok && res.reason) {
      showAlert('Không thể thực hiện thao tác', res.reason);
    }
  };

  const statusText =
    device.type === 'servo'
      ? `Góc ${device.level ?? 0}° (${device.isOn ? 'Đang mở' : 'Đang đóng'})`
      : device.type === 'lcd'
        ? 'I2C 16x2 đang hiển thị'
        : device.type === 'buzzer'
          ? device.isOn
            ? 'ĐANG PHÁT CÒI BÁO ĐỘNG!'
            : 'Chế độ chờ an ninh'
          : device.type === 'relay'
            ? device.isOn
              ? `Chiếu sáng BẬT • ${device.powerWatts}W`
              : 'Chiếu sáng TẮT • 0W'
            : device.type === 'led'
              ? device.isOn
                ? 'LED sáng (Mô phỏng Quạt BẬT)'
                : 'LED tắt (Mô phỏng Quạt TẮT)'
              : device.isOn
                ? `Đang bật • ${device.powerWatts}W`
                : 'Đã tắt • 0W';

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: device.isOn ? `${accentColor}20` : palette.surfaceMuted,
            },
          ]}>
          <Ionicons
            name={meta.icon}
            size={22}
            color={device.isOn ? accentColor : palette.textMuted}
          />
        </View>

        <View style={styles.titleCol}>
          <Text style={[styles.name, { color: palette.text }]} numberOfLines={1}>
            {device.name}
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]} numberOfLines={1}>
            {device.zoneName} • {statusText}
          </Text>
          {device.hardwareTag ? (
            <Text style={[styles.hwTag, { color: palette.primary }]} numberOfLines={1}>
              {device.hardwareTag}
            </Text>
          ) : null}
        </View>

        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {isAutoControlled && <StatusBadge label="AUTO" tone="primary" />}
          <Switch
            value={device.isOn}
            onValueChange={handleToggle}
            trackColor={{ false: palette.border, true: `${accentColor}90` }}
            thumbColor={device.isOn ? accentColor : palette.surface}
          />
        </View>
      </View>

      {/* Auto mode guard hint for Relay (Light) and Single LED (Fan simulation) */}
      {isAutoControlled && (
        <View style={[styles.autoBanner, { backgroundColor: palette.primarySoft }]}>
          <Text style={[styles.autoBannerText, { color: palette.primary }]}>
            {device.type === 'relay'
              ? 'Đèn chiếu sáng Relay đang do ESP32 tự điều khiển theo HC-SR04.'
              : 'LED mô phỏng quạt đang do ESP32 tự điều khiển theo nhiệt độ DHT11.'}
          </Text>
          <Pressable
            onPress={() => setAutoMode(false)}
            style={[styles.switchManualBtn, { backgroundColor: palette.primary }]}>
            <Text style={styles.switchManualText}>Chuyển Manual</Text>
          </Pressable>
        </View>
      )}

      {/* Relay 1-channel 5V (Lighting) */}
      {device.type === 'relay' && !isAutoControlled && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <Text style={[styles.noteText, { color: palette.textSecondary }]}>
            {device.isOn
              ? 'Relay 5V (GPIO 26) đang ĐÓNG mạch bật hệ thống chiếu sáng (lux quy ước = 800).'
              : 'Relay 5V (GPIO 26) đang NGẮT mạch tắt đèn chiếu sáng (lux quy ước = 0).'}
          </Text>
        </View>
      )}

      {/* Single LED (Simulated Fan Indicator) */}
      {device.type === 'led' && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <Text style={[styles.noteText, { color: palette.textSecondary }]}>
            Lưu ý phần cứng: LED đơn + trở 220Ω (GPIO 27) chỉ mô phỏng trạng thái bật/tắt của quạt,
            không phải quạt điện công suất thực tế.
          </Text>
        </View>
      )}

      {/* RGB 4-pin LED color picker */}
      {device.type === 'rgb' && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.controlHeader}>
            <Text style={[styles.controlLabel, { color: palette.textSecondary }]}>
              Đèn LED RGB 4 chân (Dương: Chờ • Lá: RFID OK • Đỏ: Cảnh báo)
            </Text>
            <View
              style={[
                styles.colorPreviewDot,
                {
                  backgroundColor: device.rgbColor ?? '#3B82F6',
                  borderColor: palette.border,
                },
              ]}
            />
          </View>
          <View style={styles.rgbGrid}>
            {RGB_COLOR_PRESETS.map((preset) => {
              const selected = device.rgbColor === preset.hex;
              return (
                <Pressable
                  key={preset.hex}
                  onPress={() => handleUpdate({ rgbColor: preset.hex, isOn: true })}
                  style={[
                    styles.rgbChip,
                    {
                      backgroundColor: selected ? palette.primarySoft : palette.surfaceMuted,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}>
                  <View
                    style={[
                      styles.rgbDot,
                      {
                        backgroundColor: preset.hex,
                        borderColor: palette.border,
                      },
                    ]}
                  />
                  <Text style={[styles.rgbText, { color: palette.text }]} numberOfLines={1}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Servo SG90 door presets */}
      {device.type === 'servo' && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.controlHeader}>
            <Text style={[styles.controlLabel, { color: palette.textSecondary }]}>
              Cửa văn phòng Servo SG90 (Tự động đóng sau khi mở)
            </Text>
            <Text style={[styles.controlValue, { color: palette.success }]}>
              {device.level ?? 0}°
            </Text>
          </View>
          <View style={styles.chipRow}>
            {[
              { label: 'Đóng 0°', val: 0 },
              { label: 'Mở 90°', val: 90 },
            ].map((preset) => {
              const selected = (device.level ?? 0) === preset.val;
              return (
                <Pressable
                  key={preset.label}
                  onPress={() =>
                    handleUpdate({
                      level: preset.val,
                      isOn: preset.val > 0,
                      lastActivity: `Đặt góc ${preset.val}° từ app`,
                    })
                  }
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.successSoft : palette.surfaceMuted,
                      borderWidth: selected ? 1 : 0,
                      borderColor: palette.success,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? palette.success : palette.textSecondary },
                    ]}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {device.lastActivity ? (
            <Text style={[styles.noteText, { color: palette.textMuted }]}>
              Gần nhất: {device.lastActivity}
            </Text>
          ) : null}
        </View>
      )}

      {/* Buzzer quick beep / silence */}
      {device.type === 'buzzer' && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.chipRow}>
            <Pressable
              onPress={() =>
                handleUpdate({
                  isOn: true,
                  lastActivity: 'Phát còi kiểm tra từ app',
                })
              }
              style={[styles.chip, { backgroundColor: palette.dangerSoft }]}>
              <Text style={[styles.chipText, { color: palette.danger }]}>Bật còi kiểm tra</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                handleUpdate({
                  isOn: false,
                  lastActivity: 'Đã tắt còi từ app',
                })
              }
              style={[styles.chip, { backgroundColor: palette.surfaceMuted }]}>
              <Text style={[styles.chipText, { color: palette.textSecondary }]}>Tắt còi ngay</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* LCD 16x2 I2C live preview & message input */}
      {device.type === 'lcd' && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.lcdScreen}>
            <Text style={styles.lcdLine}>{zone?.lcdLine1 ?? 'T:--C H:--% AUTO'}</Text>
            <Text style={styles.lcdLine}>{zone?.lcdLine2 ?? 'CHO KET NOI MQTT'}</Text>
          </View>
          <View style={styles.lcdInputRow}>
            <TextInput
              value={lcdDraft}
              onChangeText={(t) => setLcdDraft(t.slice(0, 16))}
              maxLength={16}
              placeholder="Nội dung dòng 2 (tối đa 16 ký tự)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.lcdInput,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <Pressable
              onPress={() => sendLcdMessage(lcdDraft)}
              style={[styles.lcdSendBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.lcdSendText}>Gửi LCD</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: OfficeSpacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: OfficeSpacing.md },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: OfficeRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: '700' },
  subtitle: { fontSize: 12, fontWeight: '500' },
  hwTag: { fontSize: 11, fontWeight: '700', marginTop: 1 },
  autoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: OfficeRadius.md,
  },
  autoBannerText: { flex: 1, fontSize: 11, fontWeight: '600', lineHeight: 16 },
  switchManualBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: OfficeRadius.sm },
  switchManualText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  controlsBox: { borderTopWidth: 1, paddingTop: OfficeSpacing.md, gap: OfficeSpacing.sm },
  controlHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  controlLabel: { fontSize: 12, fontWeight: '600', flex: 1, paddingRight: 8 },
  controlValue: { fontSize: 13, fontWeight: '700' },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    flex: 1,
    minWidth: 72,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  colorPreviewDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  rgbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rgbChip: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: OfficeRadius.sm,
    borderWidth: 1,
  },
  rgbDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  rgbText: { fontSize: 11, fontWeight: '700', flex: 1 },
  noteText: { fontSize: 12, lineHeight: 18 },
  safetyText: { fontSize: 12, fontWeight: '700', lineHeight: 18 },
  lcdScreen: {
    backgroundColor: '#0F4C81',
    borderRadius: OfficeRadius.sm,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: '#1E293B',
    gap: 3,
  },
  lcdLine: {
    color: '#E0F2FE',
    fontFamily: 'monospace',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  lcdInputRow: { flexDirection: 'row', gap: 8 },
  lcdInput: {
    flex: 1,
    height: 40,
    borderRadius: OfficeRadius.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  lcdSendBtn: {
    paddingHorizontal: 14,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lcdSendText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
