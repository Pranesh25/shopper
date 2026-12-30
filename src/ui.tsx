import { ReactNode, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HoldConfirmButton } from './motion';
import { useStore } from './store';
import { AmbientBackdrop, glass, palette, radius, space, type } from './theme';

export const colors = {
  bg: palette.bg,
  card: palette.surface,
  text: palette.text,
  muted: palette.muted,
  line: palette.line,
  primary: palette.primary,
  soft: palette.soft,
  danger: palette.danger,
  good: palette.good,
};

/** The scrolling body of every screen on an 8pt grid with subtle ambient lighting, kept clear of keyboard and home bar. */
export function Screen({ children, ambient = true }: { children: ReactNode; ambient?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const { t, notSaved } = useStore();
  return (
    <View style={styles.flex}>
      {ambient && <AmbientBackdrop />}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.screen, { paddingBottom: 104 + bottom }]}
        // iPhone: makes room for the keyboard and scrolls to the field being typed in.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <Failure>{notSaved ? t('notSaved') : ''}</Failure>
        {children}
      </ScrollView>
    </View>
  );
}

export function Card({ children, onPress, glassed }: { children: ReactNode; onPress?: () => void; glassed?: boolean }) {
  const surface = glassed ? [styles.card, glass.light] : styles.card;
  if (!onPress) return <View style={surface}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [surface, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

type RowProps = { title: string; subtitle?: string; right?: ReactNode; onPress?: () => void };

/** Pass onPress here, not on the Card, when the right side has its own button. */
export function Row({ title, subtitle, right, onPress }: RowProps) {
  const text = (
    <>
      <Text style={styles.title}>{title}</Text>
      {!!subtitle && <Text style={styles.muted}>{subtitle}</Text>}
    </>
  );
  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.flex, pressed && styles.pressed]}>
          {text}
        </Pressable>
      ) : (
        <View style={styles.flex}>{text}</View>
      )}
      {right}
    </View>
  );
}

type ButtonProps = { label: string; onPress: () => void; kind?: 'primary' | 'soft' | 'danger'; small?: boolean; disabled?: boolean };

export function Button({ label, onPress, kind = 'primary', small, disabled }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, styles[kind], small && styles.small, (pressed || disabled) && styles.pressed]}
    >
      <Text style={[styles.buttonText, kind === 'soft' && { color: colors.primary }, kind === 'danger' && { color: colors.danger }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A hold-to-confirm delete button so nothing is lost by accident. */
export function DeleteButton({ onConfirm, small }: { onConfirm: () => void; small?: boolean }) {
  const { t } = useStore();
  return <HoldConfirmButton small={small} label={t('delete')} holdingLabel={t('confirmDelete')} onConfirm={onConfirm} />;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#94a3b8"
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[styles.input, focused && styles.inputFocus, props.style]}
      />
    </View>
  );
}

export function Chips<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V | undefined; onChange: (value: V) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="button"
          accessibilityState={{ selected: option.value === value }}
          onPress={() => onChange(option.value)}
          style={[styles.chip, option.value === value && styles.chipOn]}
        >
          <Text style={[styles.chipText, option.value === value && { color: '#fff' }]}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function LanguageSwitch() {
  const { lang, setLang } = useStore();
  return (
    <Chips
      options={[
        { value: 'en', label: 'English' },
        { value: 'hi', label: 'हिंदी' },
      ]}
      value={lang}
      onChange={setLang}
    />
  );
}

export const Heading = ({ children }: { children: ReactNode }) => <Text style={styles.heading}>{children}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text style={styles.muted}>{children}</Text>;
export const Failure = ({ children }: { children: ReactNode }) => (children ? <Text style={styles.failure}>{children}</Text> : null);

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: space.md, gap: space.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: {
    ...glass.light,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
  },
  pressed: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // 4 font types only: display (24), title (18), body (16), caption (12)
  big: { ...type.display },
  heading: { ...type.title, marginTop: space.xs },
  title: { ...type.body, fontWeight: '700' },
  muted: { ...type.caption },
  failure: { ...type.caption, color: colors.danger },
  button: {
    borderRadius: radius.md,
    paddingVertical: space.md - 2,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { paddingVertical: space.sm, paddingHorizontal: space.md - 4 },
  primary: { backgroundColor: colors.primary },
  soft: { backgroundColor: colors.soft },
  danger: { backgroundColor: palette.dangerSoft },
  buttonText: { ...type.body, color: '#fff', fontWeight: '700' },
  field: { gap: space.xs },
  label: { ...type.caption },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.md - 4,
    ...type.body,
  },
  inputFocus: {
    borderColor: colors.primary,
    backgroundColor: '#fff',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: radius.pill,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  chipOn: { backgroundColor: palette.obsidian, borderColor: palette.obsidian },
  chipText: { ...type.caption, color: colors.text },
});
