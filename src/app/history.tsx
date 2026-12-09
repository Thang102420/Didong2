import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { TelemetryChart } from '@/components/ui/telemetry-chart';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { confirmAction } from '@/utils/alert';

type PeriodFilter = 'day' | 'week' | 'month';
type HistoryTab = 'sensors' | 'events';

export default function HistoryScreen() {
  const { state, palette, clearHistory } = useOffice();
  const [period, setPeriod] = useState<PeriodFilter>('day');
  const [tab, setTab] = useState<HistoryTab>('sensors');
  const [anchorMs, setAnchorMs] = useState<number>(() => Date.now());

  const cutoffMs = useMemo(() => {
    if (period === 'day') return anchorMs - 24 * 60 * 60 * 1000;
    if (period === 'week') return anchorMs - 7 * 24 * 60 * 60 * 1000;
    return anchorMs - 30 * 24 * 60 * 60 * 1000;
  }, [period, anchorMs]);

  const filteredSensors = useMemo(
    () => state.sensorHistory.filter((s) => s.timestampMs >= cutoffMs),
    [state.sensorHistory, cutoffMs]
  );

  const filteredEvents = useMemo(
    () => state.activityHistory.filter((e) => e.timestampMs >= cutoffMs),
    [state.activityHistory, cutoffMs]
  );

  const handleClear = () => {
    confirmAction(
      'Xóa lịch sử đã lưu',
      'Xóa toàn bộ dữ liệu lịch sử cảm biến và nhật ký sự kiện lưu trên thiết bị?',
      clearHistory,
      'Xóa lịch sử'
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>Lịch sử Hoạt động</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            Dữ liệu thực thu nhận và lưu cục bộ (AsyncStorage)
          </Text>
        </View>
        {(state.sensorHistory.length > 0 || state.activityHistory.length > 0) && (
          <Pressable onPress={handleClear}>
            <Text style={[styles.clearText, { color: palette.danger }]}>Xóa</Text>
          </Pressable>
        )}
      </View>

      {/* Time Filter */}
      <View style={styles.controlsBar}>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'day', label: 'Hôm nay (24h)' },
              { id: 'week', label: 'Tuần (7 ngày)' },
              { id: 'month', label: 'Tháng (30 ngày)' },
            ] as const
          ).map((p) => {
            const active = period === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  setPeriod(p.id);
                  setAnchorMs(Date.now());
                }}
                style={[
                  styles.filterChip,
                  { backgroundColor: active ? palette.primarySoft : palette.surfaceMuted },
                ]}>
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? palette.primary : palette.textSecondary },
                  ]}>
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.segWrap,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}>
          <Pressable
            onPress={() => setTab('sensors')}
            style={[styles.segBtn, tab === 'sensors' && { backgroundColor: palette.surface }]}>
            <Text
              style={[
                styles.segText,
                { color: tab === 'sensors' ? palette.text : palette.textMuted },
              ]}>
              Cảm biến ({filteredSensors.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('events')}
            style={[styles.segBtn, tab === 'events' && { backgroundColor: palette.surface }]}>
            <Text
              style={[
                styles.segText,
                { color: tab === 'events' ? palette.text : palette.textMuted },
              ]}>
              Thiết bị / RFID / Cảnh báo ({filteredEvents.length})
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {tab === 'sensors' ? (
          <>
            <Card style={styles.card}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Biểu đồ Nhiệt độ & Độ ẩm thực tế
              </Text>
              <TelemetryChart
                points={filteredSensors}
                emptyMessage="Chưa có điểm đo cảm biến thực trong khoảng thời gian đã chọn."
              />
            </Card>

            {filteredSensors.length === 0 ? (
              <Card style={styles.emptyCard} muted>
                <Ionicons name="analytics-outline" size={34} color={palette.textMuted} />
                <Text style={[styles.emptyTitle, { color: palette.textSecondary }]}>
                  Chưa có bản ghi cảm biến
                </Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Ứng dụng chỉ ghi nhận dữ liệu thực nhận từ ESP32 qua MQTT/HTTP (hoặc khi bật chế
                  độ Mô phỏng để kiểm tra), không tự sinh lịch sử giả.
                </Text>
              </Card>
            ) : (
              [...filteredSensors]
                .reverse()
                .slice(0, 40)
                .map((pt) => (
                  <Card key={pt.id} style={styles.itemCard}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.itemTitle, { color: palette.text }]}>
                        DHT11: {pt.temp}°C • {pt.hum}%
                      </Text>
                      <Text style={[styles.timeText, { color: palette.textMuted }]}>
                        {pt.timeLabel}
                      </Text>
                    </View>
                    <Text style={[styles.itemSub, { color: palette.textSecondary }]}>
                      Biến trở: {pt.potPercent}% (Ngưỡng {pt.potThresholdTemp}°C) • Quy ước:{' '}
                      {pt.lux} • HC-SR04: {pt.motion ? 'Có người' : 'Trống'}
                    </Text>
                  </Card>
                ))
            )}
          </>
        ) : filteredEvents.length === 0 ? (
          <Card style={styles.emptyCard} muted>
            <Ionicons name="list-outline" size={34} color={palette.textMuted} />
            <Text style={[styles.emptyTitle, { color: palette.textSecondary }]}>
              Chưa có nhật ký thiết bị / RFID / cảnh báo
            </Text>
            <Text style={[styles.emptySub, { color: palette.textMuted }]}>
              Mọi thao tác bật/tắt Đèn Relay, LED quạt, Servo cửa, sự kiện RFID và cảnh báo sẽ tự
              động lưu lại tại đây.
            </Text>
          </Card>
        ) : (
          filteredEvents.map((ev) => (
            <Card key={ev.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={
                    ev.category === 'rfid'
                      ? 'RFID'
                      : ev.category === 'alert'
                        ? 'Cảnh báo'
                        : ev.category === 'mode'
                          ? 'Chế độ'
                          : 'Thiết bị'
                  }
                  tone={
                    ev.category === 'alert'
                      ? 'danger'
                      : ev.category === 'rfid'
                        ? 'success'
                        : 'primary'
                  }
                />
                <Text style={[styles.timeText, { color: palette.textMuted }]}>
                  {ev.source} • {ev.timeLabel}
                </Text>
              </View>
              <Text style={[styles.itemTitle, { color: palette.text }]}>{ev.title}</Text>
              <Text style={[styles.itemSub, { color: palette.textSecondary }]}>{ev.detail}</Text>
            </Card>
          ))
        )}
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
  clearText: { fontSize: 12, fontWeight: '700' },
  controlsBar: {
    paddingHorizontal: OfficeSpacing.lg,
    paddingTop: OfficeSpacing.md,
    gap: 10,
  },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  filterChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: OfficeRadius.sm },
  filterText: { fontSize: 11, fontWeight: '700' },
  segWrap: { flexDirection: 'row', padding: 4, borderRadius: OfficeRadius.md, borderWidth: 1 },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: OfficeRadius.sm, alignItems: 'center' },
  segText: { fontSize: 12, fontWeight: '700' },
  content: { padding: OfficeSpacing.lg, gap: OfficeSpacing.md, paddingBottom: 32 },
  card: { gap: OfficeSpacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  itemCard: { gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  itemSub: { fontSize: 12, lineHeight: 17 },
  timeText: { fontSize: 11 },
});
