import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Esp32Panel } from '@/components/ui/esp32-panel';
import { OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

/** Dedicated stack screen for MQTT & ESP32 connection configuration opened from Settings/Dashboard. */
export default function Esp32ConfigScreen() {
  const { palette, state, mqttStatus } = useOffice();

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>Cấu hình MQTT & ESP32</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            {state.mqttConfig.brokerHost} •{' '}
            {mqttStatus === 'connected' ? 'Đã kết nối' : 'Đang chờ kết nối'}
          </Text>
        </View>
      </View>

      <Esp32Panel />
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
});
