import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

export function LoginScreen() {
  const { palette, login } = useOffice();
  const [email, setEmail] = useState('khoi.nguyen@smartoffice.vn');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = () => {
    if (!email.trim().includes('@') || password.trim().length < 4) {
      setError('Vui lòng nhập email hợp lệ và mật khẩu tối thiểu 4 ký tự.');
      return;
    }
    setError('');
    const role = email.toLowerCase().includes('bao') || email.toLowerCase().includes('admin')
      ? 'admin'
      : 'employee';
    login(role, email);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={[styles.heroBanner, { backgroundColor: palette.primary }]}>
            <View style={styles.logoRow}>
              <View style={styles.logoCircle}>
                <Ionicons name="business" size={28} color="#FFFFFF" />
              </View>
              <View style={styles.statusPill}>
                <View style={styles.statusDot} />
                <Text style={styles.statusText}>IoT Gateway Trực tuyến</Text>
              </View>
            </View>
            <Text style={styles.brandTitle}>SmartOffice Hub</Text>
            <Text style={styles.brandSub}>
              Hệ thống điều khiển Phòng Văn phòng Thông minh • ESP32 IoT (Mobile & Web)
            </Text>
          </View>

          <View
            style={[
              styles.formCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Text style={[styles.formTitle, { color: palette.text }]}>
              Đăng nhập tài khoản
            </Text>
            <Text style={[styles.formHint, { color: palette.textMuted }]}>
              Kết nối chấm công QR, điều khiển IoT, đặt phòng & theo dõi năng lượng.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Email công ty
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}>
                <Ionicons name="mail-outline" size={18} color={palette.textMuted} />
                <TextInput
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    if (error) setError('');
                  }}
                  placeholder="ten@smartoffice.vn"
                  placeholderTextColor={palette.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={[styles.input, { color: palette.text }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Mật khẩu</Text>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}>
                <Ionicons name="lock-closed-outline" size={18} color={palette.textMuted} />
                <TextInput
                  value={password}
                  onChangeText={(t) => {
                    setPassword(t);
                    if (error) setError('');
                  }}
                  placeholder="Nhập mật khẩu"
                  placeholderTextColor={palette.textMuted}
                  secureTextEntry={!showPassword}
                  style={[styles.input, { color: palette.text }]}
                />
                <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={palette.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            {error ? (
              <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
            ) : null}

            <Pressable
              onPress={handleSignIn}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: palette.primary, opacity: pressed ? 0.88 : 1 },
              ]}>
              <Ionicons name="log-in-outline" size={20} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Đăng nhập hệ thống</Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.demoCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Text style={[styles.demoTitle, { color: palette.text }]}>
              Vào nhanh chế độ Demo (Expo Go & Web)
            </Text>
            <Text style={[styles.demoSub, { color: palette.textMuted }]}>
              Chọn vai trò để trải nghiệm ngay không cần nhập liệu:
            </Text>

            <View style={styles.demoButtons}>
              <Pressable
                onPress={() => login('employee')}
                style={({ pressed }) => [
                  styles.demoRoleBtn,
                  {
                    backgroundColor: palette.primarySoft,
                    borderColor: palette.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <Ionicons name="person-outline" size={18} color={palette.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.demoRoleName, { color: palette.primary }]}>
                    Nhân viên • Nguyễn Minh Khôi
                  </Text>
                  <Text style={[styles.demoRoleDesc, { color: palette.textSecondary }]}>
                    Check-in QR, Điều khiển thiết bị, Đặt phòng & Chỗ ngồi
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.primary} />
              </Pressable>

              <Pressable
                onPress={() => login('admin')}
                style={({ pressed }) => [
                  styles.demoRoleBtn,
                  {
                    backgroundColor: palette.purpleSoft,
                    borderColor: palette.purple,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <Ionicons name="shield-checkmark-outline" size={18} color={palette.purple} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.demoRoleName, { color: palette.purple }]}>
                    Quản trị Phòng • Trần Hoàng Bảo
                  </Text>
                  <Text style={[styles.demoRoleDesc, { color: palette.textSecondary }]}>
                    Toàn quyền cấu hình ESP32, Cảm biến, Năng lượng & Bảo trì
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.purple} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.lg,
    paddingBottom: 40,
  },
  heroBanner: {
    borderRadius: OfficeRadius.xl,
    padding: OfficeSpacing.xl,
    gap: 10,
  },
  logoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  logoCircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#34D399',
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
  },
  brandSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 14,
    lineHeight: 20,
  },
  formCard: {
    borderRadius: OfficeRadius.xl,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
  },
  formTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  formHint: {
    fontSize: 13,
    lineHeight: 19,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: OfficeRadius.md,
    paddingHorizontal: 12,
    height: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  primaryBtn: {
    height: 50,
    borderRadius: OfficeRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  demoCard: {
    borderRadius: OfficeRadius.xl,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.sm,
  },
  demoTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  demoSub: {
    fontSize: 13,
    marginBottom: 4,
  },
  demoButtons: {
    gap: 10,
  },
  demoRoleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: OfficeSpacing.md,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
  },
  demoRoleName: {
    fontSize: 14,
    fontWeight: '700',
  },
  demoRoleDesc: {
    fontSize: 12,
    marginTop: 2,
  },
});
