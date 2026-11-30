import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { AcMode, LightTone, PurifierSpeed, SmartDevice } from '@/types/office';
import { Card } from './card';

interface DeviceCardProps {
  device: SmartDevice;
}

const DEVICE_META: Record<
  SmartDevice['type'],
  { icon: keyof typeof Ionicons.glyphMap; colorKey: 'warning' | 'cyan' | 'purple' | 'success' | 'primary' }
> = {
  light: { icon: 'bulb-outline', colorKey: 'warning' },
  ac: { icon: 'snow-outline', colorKey: 'cyan' },
  curtain: { icon: 'albums-outline', colorKey: 'purple' },
  lock: { icon: 'lock-closed-outline', colorKey: 'success' },
  purifier: { icon: 'leaf-outline', colorKey: 'success' },
  projector: { icon: 'videocam-outline', colorKey: 'primary' },
};

const LIGHT_TONES: { id: LightTone; label: string }[] = [
  { id: 'warm', label: 'Ấm 3000K' },
  { id: 'neutral', label: 'Tự nhiên' },
  { id: 'cool', label: 'Trắng 6500K' },
];

const AC_MODES: { id: AcMode; label: string }[] = [
  { id: 'cool', label: 'Làm lạnh' },
  { id: 'auto', label: 'Tự động' },
  { id: 'eco', label: 'Eco' },
  { id: 'fan', label: 'Quạt' },
];

const PURIFIER_SPEEDS: { id: PurifierSpeed; label: string }[] = [
  { id: 'quiet', label: 'Yên tĩnh' },
  { id: 'auto', label: 'Tự động' },
  { id: 'turbo', label: 'Turbo' },
];

