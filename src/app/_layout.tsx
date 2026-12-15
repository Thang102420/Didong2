import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LoginScreen } from '@/components/login-screen';
import { OfficeProvider, useOffice } from '@/context/office-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { state, isHydrated, isDark, palette } = useOffice();

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: palette.background,
          card: palette.surface,
          text: palette.text,
          border: palette.border,
          primary: palette.primary,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: palette.background,
          card: palette.surface,
          text: palette.text,
          border: palette.border,
          primary: palette.primary,
        },
      };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.outerShell, { backgroundColor: palette.background }]}>
        <View
          style={[
            styles.innerShell,
            Platform.OS === 'web' && [styles.webContainer, { borderColor: palette.border }],
          ]}>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
            }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="sensors" />
            <Stack.Screen name="rfid" />
            <Stack.Screen name="alerts" />
            <Stack.Screen name="history" />
            <Stack.Screen name="esp32-config" />
          </Stack>

          {!isHydrated ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.gateOverlay,
                styles.splashFallback,
                { backgroundColor: palette.primary },
              ]}>
              <Text style={styles.splashBrand}>SmartOffice Hub</Text>
              <Text style={styles.splashSub}>ESP32 DevKit V1 • MQTT Smart Office</Text>
              <ActivityIndicator color="#FFFFFF" size="large" style={{ marginTop: 16 }} />
            </View>
          ) : !state.isAuthenticated ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.gateOverlay,
                { backgroundColor: palette.background },
              ]}>
              <LoginScreen />
            </View>
          ) : null}
        </View>
      </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <OfficeProvider>
        <RootNavigator />
      </OfficeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  outerShell: {
    flex: 1,
  },
  innerShell: {
    flex: 1,
    width: '100%',
  },
  webContainer: {
    maxWidth: 860,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  gateOverlay: {
    zIndex: 50,
  },
  splashFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  splashBrand: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  splashSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    marginTop: 6,
  },
});
