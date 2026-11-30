import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { StatusBadge } from './badge';
import { QrMatrix } from './qr-matrix';

interface AccessPassModalProps {
  visible: boolean;
  onClose: () => void;
}

export function AccessPassModal({ visible, onClose }: AccessPassModalProps) {
  const { state, palette, toggleCheckIn, triggerHaptic } = useOffice();
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [tokenEpoch, setTokenEpoch] = useState(1);

  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTokenEpoch((e) => e + 1);
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [visible]);

  const qrPayload = `${state.user.badgeCode}-${tokenEpoch}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.topBar}>
            <View style={styles.titleRow}>
              <Ionicons name="qr-code-outline" size={20} color={palette.primary} />
              <Text style={[styles.title, { color: palette.text }]}>
                Thẻ Ra Vào Thông Minh
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={palette.textMuted} />
            </Pressable>
          </View>

          <View style={[styles.badgeHero, { backgroundColor: palette.primary }]}>
            <View style={styles.userRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{state.user.avatarInitials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.userName}>{state.user.name}</Text>
                <Text style={styles.userSub}>
                  {state.user.roleTitle} • {state.user.floor}
                </Text>
              </View>
              <StatusBadge
                label={state.attendance.checkedIn ? 'ĐÃ VÀO CA' : 'CHƯA VÀO'}
                tone={state.attendance.checkedIn ? 'success' : 'warning'}
              />
            </View>

            <View style={styles.qrContainer}>
              <QrMatrix value={qrPayload} size={165} />
            </View>

            <Text style={styles.codeLabel}>
              MÃ NFC / QR: {state.user.badgeCode} • Làm mới sau {secondsLeft}s
            </Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                setTokenEpoch((e) => e + 1);
                setSecondsLeft(30);
              }}
              style={[styles.secondaryBtn, { backgroundColor: palette.surfaceMuted }]}>
              <Ionicons name="refresh" size={16} color={palette.text} />
              <Text style={[styles.secondaryText, { color: palette.text }]}>
                Đổi mã QR
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                toggleCheckIn();
                onClose();
              }}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: state.attendance.checkedIn
                    ? palette.warning
                    : palette.success,
                },
              ]}>
              <Ionicons
                name={state.attendance.checkedIn ? 'log-out-outline' : 'checkmark-circle-outline'}
                size={18}
                color="#FFFFFF"
              />
              <Text style={styles.primaryText}>
                {state.attendance.checkedIn ? 'Chấm công Ra (Check-out)' : 'Chấm công Vào'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    justifyContent: 'center',
    padding: OfficeSpacing.xl,
  },
  card: {
    borderRadius: OfficeRadius.xl,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  badgeHero: {
    borderRadius: OfficeRadius.lg,
    padding: OfficeSpacing.lg,
    alignItems: 'center',
    gap: OfficeSpacing.md,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  userSub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
  },
  qrContainer: {
    marginVertical: 4,
  },
  codeLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: OfficeRadius.md,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: OfficeRadius.md,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
