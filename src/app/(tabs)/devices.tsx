import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeviceCard } from '@/components/ui/device-card';
import { Esp32Panel } from '@/components/ui/esp32-panel';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { DeviceType } from '@/types/office';
import { confirmAction, showAlert } from '@/utils/alert';

const TYPE_FILTERS: { id: 'all' | DeviceType; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'light', label: 'Đèn LED' },
  { id: 'ac', label: 'Điều hòa' },
  { id: 'curtain', label: 'Rèm cửa' },
  { id: 'lock', label: 'Khóa từ' },
  { id: 'purifier', label: 'Lọc khí' },
  { id: 'projector', label: 'Máy chiếu' },
];

export default function DevicesScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const {
    state,
    palette,
    totalLiveWatts,
    addDevice,
    turnOffZoneDevices,
    triggerHaptic,
  } = useOffice();

  const segment: 'devices' | 'esp32' = tab === 'esp32' ? 'esp32' : 'devices';
  const [selectedType, setSelectedType] = useState<'all' | DeviceType>('all');
  const [search, setSearch] = useState('');
  const [addVisible, setAddVisible] = useState(false);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<DeviceType>('light');
  const [newGpio, setNewGpio] = useState('26');

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.devices.filter((dev) => {
      if (selectedType !== 'all' && dev.type !== selectedType) return false;
      if (
        q &&
        !dev.name.toLowerCase().includes(q) &&
        !(dev.hardwareTag ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.devices, selectedType, search]);

  const activeCount = useMemo(
    () => state.devices.filter((d) => (d.type === 'lock' ? d.isLocked : d.isOn)).length,
    [state.devices]
  );

  const onlineNodes = useMemo(
    () => state.esp32Nodes.filter((n) => n.status === 'online').length,
    [state.esp32Nodes]
  );

  const handleTurnOffZone = () => {
    confirmAction(
      'Tắt thiết bị hàng loạt',
      'Tắt toàn bộ đèn, điều hòa và thiết bị điện trong phòng? (Khóa cửa RFID vẫn được giữ nguyên).',
      () => turnOffZoneDevices('all'),
      'Tắt ngay'
    );
  };

  const handleCreateDevice = () => {
    if (!newName.trim()) {
      showAlert('Thiếu thông tin', 'Vui lòng nhập tên thiết bị IoT.');
      return;
    }
    const parsedPin = Number(newGpio);
    addDevice({
      name: newName,
      type: newType,
      zoneId: state.zones[0]?.id ?? 'room-main',
      gpioPin: Number.isFinite(parsedPin) && parsedPin > 0 ? parsedPin : 26,
    });
    setNewName('');
    setAddVisible(false);
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.topHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>
            {segment === 'devices' ? 'Thiết bị IoT' : 'Phần cứng ESP32'}
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            {segment === 'devices'
              ? `${activeCount}/${state.devices.length} hoạt động • ${(totalLiveWatts / 1000).toFixed(2)} kW`
              : `${onlineNodes}/${state.esp32Nodes.length} mạch ESP32 trực tuyến • ${state.connectionMode.toUpperCase()}`}
          </Text>
        </View>

        {segment === 'devices' && (
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setAddVisible(true);
            }}
            style={[styles.addBtn, { backgroundColor: palette.primary }]}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Thêm</Text>
          </Pressable>
        )}
      </View>

      {/* Segmented Switch: Devices vs ESP32 Hardware */}
      <View style={styles.segmentOuter}>
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}>
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              router.setParams({ tab: 'devices' });
            }}
            style={[
              styles.segmentBtn,
              segment === 'devices' && { backgroundColor: palette.surface },
            ]}>
            <Ionicons
              name="toggle-outline"
              size={16}
              color={segment === 'devices' ? palette.primary : palette.textMuted}
            />
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'devices' ? palette.text : palette.textMuted },
              ]}>
              Điều khiển ({state.devices.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              router.setParams({ tab: 'esp32' });
            }}
            style={[
              styles.segmentBtn,
              segment === 'esp32' && { backgroundColor: palette.surface },
            ]}>
            <Ionicons
              name="hardware-chip-outline"
              size={16}
              color={segment === 'esp32' ? palette.primary : palette.textMuted}
            />
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'esp32' ? palette.text : palette.textMuted },
              ]}>
              ESP32 & Cảm biến ({state.esp32Nodes.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {segment === 'esp32' ? (
        <Esp32Panel />
      ) : (
        <>
          <View style={styles.searchWrap}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Ionicons name="search-outline" size={18} color={palette.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm đèn, điều hòa, GPIO 26..."
                placeholderTextColor={palette.textMuted}
                style={[styles.searchInput, { color: palette.text }]}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}>
            {TYPE_FILTERS.map((tf) => {
              const active = selectedType === tf.id;
              return (
                <Pressable
                  key={tf.id}
                  onPress={() => setSelectedType(tf.id)}
                  style={[
                    styles.subPill,
                    {
                      backgroundColor: active ? palette.primarySoft : palette.surfaceMuted,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.subPillText,
                      { color: active ? palette.primary : palette.textSecondary },
                    ]}>
                    {tf.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
            <Pressable
              onPress={handleTurnOffZone}
              style={[
                styles.masterBar,
                { backgroundColor: palette.dangerSoft, borderColor: palette.border },
              ]}>
              <Ionicons name="power-outline" size={18} color={palette.danger} />
              <Text style={[styles.masterBarText, { color: palette.danger }]}>
                Tắt nhanh toàn bộ thiết bị trong phòng
              </Text>
            </Pressable>

            {filteredDevices.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="cube-outline" size={38} color={palette.textMuted} />
                <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                  Không tìm thấy thiết bị phù hợp bộ lọc.
                </Text>
              </View>
            ) : (
              filteredDevices.map((device) => (
                <DeviceCard key={device.id} device={device} />
              ))
            )}
          </ScrollView>
        </>
      )}

      {/* Add Device Modal */}
      <Modal
        visible={addVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAddVisible(false)} />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Ghép nối thiết bị IoT mới
              </Text>
              <Pressable onPress={() => setAddVisible(false)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <View style={styles.modalField}>
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>
                Tên thiết bị
              </Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="VD: Quạt thông gió Relay 3"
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
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>
                Chân GPIO trên mạch ESP32
              </Text>
              <TextInput
                value={newGpio}
                onChangeText={setNewGpio}
                keyboardType="numeric"
                placeholder="26"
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
              <Text style={[styles.modalLabel, { color: palette.textSecondary }]}>
                Loại thiết bị
              </Text>
              <View style={styles.optionWrap}>
                {TYPE_FILTERS.filter((t) => t.id !== 'all').map((t) => {
                  const active = newType === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setNewType(t.id as DeviceType)}
                      style={[
                        styles.optionChip,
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
                          styles.optionChipText,
                          { color: active ? palette.primary : palette.textSecondary },
                        ]}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              onPress={handleCreateDevice}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Text style={styles.submitBtnText}>Lưu & Ánh xạ GPIO ESP32</Text>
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
  topHeader: {
    paddingHorizontal: OfficeSpacing.lg,
    paddingTop: OfficeSpacing.sm,
    paddingBottom: OfficeSpacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: OfficeRadius.full,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  segmentOuter: {
    paddingHorizontal: OfficeSpacing.lg,
    marginBottom: 10,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: OfficeRadius.sm,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchWrap: {
    paddingHorizontal: OfficeSpacing.lg,
    marginBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  filterRow: {
    paddingHorizontal: OfficeSpacing.lg,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: OfficeRadius.full,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  subPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: OfficeRadius.sm,
  },
  subPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
    paddingBottom: 28,
  },
  masterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
  },
  masterBarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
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
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 12,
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
