import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessPassModal } from '@/components/ui/access-pass-modal';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { NotificationsModal } from '@/components/ui/notifications-modal';
import { TelemetryChart } from '@/components/ui/telemetry-chart';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { SMART_SCENES } from '@/data/mock-office';
import { showAlert } from '@/utils/alert';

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
    unresolvedAlertCount,
    activeZone,
    totalLiveWatts,
    mqttStatus,
    hasLiveData,
    isTelemetryStale,
    setAutoMode,
    toggleSecurityArmed,
    sendLcdMessage,
    activateScene,
    toggleDevice,
    reconnectMqtt,
  } = useOffice();

  const [qrVisible, setQrVisible] = useState(false);
  const [notiVisible, setNotiVisible] = useState(false);
  const [lcdInput, setLcdInput] = useState('');

  const primaryNode = state.esp32Nodes[0];
  const isSim = state.connectionMode === 'simulation';
  const relayDevice = state.devices.find((d) => d.type === 'relay');
  const fanLedDevice = state.devices.find((d) => d.type === 'led');
  const servoDevice = state.devices.find((d) => d.type === 'servo');

  const activeDevicesCount = useMemo(
    () => state.devices.filter((d) => d.isOn).length,
    [state.devices]
  );

  const espOnline = isSim || (primaryNode?.status === 'online' && !isTelemetryStale);
  const lastUpdatedLabel = primaryNode?.lastSync ?? 'Chưa nhận dữ liệu';

  const handleQuickDeviceToggle = (deviceId?: string) => {
    if (!deviceId) return;
    const res = toggleDevice(deviceId);
    if (!res.ok && res.reason) {
      showAlert('Chế độ Tự động (Auto Mode)', res.reason);
    }
  };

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
                label={state.user.role === 'admin' ? 'Quản trị' : 'Nhân viên'}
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

        {/* System Status & Alert Hero Card */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: activeZone.alarmActive
                ? palette.danger
                : palette.primary,
            },
          ]}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.presencePill}>
                <View
                  style={[
                    styles.presenceDot,
                    {
                      backgroundColor: activeZone.alarmActive
                        ? '#FEF08A'
                        : espOnline
                          ? '#34D399'
                          : '#FBBF24',
                    },
                  ]}
                />
                <Text style={styles.presenceText}>
                  {activeZone.alarmActive
                    ? 'CẢNH BÁO AN NINH / THẺ RFID LẠ!'
                    : espOnline
                      ? 'ESP32 ĐANG ĐỒNG BỘ THỜI GIAN THỰC'
                      : 'CHỜ TÍN HIỆU TỪ ESP32'}
                </Text>
              </View>

              <Text style={styles.heroTime}>
                {activeZone.autoMode ? 'Chế độ: TỰ ĐỘNG (AUTO)' : 'Chế độ: THỦ CÔNG (MANUAL)'}
              </Text>
              <Text style={styles.heroGate}>
                RFID gần nhất: {activeZone.lastRfidUid} (
                {activeZone.lastRfidUid === '--'
                  ? 'Chưa quét'
                  : activeZone.lastRfidValid
                    ? 'Hợp lệ'
                    : 'Từ chối'}
                ) • Cập nhật: {lastUpdatedLabel}
              </Text>
            </View>

            <Pressable
              onPress={() => setAutoMode(!activeZone.autoMode)}
              style={styles.modeChip}>
              <Ionicons
                name={activeZone.autoMode ? 'sparkles-outline' : 'hand-left-outline'}
                size={14}
                color="#FFFFFF"
              />
              <Text style={styles.modeChipText}>
                {activeZone.autoMode ? 'AUTO' : 'MANUAL'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.heroFooter}>
            <Pressable
              onPress={() => router.push('/(tabs)/devices?tab=esp32')}
              style={styles.securityPill}>
              <Ionicons
                name={
                  state.connectionMode === 'mqtt'
                    ? mqttStatus === 'connected'
                      ? 'cloud-done-outline'
                      : 'cloud-offline-outline'
                    : 'hardware-chip-outline'
                }
                size={15}
                color="#FFFFFF"
              />
              <Text style={styles.securityPillText}>
                {state.connectionMode === 'mqtt'
                  ? `MQTT: ${
                      mqttStatus === 'connected'
                        ? 'Online'
                        : mqttStatus === 'connecting'
                          ? 'Đang nối...'
                          : 'Mất kết nối'
                    }`
                  : state.connectionMode === 'simulation'
                    ? 'Chế độ Mô phỏng'
                    : `${state.connectionMode.toUpperCase()}`}
              </Text>
            </Pressable>

            <Pressable
              onPress={toggleSecurityArmed}
              style={({ pressed }) => [
                styles.checkInBtn,
                { opacity: pressed ? 0.86 : 1 },
              ]}>
              <Ionicons
                name={activeZone.securityArmed ? 'shield' : 'shield-outline'}
                size={15}
                color={activeZone.securityArmed ? palette.danger : palette.primary}
              />
              <Text
                style={[
                  styles.checkInBtnText,
                  { color: activeZone.securityArmed ? palette.danger : palette.primary },
                ]}>
                {activeZone.securityArmed ? 'Bảo vệ: BẬT' : 'Bảo vệ: TẮT'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Offline / Waiting / Stale State Banner in Real Mode */}
        {!isSim && (!hasLiveData || isTelemetryStale) && (
          <Card style={[styles.offlineCard, { borderColor: palette.warning }]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                <Ionicons name="alert-circle-outline" size={18} color={palette.warning} />
                <Text style={[styles.offlineTitle, { color: palette.text }]}>
                  {!hasLiveData
                    ? 'Chưa nhận được dữ liệu thực từ ESP32'
                    : 'Dữ liệu đã quá hạn (> 12s)'}
                </Text>
              </View>
              <Pressable
                onPress={reconnectMqtt}
                style={[styles.retryBtn, { backgroundColor: palette.primarySoft }]}>
                <Text style={[styles.retryText, { color: palette.primary }]}>Kết nối lại</Text>
              </Pressable>
            </View>
            <Text style={[styles.offlineSub, { color: palette.textSecondary }]}>
              Không hiển thị số giả thay thế phần cứng. Kiểm tra nguồn ESP32, Wi-Fi và MQTT{' '}
              {state.mqttConfig.brokerHost}.
            </Text>
          </Card>
        )}

        {/* Quick Navigation to Dedicated Screens (8.5, 8.6, 8.7, 8.8) */}
        <View style={styles.navGrid}>
          <Pressable
            onPress={() => router.push('/sensors')}
            style={[
              styles.navChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="thermometer-outline" size={18} color={palette.warning} />
            <Text style={[styles.navText, { color: palette.text }]}>Cảm biến</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/rfid')}
            style={[
              styles.navChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="card-outline" size={18} color={palette.success} />
            <Text style={[styles.navText, { color: palette.text }]}>
              RFID ({state.rfidLogs.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/alerts')}
            style={[
              styles.navChip,
              {
                backgroundColor:
                  unresolvedAlertCount > 0 ? palette.dangerSoft : palette.surface,
                borderColor: unresolvedAlertCount > 0 ? palette.danger : palette.border,
              },
            ]}>
            <Ionicons
              name="warning-outline"
              size={18}
              color={unresolvedAlertCount > 0 ? palette.danger : palette.warning}
            />
            <Text
              style={[
                styles.navText,
                { color: unresolvedAlertCount > 0 ? palette.danger : palette.text },
              ]}>
              Cảnh báo ({unresolvedAlertCount})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/history')}
            style={[
              styles.navChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="time-outline" size={18} color={palette.primary} />
            <Text style={[styles.navText, { color: palette.text }]}>Lịch sử</Text>
          </Pressable>
        </View>

        {/* Sensor Group Header */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Nhóm cảm biến (11 thiết bị chuẩn)
          </Text>
          <Pressable onPress={() => router.push('/sensors')}>
            <Text style={[styles.sectionLink, { color: palette.primary }]}>Chi tiết ›</Text>
          </Pressable>
        </View>

        {/* 2x2 Real Sensor Metrics Grid */}
        <View style={styles.metricsGrid}>
          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.warningSoft }]}>
              <Ionicons name="thermometer-outline" size={18} color={palette.warning} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {hasLiveData ? `${activeZone.temperature}°C` : '--'}
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              DHT11 • Nhiệt độ
            </Text>
          </Card>

          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.cyanSoft }]}>
              <Ionicons name="water-outline" size={18} color={palette.cyan} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {hasLiveData ? `${activeZone.humidity}%` : '--'}
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              DHT11 • Độ ẩm
            </Text>
          </Card>

          <Card style={styles.metricCard}>
            <View style={[styles.metricIcon, { backgroundColor: palette.successSoft }]}>
              <Ionicons name="walk-outline" size={18} color={palette.success} />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {hasLiveData ? `${activeZone.distanceCm} cm` : '--'}
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              HC-SR04 • {hasLiveData ? (activeZone.motionDetected ? 'Có người' : 'Trống') : 'Chờ'}
            </Text>
          </Card>

          <Card style={styles.metricCard}>
            <View
              style={[
                styles.metricIcon,
                { backgroundColor: palette.purpleSoft },
              ]}>
              <Ionicons
                name="options-outline"
                size={18}
                color={palette.purple}
              />
            </View>
            <Text style={[styles.metricValue, { color: palette.text }]}>
              {hasLiveData ? `${activeZone.potThresholdTemp}°C` : '--'}
            </Text>
            <Text style={[styles.metricLabel, { color: palette.textMuted }]}>
              Biến trở • Ngưỡng quạt ({hasLiveData ? `${activeZone.potentiometerPercent}%` : '--'})
            </Text>
          </Card>
        </View>

        {/* Temperature & Humidity Real History Chart */}
        <Card style={styles.lcdCard}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Biểu đồ Nhiệt độ & Độ ẩm thực tế
            </Text>
            <Pressable onPress={() => router.push('/history')}>
              <Text style={[styles.sectionLink, { color: palette.primary }]}>Lịch sử ›</Text>
            </Pressable>
          </View>
          <TelemetryChart points={state.sensorHistory} />
        </Card>

        {/* Quick Device Group (8.3) */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Nhóm thiết bị ({activeDevicesCount}/{state.devices.length} đang bật)
          </Text>
          <Pressable onPress={() => router.push('/(tabs)/devices')}>
            <Text style={[styles.sectionLink, { color: palette.primary }]}>
              Tải {totalLiveWatts}W • Mở ›
            </Text>
          </Pressable>
        </View>

        <View style={styles.quickRow}>
          {relayDevice && (
            <Pressable
              onPress={() => handleQuickDeviceToggle(relayDevice.id)}
              style={[
                styles.quickCard,
                {
                  backgroundColor: relayDevice.isOn ? palette.warningSoft : palette.surface,
                  borderColor: relayDevice.isOn ? palette.warning : palette.border,
                },
              ]}>
              <Ionicons
                name="bulb-outline"
                size={21}
                color={relayDevice.isOn ? palette.warning : palette.textMuted}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.quickTitle, { color: palette.text }]}>Đèn (Relay)</Text>
                <Text style={[styles.quickSub, { color: palette.textMuted }]}>
                  {relayDevice.isOn ? 'BẬT' : 'TẮT'} • Lux QƯ: {activeZone.luxValue}
                </Text>
              </View>
            </Pressable>
          )}

          {fanLedDevice && (
            <Pressable
              onPress={() => handleQuickDeviceToggle(fanLedDevice.id)}
              style={[
                styles.quickCard,
                {
                  backgroundColor: fanLedDevice.isOn ? palette.cyanSoft : palette.surface,
                  borderColor: fanLedDevice.isOn ? palette.cyan : palette.border,
                },
              ]}>
              <Ionicons
                name="aperture-outline"
                size={21}
                color={fanLedDevice.isOn ? palette.cyan : palette.textMuted}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.quickTitle, { color: palette.text }]}>LED Quạt (MP)</Text>
                <Text style={[styles.quickSub, { color: palette.textMuted }]}>
                  {fanLedDevice.isOn ? 'ĐANG SÁNG' : 'ĐANG TẮT'}
                </Text>
              </View>
            </Pressable>
          )}
        </View>

        <View style={styles.quickRow}>
          {servoDevice && (
            <Pressable
              onPress={() => handleQuickDeviceToggle(servoDevice.id)}
              style={[
                styles.quickCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Ionicons
                name="sync-circle-outline"
                size={21}
                color={servoDevice.isOn ? palette.success : palette.textMuted}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.quickTitle, { color: palette.text }]}>
                  Cửa Servo ({servoDevice.level ?? 0}°)
                </Text>
                <Text style={[styles.quickSub, { color: palette.textMuted }]}>
                  {servoDevice.isOn ? 'Đang mở' : 'Đang đóng'}
                </Text>
              </View>
            </Pressable>
          )}

          <Pressable
            onPress={() => router.push('/rfid')}
            style={[
              styles.quickCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons
              name="card-outline"
              size={21}
              color={activeZone.lastRfidValid ? palette.primary : palette.danger}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { color: palette.text }]}>RFID RC522</Text>
              <Text style={[styles.quickSub, { color: palette.textMuted }]} numberOfLines={1}>
                {activeZone.lastRfidUid}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Live LCD 16x2 I2C Preview & Quick Message */}
        <Card style={styles.lcdCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <Ionicons name="tv-outline" size={18} color={palette.primary} />
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Màn hình LCD 16x2 I2C (Tại chỗ)
              </Text>
            </View>
            <StatusBadge label="0x27" tone="primary" />
          </View>

          <View style={styles.lcdDisplay}>
            <Text style={styles.lcdLine}>{activeZone.lcdLine1}</Text>
            <Text style={styles.lcdLine}>{activeZone.lcdLine2}</Text>
          </View>

          <View style={styles.lcdInputRow}>
            <TextInput
              value={lcdInput}
              onChangeText={(t) => setLcdInput(t.slice(0, 16))}
              maxLength={16}
              placeholder="Nhắn lên dòng 2 LCD (16 ký tự)..."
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
              onPress={() => {
                sendLcdMessage(lcdInput || 'P.301 SAN SANG');
                setLcdInput('');
              }}
              style={[styles.lcdSendBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.lcdSendText}>Gửi</Text>
            </Pressable>
          </View>
        </Card>

        {/* Smart Scenes */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Ngữ cảnh 1 chạm (MQTT Control)
          </Text>
          <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
            Auto • Họp • Nghỉ • Bảo vệ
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
                    backgroundColor: isSelected ? `${scene.accentColor}16` : palette.surface,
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
                <Text style={[styles.sceneTitle, { color: palette.text }]}>{scene.name}</Text>
                <Text style={[styles.sceneSub, { color: palette.textMuted }]} numberOfLines={1}>
                  {scene.subtitle}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <AccessPassModal visible={qrVisible} onClose={() => setQrVisible(false)} />
      <NotificationsModal visible={notiVisible} onClose={() => setNotiVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { padding: OfficeSpacing.lg, gap: OfficeSpacing.md, paddingBottom: 28 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greeting: { fontSize: 13, fontWeight: '600' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  userName: { fontSize: 20, fontWeight: '800' },
  headerActions: { flexDirection: 'row', gap: 8 },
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
  badgeDotText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  heroCard: { borderRadius: OfficeRadius.xl, padding: OfficeSpacing.lg, gap: OfficeSpacing.md },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  presencePill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  presenceDot: { width: 8, height: 8, borderRadius: 4 },
  presenceText: { color: 'rgba(255,255,255,0.92)', fontSize: 11, fontWeight: '800', flex: 1 },
  heroTime: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', marginTop: 2 },
  heroGate: { color: 'rgba(255,255,255,0.88)', fontSize: 11, lineHeight: 16 },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: OfficeRadius.full,
  },
  modeChipText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
    paddingTop: OfficeSpacing.md,
    gap: 10,
  },
  securityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: OfficeRadius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  securityPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  checkInBtn: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: OfficeRadius.full,
  },
  checkInBtnText: { fontSize: 12, fontWeight: '800' },
  offlineCard: { gap: 6, borderWidth: 1 },
  offlineTitle: { fontSize: 13, fontWeight: '700' },
  offlineSub: { fontSize: 12, lineHeight: 17 },
  retryBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: OfficeRadius.sm },
  retryText: { fontSize: 11, fontWeight: '700' },
  navGrid: { flexDirection: 'row', gap: 8 },
  navChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
  },
  navText: { fontSize: 11, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionSub: { fontSize: 12, fontWeight: '500' },
  sectionLink: { fontSize: 12, fontWeight: '700' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: { width: '48.4%', gap: 6, padding: OfficeSpacing.md },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: { fontSize: 18, fontWeight: '800', marginTop: 2 },
  metricLabel: { fontSize: 11, fontWeight: '600' },
  lcdCard: { gap: OfficeSpacing.sm },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lcdDisplay: {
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
  lcdInputRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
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
  scenesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sceneCard: {
    width: '48.4%',
    borderRadius: OfficeRadius.lg,
    borderWidth: 1.5,
    padding: OfficeSpacing.md,
    gap: 6,
  },
  sceneTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sceneIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sceneTitle: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  sceneSub: { fontSize: 11 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: OfficeSpacing.md,
    borderRadius: OfficeRadius.lg,
    borderWidth: 1,
  },
  quickTitle: { fontSize: 13, fontWeight: '700' },
  quickSub: { fontSize: 11, marginTop: 1 },
});
