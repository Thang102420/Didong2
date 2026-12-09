import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

export default function SensorsScreen() {
  const {
    state,
    palette,
    activeZone,
    mqttStatus,
    hasLiveData,
    isTelemetryStale,
    reconnectMqtt,
    setConnectionMode,
  } = useOffice();

  const node = state.esp32Nodes[0];
  const isSim = state.connectionMode === 'simulation';
  const lastUpdated = node?.lastSync || 'Chưa nhận dữ liệu';

  const statusText = !hasLiveData
    ? 'Chưa có dữ liệu'
    : activeZone.sensorFault
      ? 'Lỗi đọc cảm biến'
      : isTelemetryStale && !isSim
        ? 'Dữ liệu cũ (Mất tín hiệu)'
        : 'Đang hoạt động';

  const sensorCards = [
    {
      id: 'dht-temp',
      name: 'DHT11 — Nhiệt độ phòng',
      gpio: 'GPIO 15',
      value: hasLiveData ? `${activeZone.temperature}` : '--',
      unit: '°C',
      statusLabel: !hasLiveData
        ? 'Chờ dữ liệu'
        : activeZone.sensorFault
          ? 'Lỗi cảm biến'
          : activeZone.temperature >= activeZone.potThresholdTemp
            ? `Đạt ngưỡng >= ${activeZone.potThresholdTemp}°C (Quạt LED BẬT)`
            : `Dưới ngưỡng ${activeZone.potThresholdTemp}°C`,
      tone: (activeZone.sensorFault
        ? 'danger'
        : activeZone.temperature >= activeZone.potThresholdTemp
          ? 'warning'
          : hasLiveData
            ? 'success'
            : 'neutral') as 'danger' | 'warning' | 'success' | 'neutral',
      icon: 'thermometer-outline' as const,
      color: palette.warning,
      bg: palette.warningSoft,
      note: `So sánh với ngưỡng ${activeZone.potThresholdTemp}°C từ biến trở GPIO 34 để tự động bật/tắt LED đơn mô phỏng quạt trong Auto Mode.`,
    },
    {
      id: 'dht-hum',
      name: 'DHT11 — Độ ẩm không khí',
      gpio: 'GPIO 15',
      value: hasLiveData ? `${activeZone.humidity}` : '--',
      unit: '%',
      statusLabel: !hasLiveData
        ? 'Chờ dữ liệu'
        : activeZone.humidity > 75
          ? 'Độ ẩm cao'
          : 'Ổn định',
      tone: (activeZone.humidity > 75 ? 'warning' : hasLiveData ? 'cyan' : 'neutral') as
        | 'warning'
        | 'cyan'
        | 'neutral',
      icon: 'water-outline' as const,
      color: palette.cyan,
      bg: palette.cyanSoft,
      note: 'Hiển thị trực tiếp lên LCD 16x2 I2C và Mobile App.',
    },
    {
      id: 'pot-threshold',
      name: 'Potentiometer — Chỉnh ngưỡng nhiệt độ quạt',
      gpio: 'GPIO 34 (ADC1)',
      value: hasLiveData ? `${activeZone.potThresholdTemp}°C` : '--',
      unit: `(${activeZone.potentiometerPercent}% xoay)`,
      statusLabel: !hasLiveData
        ? 'Chờ dữ liệu'
        : activeZone.temperature >= activeZone.potThresholdTemp
          ? 'Nhiệt phòng đã đạt ngưỡng'
          : 'Ngưỡng chờ kích hoạt (20–35°C)',
      tone: (activeZone.temperature >= activeZone.potThresholdTemp
        ? 'warning'
        : hasLiveData
          ? 'success'
          : 'neutral') as 'warning' | 'success' | 'neutral',
      icon: 'options-outline' as const,
      color: palette.purple,
      bg: palette.purpleSoft,
      note: 'Xoay biến trở GPIO 34 để điều chỉnh ngưỡng bật/tắt tự động cho LED đơn (mô phỏng quạt) trong phạm vi 20°C–35°C.',
    },
    {
      id: 'hcsr04-dist',
      name: 'HC-SR04 — Khoảng cách siêu âm',
      gpio: 'TRIG 16 / ECHO 17',
      value: hasLiveData ? `${activeZone.distanceCm}` : '--',
      unit: 'cm',
      statusLabel: !hasLiveData
        ? 'Chờ dữ liệu'
        : activeZone.distanceCm < 100
          ? 'Vùng phát hiện (< 100cm)'
          : 'Ngoài vùng (< 400cm)',
      tone: (hasLiveData ? 'primary' : 'neutral') as 'primary' | 'neutral',
      icon: 'resize-outline' as const,
      color: palette.primary,
      bg: palette.primarySoft,
      note: 'Có mạch timeout chống treo; chân ECHO 5V cần mạch chia áp an toàn xuống 3.3V.',
    },
    {
      id: 'hcsr04-motion',
      name: 'HC-SR04 — Trạng thái phát hiện người',
      gpio: 'TRIG 16 / ECHO 17',
      value: hasLiveData ? (activeZone.motionDetected ? 'Có người' : 'Phòng trống') : '--',
      unit: activeZone.motionDetected ? 'motion = true' : 'motion = false',
      statusLabel: !hasLiveData
        ? 'Chờ dữ liệu'
        : activeZone.motionDetected
          ? 'Đang có người trong phòng'
          : 'Không phát hiện người',
      tone: (activeZone.motionDetected ? 'success' : 'neutral') as 'success' | 'neutral',
      icon: 'walk-outline' as const,
      color: palette.success,
      bg: palette.successSoft,
      note: 'Auto Mode tự bật Relay chiếu sáng khi có người và tắt trễ khi phòng trống.',
    },
  ];

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>Giám sát Cảm biến</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            {statusText} • Cập nhật: {lastUpdated}
          </Text>
        </View>
        <StatusBadge
          label={isSim ? 'MÔ PHỎNG' : mqttStatus === 'connected' ? 'MQTT LIVE' : state.connectionMode.toUpperCase()}
          tone={isSim ? 'warning' : mqttStatus === 'connected' ? 'success' : 'danger'}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!hasLiveData && !isSim && (
          <Card style={[styles.stateCard, { borderColor: palette.warning }]}>
            <View style={styles.rowGap}>
              <Ionicons name="cloud-offline-outline" size={22} color={palette.warning} />
              <Text style={[styles.stateTitle, { color: palette.text }]}>
                Chưa nhận được gói tin cảm biến từ ESP32
              </Text>
            </View>
            <Text style={[styles.stateBody, { color: palette.textSecondary }]}>
              Đảm bảo ESP32 DevKit V1 đã kết nối Wi-Fi và gửi JSON lên topic{' '}
              {state.mqttConfig.telemetryTopic}. Không hiển thị số liệu giả khi chưa có phần cứng.
            </Text>
            <View style={styles.actionRow}>
              <Pressable
                onPress={reconnectMqtt}
                style={[styles.actionBtn, { backgroundColor: palette.primary }]}>
                <Text style={styles.actionBtnText}>Kết nối lại MQTT</Text>
              </Pressable>
              <Pressable
                onPress={() => setConnectionMode('simulation')}
                style={[styles.actionBtn, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.actionBtnTextDark, { color: palette.text }]}>
                  Chuyển Mô phỏng
                </Text>
              </Pressable>
            </View>
          </Card>
        )}

        {sensorCards.map((item) => (
          <Card key={item.id} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                <Ionicons name={item.icon} size={22} color={item.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardName, { color: palette.text }]}>{item.name}</Text>
                <Text style={[styles.cardGpio, { color: palette.textMuted }]}>
                  Chân kết nối: {item.gpio}
                </Text>
              </View>
              <StatusBadge label={item.statusLabel} tone={item.tone} />
            </View>

            <View style={styles.valueRow}>
              <Text style={[styles.bigValue, { color: palette.text }]}>{item.value}</Text>
              <Text style={[styles.unitText, { color: palette.textSecondary }]}>{item.unit}</Text>
            </View>

            <View style={[styles.cardFooter, { borderTopColor: palette.border }]}>
              <Text style={[styles.noteText, { color: palette.textSecondary }]}>{item.note}</Text>
              <Text style={[styles.timeText, { color: palette.textMuted }]}>
                Cập nhật gần nhất: {lastUpdated}
              </Text>
            </View>
          </Card>
        ))}

        <Card style={styles.card} muted>
          <View style={styles.rowGap}>
            <Ionicons name="information-circle-outline" size={18} color={palette.primary} />
            <Text style={[styles.cardName, { color: palette.text }]}>
              Giá trị ánh sáng quy ước (lux)
            </Text>
          </View>
          <Text style={[styles.noteText, { color: palette.textSecondary }]}>
            Giá trị lux = {hasLiveData ? activeZone.luxValue : '--'} là giá trị quy ước theo trạng
            thái Relay chiếu sáng hiện tại (800 khi đèn bật / 0 khi đèn tắt), không phải cảm biến đo
            ánh sáng thực tế (vì bộ phần cứng chính thức chỉ gồm 11 linh kiện).
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: OfficeSpacing.lg,
    paddingVertical: OfficeSpacing.md,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 1 },
  content: { padding: OfficeSpacing.lg, gap: OfficeSpacing.md, paddingBottom: 32 },
  stateCard: { gap: 10, borderWidth: 1.5 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stateTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  stateBody: { fontSize: 12, lineHeight: 18 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: OfficeRadius.md,
    alignItems: 'center',
  },
  actionBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  actionBtnTextDark: { fontSize: 12, fontWeight: '700' },
  card: { gap: OfficeSpacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardName: { fontSize: 14, fontWeight: '700' },
  cardGpio: { fontSize: 11, marginTop: 1 },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    paddingVertical: 4,
  },
  bigValue: { fontSize: 28, fontWeight: '800' },
  unitText: { fontSize: 13, fontWeight: '600' },
  cardFooter: { borderTopWidth: 1, paddingTop: OfficeSpacing.sm, gap: 4 },
  noteText: { fontSize: 12, lineHeight: 18 },
  timeText: { fontSize: 11 },
});
