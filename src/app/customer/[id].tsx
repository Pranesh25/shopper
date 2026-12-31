import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { History } from '../../history';
import { applyCustomerPayment, balance, callShop, money, openSms, openWhatsApp, shortDateTime, toNumber } from '../../logic';
import { useShop } from '../../store';
import { Button, Card, Chips, colors, Failure, Field, Heading, Muted, Screen, styles } from '../../ui';

const GREEN = '#0c831f';

export default function CustomerPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, data, hasShop, update } = useShop();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi'>('cash');
  const [error, setError] = useState('');
  if (!hasShop) return null;

  const customer = data.customers.find((c) => c.id === id);
  if (!customer) return null;
  const due = balance(data, customer.id);
  const bills = data.bills.filter((b) => b.customerId === customer.id);
  const payments = data.payments.filter((p) => p.customerId === customer.id);

  const logDial = (channel: 'call' | 'whatsapp' | 'sms') => {
    update((d) => {
      const now = Date.now();
      return {
        ...d,
        customers: d.customers.map((c) =>
          c.id === customer.id ? { ...c, lastDialedAt: now, lastChannel: channel } : c,
        ),
      };
    });
  };

  const receive = () => {
    const value = toNumber(amount);
    if (!(value > 0)) return setError(t('errAmount'));
    // Apply payment cleanly to the oldest open udhaar bill so both customer balance
    // and bill timeline stay 100% in sync (e.g. ₹60 pending - ₹10 received = ₹50 pending).
    update((d) => applyCustomerPayment(d, customer.id, value, method));
    setAmount('');
    setError('');
  };

  return (
    <Screen>
      <Card>
        <Text style={styles.big}>{customer.name}</Text>
        {!!customer.phone && <Muted>{customer.phone}</Muted>}
        {!!customer.email && <Muted>{customer.email}</Muted>}
        {!!customer.note && <Muted>{customer.note}</Muted>}
        {!!customer.lastDialedAt && (
          <Text style={own.lastMeta}>
            {`${t('lastContactedPrefix')}: ${customer.lastChannel === 'whatsapp' ? 'WhatsApp' : customer.lastChannel === 'sms' ? 'SMS' : t('calledLabel')} · ${shortDateTime(customer.lastDialedAt, lang)}`}
          </Text>
        )}
        {!!customer.phone && (
          <View style={own.contactRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                logDial('call');
                callShop(customer.phone);
              }}
              style={({ pressed }) => [own.contactBtn, pressed && styles.pressed]}
            >
              <Ionicons name="call-outline" size={16} color={GREEN} />
              <Text style={own.contactBtnText}>{t('call')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                logDial('whatsapp');
                openWhatsApp(customer.phone, '');
              }}
              style={({ pressed }) => [own.contactBtn, pressed && styles.pressed]}
            >
              <Ionicons name="logo-whatsapp" size={16} color={GREEN} />
              <Text style={own.contactBtnText}>{t('whatsappShort')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                logDial('sms');
                openSms(customer.phone, '');
              }}
              style={({ pressed }) => [own.contactBtn, pressed && styles.pressed]}
            >
              <Ionicons name="chatbubble-outline" size={15} color={colors.text} />
              <Text style={[own.contactBtnText, { color: colors.text }]}>{t('sms')}</Text>
            </Pressable>
          </View>
        )}
        <Button small kind="soft" label={t('editCustomer')} onPress={() => router.push(`/customer-form?id=${customer.id}`)} />
        <Text style={[styles.title, { color: due > 0 ? colors.danger : colors.good }]}>
          {due > 0 ? `${t('owes')} ${money(due)}` : t('settled')}
        </Text>
        {due > 0 && (
          <Button
            kind="soft"
            label={t('remind')}
            onPress={() => {
              logDial('whatsapp');
              openWhatsApp(customer.phone, t('msgUdhaar', { name: customer.name, amount: money(due), shop: data.shop.name }));
            }}
          />
        )}
      </Card>
      <Button label={t('newBill')} onPress={() => router.push(`/new-bill?customerId=${customer.id}`)} />

      {due > 0 && (
        <Card>
          <Field label={t('moneyReceivedToday')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Chips
            options={[
              { value: 'cash', label: t('cash') },
              { value: 'upi', label: t('upiPay') },
            ]}
            value={method}
            onChange={setMethod}
          />
          <Failure>{error}</Failure>
          <Button label={t('receive')} onPress={receive} />
        </Card>
      )}

      <Heading>{t('history')}</Heading>
      {bills.length + payments.length === 0 && <Muted>{t('noHistory')}</Muted>}
      <History bills={bills} payments={payments} hideLinkedPayments />
    </Screen>
  );
}

const own = StyleSheet.create({
  lastMeta: { fontSize: 12, fontWeight: '700', color: GREEN },
  contactRow: { flexDirection: 'row', gap: 8 },
  contactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    paddingVertical: 9,
  },
  contactBtnText: { fontSize: 13, fontWeight: '700', color: GREEN },
});
