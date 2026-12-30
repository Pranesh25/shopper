// Six tactile, zero-dependency micro-interactions built with React Native Animated:
//   1. Skeleton / SkeletonHandoff
//   2. SlidingTabPill (Tab pill glide)
//   3. SquashToggle & AnimatedPrice (Toggle squash & price)
//   4. OriginMenu (Origin-aware menu)
//   5. ProgressButton (Button to progress)
//   6. HoldConfirmButton (Hold to confirm)
import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { glass, palette, radius, space, type } from './theme';

/* ── 1. Skeleton handoff ─────────────────────────────────────────────── */

export function Skeleton({
  width = '100%',
  height = 16,
  rounded = radius.sm,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [pulse] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: rounded, backgroundColor: '#e2e8f0', opacity: pulse },
        style,
      ]}
    />
  );
}

/** Smoothly cross-fades and settles real content upward once data is ready. */
export function SkeletonHandoff({
  ready,
  skeleton,
  children,
}: {
  ready: boolean;
  skeleton: ReactNode;
  children: ReactNode;
}) {
  const [reveal] = useState(() => new Animated.Value(ready ? 1 : 0));

  useEffect(() => {
    if (!ready) {
      reveal.setValue(0);
      return;
    }
    Animated.spring(reveal, {
      toValue: 1,
      friction: 8,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [ready, reveal]);

  if (!ready) return <>{skeleton}</>;

  return (
    <Animated.View
      style={{
        opacity: reveal,
        transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/* ── 2. Tab pill glide ───────────────────────────────────────────────── */

export type TabPillFrame = { x: number; width: number; height: number };

export function SlidingTabPill({
  frame,
  color = palette.obsidian,
}: {
  frame: TabPillFrame | undefined;
  color?: string;
}) {
  const [x] = useState(() => new Animated.Value(frame?.x ?? 0));
  const [w] = useState(() => new Animated.Value(frame?.width ?? 0));
  const [visible] = useState(() => new Animated.Value(frame ? 1 : 0));
  const readyRef = useRef(false);

  useEffect(() => {
    if (!frame) return;
    if (!readyRef.current) {
      readyRef.current = true;
      x.setValue(frame.x);
      w.setValue(frame.width);
      visible.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: frame.x, friction: 8, tension: 95, useNativeDriver: false }),
      Animated.spring(w, { toValue: frame.width, friction: 8, tension: 95, useNativeDriver: false }),
      Animated.timing(visible, { toValue: 1, duration: 120, useNativeDriver: false }),
    ]).start();
  }, [frame, x, w, visible]);

  if (!frame) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        own.tabPill,
        {
          backgroundColor: color,
          height: frame.height,
          opacity: visible,
          left: x,
          width: w,
        },
      ]}
    />
  );
}

/* ── 3. Toggle squash & price ────────────────────────────────────────── */

export function SquashToggle({
  value,
  onChange,
  accessibilityLabel,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  accessibilityLabel?: string;
}) {
  const [pos] = useState(() => new Animated.Value(value ? 1 : 0));
  const [squash] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(pos, { toValue: value ? 1 : 0, friction: 7, tension: 110, useNativeDriver: false }),
        Animated.timing(squash, { toValue: 1.32, duration: 95, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      ]),
      Animated.spring(squash, { toValue: 1, friction: 5, tension: 140, useNativeDriver: false }),
    ]).start();
  }, [value, pos, squash]);

  const trackBg = pos.interpolate({ inputRange: [0, 1], outputRange: ['#cbd5e1', palette.accent] });
  const thumbX = pos.interpolate({ inputRange: [0, 1], outputRange: [2, 22] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={8}
    >
      <Animated.View style={[own.toggleTrack, { backgroundColor: trackBg }]}>
        <Animated.View
          style={[
            own.toggleThumb,
            {
              transform: [{ translateX: thumbX }, { scaleX: squash }],
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

export function AnimatedPrice({
  value,
  style,
}: {
  value: string;
  style?: StyleProp<TextStyle>;
}) {
  const [pop] = useState(() => new Animated.Value(1));
  const prevRef = useRef(value);

  useEffect(() => {
    if (prevRef.current === value) return;
    prevRef.current = value;
    pop.setValue(0.86);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 150, useNativeDriver: true }).start();
  }, [value, pop]);

  return (
    <Animated.Text
      style={[
        style,
        {
          opacity: pop.interpolate({ inputRange: [0.86, 1], outputRange: [0.65, 1] }),
          transform: [
            { scale: pop },
            { translateY: pop.interpolate({ inputRange: [0.86, 1], outputRange: [4, 0] }) },
          ],
        },
      ]}
    >
      {value}
    </Animated.Text>
  );
}

/* ── 4. Origin-aware menu ────────────────────────────────────────────── */

export type OriginMenuItem = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  danger?: boolean;
  onPress: () => void;
};

export function OriginMenu({
  items,
  accessibilityLabel = 'Menu',
  triggerStyle,
  children,
}: {
  items: OriginMenuItem[];
  accessibilityLabel?: string;
  triggerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 16, y: 64, w: 40, h: 40 });
  const [anim] = useState(() => new Animated.Value(0));

  const openMenu = () => {
    anchorRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
      setPos({ x, y, w, h });
      setOpen(true);
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, friction: 8, tension: 110, useNativeDriver: true }).start();
    });
  };

  const closeMenu = () => {
    Animated.timing(anim, { toValue: 0, duration: 120, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() =>
      setOpen(false),
    );
  };

  const win = Dimensions.get('window');
  const menuWidth = 220;
  const openLeft = Math.min(Math.max(space.sm, pos.x + pos.w - menuWidth), win.width - menuWidth - space.sm);
  const openTop = Math.min(pos.y + pos.h + space.sm, win.height - items.length * 48 - space.lg);

  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          onPress={openMenu}
          style={({ pressed }) => [triggerStyle, pressed && { opacity: 0.7 }]}
        >
          {children}
        </Pressable>
      </View>
      <Modal visible={open} transparent animationType="none" onRequestClose={closeMenu}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu}>
          <Animated.View
            style={[
              own.menuPanel,
              glass.strong,
              {
                width: menuWidth,
                left: openLeft,
                top: openTop,
                opacity: anim,
                transform: [
                  { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
                  { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
                  { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) },
                ],
              },
            ]}
          >
            {items.map((item, idx) => (
              <Pressable
                key={item.label}
                accessibilityRole="menuitem"
                onPress={() => {
                  closeMenu();
                  setTimeout(item.onPress, 80);
                }}
                style={({ pressed }) => [
                  own.menuItem,
                  idx < items.length - 1 && own.menuBorder,
                  pressed && own.menuPressed,
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={item.danger ? palette.danger : palette.text}
                />
                <Text style={[own.menuText, item.danger && { color: palette.danger }]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

/* ── 5. Button to progress ───────────────────────────────────────────── */

export function ProgressButton({
  label,
  loadingLabel,
  doneLabel,
  loading,
  done,
  disabled,
  onPress,
  kind = 'primary',
}: {
  label: string;
  loadingLabel?: string;
  doneLabel?: string;
  loading?: boolean;
  done?: boolean;
  disabled?: boolean;
  onPress: () => void;
  kind?: 'primary' | 'dark' | 'soft';
}) {
  const [fill] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (done) {
      Animated.timing(fill, { toValue: 1, duration: 220, useNativeDriver: false }).start();
      return;
    }
    if (loading) {
      fill.setValue(0.15);
      Animated.timing(fill, {
        toValue: 0.88,
        duration: 1800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      return;
    }
    Animated.timing(fill, { toValue: 0, duration: 180, useNativeDriver: false }).start();
  }, [loading, done, fill]);

  const bg =
    done
      ? palette.accent
      : kind === 'dark'
        ? palette.obsidian
        : kind === 'soft'
          ? palette.soft
          : palette.primary;
  const fg = kind === 'soft' && !done ? palette.primary : '#fff';

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        own.progBtn,
        { backgroundColor: bg, opacity: disabled && !loading ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          own.progFill,
          {
            width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            backgroundColor: done ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.24)',
          },
        ]}
      />
      <View style={own.progInner}>
        {done && <Ionicons name="checkmark-circle" size={18} color={fg} />}
        <Text style={[own.progText, { color: fg }]}>
          {done ? (doneLabel ?? label) : loading ? (loadingLabel ?? label) : label}
        </Text>
      </View>
    </Pressable>
  );
}

/* ── 6. Hold to confirm ──────────────────────────────────────────────── */

export function HoldConfirmButton({
  label,
  holdingLabel,
  durationMs = 950,
  onConfirm,
  disabled,
  small,
}: {
  label: string;
  holdingLabel?: string;
  durationMs?: number;
  onConfirm: () => void;
  disabled?: boolean;
  small?: boolean;
}) {
  const [holding, setHolding] = useState(false);
  const [fill] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(1));
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const startHold = () => {
    if (disabled) return;
    setHolding(true);
    fill.setValue(0);
    Animated.timing(scale, { toValue: 0.97, duration: 100, useNativeDriver: false }).start();
    animRef.current = Animated.timing(fill, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animRef.current.start(({ finished }) => {
      if (finished) {
        Vibration.vibrate(40);
        setHolding(false);
        scale.setValue(1);
        fill.setValue(0);
        onConfirm();
      }
    });
  };

  const cancelHold = () => {
    animRef.current?.stop();
    setHolding(false);
    Animated.parallel([
      Animated.timing(fill, { toValue: 0, duration: 160, useNativeDriver: false }),
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 140, useNativeDriver: false }),
    ]).start();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Press and hold to confirm"
      disabled={disabled}
      onPressIn={startHold}
      onPressOut={cancelHold}
    >
      <Animated.View
        style={[
          own.holdBtn,
          small && own.holdSmall,
          { opacity: disabled ? 0.5 : 1, transform: [{ scale }] },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            own.holdFill,
            {
              width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            },
          ]}
        />
        <Text style={[own.holdText, holding && { color: '#fff' }]}>
          {holding ? (holdingLabel ?? `${label}…`) : label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const own = StyleSheet.create({
  tabPill: {
    position: 'absolute',
    top: space.xs,
    borderRadius: radius.pill,
  },
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#fff',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  menuPanel: {
    position: 'absolute',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 4,
  },
  menuBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  menuPressed: { backgroundColor: 'rgba(15, 23, 42, 0.06)' },
  menuText: { ...type.body, fontWeight: '600' },
  progBtn: {
    borderRadius: radius.md,
    paddingVertical: space.md - 2,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  progFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  progInner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  progText: { ...type.body, fontWeight: '700' },
  holdBtn: {
    borderRadius: radius.md,
    paddingVertical: space.md - 2,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(180, 35, 24, 0.2)',
    overflow: 'hidden',
  },
  holdSmall: { paddingVertical: space.sm, paddingHorizontal: space.md - 4 },
  holdFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: palette.danger,
  },
  holdText: { ...type.body, fontWeight: '700', color: palette.danger },
});
