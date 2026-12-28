// Clean Uber/Ola-style vector city map preview for web browsers (real native maps run on phones).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MapProps } from './shop-map';
import { colors } from './ui';

export function ShopMap({ center, pins, onOpen }: MapProps) {
  const points = [...pins, ...(center ? [center] : [])];
  const middle = center ?? pins[0] ?? { lat: 0, lng: 0 };
  const reach = Math.max(0.005, ...points.map((p) => Math.max(Math.abs(p.lat - middle.lat), Math.abs(p.lng - middle.lng))));
  // Keep pins comfortably inside the visible band between top floating pills and the sheet curve.
  const place = (lat: number, lng: number) => ({
    position: 'absolute' as const,
    left: `${50 + ((lng - middle.lng) / reach) * 28}%` as const,
    top: `${54 - ((lat - middle.lat) / reach) * 16}%` as const,
  });

  return (
    <View style={[StyleSheet.absoluteFill, own.canvas]}>
      {/* Stylized Uber/Ola street grid & parks */}
      <svg width="100%" height="100%" viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute' }}>
        <rect width="800" height="420" fill="#eef2f6" />
        {/* Parks / green zones */}
        <path d="M50 40 L200 28 L230 135 L65 150 Z" fill="#dcecd8" />
        <path d="M560 215 L740 190 L765 340 L595 360 Z" fill="#dcecd8" />
        <circle cx="430" cy="70" r="38" fill="#dcecd8" />
        {/* Secondary city blocks */}
        <g fill="#e3e8ee">
          <rect x="260" y="30" width="90" height="60" rx="8" />
          <rect x="260" y="110" width="110" height="70" rx="8" />
          <rect x="490" y="20" width="130" height="75" rx="8" />
          <rect x="640" y="40" width="110" height="90" rx="8" />
          <rect x="40" y="210" width="120" height="80" rx="8" />
          <rect x="190" y="230" width="135" height="90" rx="8" />
          <rect x="360" y="250" width="150" height="95" rx="8" />
        </g>
        {/* Subtle roads */}
        <g stroke="#ffffff" strokeLinecap="round" fill="none">
          <path d="M0 165 Q240 155 420 195 T800 175" strokeWidth="16" />
          <path d="M180 0 L215 420" strokeWidth="12" />
          <path d="M405 0 Q410 180 485 420" strokeWidth="14" />
          <path d="M620 0 L565 420" strokeWidth="11" />
          <path d="M0 315 Q300 290 800 355" strokeWidth="13" />
          <path d="M0 78 Q380 110 800 62" strokeWidth="8" />
        </g>
        {/* Subtle road centerlines */}
        <path d="M0 165 Q240 155 420 195 T800 175" stroke="#d5dde6" strokeWidth="1.5" strokeDasharray="8 8" fill="none" />
        <path d="M405 0 Q410 180 485 420" stroke="#d5dde6" strokeWidth="1.5" strokeDasharray="8 8" fill="none" />
        {/* Route lines */}
        {center &&
          pins
            .filter((pin) => pin.route)
            .map((pin) => {
              const fromX = (50 + ((center.lng - middle.lng) / reach) * 28) * 8;
              const fromY = (54 - ((center.lat - middle.lat) / reach) * 16) * 4.2;
              const toX = (50 + ((pin.lng - middle.lng) / reach) * 28) * 8;
              const toY = (54 - ((pin.lat - middle.lat) / reach) * 16) * 4.2;
              return (
                <line
                  key={pin.id}
                  x1={fromX}
                  y1={fromY}
                  x2={toX}
                  y2={toY}
                  stroke={pin.route === 'main' ? '#111827' : '#64748b'}
                  strokeWidth={pin.route === 'main' ? 5 : 2.5}
                  strokeDasharray={pin.route === 'main' ? undefined : '7 7'}
                  strokeLinecap="round"
                />
              );
            })}
      </svg>

      {/* User radar pulse (centered when no GPS yet so the hero feels alive like Ola/Uber) */}
      <View
        style={[
          center ? place(center.lat, center.lng) : own.centerPulse,
          own.userWrap,
        ]}
      >
        <View style={own.pulseRing} />
        <View style={own.userDot} />
      </View>

      {/* Shop pill markers */}
      {pins.map((pin) => {
        const bg = pin.highlight ? colors.good : pin.route === 'main' ? '#111827' : (pin.color || '#111827');
        return (
          <Pressable
            key={pin.id}
            accessibilityRole="button"
            onPress={() => onOpen(pin.id)}
            style={[place(pin.lat, pin.lng), own.markerAnchor]}
          >
            <View style={[own.pill, { backgroundColor: bg }]}>
              <Text style={own.pillText} numberOfLines={1}>{pin.badge || pin.title}</Text>
            </View>
            <View style={[own.tail, { borderTopColor: bg }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const own = StyleSheet.create({
  canvas: { backgroundColor: '#eef2f6', overflow: 'hidden' },
  centerPulse: { position: 'absolute', left: '50%', top: '44%' },
  userWrap: { width: 48, height: 48, marginLeft: -24, marginTop: -24, alignItems: 'center', justifyContent: 'center' },
  pulseRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 118, 110, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.35)',
  },
  userDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#111827',
    borderWidth: 3,
    borderColor: '#ffffff',
    boxShadow: '0 2px 6px rgba(0,0,0,0.28)',
  },
  markerAnchor: { transform: [{ translateX: '-50%' }, { translateY: '-100%' }], alignItems: 'center' },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: 140,
    borderWidth: 2,
    borderColor: '#fff',
    boxShadow: '0 3px 10px rgba(17,24,39,0.22)',
  },
  pillText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  tail: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
});
