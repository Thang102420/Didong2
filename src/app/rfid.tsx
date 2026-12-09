import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

export default function RfidScreen() {
  const { state, palette, activeZone, hasLiveData } = useOffice();
  const servoDevice = state.devices.find((d) => d.type === 'servo');

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>Kiểm soát Truy cập RFID</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            Module RFID RC522 (SPI SS 5 / RST 4) • Cửa Servo SG90
          </Text>
        </View>
        <StatusBadge label={`${state.rfidLogs.length} lượt`} tone="primary" />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Latest RFID Event Hero */}
        <Card
          style={[
            styles.heroCard,
            {
              borderColor: !hasLiveData && state.rfidLogs.length === 0
                ? palette.border
                : activeZone.lastRfidValid
                  ? palette.success
                  : palette.danger,
            },
          ]}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <Ionicons
                name="card-outline"
                size={22}
                color={activeZone.lastRfidValid ? palette.success : palette.danger}
              />
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Sự kiện quét thẻ gần nhất
              </Text>
            </View>
            <StatusBadge
              label={
                activeZone.lastRfidUid === '--'
                  ? 'Chưa quét'
                  : activeZone.lastRfidValid
                    ? 'Hợp lệ'
                    : 'Bị từ chối'
              }
              tone={
                activeZone.lastRfidUid === '--'
                  ? 'neutral'
                  : activeZone.lastRfidValid
                    ? 'success'
                    : 'danger'
              }
            />
          </View>

          <View style={[styles.uidBox, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={[styles.uidLabel, { color: palette.textMuted }]}>UID Thẻ RFID</Text>
            <Text style={[styles.uidVal, { color: palette.text }]}>
              {activeZone.lastRfidUid}
            </Text>
            <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
              Chủ thẻ: {activeZone.lastRfidName} • Thời gian: {activeZone.lastRfidTime}
            </Text>
          </View>

          <View style={styles.rowBetween}>
            <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
              Trạng thái cửa Servo SG90:
            </Text>
            <StatusBadge
              label={
                servoDevice?.isOn || activeZone.doorOpen
                  ? `ĐANG MỞ (${servoDevice?.level ?? 90}°)`
                  : 'ĐÃ ĐÓNG (0°)'
              }
              tone={servoDevice?.isOn || activeZone.doorOpen ? 'success' : 'neutral'}
            />
          </View>

          <Text style={[styles.hintText, { color: palette.textMuted }]}>
            LED RGB 4 chân hiển thị Xanh lá + Buzzer kêu ngắn khi thẻ hợp lệ; LED RGB Đỏ + Buzzer
            cảnh báo khi thẻ không hợp lệ. Cấp/thu hồi quyền UID được quản lý an toàn trong
            firmware xác thực của thiết bị.
          </Text>
        </Card>

        {/* Scan History */}
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Lịch sử quét thẻ ({state.rfidLogs.length})
        </Text>

        {state.rfidLogs.length === 0 ? (
          <Card style={styles.emptyCard} muted>
            <Ionicons name="scan-outline" size={34} color={palette.textMuted} />
            <Text style={[styles.emptyTitle, { color: palette.textSecondary }]}>
              Chưa có sự kiện quét thẻ RFID
            </Text>
            <Text style={[styles.emptySub, { color: palette.textMuted }]}>
              Khi người dùng quẹt thẻ qua đầu đọc RFID RC522 (hoặc chạy thử trong chế độ Mô phỏng),
              UID và kết quả xác thực sẽ xuất hiện ngay tại đây.
            </Text>
          </Card>
        ) : (
          state.rfidLogs.map((log) => (
            <Card key={log.id} style={styles.logCard}>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={log.granted ? `HỢP LỆ • ${log.uid}` : `TỪ CHỐI • ${log.uid}`}
                  tone={log.granted ? 'success' : 'danger'}
                />
                <Text style={[styles.timeText, { color: palette.textMuted }]}>{log.time}</Text>
              </View>
              <Text style={[styles.logName, { color: palette.text }]}>
                {log.userName} • {log.method}
              </Text>
              <Text style={[styles.logNote, { color: palette.textSecondary }]}>{log.note}</Text>
              {log.deviceName ? (
                <Text style={[styles.deviceTag, { color: palette.textMuted }]}>
                  Thiết bị: {log.deviceName}
                </Text>
              ) : null}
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
  content: { padding: OfficeSpacing.lg, gap: OfficeSpacing.md, paddingBottom: 32 },
  heroCard: { gap: OfficeSpacing.md, borderWidth: 1.5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  uidBox: { borderRadius: OfficeRadius.md, padding: OfficeSpacing.md, gap: 4 },
  uidLabel: { fontSize: 11, fontWeight: '600' },
  uidVal: { fontSize: 24, fontWeight: '800', letterSpacing: 1 },
  metaLine: { fontSize: 12, fontWeight: '600' },
  hintText: { fontSize: 12, lineHeight: 18 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  logCard: { gap: 6 },
  timeText: { fontSize: 11 },
  logName: { fontSize: 14, fontWeight: '700' },
  logNote: { fontSize: 12, lineHeight: 18 },
  deviceTag: { fontSize: 11 },
});
