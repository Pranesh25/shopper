import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from './store';
import { styles } from './ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

type NavKey = 'explore' | 'orders' | 'cart' | 'profile';

/** Floating frosted-glass bottom navigation bar for buyer/viewer screens. */
export function ViewerNav() {
  const { t, cart, isViewer } = useStore();
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();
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

  const glassWebStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        } as Record<string, string>)
      : {};

  return (
    <View style={[own.outer, { paddingBottom: Math.max(12, bottom) }]} pointerEvents="box-none">
      <View style={[own.pill, glassWebStyle]}>
        {items.map((item) => {
          const isOn = active === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isOn }}
              onPress={item.onPress}
              style={({ pressed }) => [own.tab, isOn && own.tabOn, pressed && styles.pressed]}
            >
              <View style={own.iconWrap}>
                <Ionicons
                  name={isOn ? item.iconOn : item.icon}
                  size={20}
                  color={isOn ? '#fff' : OBSIDIAN}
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
    paddingHorizontal: 14,
    paddingTop: 6,
    alignItems: 'center',
    zIndex: 40,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 460,
    padding: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    elevation: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 999,
    gap: 2,
  },
  tabOn: {
    backgroundColor: OBSIDIAN,
  },
  iconWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  label: { fontSize: 10, fontWeight: '700', color: '#475569' },
  labelOn: { color: '#fff' },
});
