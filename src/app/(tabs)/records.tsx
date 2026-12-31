import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { History } from '../../history';
import { applyCustomerPayment, balance, billCommits, money, round, toNumber } from '../../logic';
import { prefixScore, rankSuggestions, SearchSuggestions } from '../../search';
import { useShop } from '../../store';
import { Button, Chips, colors, Failure, Muted, Screen, styles } from '../../ui';

const OBSIDIAN = '#111827';
const GREEN = '#22c55e';
const DARK_GREEN = '#0c831f';

type RecordFilter = 'all' | 'udhaar' | 'payments';

export default function Records() {
  const { t, data, hasShop, update } = useShop();
  const [filter, setFilter] = useState<RecordFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi'>('cash');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');
  if (!hasShop) return null;

  const customerName = (id?: string) => data.customers.find((c) => c.id === id)?.name ?? t('walkIn');
  const q = query.trim().toLowerCase();
  const matchesQuery = (customerId?: string) => {
    if (!q) return true;
    return prefixScore(customerName(customerId), q) >= 0;
  };

  const sortedCustomers = data.customers
    .map((c) => ({ customer: c, due: balance(data, c.id) }))
    .sort((a, b) => (b.due > 0 ? 1 : 0) - (a.due > 0 ? 1 : 0) || b.due - a.due || a.customer.name.localeCompare(b.customer.name));

  const activeCustomer = sortedCustomers.find((x) => x.customer.id === selectedCustomerId);
  const typedPay = toNumber(payAmount);

  const openPayModal = () => {
    const firstDebtor = sortedCustomers.find((x) => x.due > 0) ?? sortedCustomers[0];
    setSelectedCustomerId(firstDebtor?.customer.id ?? '');
    setPayAmount(firstDebtor && firstDebtor.due > 0 ? String(firstDebtor.due) : '');
    setPayMethod('cash');
    setPayNote('');
    setPayError('');
    setPayModalOpen(true);
  };

  const savePayment = () => {
    if (!selectedCustomerId) return setPayError(t('errPickCustomer'));
    if (!(typedPay > 0)) return setPayError(t('errAmount'));
    update((d) => applyCustomerPayment(d, selectedCustomerId, typedPay, payMethod, payNote));
    setPayModalOpen(false);
    setPayAmount('');
    setPayNote('');
    setPayError('');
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
    <View style={styles.flex}>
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

        {/* Primary Add Record Actions */}
        <View style={own.addRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/new-bill')}
            style={({ pressed }) => [own.addBillBtn, pressed && styles.pressed]}
          >
            <Ionicons name="add-circle-outline" size={18} color="#fff" />
            <Text style={own.addBillText}>{t('newBill')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={openPayModal}
            style={({ pressed }) => [own.addPayBtn, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-down-circle-outline" size={18} color={DARK_GREEN} />
            <Text style={own.addPayText}>{t('recordPaymentBtn')}</Text>
          </Pressable>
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

      <Modal visible={payModalOpen} transparent animationType="slide" onRequestClose={() => setPayModalOpen(false)}>
        <View style={own.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPayModalOpen(false)} />
          <View style={own.sheet}>
            <View style={own.grabber} />
            <View style={own.sheetHeader}>
              <Text style={own.sheetTitle}>{t('recordPaymentTitle')}</Text>
              <Pressable accessibilityRole="button" onPress={() => setPayModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={OBSIDIAN} />
              </Pressable>
            </View>

            {sortedCustomers.length === 0 ? (
              <View style={own.emptyPay}>
                <Muted>{t('noCustomersForPayment')}</Muted>
                <Button
                  label={t('addCustomer')}
                  onPress={() => {
                    setPayModalOpen(false);
                    router.push('/customer-form');
                  }}
                />
              </View>
            ) : (
              <ScrollView style={own.sheetBody} contentContainerStyle={own.sheetContent} keyboardShouldPersistTaps="handled">
                <Text style={own.fieldLabel}>{t('selectCustomerLabel')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.customerChips}>
                  {sortedCustomers.map(({ customer, due }) => {
                    const active = selectedCustomerId === customer.id;
                    return (
                      <Pressable
                        key={customer.id}
                        accessibilityRole="button"
                        onPress={() => {
                          setSelectedCustomerId(customer.id);
                          setPayAmount(due > 0 ? String(due) : '');
                          setPayError('');
                        }}
                        style={[own.custChip, active && own.custChipOn]}
                      >
                        <Text style={[own.custChipName, active && own.custChipNameOn]} numberOfLines={1}>
                          {customer.name}
                        </Text>
                        {due > 0 && (
                          <Text style={[own.custChipDue, active && own.custChipDueOn]}>
                            {`${t('pendingLabel')} ${money(due)}`}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Text style={own.fieldLabel}>{t('moneyReceivedToday')}</Text>
                <TextInput
                  accessibilityLabel={t('moneyReceivedToday')}
                  placeholder={t('amount')}
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                  value={payAmount}
                  onChangeText={(v) => {
                    setPayAmount(v);
                    setPayError('');
                  }}
                  style={own.modalInput}
                />

                <Chips
                  options={[
                    { value: 'cash', label: t('cash') },
                    { value: 'upi', label: t('upiPay') },
                  ]}
                  value={payMethod}
                  onChange={setPayMethod}
                />

                <TextInput
                  accessibilityLabel={t('noteOptional')}
                  placeholder={t('noteOptional')}
                  placeholderTextColor="#9ca3af"
                  value={payNote}
                  onChangeText={setPayNote}
                  style={own.modalInput}
                />

                {activeCustomer && activeCustomer.due > 0 && !Number.isNaN(typedPay) && typedPay > 0 && (
                  <View style={own.previewStrip}>
                    <Ionicons name="arrow-forward-circle-outline" size={14} color={DARK_GREEN} />
                    <Text style={own.previewText}>
                      {t('receivedPreview', {
                        paid: money(typedPay),
                        from: money(activeCustomer.due),
                        to: money(Math.max(0, round(activeCustomer.due - typedPay))),
                      })}
                    </Text>
                  </View>
                )}

                <Failure>{payError}</Failure>
                <Button label={t('savePayment')} onPress={savePayment} />
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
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
  addRow: { flexDirection: 'row', gap: 8 },
  addBillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: DARK_GREEN,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  addBillText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  addPayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  addPayText: { color: DARK_GREEN, fontSize: 15, fontWeight: '800' },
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
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '84%',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 12,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: OBSIDIAN },
  sheetBody: { flexGrow: 0, maxHeight: 460 },
  sheetContent: { gap: 10, paddingBottom: 12 },
  emptyPay: { gap: 12, paddingVertical: 16 },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  customerChips: { gap: 8, paddingVertical: 2 },
  custChip: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 96,
    maxWidth: 180,
    gap: 2,
  },
  custChipOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  custChipName: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  custChipNameOn: { color: '#fff' },
  custChipDue: { fontSize: 11, fontWeight: '700', color: colors.danger },
  custChipDueOn: { color: '#fca5a5' },
  modalInput: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: colors.text,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  previewText: { fontSize: 13, fontWeight: '800', color: DARK_GREEN },
});
