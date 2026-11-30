import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { OfficeNotification } from '@/types/office';

interface NotificationsModalProps {
  visible: boolean;
  onClose: () => void;
}

const CATEGORY_ICON: Record<OfficeNotification['category'], keyof typeof Ionicons.glyphMap> = {
  meeting: 'calendar-outline',
  iot: 'hardware-chip-outline',
  security: 'shield-checkmark-outline',
  energy: 'leaf-outline',
};

export function NotificationsModal({ visible, onClose }: NotificationsModalProps) {
  const { state, palette, markNotificationRead, markAllNotificationsRead } = useOffice();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.text }]}>Thông báo văn phòng</Text>
            <View style={styles.headerActions}>
              <Pressable onPress={markAllNotificationsRead}>
                <Text style={[styles.markAll, { color: palette.primary }]}>Đọc tất cả</Text>
              </Pressable>
              <Pressable onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>
          </View>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {state.notifications.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => markNotificationRead(item.id)}
                style={[
                  styles.item,
                  {
                    backgroundColor: item.read ? palette.background : palette.primarySoft,
                    borderColor: palette.border,
                  },
                ]}>
                <View style={[styles.iconWrap, { backgroundColor: palette.surface }]}>
                  <Ionicons
                    name={CATEGORY_ICON[item.category]}
                    size={18}
                    color={palette.primary}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.itemHead}>
                    <Text style={[styles.itemTitle, { color: palette.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {!item.read && (
                      <View style={[styles.dot, { backgroundColor: palette.primary }]} />
                    )}
                  </View>
                  <Text style={[styles.itemBody, { color: palette.textSecondary }]}>
                    {item.body}
                  </Text>
                  <Text style={[styles.itemTime, { color: palette.textMuted }]}>
                    {item.time}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: OfficeRadius.xl,
    borderTopRightRadius: OfficeRadius.xl,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    maxHeight: '78%',
    gap: OfficeSpacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  markAll: {
    fontSize: 13,
    fontWeight: '700',
  },
  list: {
    flexGrow: 0,
  },
  item: {
    flexDirection: 'row',
    gap: 12,
    padding: OfficeSpacing.md,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    marginBottom: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  itemBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  itemTime: {
    fontSize: 11,
    marginTop: 2,
  },
});
