import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

export default function AlertsScreen() {
  const {
    state,
    palette,
    activeZone,
    mqttStatus,
    mqttError,
    isTelemetryStale,
    resolveAlert,
    resolveAllAlerts,
    clearResolvedAlerts,
  } = useOffice();

  const [filter, setFilter] = useState<'all' | 'pending' | 'resolved'>('all');

  const filteredAlerts = useMemo(() => {
    return state.alerts.filter((a) => {
      if (filter === 'pending') return !a.resolved;
      if (filter === 'resolved') return a.resolved;
      return true;
    });
  }, [state.alerts, filter]);

  const activeConditionBanners = [
    activeZone.alarmActive
      ? {
          id: 'live-alarm',
          title: 'Cảnh báo an ninh / Thẻ RFID không hợp lệ!',
          detail: 'Hệ thống đang kích hoạt Buzzer và LED RGB Đỏ. Kiểm tra cửa Servo hoặc thẻ RFID vừa quẹt.',
        }
      : null,
    mqttStatus !== 'connected' && state.connectionMode === 'mqtt'
      ? {
          id: 'live-mqtt',
          title: 'Cảnh báo kết nối MQTT Broker',
          detail: mqttError ?? 'Ứng dụng chưa kết nối tới broker.hivemq.com, đang tự kết nối lại.',
        }
      : null,
    isTelemetryStale && state.connectionMode !== 'simulation'
      ? {
          id: 'live-esp',
          title: 'Mất tín hiệu hoặc chưa có dữ liệu từ ESP32',
          detail: 'Không nhận được Telemetry mới quá 12 giây — dữ liệu cũ không được coi là thời gian thực.',
        }
      : null,
    activeZone.sensorFault
      ? {
          id: 'live-sensor',
          title: 'Cảnh báo lỗi đọc cảm biến trên ESP32',
          detail: 'DHT11 hoặc HC-SR04 đang báo lỗi/timeout, vui lòng kiểm tra phần cứng.',
        }
      : null,
  ].filter(Boolean) as { id: string; title: string; detail: string }[];

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>Cảnh báo Hệ thống</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            RFID lạ • An ninh • Mất kết nối • Cảm biến lỗi
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {state.alerts.some((a) => !a.resolved) && (
            <Pressable onPress={resolveAllAlerts}>
              <Text style={[styles.clearText, { color: palette.primary }]}>Xử lý hết</Text>
            </Pressable>
          )}
          {state.alerts.some((a) => a.resolved) && (
            <Pressable onPress={clearResolvedAlerts}>
              <Text style={[styles.clearText, { color: palette.textMuted }]}>Dọn đã xử lý</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.filterRow}>
        {(
          [
            { id: 'all', label: `Tất cả (${state.alerts.length})` },
            { id: 'pending', label: `Chưa xử lý (${state.alerts.filter((a) => !a.resolved).length})` },
            { id: 'resolved', label: 'Đã xử lý' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setFilter(tab.id)}
              style={[
                styles.filterChip,
                { backgroundColor: active ? palette.primarySoft : palette.surfaceMuted },
              ]}>
              <Text
                style={[
                  styles.filterText,
                  { color: active ? palette.primary : palette.textSecondary },
                ]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {activeConditionBanners.map((b) => (
          <Card
            key={b.id}
            style={[
              styles.liveBanner,
              { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
            ]}>
            <View style={styles.rowGap}>
              <Ionicons name="warning" size={18} color={palette.danger} />
              <Text style={[styles.liveTitle, { color: palette.danger }]}>{b.title}</Text>
            </View>
            <Text style={[styles.liveDetail, { color: palette.text }]}>{b.detail}</Text>
          </Card>
        ))}

        {filteredAlerts.length === 0 ? (
          <Card style={styles.emptyCard} muted>
            <Ionicons name="shield-checkmark-outline" size={34} color={palette.success} />
            <Text style={[styles.emptyTitle, { color: palette.textSecondary }]}>
              Không có cảnh báo phù hợp bộ lọc
            </Text>
            <Text style={[styles.emptySub, { color: palette.textMuted }]}>
              Các cảnh báo khẩn cấp luôn được xử lý an toàn trực tiếp tại ESP32 ngay cả khi mất kết
              nối Mobile App.
            </Text>
          </Card>
        ) : (
          filteredAlerts.map((item) => {
            const sevTone =
              item.severity === 'critical'
                ? 'danger'
                : item.severity === 'warning'
                  ? 'warning'
                  : 'primary';
            const sevLabel =
              item.severity === 'critical'
                ? 'Nghiêm trọng'
                : item.severity === 'warning'
                  ? 'Cảnh báo'
                  : 'Thông tin';

            return (
              <Card key={item.id} style={styles.alertCard}>
                <View style={styles.rowBetween}>
                  <StatusBadge label={sevLabel} tone={sevTone} />
                  <StatusBadge
                    label={item.resolved ? `Đã xử lý${item.resolvedAt ? ` (${item.resolvedAt})` : ''}` : 'Chưa xử lý'}
                    tone={item.resolved ? 'success' : 'warning'}
                  />
                </View>

                <Text style={[styles.alertTitle, { color: palette.text }]}>{item.title}</Text>
                <Text style={[styles.alertMsg, { color: palette.textSecondary }]}>
                  {item.message}
                </Text>

                <View style={styles.rowBetween}>
                  <Text style={[styles.timeText, { color: palette.textMuted }]}>
                    Thời gian: {item.timeLabel}
                  </Text>
                  {!item.resolved && (
                    <Pressable
                      onPress={() => resolveAlert(item.id)}
                      style={[styles.resolveBtn, { backgroundColor: palette.primarySoft }]}>
                      <Text style={[styles.resolveText, { color: palette.primary }]}>
                        Đánh dấu đã xử lý
                      </Text>
                    </Pressable>
                  )}
                </View>
              </Card>
            );
          })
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
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: OfficeSpacing.lg,
    paddingTop: OfficeSpacing.md,
  },
  filterChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: OfficeRadius.sm },
  filterText: { fontSize: 12, fontWeight: '700' },
  content: { padding: OfficeSpacing.lg, gap: OfficeSpacing.md, paddingBottom: 32 },
  liveBanner: { gap: 6, borderWidth: 1 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  liveTitle: { fontSize: 13, fontWeight: '800', flex: 1 },
  liveDetail: { fontSize: 12, lineHeight: 18 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  alertCard: { gap: 8 },
  alertTitle: { fontSize: 14, fontWeight: '800' },
  alertMsg: { fontSize: 12, lineHeight: 18 },
  timeText: { fontSize: 11 },
  resolveBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: OfficeRadius.sm },
  resolveText: { fontSize: 11, fontWeight: '700' },
});
