import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessPassModal } from '@/components/ui/access-pass-modal';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { ThemePreference } from '@/types/office';
import { confirmAction, showAlert } from '@/utils/alert';

const TICKET_CATEGORIES = ['Điều hòa', 'Chiếu sáng', 'Mạng Wifi', 'Thiết bị họp'];
const TICKET_PRIORITIES: ('Thấp' | 'Trung bình' | 'Cao')[] = ['Thấp', 'Trung bình', 'Cao'];

export default function ProfileScreen() {
  const {
    state,
    palette,
    mqttStatus,
    unresolvedAlertCount,
    switchRole,
    logout,
    addVisitorPass,
    toggleVisitorStatus,
    addMaintenanceTicket,
    setThemePreference,
    toggleHaptics,
    toggleSmartAlerts,
    resetDemoData,
    triggerHaptic,
  } = useOffice();

  const [qrVisible, setQrVisible] = useState(false);
  const [visitorModalVisible, setVisitorModalVisible] = useState(false);
  const [ticketModalVisible, setTicketModalVisible] = useState(false);

  const [guestName, setGuestName] = useState('');
  const [guestCompany, setGuestCompany] = useState('');
  const [guestRoom, setGuestRoom] = useState('Phòng 301');

  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketLocation, setTicketLocation] = useState('Phòng 301');
  const [ticketCategory, setTicketCategory] = useState(TICKET_CATEGORIES[0]);
  const [ticketPriority, setTicketPriority] = useState<'Thấp' | 'Trung bình' | 'Cao'>('Trung bình');

  const handleAddVisitor = () => {
    if (!guestName.trim()) {
      showAlert('Thiếu tên khách', 'Vui lòng nhập họ tên khách mời.');
      return;
    }
    addVisitorPass({
      guestName,
      company: guestCompany || 'Khách đối tác',
      visitTime: 'Hôm nay',
      hostRoom: guestRoom,
    });
    setGuestName('');
    setGuestCompany('');
    setVisitorModalVisible(false);
  };

  const handleAddTicket = () => {
    if (!ticketTitle.trim()) {
      showAlert('Thiếu mô tả', 'Vui lòng mô tả ngắn gọn sự cố cần hỗ trợ.');
      return;
    }
    addMaintenanceTicket({
      title: ticketTitle,
      location: ticketLocation,
      category: ticketCategory,
      priority: ticketPriority,
    });
    setTicketTitle('');
    setTicketModalVisible(false);
  };

  const handleReset = () => {
    confirmAction(
      'Khôi phục dữ liệu mẫu',
      'Đưa toàn bộ trạng thái thiết bị, lịch họp và cài đặt về mặc định ban đầu?',
      () => resetDemoData(),
      'Khôi phục'
    );
  };

  const servoDoor = state.devices.find((d) => d.type === 'servo');
  const isDoorClosed = servoDoor ? (servoDoor.level ?? 0) === 0 : false;

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <Text style={[styles.pageTitle, { color: palette.text }]}>
          Tiện ích & Cá nhân
        </Text>

        {/* User Profile Card */}
        <Card style={styles.profileCard}>
          <View style={styles.profileRow}>
            <View style={[styles.avatar, { backgroundColor: palette.primary }]}>
              <Text style={styles.avatarText}>{state.user.avatarInitials}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.userName, { color: palette.text }]}>
                {state.user.name}
              </Text>
              <Text style={[styles.userRole, { color: palette.textSecondary }]}>
                {state.user.roleTitle} • {state.user.department}
              </Text>
              <Text style={[styles.userEmail, { color: palette.textMuted }]}>
                {state.user.email} • Thẻ RFID: {state.user.rfidUid}
              </Text>
            </View>
          </View>

          <View style={styles.roleSwitchRow}>
            <Pressable
              onPress={() => switchRole('employee')}
              style={[
                styles.roleBtn,
                {
                  backgroundColor:
                    state.user.role === 'employee'
                      ? palette.primarySoft
                      : palette.surfaceMuted,
                  borderColor:
                    state.user.role === 'employee' ? palette.primary : 'transparent',
                  borderWidth: 1,
                },
              ]}>
              <Text
                style={[
                  styles.roleBtnText,
                  {
                    color:
                      state.user.role === 'employee'
                        ? palette.primary
                        : palette.textSecondary,
                  },
                ]}>
                Chế độ Nhân viên
              </Text>
            </Pressable>

            <Pressable
              onPress={() => switchRole('admin')}
              style={[
                styles.roleBtn,
                {
                  backgroundColor:
                    state.user.role === 'admin'
                      ? palette.purpleSoft
                      : palette.surfaceMuted,
                  borderColor:
                    state.user.role === 'admin' ? palette.purple : 'transparent',
                  borderWidth: 1,
                },
              ]}>
              <Text
                style={[
                  styles.roleBtnText,
                  {
                    color:
                      state.user.role === 'admin'
                        ? palette.purple
                        : palette.textSecondary,
                  },
                ]}>
                Chế độ Quản lý
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setQrVisible(true)}
            style={[styles.qrBanner, { backgroundColor: palette.surfaceMuted }]}>
            <Ionicons name="qr-code-outline" size={20} color={palette.primary} />
            <Text style={[styles.qrBannerText, { color: palette.text }]}>
              Mở thẻ QR ra vào tòa nhà ({state.user.badgeCode})
            </Text>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/devices?tab=esp32')}
            style={[styles.qrBanner, { backgroundColor: palette.surfaceMuted }]}>
            <Ionicons name="hardware-chip-outline" size={20} color={palette.cyan} />
            <Text style={[styles.qrBannerText, { color: palette.text }]}>
              Cấu hình MQTT & ESP32 ({state.mqttConfig.brokerHost} •{' '}
              {mqttStatus === 'connected' ? 'Đã kết nối' : 'Chưa kết nối'})
            </Text>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/alerts')}
            style={[styles.qrBanner, { backgroundColor: palette.surfaceMuted }]}>
            <Ionicons name="warning-outline" size={20} color={palette.warning} />
            <Text style={[styles.qrBannerText, { color: palette.text }]}>
              Trung tâm Cảnh báo ({unresolvedAlertCount} chưa xử lý)
            </Text>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/history')}
            style={[styles.qrBanner, { backgroundColor: palette.surfaceMuted }]}>
            <Ionicons name="time-outline" size={20} color={palette.primary} />
            <Text style={[styles.qrBannerText, { color: palette.text }]}>
              Lịch sử Cảm biến, RFID & Thiết bị ({state.sensorHistory.length} mẫu)
            </Text>
            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
          </Pressable>
        </Card>

        {/* Admin Building Overview (visible in Admin role) */}
        {state.user.role === 'admin' && (
          <Card style={[styles.adminCard, { borderColor: palette.purple }]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                <Ionicons name="shield-checkmark" size={18} color={palette.purple} />
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Giám sát Quản trị Phòng 301
                </Text>
              </View>
              <StatusBadge label="Admin" tone="purple" />
            </View>
            <View style={styles.adminGrid}>
              <View style={[styles.adminStat, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.adminNum, { color: palette.text }]}>6/8 chỗ</Text>
                <Text style={[styles.adminLbl, { color: palette.textMuted }]}>
                  Nhân sự trong phòng
                </Text>
              </View>
              <View style={[styles.adminStat, { backgroundColor: palette.surfaceMuted }]}>
                <Text
                  style={[
                    styles.adminNum,
                    { color: isDoorClosed ? palette.success : palette.primary },
                  ]}>
                  {isDoorClosed ? 'Đang đóng' : 'Đang mở'}
                </Text>
                <Text style={[styles.adminLbl, { color: palette.textMuted }]}>
                  Cửa Servo SG90
                </Text>
              </View>
              <View style={[styles.adminStat, { backgroundColor: palette.surfaceMuted }]}>
                <Text style={[styles.adminNum, { color: palette.warning }]}>
                  {state.tickets.length} phiếu
                </Text>
                <Text style={[styles.adminLbl, { color: palette.textMuted }]}>
                  Yêu cầu bảo trì
                </Text>
              </View>
            </View>
          </Card>
        )}

        {/* Visitor Passes */}
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Đăng ký Khách đến ({state.visitors.length})
          </Text>
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setVisitorModalVisible(true);
            }}
            style={[styles.smallAddBtn, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="person-add-outline" size={14} color={palette.primary} />
            <Text style={[styles.smallAddText, { color: palette.primary }]}>Mời khách</Text>
          </Pressable>
        </View>

        {state.visitors.map((v) => (
          <Card key={v.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: palette.text }]}>
                  {v.guestName} • {v.company}
                </Text>
                <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                  {v.visitTime} • {v.hostRoom} • Mã: {v.passCode}
                </Text>
              </View>
              <Pressable onPress={() => toggleVisitorStatus(v.id)}>
                <StatusBadge
                  label={v.status === 'checked_in' ? 'Đã đến' : 'Chờ check-in'}
                  tone={v.status === 'checked_in' ? 'success' : 'warning'}
                />
              </Pressable>
            </View>
          </Card>
        ))}

        {/* Maintenance Tickets */}
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Báo cáo sự cố & Bảo trì ({state.tickets.length})
          </Text>
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setTicketModalVisible(true);
            }}
            style={[styles.smallAddBtn, { backgroundColor: palette.warningSoft }]}>
            <Ionicons name="construct-outline" size={14} color={palette.warning} />
            <Text style={[styles.smallAddText, { color: palette.warning }]}>Báo sự cố</Text>
          </Pressable>
        </View>

        {state.tickets.map((tk) => (
          <Card key={tk.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemTitle, { color: palette.text, flex: 1 }]}>
                {tk.title}
              </Text>
              <StatusBadge
                label={tk.status}
                tone={tk.status === 'Hoàn tất' ? 'success' : 'warning'}
              />
            </View>
            <Text style={[styles.itemSub, { color: palette.textMuted }]}>
              {tk.location} • {tk.category} • Ưu tiên: {tk.priority} • {tk.createdAt}
            </Text>
          </Card>
        ))}

        {/* Settings */}
        <Text style={[styles.sectionTitle, { color: palette.text, marginTop: 4 }]}>
          Cài đặt ứng dụng
        </Text>

        <Card style={styles.settingsCard}>
          <Text style={[styles.settingLabel, { color: palette.text }]}>
            Giao diện hiển thị
          </Text>
          <View style={styles.themeRow}>
            {(
              [
                { id: 'system', label: 'Hệ thống' },
                { id: 'light', label: 'Sáng' },
                { id: 'dark', label: 'Tối' },
              ] as { id: ThemePreference; label: string }[]
            ).map((opt) => {
              const active = state.themePreference === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setThemePreference(opt.id)}
                  style={[
                    styles.themeBtn,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.themeBtnText,
                      { color: active ? '#FFFFFF' : palette.textSecondary },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.switchRow, { borderTopColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.settingLabel, { color: palette.text }]}>
                Phản hồi rung (Haptics)
              </Text>
              <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                Rung nhẹ khi bật tắt thiết bị IoT
              </Text>
            </View>
            <Switch
              value={state.hapticsEnabled}
              onValueChange={toggleHaptics}
              trackColor={{ false: palette.border, true: `${palette.primary}90` }}
              thumbColor={state.hapticsEnabled ? palette.primary : palette.surface}
            />
          </View>

          <View style={[styles.switchRow, { borderTopColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.settingLabel, { color: palette.text }]}>
                Cảnh báo năng lượng & An ninh
              </Text>
              <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                Nhắc nhở khi phòng trống quên tắt thiết bị
              </Text>
            </View>
            <Switch
              value={state.smartAlertsEnabled}
              onValueChange={toggleSmartAlerts}
              trackColor={{ false: palette.border, true: `${palette.primary}90` }}
              thumbColor={state.smartAlertsEnabled ? palette.primary : palette.surface}
            />
          </View>
        </Card>

        <View style={styles.footerActions}>
          <Pressable
            onPress={handleReset}
            style={[
              styles.footerBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="refresh-outline" size={18} color={palette.textSecondary} />
            <Text style={[styles.footerBtnText, { color: palette.textSecondary }]}>
              Khôi phục dữ liệu mẫu
            </Text>
          </Pressable>

          <Pressable
            onPress={logout}
            style={[
              styles.footerBtn,
              { backgroundColor: palette.dangerSoft, borderColor: palette.dangerSoft },
            ]}>
            <Ionicons name="log-out-outline" size={18} color={palette.danger} />
            <Text style={[styles.footerBtnText, { color: palette.danger }]}>
              Đăng xuất tài khoản
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <AccessPassModal visible={qrVisible} onClose={() => setQrVisible(false)} />

      {/* Visitor Modal */}
      <Modal
        visible={visitorModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setVisitorModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setVisitorModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Tạo thẻ QR mời khách
              </Text>
              <Pressable onPress={() => setVisitorModalVisible(false)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <TextInput
              value={guestName}
              onChangeText={setGuestName}
              placeholder="Họ và tên khách"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <TextInput
              value={guestCompany}
              onChangeText={setGuestCompany}
              placeholder="Công ty / Đơn vị"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <TextInput
              value={guestRoom}
              onChangeText={setGuestRoom}
              placeholder="Phòng đón tiếp"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />

            <Pressable
              onPress={handleAddVisitor}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.submitBtnText}>Cấp mã QR khách đến</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Maintenance Ticket Modal */}
      <Modal
        visible={ticketModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTicketModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setTicketModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Gửi báo cáo sự cố
              </Text>
              <Pressable onPress={() => setTicketModalVisible(false)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <TextInput
              value={ticketTitle}
              onChangeText={setTicketTitle}
              placeholder="Mô tả sự cố (VD: Điều hòa T8 kêu to)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
            <TextInput
              value={ticketLocation}
              onChangeText={setTicketLocation}
              placeholder="Vị trí (Tầng / Phòng)"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />

            <View style={styles.optionWrap}>
              {TICKET_CATEGORIES.map((cat) => {
                const active = ticketCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setTicketCategory(cat)}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor: active
                          ? palette.primarySoft
                          : palette.surfaceMuted,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.optionChipText,
                        { color: active ? palette.primary : palette.textSecondary },
                      ]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.optionWrap}>
              {TICKET_PRIORITIES.map((pri) => {
                const active = ticketPriority === pri;
                return (
                  <Pressable
                    key={pri}
                    onPress={() => setTicketPriority(pri)}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor: active
                          ? palette.warningSoft
                          : palette.surfaceMuted,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.optionChipText,
                        { color: active ? palette.warning : palette.textSecondary },
                      ]}>
                      Ưu tiên: {pri}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={handleAddTicket}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.submitBtnText}>Gửi yêu cầu kỹ thuật</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  profileCard: {
    gap: OfficeSpacing.md,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  userName: {
    fontSize: 17,
    fontWeight: '800',
  },
  userRole: {
    fontSize: 13,
    fontWeight: '600',
  },
  userEmail: {
    fontSize: 12,
  },
  roleSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  roleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
  },
  roleBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  qrBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: OfficeRadius.md,
  },
  qrBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  adminCard: {
    gap: 12,
    borderWidth: 1.5,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  adminGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  adminStat: {
    flex: 1,
    padding: 10,
    borderRadius: OfficeRadius.md,
    gap: 2,
  },
  adminNum: {
    fontSize: 15,
    fontWeight: '800',
  },
  adminLbl: {
    fontSize: 11,
  },
  smallAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: OfficeRadius.full,
  },
  smallAddText: {
    fontSize: 12,
    fontWeight: '700',
  },
  itemCard: {
    gap: 4,
    padding: OfficeSpacing.md,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemSub: {
    fontSize: 12,
  },
  settingsCard: {
    gap: OfficeSpacing.md,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
  },
  themeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    paddingTop: OfficeSpacing.md,
  },
  footerActions: {
    gap: 10,
    marginTop: 4,
  },
  footerBtn: {
    height: 48,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: OfficeRadius.xl,
    borderTopRightRadius: OfficeRadius.xl,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalInput: {
    height: 46,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: OfficeRadius.sm,
  },
  optionChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  submitBtn: {
    height: 48,
    borderRadius: OfficeRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
