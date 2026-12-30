// App-wide design system:
//   * Strict 8-point spacing grid
//   * Exactly 4 font types for clear visual hierarchy (display / title / body / caption)
//   * Layered glass surfaces (frosted blur on web, translucent layered highlight on native)
//   * Ambient light orbs that give depth without blocking touches
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

export const palette = {
  bg: '#f4f6f5',
  surface: '#ffffff',
  obsidian: '#111827',
  text: '#111827',
  muted: '#64748b',
  line: 'rgba(15, 23, 42, 0.09)',
  primary: '#0f766e',
  accent: '#0c831f',
  soft: '#e6f4f1',
  danger: '#b42318',
  dangerSoft: '#fdecea',
  good: '#15803d',
  warn: '#b45309',
} as const;

/** 8-point spacing grid (xs=4 half-step only for tight icon-to-label pairing). */
export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** Exactly 4 font types used across the app for clean, consistent hierarchy. */
export const type = {
  display: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '800' as const,
    letterSpacing: -0.4,
    color: palette.text,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
    color: palette.text,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500' as const,
    color: palette.text,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
    color: palette.muted,
  },
} as const;

export const radius = {
  sm: 8,
  md: 16,
  lg: 24,
  pill: 999,
} as const;

const webBlur = (px: number): ViewStyle =>
  Platform.OS === 'web'
    ? ({
        backdropFilter: `blur(${px}px) saturate(165%)`,
        WebkitBackdropFilter: `blur(${px}px) saturate(165%)`,
      } as unknown as ViewStyle)
    : {};

/** Layered glass surface tokens. */
export const glass = StyleSheet.create({
  light: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    elevation: 4,
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    ...webBlur(18),
  },
  strong: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    elevation: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    ...webBlur(24),
  },
  dark: {
    backgroundColor: 'rgba(17, 24, 39, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    ...webBlur(20),
  },
});

/** Soft non-blocking ambient light glows rendered behind screens so glass layers pop. */
export function AmbientBackdrop({ dark = false }: { dark?: boolean }) {
  return (
    <View style={[StyleSheet.absoluteFill, own.host]} pointerEvents="none">
      <LinearGradient
        colors={dark ? ['#0b1220', '#111827', '#0f1f1c'] : ['#f8faf9', '#f1f5f4', '#edf3f6']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          own.orb,
          own.orbTopLeft,
          { backgroundColor: dark ? 'rgba(34, 197, 94, 0.18)' : 'rgba(16, 185, 129, 0.13)' },
        ]}
      />
      <View
        style={[
          own.orb,
          own.orbTopRight,
          { backgroundColor: dark ? 'rgba(14, 165, 233, 0.14)' : 'rgba(15, 118, 110, 0.10)' },
        ]}
      />
      <View
        style={[
          own.orb,
          own.orbBottom,
          { backgroundColor: dark ? 'rgba(99, 102, 241, 0.12)' : 'rgba(56, 189, 248, 0.09)' },
        ]}
      />
    </View>
  );
}

const own = StyleSheet.create({
  host: { overflow: 'hidden' },
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
  orbTopLeft: {
    width: 280,
    height: 280,
    top: -110,
    left: -90,
  },
  orbTopRight: {
    width: 240,
    height: 240,
    top: 40,
    right: -100,
  },
  orbBottom: {
    width: 300,
    height: 300,
    bottom: -140,
    left: '20%',
  },
});
