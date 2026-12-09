import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import { SensorHistoryPoint } from '@/types/office';

interface TelemetryChartProps {
  points: SensorHistoryPoint[];
  emptyMessage?: string;
}

export function TelemetryChart({
  points,
  emptyMessage = 'Chưa có dữ liệu lịch sử cảm biến từ ESP32.',
}: TelemetryChartProps) {
  const { palette } = useOffice();
  const visible = points.slice(-10);

  if (visible.length === 0) {
    return (
      <View
        style={[
          styles.emptyBox,
          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
        ]}>
        <Text style={[styles.emptyTitle, { color: palette.textSecondary }]}>
          Chưa có dữ liệu biểu đồ
        </Text>
        <Text style={[styles.emptySub, { color: palette.textMuted }]}>{emptyMessage}</Text>
      </View>
    );
  }

  const maxTemp = Math.max(40, ...visible.map((p) => p.temp));
  const minTemp = Math.min(15, ...visible.map((p) => p.temp));
  const tempRange = Math.max(10, maxTemp - minTemp);

  return (
    <View style={styles.wrap}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: palette.warning }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>
            Nhiệt độ (°C)
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: palette.cyan }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>
            Độ ẩm (%)
          </Text>
        </View>
        <Text style={[styles.countText, { color: palette.textMuted }]}>
          {visible.length} mẫu gần nhất
        </Text>
      </View>

      <View style={styles.chartRow}>
        {visible.map((pt) => {
          const tempPct = Math.max(
            18,
            Math.min(100, Math.round(((pt.temp - minTemp) / tempRange) * 100))
          );
          const humPct = Math.max(18, Math.min(100, Math.round(pt.hum)));

          return (
            <View key={pt.id} style={styles.col}>
              <View style={styles.barsPair}>
                <View style={[styles.barTrack, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${tempPct}%`, backgroundColor: palette.warning },
                    ]}
                  />
                </View>
                <View style={[styles.barTrack, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${humPct}%`, backgroundColor: palette.cyan },
                    ]}
                  />
                </View>
              </View>
              <Text style={[styles.valText, { color: palette.text }]} numberOfLines={1}>
                {pt.temp}°
              </Text>
              <Text style={[styles.timeText, { color: palette.textMuted }]} numberOfLines={1}>
                {pt.timeLabel.slice(0, 5)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: OfficeSpacing.sm,
  },
  emptyBox: {
    borderRadius: OfficeRadius.md,
    borderWidth: 1,
    padding: OfficeSpacing.lg,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
  },
  countText: {
    marginLeft: 'auto',
    fontSize: 11,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
    height: 132,
    paddingTop: 6,
  },
  col: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
  },
  barsPair: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    width: '100%',
    justifyContent: 'center',
  },
  barTrack: {
    width: 7,
    height: '100%',
    borderRadius: 4,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 4,
  },
  valText: {
    fontSize: 10,
    fontWeight: '700',
  },
  timeText: {
    fontSize: 9,
  },
});
