import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SlidingTabPill, TabPillFrame } from './motion';
import { useStore } from './store';
import { glass, palette, radius, space, type } from './theme';
import { styles } from './ui';

type NavKey = 'explore' | 'orders' | 'cart' | 'profile';

/** Floating frosted-glass bottom navigation bar with spring-gliding active pill for buyer/viewer screens. */
export function ViewerNav() {
  const { t, cart, isViewer } = useStore();
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();
  const [frames, setFrames] = useState<Partial<Record<NavKey, TabPillFrame>>>({});
  const count = cart.reduce((sum, line) => sum + line.qty, 0);

  const active: NavKey =
    pathname.startsWith('/profile')
      ? 'profile'
      : pathname.startsWith('/my-orders')
        ? 'orders'
        : pathname.startsWith('/cart')
          ? 'cart'
          : 'explore';

  const items: {
    key: NavKey;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconOn: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    badge?: number;
  }[] = [
    {
      key: 'explore',
      label: t('home'),
      icon: 'compass-outline',
      iconOn: 'compass',
      onPress: () => router.replace('/browse'),
    },
    {
      key: 'orders',
      label: t('orders'),
      icon: 'receipt-outline',
      iconOn: 'receipt',
      onPress: () => router.push(isViewer ? '/my-orders' : '/login'),
    },
    {
      key: 'cart',
      label: t('myList'),
      icon: 'bag-handle-outline',
      iconOn: 'bag-handle',
      onPress: () => router.push('/cart'),
      badge: count || undefined,
    },
    {
      key: 'profile',
      label: t('mySettings'),
      icon: 'person-outline',
      iconOn: 'person',
      onPress: () => router.push('/profile'),
    },
  ];

  return (
    <View style={[own.outer, { paddingBottom: Math.max(space.md, bottom) }]} pointerEvents="box-none">
      <View style={[own.pill, glass.strong]}>
        <SlidingTabPill frame={frames[active]} color={palette.obsidian} />
        {items.map((item) => {
          const isOn = active === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isOn }}
              onLayout={(e) => {
                const { x, width, height } = e.nativeEvent.layout;
                setFrames((prev) => {
                  const old = prev[item.key];
                  if (old && old.x === x && old.width === width && old.height === height) return prev;
                  return { ...prev, [item.key]: { x, width, height } };
                });
              }}
              onPress={item.onPress}
              style={({ pressed }) => [own.tab, pressed && styles.pressed]}
            >
              <View style={own.iconWrap}>
                <Ionicons
                  name={isOn ? item.iconOn : item.icon}
                  size={20}
                  color={isOn ? '#fff' : palette.obsidian}
                />
                {!!item.badge && (
                  <View style={own.badge}>
                    <Text style={own.badgeText}>{item.badge > 9 ? '9+' : item.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[own.label, isOn && own.labelOn]} numberOfLines={1}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const own = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    alignItems: 'center',
    zIndex: 40,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 460,
    padding: space.xs,
    borderRadius: radius.pill,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    gap: 2,
    zIndex: 1,
  },
  iconWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  label: { ...type.caption, fontSize: 11, color: '#475569' },
  labelOn: { color: '#fff' },
});
