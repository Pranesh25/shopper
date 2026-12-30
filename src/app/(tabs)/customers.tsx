import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ContactsModal } from '../../contacts-modal';
import { balance, callShop, money, newId, openWhatsApp, shortDateTime } from '../../logic';
import { prefixScore, rankSuggestions, SearchSuggestions } from '../../search';
import { Customer, useShop } from '../../store';
import { Button, colors, Muted, Screen, styles } from '../../ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

type Filter = 'all' | 'due' | 'recent';

export default function Customers() {
  const { t, lang, data, hasShop, update } = useShop();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [contactsModal, setContactsModal] = useState<'contacts' | 'recent' | null>(null);
  if (!hasShop) return null;

  const logDial = (customerId: string, channel: 'call' | 'whatsapp' | 'sms') => {
    update((d) => {
      const now = Date.now();
      return {
        ...d,
        customers: d.customers.map((c) =>
          c.id === customerId ? { ...c, lastDialedAt: now, lastChannel: channel } : c,
        ),
      };
    });
  };

  const importContact = (picked: { name: string; phone: string; email?: string; source: 'contacts' | 'manual' }) => {
    update((d) => {
      const existing = d.customers.find((c) => picked.phone && c.phone === picked.phone);
      if (existing) {
        return {
          ...d,
          customers: d.customers.map((c) =>
            c.id === existing.id
              ? { ...c, email: c.email || picked.email }
              : c,
          ),
        };
      }
      const next: Customer = {
        id: newId(),
        name: picked.name.trim() || picked.phone,
        phone: picked.phone,
        email: picked.email,
        source: picked.source,
        createdAt: Date.now(),
      };
      return { ...d, customers: [next, ...d.customers] };
    });
  };

  const query = search.trim().toLowerCase();
  const found = data.customers
    .filter((c) => {
      if (filter === 'due') return balance(data, c.id) > 0;
      if (filter === 'recent') return !!c.lastDialedAt;
      return true;
    })
    .map((c) => {
      const nameScore = prefixScore(c.name, query);
      const phoneMatch = !!query && c.phone.includes(query);
      return { customer: c, score: !query ? 0 : nameScore >= 0 ? nameScore : phoneMatch ? 2 : -1 };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => {
      if (filter === 'recent') {
        return (b.customer.lastDialedAt ?? 0) - (a.customer.lastDialedAt ?? 0);
      }
      return a.score - b.score || a.customer.name.localeCompare(b.customer.name);
    })
    .map((entry) => entry.customer);

  const suggestions = rankSuggestions(
    data.customers.map((c) => {
      const due = balance(data, c.id);
      return {
        id: c.id,
        label: c.name,
        subtitle: due > 0 ? `${t('owes')} ${money(due)}` : c.phone || undefined,
        icon: 'person-outline' as const,
        onSelect: () => router.push(`/customer/${c.id}`),
      };
    }),
    search,
  );

  return (
    <View style={styles.flex}>
      <Screen>
        <View style={own.topActions}>
          <View style={styles.flex}>
            <Button label={t('addCustomer')} onPress={() => router.push('/customer-form')} />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setContactsModal('contacts')}
            style={({ pressed }) => [own.iconBtn, pressed && styles.pressed]}
          >
            <Ionicons name="people-outline" size={18} color={colors.primary} />
            <Text style={own.iconBtnText}>{t('fromContacts')}</Text>
          </Pressable>
        </View>

        <View style={own.searchBox}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            accessibilityLabel={t('search')}
            placeholder={t('search')}
            placeholderTextColor="#9aa19e"
            value={search}
            onChangeText={setSearch}
            style={own.searchInput}
          />
          {!!search && (
            <Pressable accessibilityRole="button" onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>
        <SearchSuggestions items={suggestions} query={search} />

        <View style={own.filterRow}>
          {(['all', 'due', 'recent'] as Filter[]).map((key) => {
            const active = filter === key;
            const label =
              key === 'all' ? t('filterAll') : key === 'due' ? t('filterDue') : t('lastDialedTab');
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                onPress={() => setFilter(key)}
                style={[own.filterChip, active && own.filterChipOn]}
              >
                {key === 'recent' && (
                  <Ionicons name="time-outline" size={13} color={active ? '#fff' : OBSIDIAN} />
                )}
                <Text style={[own.filterText, active && own.filterTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() => setContactsModal('recent')}
            style={own.lastDialedBtn}
          >
            <Ionicons name="call-outline" size={13} color={GREEN} />
            <Text style={own.lastDialedText}>{t('lastDialedTab')}</Text>
          </Pressable>
        </View>

        {data.customers.length === 0 && <Muted>{t('noCustomers')}</Muted>}
        {data.customers.length > 0 && found.length === 0 && (
          <Muted>{filter === 'recent' ? t('noRecentDialed') : t('noContactsFound')}</Muted>
        )}
        {found.map((customer) => {
          const due = balance(data, customer.id);
          return (
            <View key={customer.id} style={own.customerCard}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/customer/${customer.id}`)}
                style={({ pressed }) => [styles.flex, pressed && styles.pressed]}
              >
                <Text style={styles.title}>{customer.name}</Text>
                {!!customer.phone && <Text style={styles.muted}>{customer.phone}</Text>}
                {!!customer.lastDialedAt && (
                  <Text style={own.lastMeta}>
                    {`${customer.lastChannel === 'whatsapp' ? 'WhatsApp' : customer.lastChannel === 'sms' ? 'SMS' : t('calledLabel')} · ${shortDateTime(customer.lastDialedAt, lang)}`}
                  </Text>
                )}
              </Pressable>
              <View style={own.cardRight}>
                {due > 0 && <Text style={[styles.title, { color: colors.danger }]}>{money(due)}</Text>}
                {!!customer.phone && (
                  <View style={own.quickIcons}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('call')}
                      hitSlop={6}
                      onPress={() => {
                        logDial(customer.id, 'call');
                        callShop(customer.phone);
                      }}
                      style={({ pressed }) => [own.actionCircle, pressed && styles.pressed]}
                    >
                      <Ionicons name="call-outline" size={16} color={GREEN} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('whatsappShort')}
                      hitSlop={6}
                      onPress={() => {
                        logDial(customer.id, 'whatsapp');
                        openWhatsApp(customer.phone, '');
                      }}
                      style={({ pressed }) => [own.actionCircle, pressed && styles.pressed]}
                    >
                      <Ionicons name="logo-whatsapp" size={16} color={GREEN} />
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </Screen>

      <ContactsModal
        visible={!!contactsModal}
        initialTab={contactsModal ?? 'contacts'}
        mode="import"
        existingPhones={data.customers.map((c) => c.phone)}
        recentCustomers={data.customers}
        onClose={() => setContactsModal(null)}
        onPick={importContact}
        onDialCustomer={logDial}
      />
    </View>
  );
}

const own = StyleSheet.create({
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.soft,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  iconBtnText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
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
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  filterText: { fontSize: 12, fontWeight: '700', color: OBSIDIAN },
  filterTextOn: { color: '#fff' },
  lastDialedBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  lastDialedText: { fontSize: 12, fontWeight: '700', color: GREEN },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
  },
  cardRight: { alignItems: 'flex-end', gap: 6 },
  quickIcons: { flexDirection: 'row', gap: 6 },
  actionCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lastMeta: { fontSize: 11, fontWeight: '600', color: GREEN, marginTop: 2 },
});
