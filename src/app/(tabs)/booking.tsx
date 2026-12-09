import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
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

import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { TIME_SLOTS } from '@/data/mock-office';
import { MeetingRoom } from '@/types/office';
import { confirmAction } from '@/utils/alert';

export default function BookingScreen() {
  const {
    state,
    palette,
    bookRoom,
    cancelBooking,
    checkInBooking,
    toggleDeskReservation,
    triggerHaptic,
  } = useOffice();

  const [segment, setSegment] = useState<'rooms' | 'desks'>('rooms');

  const [bookingRoom, setBookingRoom] = useState<MeetingRoom | null>(null);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [dateLabel, setDateLabel] = useState<'Hôm nay' | 'Ngày mai'>('Hôm nay');
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [attendees, setAttendees] = useState(4);
  const [preCool, setPreCool] = useState(true);

  const availableDesksCount = useMemo(
    () => state.desks.filter((d) => d.status === 'available').length,
    [state.desks]
  );

  const openBookModal = (room: MeetingRoom) => {
    triggerHaptic('light');
    setBookingRoom(room);
    setMeetingTitle('');
    setAttendees(Math.min(4, room.capacity));
    setPreCool(true);
  };

  const handleConfirmBooking = () => {
    if (!bookingRoom) return;
    bookRoom({
      roomId: bookingRoom.id,
      title: meetingTitle || `Họp tại ${bookingRoom.name}`,
      dateLabel,
      timeSlot,
      attendees,
      preCool,
    });
    setBookingRoom(null);
  };

  const handleCancelBooking = (id: string, title: string) => {
    confirmAction(
      'Hủy lịch họp',
      `Bạn muốn hủy lịch "${title}"?`,
      () => cancelBooking(id),
      'Hủy lịch',
      'Giữ lại'
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.text }]}>Lịch phòng & Chỗ ngồi</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Quản lý đặt giờ & bàn làm việc tại Phòng Thông minh P.301
        </Text>

        {/* Segmented Control */}
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}>
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setSegment('rooms');
            }}
            style={[
              styles.segmentBtn,
              segment === 'rooms' && { backgroundColor: palette.surface },
            ]}>
            <Ionicons
              name="people-outline"
              size={16}
              color={segment === 'rooms' ? palette.primary : palette.textMuted}
            />
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'rooms' ? palette.text : palette.textMuted },
              ]}>
              Lịch phòng ({state.bookings.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setSegment('desks');
            }}
            style={[
              styles.segmentBtn,
              segment === 'desks' && { backgroundColor: palette.surface },
            ]}>
            <Ionicons
              name="desktop-outline"
              size={16}
              color={segment === 'desks' ? palette.primary : palette.textMuted}
            />
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'desks' ? palette.text : palette.textMuted },
              ]}>
              Bàn làm việc ({availableDesksCount} trống)
            </Text>
          </Pressable>
        </View>
      </View>

      {segment === 'rooms' ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {/* My Bookings */}
          {state.bookings.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Lịch đã đặt của bạn ({state.bookings.length})
              </Text>
              {state.bookings.map((bk) => (
                <Card key={bk.id} style={styles.bookingCard}>
                  <View style={styles.rowBetween}>
                    <StatusBadge
                      label={bk.checkedIn ? 'Đã Check-in' : `${bk.dateLabel} • ${bk.timeSlot}`}
                      tone={bk.checkedIn ? 'success' : 'primary'}
                    />
                    <Pressable onPress={() => handleCancelBooking(bk.id, bk.title)}>
                      <Text style={[styles.cancelText, { color: palette.danger }]}>Hủy</Text>
                    </Pressable>
                  </View>
                  <Text style={[styles.bookingTitle, { color: palette.text }]}>
                    {bk.title}
                  </Text>
                  <Text style={[styles.bookingMeta, { color: palette.textSecondary }]}>
                    {bk.roomName} • {bk.attendees} người
                    {bk.preCool ? ' • Tự động làm mát 10p trước họp' : ''}
                  </Text>
                  {!bk.checkedIn && (
                    <Pressable
                      onPress={() => checkInBooking(bk.id)}
                      style={[styles.checkInRoomBtn, { backgroundColor: palette.primarySoft }]}>
                      <Ionicons name="checkmark-circle-outline" size={16} color={palette.primary} />
                      <Text style={[styles.checkInRoomText, { color: palette.primary }]}>
                        Check-in & Bật thiết bị phòng
                      </Text>
                    </Pressable>
                  )}
                </Card>
              ))}
            </View>
          )}

          {/* RFID Access History */}
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Nhật ký ra vào RFID RC522 ({state.rfidLogs.length})
          </Text>
          {state.rfidLogs.length === 0 ? (
            <Card style={styles.bookingCard} muted>
              <Text style={[styles.bookingMeta, { color: palette.textMuted }]}>
                Chưa có lượt quét thẻ RFID nào từ phần cứng. Mở màn hình RFID từ Tổng quan để xem
                chi tiết.
              </Text>
            </Card>
          ) : (
            state.rfidLogs.slice(0, 5).map((log) => (
            <Card key={log.id} style={styles.bookingCard}>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={log.granted ? `Hợp lệ • ${log.uid}` : `Từ chối • ${log.uid}`}
                  tone={log.granted ? 'success' : 'danger'}
                />
                <Text style={[styles.roomSub, { color: palette.textMuted }]}>{log.time}</Text>
              </View>
              <Text style={[styles.bookingTitle, { color: palette.text }]}>
                {log.userName} ({log.method})
              </Text>
              <Text style={[styles.bookingMeta, { color: palette.textSecondary }]}>
                {log.note}
              </Text>
            </Card>
            ))
          )}

          {/* Room Status Card */}
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Thông tin phòng hiện tại
          </Text>

          {state.rooms.map((room) => {
            const tone =
              room.status === 'available'
                ? 'success'
                : room.status === 'occupied'
                  ? 'danger'
                  : 'warning';
            const statusLabel =
              room.status === 'available'
                ? 'Đang trống'
                : room.status === 'occupied'
                  ? 'Đang họp'
                  : 'Sắp có lịch';

            return (
              <Card key={room.id} style={styles.roomCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.roomName, { color: palette.text }]}>
                      {room.name}
                    </Text>
                    <Text style={[styles.roomSub, { color: palette.textMuted }]}>
                      {room.floor} • Tối đa {room.capacity} người • {room.temperature}°C
                    </Text>
                  </View>
                  <StatusBadge label={statusLabel} tone={tone} />
                </View>

                {room.currentMeeting && (
                  <Text style={[styles.currentMeeting, { color: palette.textSecondary }]}>
                    Hiện tại: {room.currentMeeting}
                  </Text>
                )}

                <View style={styles.amenitiesRow}>
                  {room.amenities.map((a) => (
                    <View
                      key={a}
                      style={[styles.amenityTag, { backgroundColor: palette.surfaceMuted }]}>
                      <Text style={[styles.amenityText, { color: palette.textSecondary }]}>
                        {a}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.roomFooter}>
                  <Text style={[styles.nextSlot, { color: palette.textMuted }]}>
                    {room.nextAvailable}
                  </Text>
                  <Pressable
                    onPress={() => openBookModal(room)}
                    style={[styles.bookBtn, { backgroundColor: palette.primary }]}>
                    <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.bookBtnText}>Đặt phòng</Text>
                  </Pressable>
                </View>
              </Card>
            );
          })}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          <Card>
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Sơ đồ chỗ ngồi Phòng 301
                </Text>
                <Text style={[styles.roomSub, { color: palette.textMuted }]}>
                  Chỗ ngồi của bạn: Bàn {state.user.deskCode} • Chạm vào bàn trống để đổi chỗ
                </Text>
              </View>
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: palette.success }]} />
                <Text style={[styles.legendText, { color: palette.textSecondary }]}>Trống</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: palette.primary }]} />
                <Text style={[styles.legendText, { color: palette.textSecondary }]}>Của bạn</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: palette.textMuted }]} />
                <Text style={[styles.legendText, { color: palette.textSecondary }]}>Đã có người</Text>
              </View>
            </View>
          </Card>

          <View style={styles.deskGrid}>
            {state.desks.map((desk) => {
              const isMine = desk.status === 'mine';
              const isAvail = desk.status === 'available';

              const bg = isMine
                ? palette.primarySoft
                : isAvail
                  ? palette.surface
                  : palette.surfaceMuted;
              const border = isMine
                ? palette.primary
                : isAvail
                  ? palette.success
                  : palette.border;

              return (
                <Pressable
                  key={desk.id}
                  disabled={!isAvail && !isMine}
                  onPress={() => toggleDeskReservation(desk.id)}
                  style={[
                    styles.deskTile,
                    {
                      backgroundColor: bg,
                      borderColor: border,
                      opacity: desk.status === 'occupied' ? 0.72 : 1,
                    },
                  ]}>
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        styles.deskCode,
                        {
                          color: isMine
                            ? palette.primary
                            : isAvail
                              ? palette.success
                              : palette.textMuted,
                        },
                      ]}>
                      {desk.code}
                    </Text>
                    <Ionicons
                      name={
                        isMine
                          ? 'checkmark-circle'
                          : isAvail
                            ? 'radio-button-off'
                            : 'person'
                      }
                      size={16}
                      color={
                        isMine
                          ? palette.primary
                          : isAvail
                            ? palette.success
                            : palette.textMuted
                      }
                    />
                  </View>
                  <Text style={[styles.deskZone, { color: palette.text }]} numberOfLines={1}>
                    {desk.zoneLabel}
                  </Text>
                  <Text style={[styles.deskSub, { color: palette.textMuted }]} numberOfLines={1}>
                    {isMine
                      ? 'Đang giữ chỗ (Chạm để trả)'
                      : isAvail
                        ? desk.features[0]
                        : `Đã đặt: ${desk.occupantName}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {/* Room Booking Modal */}
      <Modal
        visible={Boolean(bookingRoom)}
        transparent
        animationType="slide"
        onRequestClose={() => setBookingRoom(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setBookingRoom(null)} />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Đặt {bookingRoom?.name}
              </Text>
              <Pressable onPress={() => setBookingRoom(null)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <View style={styles.modalField}>
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>
                Chủ đề cuộc họp
              </Text>
              <TextInput
                value={meetingTitle}
                onChangeText={setMeetingTitle}
                placeholder="VD: Thiết kế kiến trúc Smart Office"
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
            </View>

            <View style={styles.modalField}>
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>Ngày</Text>
              <View style={styles.chipRow}>
                {(['Hôm nay', 'Ngày mai'] as const).map((d) => {
                  const active = dateLabel === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setDateLabel(d)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : palette.textSecondary },
                        ]}>
                        {d}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.modalField}>
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>
                Khung giờ
              </Text>
              <View style={styles.slotsWrap}>
                {TIME_SLOTS.map((slot) => {
                  const active = timeSlot === slot;
                  return (
                    <Pressable
                      key={slot}
                      onPress={() => setTimeSlot(slot)}
                      style={[
                        styles.slotChip,
                        {
                          backgroundColor: active
                            ? palette.primarySoft
                            : palette.surfaceMuted,
                          borderColor: active ? palette.primary : 'transparent',
                          borderWidth: 1,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.slotText,
                          { color: active ? palette.primary : palette.textSecondary },
                        ]}>
                        {slot}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.rowBetween}>
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>
                Số người tham dự (Tối đa {bookingRoom?.capacity})
              </Text>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => setAttendees((a) => Math.max(1, a - 1))}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceMuted }]}>
                  <Ionicons name="remove" size={16} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepVal, { color: palette.text }]}>{attendees}</Text>
                <Pressable
                  onPress={() =>
                    setAttendees((a) => Math.min(bookingRoom?.capacity ?? 10, a + 1))
                  }
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceMuted }]}>
                  <Ionicons name="add" size={16} color={palette.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.modalLabel, { color: palette.text }]}>
                  Tự động bật ĐH & đèn trước 10 phút
                </Text>
                <Text style={[styles.roomSub, { color: palette.textMuted }]}>
                  Kích hoạt kịch bản chuẩn bị phòng họp
                </Text>
              </View>
              <Switch
                value={preCool}
                onValueChange={setPreCool}
                trackColor={{ false: palette.border, true: `${palette.primary}90` }}
                thumbColor={preCool ? palette.primary : palette.surface}
              />
            </View>

            <Pressable
              onPress={handleConfirmBooking}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.submitBtnText}>Xác nhận đặt phòng</Text>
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
  header: {
    paddingHorizontal: OfficeSpacing.lg,
    paddingTop: OfficeSpacing.sm,
    paddingBottom: OfficeSpacing.md,
    gap: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    marginTop: 6,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: OfficeRadius.sm,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
    paddingBottom: 28,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bookingCard: {
    gap: 6,
  },
  bookingTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  bookingMeta: {
    fontSize: 12,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  checkInRoomBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: OfficeRadius.sm,
  },
  checkInRoomText: {
    fontSize: 13,
    fontWeight: '700',
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: OfficeRadius.full,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  roomCard: {
    gap: 10,
  },
  roomName: {
    fontSize: 16,
    fontWeight: '700',
  },
  roomSub: {
    fontSize: 12,
  },
  currentMeeting: {
    fontSize: 12,
    fontWeight: '600',
  },
  amenitiesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  amenityTag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: OfficeRadius.sm,
  },
  amenityText: {
    fontSize: 11,
    fontWeight: '600',
  },
  roomFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  nextSlot: {
    fontSize: 12,
    fontWeight: '600',
  },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: OfficeRadius.md,
  },
  bookBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
  },
  deskGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  deskTile: {
    width: '48.4%',
    padding: OfficeSpacing.md,
    borderRadius: OfficeRadius.lg,
    borderWidth: 1.5,
    gap: 4,
  },
  deskCode: {
    fontSize: 17,
    fontWeight: '800',
  },
  deskZone: {
    fontSize: 13,
    fontWeight: '700',
  },
  deskSub: {
    fontSize: 11,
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
  modalField: {
    gap: 6,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalInput: {
    height: 46,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  slotsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: OfficeRadius.sm,
  },
  slotText: {
    fontSize: 12,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: OfficeRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    fontSize: 15,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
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
