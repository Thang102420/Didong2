import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OfficeRadius } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';

type BadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'cyan' | 'purple' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const { palette } = useOffice();

  const toneStyles: Record<BadgeTone, { bg: string; fg: string }> = {
    primary: { bg: palette.primarySoft, fg: palette.primary },
    success: { bg: palette.successSoft, fg: palette.success },
    warning: { bg: palette.warningSoft, fg: palette.warning },
    danger: { bg: palette.dangerSoft, fg: palette.danger },
    cyan: { bg: palette.cyanSoft, fg: palette.cyan },
    purple: { bg: palette.purpleSoft, fg: palette.purple },
    neutral: { bg: palette.surfaceMuted, fg: palette.textSecondary },
  };

  const active = toneStyles[tone];

  return (
    <View style={[styles.badge, { backgroundColor: active.bg }]}>
      <Text style={[styles.text, { color: active.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: OfficeRadius.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
