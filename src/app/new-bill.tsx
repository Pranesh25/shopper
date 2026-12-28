import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { addBill, money, newId, round, toNumber } from '../logic';
import { PayMethod, useShop } from '../store';
import { templates } from '../templates';
import { Button, Card, Chips, Failure, Field, Heading, Row, Screen, styles } from '../ui';

export default function NewBill() {
  const params = useLocalSearchParams<{ customerId?: string }>();
  const { t, data, hasShop, update } = useShop();
  const [customerId, setCustomerId] = useState(params.customerId ?? '');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [extra, setExtra] = useState('');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [error, setError] = useState('');
  if (!hasShop) return null;
  const hasStock = templates[data.shop.type].hasStock;

  const extraValue = extra.trim() === '' ? 0 : toNumber(extra);
  const lines = data.items
    .filter((item) => quantities[item.id] > 0)
    .map((item) => ({ itemId: item.id, name: item.name, price: item.price, qty: quantities[item.id] }));
  const total = round(lines.reduce((sum, l) => sum + l.price * l.qty, 0) + (extraValue || 0));

  const change = (id: string, by: number) =>
    setQuantities((old) => ({ ...old, [id]: Math.max(0, (old[id] ?? 0) + by) }));

  const save = () => {
    if (Number.isNaN(extraValue)) return setError(t('errAmount'));
    if (total <= 0) return setError(t('errBill'));
    if (method === 'udhaar' && !customerId) return setError(t('errUdhaar'));
    const all = extraValue > 0 ? [...lines, { name: t('other'), price: extraValue, qty: 1 }] : lines;
    update((d) =>
      addBill(d, { id: newId(), customerId: customerId || undefined, lines: all, total, method, at: Date.now() }),
    );
    if (router.canGoBack()) router.back();
    else router.replace('/records');
  };

  return (
    <Screen>
      <Heading>{t('customer')}</Heading>
      <Chips
        options={[{ value: '', label: t('walkIn') }, ...data.customers.map((c) => ({ value: c.id, label: c.name }))]}
        value={customerId}
        onChange={setCustomerId}
      />
      <Button small kind="soft" label={t('addCustomer')} onPress={() => router.push('/customer-form')} />

      {data.items.map((item) => (
        <Card key={item.id}>
          <Row
            title={item.name}
            subtitle={
              hasStock && item.stock !== undefined
                ? `${money(item.price)}${(quantities[item.id] ?? 0) > item.stock ? ` · ${t('stockWarning', { n: item.stock })}` : ''}`
                : money(item.price)
            }
            right={
              <View style={styles.row}>
                {quantities[item.id] > 0 && (
                  <>
                    <Button small kind="soft" label="−" onPress={() => change(item.id, -1)} />
                    <Text style={styles.title}>{quantities[item.id]}</Text>
                  </>
                )}
                <Button small label="+" onPress={() => change(item.id, 1)} />
              </View>
            }
          />
        </Card>
      ))}

      <Field label={t('quickAmount')} value={extra} onChangeText={setExtra} keyboardType="decimal-pad" />

      <Heading>{t('paidBy')}</Heading>
      <Chips
        options={[
          { value: 'cash', label: t('cash') },
          { value: 'upi', label: t('upiPay') },
          { value: 'udhaar', label: t('udhaar') },
        ]}
        value={method}
        onChange={setMethod}
      />
      <Text style={styles.big}>{`${t('total')}: ${money(total)}`}</Text>
      <Failure>{error}</Failure>
      <Button label={t('saveBill')} onPress={save} />
    </Screen>
  );
}
