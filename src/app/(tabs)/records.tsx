import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { History } from '../../history';
import { balance, billCommits, money, round } from '../../logic';
import { prefixScore, rankSuggestions, SearchSuggestions } from '../../search';
import { useShop } from '../../store';
import { colors, Muted, Screen } from '../../ui';

const OBSIDIAN = '#111827';
const GREEN = '#22c55e';

type RecordFilter = 'all' | 'udhaar' | 'payments';

export default function Records() {
  const { t, data, hasShop } = useShop();
  const [filter, setFilter] = useState<RecordFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  if (!hasShop) return null;

  const customerName = (id?: string) => data.customers.find((c) => c.id === id)?.name ?? t('walkIn');
  const q = query.trim().toLowerCase();
  const matchesQuery = (customerId?: string) => {
    if (!q) return true;
    return prefixScore(customerName(customerId), q) >= 0;
  };

  const suggestions = rankSuggestions(
    data.customers.map((c) => {
      const due = balance(data, c.id);
      return {
        id: c.id,
        label: c.name,
        subtitle: due > 0 ? `${t('owes')} ${money(due)}` : c.phone || undefined,
        icon: 'person-outline' as const,
        onSelect: () => {
          setQuery(c.name);
          router.push(`/customer/${c.id}`);
        },
      };
    }),
    query,
  );

  const totalPending = round(
    data.bills
      .filter((bill) => bill.method === 'udhaar')
      .reduce((sum, bill) => sum + billCommits(bill, data.payments).remaining, 0),
  );
  const totalReceived = round(
    data.bills.filter((b) => b.method !== 'udhaar').reduce((sum, b) => sum + b.total, 0) +
      data.payments.reduce((sum, p) => sum + p.amount, 0),
  );

  const shownBills = (
    filter === 'payments' ? [] : filter === 'udhaar' ? data.bills.filter((b) => b.method === 'udhaar') : data.bills
  ).filter((b) => matchesQuery(b.customerId));
  const shownPayments = (filter === 'udhaar' ? [] : data.payments).filter((p) => matchesQuery(p.customerId));
  const filters: { value: RecordFilter; label: string }[] = [
    { value: 'all', label: t('filterAll') },
    { value: 'udhaar', label: t('filterUdhaar') },
    { value: 'payments', label: t('filterPayments') },
  ];

  return (
    <Screen>
      {/* Summary Header */}
      <View style={own.hero}>
        <View style={own.stat}>
          <Text style={own.statLabel}>{t('totalPending')}</Text>
          <Text style={[own.statValue, { color: totalPending > 0 ? '#fca5a5' : GREEN }]}>{money(totalPending)}</Text>
        </View>
        <View style={own.divider} />
        <View style={own.stat}>
          <Text style={own.statLabel}>{t('totalCollected')}</Text>
          <Text style={[own.statValue, { color: '#86efac' }]}>{money(totalReceived)}</Text>
        </View>
      </View>

      {/* Filter pills + search icon toggle */}
      <View style={own.bar}>
        <View style={own.filterRow}>
          <View style={own.chips}>
            {filters.map((f) => {
              const active = filter === f.value;
              return (
                <Pressable
                  key={f.value}
                  accessibilityRole="button"
                  onPress={() => setFilter(f.value)}
                  style={[own.chip, active && own.chipOn]}
                >
                  <Text style={[own.chipText, active && own.chipTextOn]}>{f.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search')}
            onPress={() => {
              setSearchOpen((open) => {
                if (open) setQuery('');
                return !open;
              });
            }}
            style={[own.searchBtn, searchOpen && own.chipOn]}
          >
            <Ionicons name={searchOpen ? 'close' : 'search'} size={18} color={searchOpen ? '#fff' : OBSIDIAN} />
          </Pressable>
        </View>

        {searchOpen && (
          <>
            <View style={own.searchBox}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                accessibilityLabel={t('search')}
                placeholder={t('search')}
                placeholderTextColor="#9aa19e"
                value={query}
                onChangeText={setQuery}
                style={own.searchInput}
                autoFocus
              />
              {!!query && (
                <Pressable accessibilityRole="button" onPress={() => setQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </Pressable>
              )}
            </View>
            <SearchSuggestions items={suggestions} query={query} />
          </>
        )}

        <Muted>{t('historyHint')}</Muted>
      </View>

      {shownBills.length + shownPayments.length === 0 && <Muted>{t('noRecords')}</Muted>}
      <History
        bills={shownBills}
        payments={shownPayments}
        showNames
        hideLinkedPayments={filter === 'all'}
      />
    </Screen>
  );
}

const own = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: OBSIDIAN,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  stat: { flex: 1, gap: 4 },
  statLabel: { color: '#9ca3af', fontSize: 12, fontWeight: '700' },
  statValue: { color: '#fff', fontSize: 22, fontWeight: '900' },
  divider: { width: 1, height: 38, backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 14 },
  bar: { gap: 8 },
  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  chipText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  chipTextOn: { color: '#fff' },
  searchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16, color: colors.text },
});
