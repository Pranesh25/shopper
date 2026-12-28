import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { brandPalettes, safeColor } from './brand';
import { colors } from './ui';

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

function hexToHue(hex: string): number {
  const clean = safeColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 174;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

const HUE_STOPS = [0, 22, 38, 52, 84, 128, 165, 190, 218, 250, 282, 326];
const SHADE_STOPS: { sat: number; light: number }[] = [
  { sat: 82, light: 56 },
  { sat: 78, light: 46 },
  { sat: 74, light: 36 },
  { sat: 68, light: 28 },
  { sat: 62, light: 20 },
];

/** Cross-platform visual brand color picker (hue spectrum + shades + quick swatches). */
export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const current = safeColor(value);
  const [hue, setHue] = useState(() => hexToHue(current));

  return (
    <View style={own.wrap}>
      {/* Live chosen color preview */}
      <View style={own.previewRow}>
        <View style={[own.previewDot, { backgroundColor: current }]} />
        <Text style={own.previewHex}>{current.toUpperCase()}</Text>
      </View>

      {/* Hue Spectrum Strip */}
      <View style={own.hueStrip}>
        {HUE_STOPS.map((stop) => {
          const swatch = hslToHex(stop, 76, 44);
          const near = Math.abs(hue - stop) < 16 || Math.abs(hue - stop) > 344;
          return (
            <Pressable
              key={stop}
              accessibilityRole="button"
              accessibilityLabel={`Hue ${stop}`}
              onPress={() => {
                setHue(stop);
                onChange(hslToHex(stop, 74, 36));
              }}
              style={[own.hueSegment, { backgroundColor: swatch }, near && own.hueActive]}
            />
          );
        })}
      </View>

      {/* Light-to-Deep Shades for selected Hue */}
      <View style={own.shadeRow}>
        {SHADE_STOPS.map((stop) => {
          const hex = hslToHex(hue, stop.sat, stop.light);
          const active = current.toLowerCase() === hex.toLowerCase();
          return (
            <Pressable
              key={`${stop.sat}-${stop.light}`}
              accessibilityRole="button"
              accessibilityLabel={hex}
              onPress={() => onChange(hex)}
              style={[own.shadeCell, { backgroundColor: hex }, active && own.shadeActive]}
            >
              {active && <Ionicons name="checkmark" size={16} color="#fff" />}
            </Pressable>
          );
        })}
      </View>

      {/* Curated quick swatches */}
      <View style={own.swatches}>
        {brandPalettes.map((swatch) => {
          const active = current.toLowerCase() === swatch.hex.toLowerCase();
          return (
            <Pressable
              key={swatch.hex}
              accessibilityRole="button"
              accessibilityLabel={swatch.name}
              onPress={() => {
                setHue(hexToHue(swatch.hex));
                onChange(swatch.hex);
              }}
              style={[own.swatch, { backgroundColor: swatch.hex }, active && own.swatchActive]}
            >
              {active && <Ionicons name="checkmark" size={14} color="#fff" />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const own = StyleSheet.create({
  wrap: { gap: 10 },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  previewDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff' },
  previewHex: { fontSize: 13, fontWeight: '800', color: colors.text, letterSpacing: 0.6 },
  hueStrip: {
    flexDirection: 'row',
    height: 30,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  hueSegment: { flex: 1 },
  hueActive: { borderWidth: 2, borderColor: '#fff' },
  shadeRow: { flexDirection: 'row', gap: 6 },
  shadeCell: {
    flex: 1,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  shadeActive: { borderColor: colors.text },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: { borderColor: colors.text, transform: [{ scale: 1.08 }] },
});
