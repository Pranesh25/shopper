import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

const OBSIDIAN = '#111827';
const GREEN = '#22c55e';

/** Branded cold-launch splash screen shown briefly before routing to Auth or the active session. */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.86));
  const [bar] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 65, useNativeDriver: true }),
      Animated.timing(bar, { toValue: 1, duration: 1150, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]).start();

    const timer = setTimeout(onDone, 1300);
    return () => clearTimeout(timer);
  }, [fade, scale, bar, onDone]);

  const barWidth = bar.interpolate({ inputRange: [0, 1], outputRange: ['12%', '100%'] });

  return (
    <View style={own.root}>
      <Animated.View style={[own.center, { opacity: fade, transform: [{ scale }] }]}>
        <View style={own.logoWrap}>
          <Ionicons name="storefront" size={48} color={OBSIDIAN} />
        </View>
        <Text style={own.title}>Shopper</Text>
        <Text style={own.tagline}>Local shops. Instant discovery.</Text>
        <View style={own.progressTrack}>
          <Animated.View style={[own.progressFill, { width: barWidth }]} />
        </View>
      </Animated.View>
      <Text style={own.footer}>Powered by postrama.com</Text>
    </View>
  );
}

const own = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: OBSIDIAN,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  center: { alignItems: 'center', gap: 14 },
  logoWrap: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: GREEN,
  },
  title: { color: '#fff', fontSize: 34, fontWeight: '900', letterSpacing: -0.5 },
  tagline: { color: '#9ca3af', fontSize: 15, fontWeight: '600' },
  progressTrack: {
    width: 140,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', backgroundColor: GREEN, borderRadius: 2 },
  footer: {
    position: 'absolute',
    bottom: 36,
    color: '#6b7280',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
});
