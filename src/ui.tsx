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

import { useStore } from './store';

export const colors = {
  bg: '#f6f5f1',
  card: '#ffffff',
  text: '#1c2321',
  muted: '#6b7471',
  line: '#e3e1da',
  primary: '#0f766e',
  soft: '#e0f2ef',
  danger: '#b42318',
  good: '#15803d',
};

/** The scrolling body of every screen, kept clear of the keyboard and the home bar. */
export function Screen({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const { t, notSaved } = useStore();
  return (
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
  );
}

export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  if (!onPress) return <View style={styles.card}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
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

/** A delete button that needs a second tap, so nothing is lost by accident. */
export function DeleteButton({ onConfirm, small }: { onConfirm: () => void; small?: boolean }) {
  const { t } = useStore();
  const [armed, setArmed] = useState(false);
  return (
    <Button
      small={small}
      kind="danger"
      label={t(armed ? 'confirmDelete' : 'delete')}
      onPress={() => (armed ? onConfirm() : setArmed(true))}
    />
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#9aa19e" {...props} style={styles.input} />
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
  screen: { padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.line },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  heading: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 6 },
  muted: { fontSize: 14, color: colors.muted },
  failure: { fontSize: 14, color: colors.danger },
  big: { fontSize: 24, fontWeight: '700', color: colors.text },
  button: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  small: { paddingVertical: 8, paddingHorizontal: 12 },
  primary: { backgroundColor: colors.primary },
  soft: { backgroundColor: colors.soft },
  danger: { backgroundColor: '#fdecea' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  field: { gap: 4 },
  label: { fontSize: 14, color: colors.muted },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 16, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, color: colors.text },
});
