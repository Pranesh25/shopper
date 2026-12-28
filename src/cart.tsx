// Blinkit-style instant add button + floating dark Uber/Blinkit cart bar.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { money, round } from './logic';
import { CartLine, useStore } from './store';
import { styles } from './ui';

export const cartTotal = (lines: CartLine[]) => round(lines.reduce((sum, line) => sum + line.price * line.qty, 0));

const BLINKIT_GREEN = '#0c831f';
const OBSIDIAN = '#111827';

/** Crisp Blinkit-style "ADD" pill until in cart, then green − / qty / + stepper. */
export function AddButton({ item, compact }: { item: Omit<CartLine, 'qty'>; compact?: boolean }) {
  const { t, cart, setQty } = useStore();
  const qty = cart.find((line) => line.shopId === item.shopId && line.name === item.name)?.qty ?? 0;

  if (!qty) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('add')} ${item.name}`}
        onPress={() => setQty(item, 1)}
        style={({ pressed }) => [own.add, compact && own.addCompact, pressed && styles.pressed]}
      >
        <Text style={[own.addText, compact && own.addTextCompact]}>{t('add').toUpperCase()}</Text>
      </Pressable>
    );
  }

  const step = (icon: 'remove' | 'add', next: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${icon === 'add' ? '+' : '−'} ${item.name}`}
      hitSlop={6}
      onPress={() => setQty(item, next)}
      style={({ pressed }) => [own.step, compact && own.stepCompact, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={compact ? 16 : 18} color="#fff" />
    </Pressable>
  );

  return (
    <View style={[own.counter, compact && own.counterCompact]}>
      {step('remove', qty - 1)}
      <Text style={[own.qty, compact && own.qtyCompact]}>{qty}</Text>
      {step('add', qty + 1)}
    </View>
  );
}

/** Floating Ola/Blinkit hybrid bottom cart bar. Pass aboveNav when rendered over the glass ViewerNav. */
export function CartBar({ aboveNav }: { aboveNav?: boolean }) {
  const { t, cart } = useStore();
  const { bottom } = useSafeAreaInsets();
  if (!cart.length) return null;
  const count = cart.reduce((sum, line) => sum + line.qty, 0);
  const total = money(cartTotal(cart));
  return (
    <View style={[own.floatWrap, { paddingBottom: aboveNav ? 86 + bottom : Math.max(10, bottom) }]}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/cart')}
        style={({ pressed }) => [own.bar, pressed && styles.pressed]}
      >
        <View style={own.barLeft}>
          <View style={own.countBadge}>
            <Text style={own.countText}>{count}</Text>
          </View>
          <View>
            <Text style={own.barTotal}>{total}</Text>
            <Text style={own.barSub}>{t('listBar', { n: count, total })}</Text>
          </View>
        </View>
        <View style={own.barRight}>
          <Text style={own.barAction}>{t('viewCart')}</Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </View>
      </Pressable>
    </View>
  );
}

const own = StyleSheet.create({
  add: {
    borderWidth: 1.5,
    borderColor: BLINKIT_GREEN,
    backgroundColor: '#f0fdf4',
    borderRadius: 10,
    paddingVertical: 7,
    minWidth: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCompact: { minWidth: 68, paddingVertical: 5, borderRadius: 8 },
  addText: { color: BLINKIT_GREEN, fontWeight: '800', fontSize: 13, letterSpacing: 0.4 },
  addTextCompact: { fontSize: 12 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: BLINKIT_GREEN,
    borderRadius: 10,
    minWidth: 84,
  },
  counterCompact: { minWidth: 68, borderRadius: 8 },
  step: { paddingVertical: 7, paddingHorizontal: 7 },
  stepCompact: { paddingVertical: 5, paddingHorizontal: 5 },
  qty: { color: '#fff', fontWeight: '800', fontSize: 14 },
  qtyCompact: { fontSize: 13 },
  floatWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: OBSIDIAN,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  barLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  countBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BLINKIT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  barTotal: { color: '#fff', fontWeight: '800', fontSize: 16 },
  barSub: { color: '#9ca3af', fontSize: 11, fontWeight: '600' },
  barRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BLINKIT_GREEN,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  barAction: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