export function DeviceCard({ device }: DeviceCardProps) {
  const { palette, toggleDevice, updateDevice } = useOffice();
  const meta = DEVICE_META[device.type];
  const accentColor =
    device.type === 'lock' && !device.isLocked
      ? palette.warning
      : palette[meta.colorKey];

  const isLock = device.type === 'lock';
  const isActive = isLock ? Boolean(device.isLocked) : device.isOn;

  const statusText = isLock
    ? device.isLocked
      ? 'Đang khóa an toàn'
      : 'Đang mở khóa'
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
              backgroundColor: isActive ? `${accentColor}1E` : palette.surfaceMuted,
            },
          ]}>
          <Ionicons
            name={
              isLock && !device.isLocked
                ? 'lock-open-outline'
                : meta.icon
            }
            size={22}
            color={isActive ? accentColor : palette.textMuted}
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

        {isLock ? (
          <Pressable
            onPress={() => toggleDevice(device.id)}
            style={[
              styles.lockButton,
              {
                backgroundColor: device.isLocked ? palette.successSoft : palette.warningSoft,
              },
            ]}>
            <Text
              style={[
                styles.lockButtonText,
                { color: device.isLocked ? palette.success : palette.warning },
              ]}>
              {device.isLocked ? 'Mở cửa' : 'Khóa ngay'}
            </Text>
          </Pressable>
        ) : (
          <Switch
            value={device.isOn}
            onValueChange={() => toggleDevice(device.id)}
            trackColor={{ false: palette.border, true: `${accentColor}90` }}
            thumbColor={device.isOn ? accentColor : palette.surface}
          />
        )}
      </View>

      {device.type === 'light' && device.isOn && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.controlHeader}>
            <Text style={[styles.controlLabel, { color: palette.textSecondary }]}>
              Độ sáng
            </Text>
            <Text style={[styles.controlValue, { color: palette.text }]}>
              {device.level ?? 80}%
            </Text>
          </View>
          <View style={styles.chipRow}>
            {[25, 50, 75, 100].map((val) => {
              const selected = Math.abs((device.level ?? 80) - val) <= 12;
              return (
                <Pressable
                  key={val}
                  onPress={() => updateDevice(device.id, { level: val })}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.primary : palette.surfaceMuted,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? palette.primaryText : palette.textSecondary },
                    ]}>
                    {val}%
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.chipRow}>
            {LIGHT_TONES.map((tone) => {
              const selected = device.lightTone === tone.id;
              return (
                <Pressable
                  key={tone.id}
                  onPress={() => updateDevice(device.id, { lightTone: tone.id })}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.warningSoft : palette.surfaceMuted,
                      borderWidth: selected ? 1 : 0,
                      borderColor: palette.warning,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? palette.warning : palette.textSecondary },
                    ]}>
                    {tone.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {device.type === 'ac' && device.isOn && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.stepperRow}>
            <View>
              <Text style={[styles.controlLabel, { color: palette.textSecondary }]}>
                Nhiệt độ mục tiêu
              </Text>
              <Text style={[styles.tempReadout, { color: palette.cyan }]}>
                {device.temperature ?? 23}°C
              </Text>
            </View>
            <View style={styles.stepperActions}>
              <Pressable
                onPress={() =>
                  updateDevice(device.id, {
                    temperature: Math.max(16, (device.temperature ?? 23) - 1),
                  })
                }
                style={[styles.stepBtn, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="remove" size={18} color={palette.text} />
              </Pressable>
              <Pressable
                onPress={() =>
                  updateDevice(device.id, {
                    temperature: Math.min(30, (device.temperature ?? 23) + 1),
                  })
                }
                style={[styles.stepBtn, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="add" size={18} color={palette.text} />
              </Pressable>
            </View>
          </View>

          <View style={styles.chipRow}>
            {AC_MODES.map((mode) => {
              const selected = device.acMode === mode.id;
              return (
                <Pressable
                  key={mode.id}
                  onPress={() => updateDevice(device.id, { acMode: mode.id })}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.cyanSoft : palette.surfaceMuted,
                      borderWidth: selected ? 1 : 0,
                      borderColor: palette.cyan,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? palette.cyan : palette.textSecondary },
                    ]}>
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {device.type === 'curtain' && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.controlHeader}>
            <Text style={[styles.controlLabel, { color: palette.textSecondary }]}>
              Độ mở rèm tự động
            </Text>
            <Text style={[styles.controlValue, { color: palette.text }]}>
              {device.level ?? 0}%
            </Text>
          </View>
          <View style={styles.chipRow}>
            {[
              { label: 'Đóng kín', val: 0 },
              { label: 'Mở 50%', val: 50 },
              { label: 'Mở hết', val: 100 },
            ].map((preset) => {
              const selected = (device.level ?? 0) === preset.val;
              return (
                <Pressable
                  key={preset.label}
                  onPress={() =>
                    updateDevice(device.id, {
                      level: preset.val,
                      isOn: preset.val > 0,
                    })
                  }
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.purpleSoft : palette.surfaceMuted,
                      borderWidth: selected ? 1 : 0,
                      borderColor: palette.purple,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? palette.purple : palette.textSecondary },
                    ]}>
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {device.type === 'purifier' && device.isOn && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <View style={styles.controlHeader}>
            <Text style={[styles.controlLabel, { color: palette.textSecondary }]}>
              Bụi mịn PM2.5: {device.pm25 ?? 12} µg/m³ (Rất sạch)
            </Text>
          </View>
          <View style={styles.chipRow}>
            {PURIFIER_SPEEDS.map((sp) => {
              const selected = device.purifierSpeed === sp.id;
              return (
                <Pressable
                  key={sp.id}
                  onPress={() => updateDevice(device.id, { purifierSpeed: sp.id })}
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
                    {sp.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {isLock && device.lastActivity && (
        <View style={[styles.controlsBox, { borderTopColor: palette.border }]}>
          <Text style={[styles.lockLog, { color: palette.textMuted }]}>
            Nhật ký: {device.lastActivity}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: OfficeSpacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: OfficeSpacing.md,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: OfficeRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  hwTag: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  lockButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: OfficeRadius.sm,
  },
  lockButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  controlsBox: {
    borderTopWidth: 1,
    paddingTop: OfficeSpacing.md,
    gap: OfficeSpacing.sm,
  },
  controlHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  controlValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tempReadout: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  stepperActions: {
    flexDirection: 'row',
    gap: 10,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    flex: 1,
    minWidth: 66,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  lockLog: {
    fontSize: 12,
  },
});
