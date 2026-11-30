import { DarkTheme, DefaultTheme, Slot, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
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
            Platform.OS === 'web' && [
              styles.webContainer,
              { borderColor: palette.border },
            ],
          ]}>
          <Slot />
          {!isHydrated ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.gateOverlay,
                { backgroundColor: palette.background },
              ]}
            />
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
});
