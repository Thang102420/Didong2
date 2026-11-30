import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessPassModal } from '@/components/ui/access-pass-modal';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { NotificationsModal } from '@/components/ui/notifications-modal';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { SMART_SCENES } from '@/data/mock-office';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export default function DashboardScreen() {
  const {
    state,
    palette,
    unreadCount,
    activeZone,
    totalLiveWatts,
    toggleCheckIn,
    toggleWorkMode,
    activateScene,
    checkInBooking,
  } = useOffice();

  const [qrVisible, setQrVisible] = useState(false);
  const [notiVisible, setNotiVisible] = useState(false);

  const activeDevicesCount = useMemo(
    () => state.devices.filter((d) => (d.type === 'lock' ? d.isLocked : d.isOn)).length,
    [state.devices]
  );

  const nextBooking = state.bookings[0];

  const aqiLabel =
    activeZone.aqi <= 50 ? 'Tốt' : activeZone.aqi <= 100 ? 'Trung bình' : 'Kém';

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Top Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.greeting, { color: palette.textMuted }]}>
              {getGreeting()} • {state.user.floor}
            </Text>
            <View style={styles.nameRow}>
              <Text style={[styles.userName, { color: palette.text }]} numberOfLines={1}>
                {state.user.name}
              </Text>
              <StatusBadge
                label={state.user.role === 'admin' ? 'Quản lý' : 'Nhân viên'}
                tone={state.user.role === 'admin' ? 'purple' : 'primary'}
              />
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setQrVisible(true)}
              style={[
                styles.iconCircle,
                { backgroundColor: palette.primarySoft, borderColor: palette.border },
              ]}>
              <Ionicons name="qr-code-outline" size={20} color={palette.primary} />
            </Pressable>

            <Pressable
              onPress={() => setNotiVisible(true)}
              style={[
                styles.iconCircle,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Ionicons name="notifications-outline" size={20} color={palette.text} />
              {unreadCount > 0 && (
                <View style={[styles.badgeDot, { backgroundColor: palette.danger }]}>
                  <Text style={styles.badgeDotText}>{unreadCount}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>

        {/* Attendance & Smart Gate Card */}
        <View style={[styles.heroCard, { backgroundColor: palette.primary }]}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.presencePill}>
                <View
                  style={[
                    styles.presenceDot,
                    {
                      backgroundColor: state.attendance.checkedIn ? '#34D399' : '#FBBF24',
                    },
                  ]}
                />
                <Text style={styles.presenceText}>
                  {state.attendance.checkedIn ? 'Đang có mặt tại văn phòng' : 'Chưa chấm công / Đã ra về'}
                </Text>
              </View>
              <Text style={styles.heroTime}>
                {state.attendance.checkedIn
                  ? `Vào ca lúc ${state.attendance.checkInTime}`
                  : state.attendance.checkOutTime
                    ? `Ra về lúc ${state.attendance.checkOutTime}`
                    : 'Sẵn sàng chấm công'}
              </Text>
              <Text style={styles.heroGate}>{state.attendance.gateName}</Text>
            </View>

            <Pressable onPress={toggleWorkMode} style={styles.modeChip}>
              <Ionicons
                name={
                  state.attendance.workMode === 'Văn phòng'
                    ? 'business-outline'
                    : 'laptop-outline'
                }
                size={14}
                color="#FFFFFF"
              />
              <Text style={styles.modeChipText}>{state.attendance.workMode}</Text>
            </Pressable>
          </View>

          <View style={styles.heroFooter}>
            <View style={styles.heroMeta}>
              <Text style={styles.heroMetaLabel}>Tuần này</Text>
              <Text style={styles.heroMetaVal}>{state.attendance.weeklyHours} giờ</Text>
            </View>
            <View style={styles.heroMeta}>
              <Text style={styles.heroMetaLabel}>Chỗ ngồi</Text>
              <Text style={styles.heroMetaVal}>Bàn {state.user.deskCode}</Text>
            </View>
            <Pressable
              onPress={toggleCheckIn}
              style={({ pressed }) => [
                styles.checkInBtn,
                { opacity: pressed ? 0.86 : 1 },
              ]}>
              <Ionicons
                name={state.attendance.checkedIn ? 'log-out-outline' : 'finger-print-outline'}
                size={16}
                color={palette.primary}
              />
              <Text style={[styles.checkInBtnText, { color: palette.primary }]}>
                {state.attendance.checkedIn ? 'Check-out' : 'Check-in ngay'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Room Environment Sensors */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Cảm biến {activeZone.floor} • ESP32
          </Text>
          <Pressable onPress={() => router.push('/(tabs)/devices?tab=esp32')}>
            <Text style={[styles.sectionLink, { color: palette.primary }]}>
              {state.connectionMode === 'simulation'
                ? 'ESP32 Mô phỏng'
                : state.connectionMode === 'http'
                  ? 'ESP32 Wi-Fi'
                  : 'ESP32 WS'}{' '}
              • Cấu hình ›
            </Text>
          </Pressable>
        </View>

        {/* 2x2 Sensor Metrics Grid */}
        <View style={styles.metricsGrid}>
          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.warningSoft }]}>
              <Ionicons name="thermometer-outline" size={18} color={palette.warning} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {activeZone.temperature}°C
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              DHT22 • Nhiệt độ
            </Text>
          </Card>

          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.cyanSoft }]}>
              <Ionicons name="water-outline" size={18} color={palette.cyan} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {activeZone.humidity}%
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              DHT22 • Độ ẩm
            </Text>
          </Card>

          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.successSoft }]}>
              <Ionicons name="leaf-outline" size={18} color={palette.success} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {activeZone.aqi} • {aqiLabel}
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              MQ-135 • CO₂ {activeZone.co2Ppm} ppm
            </Text>
          </Card>

          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.purpleSoft }]}>
              <Ionicons name="sunny-outline" size={18} color={palette.purple} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {activeZone.lux} lux
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              BH1750 • PIR {activeZone.motionDetected ? 'Có người' : 'Trống'}
            </Text>
          </Card>
        </View>

        {/* Smart Scenes */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Ngữ cảnh tự động (1 chạm)
          </Text>
          <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
            Đồng bộ IoT tức thì
          </Text>
        </View>

        <View style={styles.scenesGrid}>
          {SMART_SCENES.map((scene) => {
            const isSelected = state.activeSceneId === scene.id;
            return (
              <Pressable
                key={scene.id}
                onPress={() => activateScene(scene.id)}
                style={({ pressed }) => [
                  styles.sceneCard,
                  {
                    backgroundColor: isSelected
                      ? `${scene.accentColor}16`
                      : palette.surface,
                    borderColor: isSelected ? scene.accentColor : palette.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <View style={styles.sceneTop}>
                  <View
                    style={[
                      styles.sceneIcon,
                      { backgroundColor: `${scene.accentColor}22` },
                    ]}>
                    <Ionicons
                      name={scene.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={scene.accentColor}
                    />
                  </View>
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={18} color={scene.accentColor} />
                  )}
                </View>
                <Text style={[styles.sceneTitle, { color: palette.text }]}>
                  {scene.name}
                </Text>
                <Text style={[styles.sceneSub, { color: palette.textMuted }]} numberOfLines={1}>
                  {scene.subtitle}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Upcoming Meeting Card */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Lịch họp & Lối tắt nhanh
          </Text>
        </View>

        <Card style={styles.meetingCard}>
          {nextBooking ? (
            <>
              <View style={styles.meetingTop}>
                <StatusBadge
                  label={nextBooking.checkedIn ? 'Đang họp' : 'Sắp diễn ra'}
                  tone={nextBooking.checkedIn ? 'success' : 'primary'}
                />
                <Text style={[styles.meetingTime, { color: palette.textMuted }]}>
                  {nextBooking.dateLabel} • {nextBooking.timeSlot}
                </Text>
              </View>
              <Text style={[styles.meetingTitle, { color: palette.text }]}>
                {nextBooking.title}
              </Text>
              <Text style={[styles.meetingRoom, { color: palette.textSecondary }]}>
                {nextBooking.roomName} • {nextBooking.attendees} người tham dự
                {nextBooking.preCool ? ' • Tự động làm mát' : ''}
              </Text>
              <View style={styles.meetingActions}>
                {!nextBooking.checkedIn && (
                  <Pressable
                    onPress={() => checkInBooking(nextBooking.id)}
                    style={[styles.meetingBtn, { backgroundColor: palette.primary }]}>
                    <Ionicons name="enter-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.meetingBtnText}>Check-in phòng họp</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => router.push('/(tabs)/booking')}
                  style={[
                    styles.meetingGhostBtn,
                    { backgroundColor: palette.surfaceMuted },
                  ]}>
                  <Text style={[styles.meetingGhostText, { color: palette.text }]}>
                    Quản lý lịch
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            <View style={styles.emptyBookingRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.meetingTitle, { color: palette.text }]}>
                  Không có lịch họp sắp tới
                </Text>
                <Text style={[styles.meetingRoom, { color: palette.textMuted }]}>
                  Bạn có thể đặt nhanh phòng họp hoặc chỗ ngồi linh hoạt.
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/(tabs)/booking')}
                style={[styles.meetingBtn, { backgroundColor: palette.primary }]}>
                <Text style={styles.meetingBtnText}>Đặt ngay</Text>
              </Pressable>
            </View>
          )}
        </Card>

        {/* Quick System Summary */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => router.push('/(tabs)/devices')}
            style={[
              styles.quickCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="hardware-chip-outline" size={20} color={palette.cyan} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { color: palette.text }]}>
                {activeDevicesCount}/{state.devices.length} Thiết bị
              </Text>
              <Text style={[styles.quickSub, { color: palette.textMuted }]}>
                Tải thực: {(totalLiveWatts / 1000).toFixed(2)} kW
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/energy')}
            style={[
              styles.quickCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="leaf-outline" size={20} color={palette.success} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { color: palette.text }]}>
                Tiết kiệm xanh
              </Text>
              <Text style={[styles.quickSub, { color: palette.textMuted }]}>
                {state.energyTips.filter((t) => !t.applied).length} gợi ý mới
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
          </Pressable>
        </View>
      </ScrollView>

      <AccessPassModal visible={qrVisible} onClose={() => setQrVisible(false)} />
      <NotificationsModal visible={notiVisible} onClose={() => setNotiVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greeting: {
    fontSize: 13,
    fontWeight: '600',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  userName: {
    fontSize: 20,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeDotText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  heroCard: {
    borderRadius: OfficeRadius.xl,
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presenceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  presenceText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '600',
  },
  heroTime: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  heroGate: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: OfficeRadius.full,
  },
  modeChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
    paddingTop: OfficeSpacing.md,
    gap: 14,
  },
  heroMeta: {
    gap: 2,
  },
  heroMetaLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
  },
  heroMetaVal: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  checkInBtn: {
    marginLeft: 'auto',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: OfficeRadius.full,
  },
  checkInBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  sectionLink: {
    fontSize: 12,
    fontWeight: '700',
  },
  zoneTabs: {
    gap: 8,
    paddingRight: 10,
  },
  zonePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: OfficeRadius.full,
    borderWidth: 1,
  },
  zonePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '48.4%',
    gap: 6,
    padding: OfficeSpacing.md,
  },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  scenesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  sceneCard: {
    width: '48.4%',
    borderRadius: OfficeRadius.lg,
    borderWidth: 1.5,
    padding: OfficeSpacing.md,
    gap: 6,
  },
  sceneTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sceneIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sceneTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  sceneSub: {
    fontSize: 12,
  },
  meetingCard: {
    gap: 8,
  },
  meetingTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meetingTime: {
    fontSize: 12,
    fontWeight: '600',
  },
  meetingTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  meetingRoom: {
    fontSize: 13,
  },
  meetingActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  meetingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: OfficeRadius.md,
  },
  meetingBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  meetingGhostBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: OfficeRadius.md,
    justifyContent: 'center',
  },
  meetingGhostText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyBookingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: OfficeSpacing.md,
    borderRadius: OfficeRadius.lg,
    borderWidth: 1,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  quickSub: {
    fontSize: 11,
    marginTop: 1,
  },
});
