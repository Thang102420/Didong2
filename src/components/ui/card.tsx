import React from 'react';
import { Platform, StyleSheet, View, ViewProps } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

interface CardProps extends ViewProps {
  padded?: boolean;
  muted?: boolean;
}

export function Card({ style, padded = true, muted = false, children, ...rest }: CardProps) {
  const { palette, isDark } = useOffice();

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: muted ? palette.surfaceMuted : palette.surface,
          borderColor: palette.border,
          padding: padded ? OfficeSpacing.lg : 0,
        },
        !isDark && !muted && styles.lightShadow,
        style,
      ]}
      {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: OfficeRadius.lg,
    borderWidth: 1,
  },
  lightShadow: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 12,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }) ?? {},
});
