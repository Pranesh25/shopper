import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  COUNTRIES,
  CountryCode,
  DEFAULT_COUNTRY,
  formatDialCode,
  normalizeNationalPhone,
} from './country-codes';
import { colors, styles } from './ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

type Props = {
  label: string;
  country: CountryCode;
  value: string;
  hasError?: boolean;
  onChangeCountry: (country: CountryCode) => void;
  onChangeValue: (national: string) => void;
  searchPlaceholder: string;
  customTitle: string;
  customHint: string;
  applyLabel: string;
  noResultsLabel: string;
};

/** Phone input with searchable flag + dial-code picker (India +91 default) and custom dial-code entry. */
export function PhoneInput({
  label,
  country,
  value,
  hasError,
  onChangeCountry,
  onChangeValue,
  searchPlaceholder,
  customTitle,
  customHint,
  applyLabel,
  noResultsLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const [customCode, setCustomCode] = useState('');
  const [customErr, setCustomErr] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    const digits = q.replace(/\D/g, '');
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        (digits ? c.dial.includes(digits) : c.dial.includes(q)),
    );
  }, [query]);

  const closeModal = () => {
    setOpen(false);
    setQuery('');
    setCustomMode(false);
    setCustomErr('');
  };

  const applyCustom = () => {
    const formatted = formatDialCode(customCode);
    if (!formatted) {
      setCustomErr(customHint);
      return;
    }
    const matched = COUNTRIES.find((c) => c.dial === formatted);
    onChangeCountry(
      matched ?? { iso: 'CUSTOM', name: 'Custom', dial: formatted, flag: '🌐' },
    );
    if (value) onChangeValue(normalizeNationalPhone(value, formatted));
    closeModal();
  };

  const placeholder = country.dial === '+91' ? '9876543210' : 'Mobile number';

  return (
    <View style={own.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={[own.row, hasError && own.rowError]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Country code ${country.name} ${country.dial}`}
          onPress={() => {
            setCustomCode(country.dial.replace(/\D/g, ''));
            setOpen(true);
          }}
          style={({ pressed }) => [own.codeBtn, pressed && styles.pressed]}
        >
          <Text style={own.flag}>{country.flag}</Text>
          <Text style={own.dial}>{country.dial}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.muted} />
        </Pressable>
        <View style={own.divider} />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(text) => onChangeValue(normalizeNationalPhone(text, country.dial))}
          keyboardType="phone-pad"
          placeholder={placeholder}
          placeholderTextColor="#9aa19e"
          maxLength={country.dial === '+91' ? 16 : 20}
          style={own.input}
        />
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={closeModal}>
        <View style={own.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeModal} />
          <View style={own.sheet}>
            <View style={own.grabber} />
            <View style={own.header}>
              <Text style={own.title}>{customMode ? customTitle : label}</Text>
              <Pressable accessibilityRole="button" onPress={closeModal} hitSlop={10}>
                <Ionicons name="close" size={22} color={OBSIDIAN} />
              </Pressable>
            </View>

            {customMode ? (
              <View style={own.customBox}>
                <View style={own.customRow}>
                  <Text style={own.customPlus}>+</Text>
                  <TextInput
                    autoFocus
                    value={customCode}
                    onChangeText={(text) => {
                      setCustomCode(text.replace(/\D/g, '').slice(0, 4));
                      setCustomErr('');
                    }}
                    keyboardType="number-pad"
                    placeholder="91"
                    placeholderTextColor="#9aa19e"
                    style={own.customInput}
                  />
                </View>
                {!!customErr && <Text style={own.errText}>{customErr}</Text>}
                <View style={own.customActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setCustomMode(false);
                      setCustomErr('');
                    }}
                    style={[own.btnSoft, styles.flex]}
                  >
                    <Text style={own.btnSoftText}>{DEFAULT_COUNTRY.name}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={applyCustom}
                    style={[own.btnPrimary, styles.flex]}
                  >
                    <Text style={own.btnPrimaryText}>{applyLabel}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <View style={own.searchBox}>
                  <Ionicons name="search" size={17} color={colors.muted} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={searchPlaceholder}
                    placeholderTextColor="#9aa19e"
                    style={own.searchInput}
                    autoCorrect={false}
                  />
                  {!!query && (
                    <Pressable accessibilityRole="button" onPress={() => setQuery('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={17} color={colors.muted} />
                    </Pressable>
                  )}
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setCustomCode(query.replace(/\D/g, '').slice(0, 4) || country.dial.replace(/\D/g, ''));
                    setCustomMode(true);
                  }}
                  style={({ pressed }) => [own.customTrigger, pressed && styles.pressed]}
                >
                  <View style={own.customIcon}>
                    <Ionicons name="globe-outline" size={18} color={GREEN} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={own.countryName}>{customTitle}</Text>
                    <Text style={own.countryMeta}>{customHint}</Text>
                  </View>
                  <Ionicons name="add-circle-outline" size={20} color={GREEN} />
                </Pressable>

                <FlatList
                  data={filtered}
                  keyExtractor={(item) => item.iso}
                  keyboardShouldPersistTaps="handled"
                  style={own.list}
                  initialNumToRender={20}
                  ListEmptyComponent={<Text style={own.emptyText}>{noResultsLabel}</Text>}
                  renderItem={({ item }) => {
                    const selected = item.iso === country.iso && item.dial === country.dial;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          onChangeCountry(item);
                          if (value) onChangeValue(normalizeNationalPhone(value, item.dial));
                          closeModal();
                        }}
                        style={({ pressed }) => [
                          own.countryRow,
                          selected && own.countryRowSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={own.rowFlag}>{item.flag}</Text>
                        <View style={styles.flex}>
                          <Text style={own.countryName} numberOfLines={1}>{item.name}</Text>
                          <Text style={own.countryMeta}>{item.iso}</Text>
                        </View>
                        <Text style={[own.rowDial, selected && own.rowDialSelected]}>{item.dial}</Text>
                        {selected && <Ionicons name="checkmark-circle" size={18} color={GREEN} />}
                      </Pressable>
                    );
                  }}
                />
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const own = StyleSheet.create({
  wrap: { gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  rowError: { borderColor: colors.danger, borderWidth: 1.5 },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 13,
    backgroundColor: '#f9fafb',
  },
  flag: { fontSize: 16 },
  dial: { fontSize: 15, fontWeight: '700', color: OBSIDIAN },
  divider: { width: 1, height: 24, backgroundColor: colors.line },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 13,
    fontSize: 16,
    color: colors.text,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 10,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 18, fontWeight: '800', color: OBSIDIAN },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
  customTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  customIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { maxHeight: 380 },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  countryRowSelected: { backgroundColor: '#f0fdf4' },
  rowFlag: { fontSize: 20, width: 28, textAlign: 'center' },
  countryName: { fontSize: 15, fontWeight: '700', color: OBSIDIAN },
  countryMeta: { fontSize: 11, fontWeight: '600', color: colors.muted },
  rowDial: { fontSize: 14, fontWeight: '700', color: '#4b5563' },
  rowDialSelected: { color: GREEN },
  emptyText: { textAlign: 'center', color: colors.muted, paddingVertical: 20, fontSize: 14 },
  customBox: { gap: 12, paddingVertical: 6 },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  customPlus: { fontSize: 20, fontWeight: '800', color: OBSIDIAN, marginRight: 6 },
  customInput: { flex: 1, paddingVertical: 12, fontSize: 18, fontWeight: '700', color: colors.text },
  errText: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  customActions: { flexDirection: 'row', gap: 10 },
  btnSoft: {
    backgroundColor: colors.soft,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnSoftText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  btnPrimary: {
    backgroundColor: OBSIDIAN,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
