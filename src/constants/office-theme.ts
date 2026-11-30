export interface OfficePalette {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  cyan: string;
  cyanSoft: string;
  purple: string;
  purpleSoft: string;
  tabBar: string;
  tabBarBorder: string;
}

export const OfficeColors: Record<'light' | 'dark', OfficePalette> = {
  light: {
    background: '#F3F6FB',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    surfaceMuted: '#EBF0F7',
    border: '#DFE6F0',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    primary: '#2563EB',
    primarySoft: '#DBEAFE',
    primaryText: '#FFFFFF',
    success: '#059669',
    successSoft: '#D1FAE5',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    cyan: '#0891B2',
    cyanSoft: '#CFFAFE',
    purple: '#7C3AED',
    purpleSoft: '#EDE9FE',
    tabBar: '#FFFFFF',
    tabBarBorder: '#E2E8F0',
  },
  dark: {
    background: '#090F1C',
    surface: '#111A2E',
    surfaceElevated: '#17233D',
    surfaceMuted: '#1B2845',
    border: '#253559',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    primary: '#3B82F6',
    primarySoft: '#172E5C',
    primaryText: '#FFFFFF',
    success: '#10B981',
    successSoft: '#0D382B',
    warning: '#F59E0B',
    warningSoft: '#3D2B0D',
    danger: '#EF4444',
    dangerSoft: '#42171D',
    cyan: '#06B6D4',
    cyanSoft: '#0E3645',
    purple: '#A78BFA',
    purpleSoft: '#2E1F59',
    tabBar: '#0E1629',
    tabBarBorder: '#1E2D4D',
  },
};

export const OfficeRadius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export const OfficeSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;
