import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EnergyChart } from '@/components/ui/energy-chart';
import { OfficeRadius, OfficeSpacing } from '@/constants/office-theme';
import { useOffice } from '@/context/office-context';
import {
  ENERGY_CATEGORIES,
  ENERGY_DAILY_SERIES,
  ENERGY_WEEKLY_SERIES,
} from '@/data/mock-office';

export default function EnergyScreen() {
  const { state, palette, totalLiveWatts, applyEnergyOptimization, triggerHaptic } =
    useOffice();
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily');

  const chartData = period === 'daily' ? ENERGY_DAILY_SERIES : ENERGY_WEEKLY_SERIES;
  const totalKwh = chartData.reduce((sum, item) => sum + item.kwh, 0).toFixed(1);
  const totalCost = chartData.reduce((sum, item) => sum + item.costVnd, 0);
  const appliedCount = state.energyTips.filter((t) => t.applied).length;
  const ecoScore = Math.min(99, 90 + appliedCount * 4);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.text }]}>
            Quản lý Năng lượng
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            Giám sát công suất tức thời & Tối ưu tiêu thụ xanh
          </Text>
        </View>

        {/* Live Load Hero */}
        <View style={[styles.heroCard, { backgroundColor: palette.success }]}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.heroLabel}>Công suất thiết bị đang bật</Text>
              <Text style={styles.heroWatts}>
                {totalLiveWatts} W ({(totalLiveWatts / 1000).toFixed(2)} kW)
              </Text>
              <Text style={styles.heroSub}>
                Tổng chu kỳ {period === 'daily' ? 'hôm nay' : 'tuần này'}: {totalKwh} kWh (~
                {totalCost.toLocaleString('vi-VN')} đ)
              </Text>
            </View>
            <View style={styles.scoreCircle}>
              <Text style={styles.scoreNumber}>{ecoScore}</Text>
              <Text style={styles.scoreLabel}>Điểm Xanh</Text>
            </View>
          </View>
        </View>

        {/* Quick 2 KPI Row */}
        <View style={styles.kpiRow}>
          <Card style={styles.kpiCard}>
            <View style={[styles.kpiIcon, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="trending-down-outline" size={18} color={palette.primary} />
            </View>
            <Text style={[styles.kpiVal, { color: palette.text }]}>-14.2%</Text>
            <Text style={[styles.kpiLbl, { color: palette.textMuted }]}>
              So với tuần trước
            </Text>
          </Card>

          <Card style={styles.kpiCard}>
            <View style={[styles.kpiIcon, { backgroundColor: palette.successSoft }]}>
              <Ionicons name="earth-outline" size={18} color={palette.success} />
            </View>
            <Text style={[styles.kpiVal, { color: palette.text }]}>18.6 kg</Text>
            <Text style={[styles.kpiLbl, { color: palette.textMuted }]}>
              CO₂ đã cắt giảm
            </Text>
          </Card>
        </View>

        {/* Interactive Chart */}
        <Card style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Biểu đồ tiêu thụ điện
              </Text>
              <Text style={[styles.chartHint, { color: palette.textMuted }]}>
                Chạm vào từng cột để xem chi tiết
              </Text>
            </View>

            <View
              style={[
                styles.toggleWrap,
                { backgroundColor: palette.surfaceMuted },
              ]}>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setPeriod('daily');
                }}
                style={[
                  styles.toggleBtn,
                  period === 'daily' && { backgroundColor: palette.surface },
                ]}>
                <Text
                  style={[
                    styles.toggleText,
                    { color: period === 'daily' ? palette.primary : palette.textMuted },
                  ]}>
                  Ngày
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setPeriod('weekly');
                }}
                style={[
                  styles.toggleBtn,
                  period === 'weekly' && { backgroundColor: palette.surface },
                ]}>
                <Text
                  style={[
                    styles.toggleText,
                    { color: period === 'weekly' ? palette.primary : palette.textMuted },
                  ]}>
                  Tuần
                </Text>
              </Pressable>
            </View>
          </View>

          <EnergyChart data={chartData} />
        </Card>

        {/* Consumption Breakdown */}
        <Card style={styles.breakdownCard}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Phân bổ theo hệ thống
          </Text>
          <View style={styles.categoryList}>
            {ENERGY_CATEGORIES.map((cat) => (
              <View key={cat.id} style={styles.catItem}>
                <View style={styles.catHead}>
                  <Text style={[styles.catName, { color: palette.text }]}>
                    {cat.name}
                  </Text>
                  <Text style={[styles.catVal, { color: palette.textSecondary }]}>
                    {cat.kwh} kWh ({cat.percent}%)
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${cat.percent}%`, backgroundColor: cat.color },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        </Card>

        {/* Optimization Suggestions */}
        <View style={styles.sectionRow}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Gợi ý tối ưu tiêu thụ điện
          </Text>
          <StatusBadge
            label={`${state.energyTips.filter((t) => !t.applied).length} khả dụng`}
            tone="success"
          />
        </View>

        {state.energyTips.map((tip) => (
          <Card key={tip.id} style={styles.tipCard}>
            <View style={styles.tipHeader}>
              <View style={[styles.tipIcon, { backgroundColor: palette.warningSoft }]}>
                <Ionicons name="bulb-outline" size={18} color={palette.warning} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.tipTitle, { color: palette.text }]}>
                  {tip.title}
                </Text>
                <Text style={[styles.tipSaving, { color: palette.success }]}>
                  Tiết kiệm dự kiến: {tip.savingKwh}
                </Text>
              </View>
            </View>
            <Text style={[styles.tipDesc, { color: palette.textSecondary }]}>
              {tip.description}
            </Text>
            <Pressable
              disabled={tip.applied}
              onPress={() => applyEnergyOptimization(tip.id)}
              style={[
                styles.tipBtn,
                {
                  backgroundColor: tip.applied ? palette.successSoft : palette.primary,
                },
              ]}>
              <Ionicons
                name={tip.applied ? 'checkmark-circle' : 'sparkles-outline'}
                size={16}
                color={tip.applied ? palette.success : '#FFFFFF'}
              />
              <Text
                style={[
                  styles.tipBtnText,
                  { color: tip.applied ? palette.success : '#FFFFFF' },
                ]}>
                {tip.applied ? 'Đã áp dụng vào thiết bị' : 'Tối ưu ngay'}
              </Text>
            </Pressable>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    padding: OfficeSpacing.lg,
    gap: OfficeSpacing.md,
    paddingBottom: 28,
  },
  header: {
    gap: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
  },
  heroCard: {
    borderRadius: OfficeRadius.xl,
    padding: OfficeSpacing.lg,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
  },
  heroWatts: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  heroSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
  },
  scoreCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  scoreLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    gap: 6,
    padding: OfficeSpacing.md,
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '800',
  },
  kpiLbl: {
    fontSize: 12,
  },
  chartCard: {
    gap: OfficeSpacing.md,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  chartHint: {
    fontSize: 12,
    marginTop: 2,
  },
  toggleWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: OfficeRadius.sm,
  },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  breakdownCard: {
    gap: OfficeSpacing.md,
  },
  categoryList: {
    gap: 12,
  },
  catItem: {
    gap: 6,
  },
  catHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
  },
  catVal: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  tipCard: {
    gap: 10,
  },
  tipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tipIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  tipSaving: {
    fontSize: 12,
    fontWeight: '700',
  },
  tipDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  tipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: OfficeRadius.md,
  },
  tipBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
