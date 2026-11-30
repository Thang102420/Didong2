import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { EnergyPoint } from '@/types/office';

interface EnergyChartProps {
  data: EnergyPoint[];
  unit?: string;
}

export function EnergyChart({ data, unit = 'kWh' }: EnergyChartProps) {
  const { palette, triggerHaptic } = useOffice();
  const [selectedIndex, setSelectedIndex] = useState<number>(
    data.reduce((bestIdx, item, idx, arr) => (item.kwh > arr[bestIdx].kwh ? idx : bestIdx), 0)
  );

  const safeIndex = Math.min(selectedIndex, Math.max(data.length - 1, 0));
  const maxVal = Math.max(...data.map((d) => d.kwh), 1);
  const selected = data[safeIndex];

  return (
    <View>
      <View style={styles.barsRow}>
        {data.map((point, index) => {
          const isSelected = index === safeIndex;
          const heightPercent = Math.max(18, Math.round((point.kwh / maxVal) * 100));

          return (
            <Pressable
              key={point.label}
              onPress={() => {
                triggerHaptic('light');
                setSelectedIndex(index);
              }}
              style={styles.barColumn}>
              <Text
                style={[
                  styles.valueText,
                  { color: isSelected ? palette.primary : palette.textMuted },
                ]}>
                {point.kwh}
              </Text>
              <View style={[styles.track, { backgroundColor: palette.surfaceMuted }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      height: `${heightPercent}%`,
                      backgroundColor: isSelected ? palette.primary : palette.cyan,
                      opacity: isSelected ? 1 : 0.7,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.labelText,
                  {
                    color: isSelected ? palette.text : palette.textMuted,
                    fontWeight: isSelected ? '700' : '500',
                  },
                ]}>
                {point.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selected && (
        <View
          style={[
            styles.tooltipBox,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}>
          <View style={styles.tooltipHeader}>
            <Text style={[styles.tooltipTitle, { color: palette.text }]}>
              Mốc {selected.label}: {selected.kwh} {unit}
            </Text>
            <Text style={[styles.tooltipCost, { color: palette.primary }]}>
              ~{selected.costVnd.toLocaleString('vi-VN')} đ
            </Text>
          </View>
          <Text style={[styles.tooltipDetail, { color: palette.textSecondary }]}>
            {selected.detail}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    height: 170,
    paddingTop: 10,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 6,
  },
  valueText: {
    fontSize: 11,
    fontWeight: '700',
  },
  track: {
    width: '72%',
    maxWidth: 34,
    flex: 1,
    borderRadius: OfficeRadius.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    borderRadius: OfficeRadius.sm,
  },
  labelText: {
    fontSize: 12,
  },
  tooltipBox: {
    marginTop: OfficeSpacing.md,
    padding: OfficeSpacing.md,
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    gap: 4,
  },
  tooltipHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tooltipTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  tooltipCost: {
    fontSize: 13,
    fontWeight: '700',
  },
  tooltipDetail: {
    fontSize: 12,
    lineHeight: 18,
  },
});
