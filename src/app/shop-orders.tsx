import { useState } from 'react';
import { View } from 'react-native';

import { OrderStatus, setOrderStatus, ShopOrder } from '../backend';
import { useIncoming } from '../incoming';
import { addOrderBill, callShop, money, openWhatsApp, orderBillId } from '../logic';
import { OrderLines, statusText } from '../orders';
import { PayMethod, useShop } from '../store';
import { Button, Card, Failure, Heading, Muted, Screen, styles } from '../ui';
import { useNow } from '../use-now';

/** Orders buyers have sent to this shop. */
export default function ShopOrders() {
  const { t, hasShop, data, update } = useShop();
  const { orders, reload } = useIncoming();
  const now = useNow();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  // The order whose payment is being asked about.
  const [paying, setPaying] = useState('');
  if (!hasShop) return null;

  const move = async (order: ShopOrder, status: OrderStatus) => {
    setError('');
    setBusy(order.id);
    let moved = true;
    try {
      await setOrderStatus(order.id, status);
    } catch (problem) {
      console.warn('Could not update the order', problem);
      setError(t('errOrderChange'));
      moved = false;
    }
    await reload();
    setBusy('');
    return moved;
  };

  // Completes the order if it is still open, then writes it into the shop's records.
  const complete = async (order: ShopOrder, method: PayMethod) => {
    if (order.status !== 'done' && !(await move(order, 'done'))) return;
    update((d) => addOrderBill(d, order, method));
    setPaying('');
  };

  const methodName = (method: PayMethod) => t(method === 'upi' ? 'upiPay' : method);

  // Written to the buyer about where the order stands.
  const message = (order: ShopOrder) =>
    [`${data.shop.name}: ${money(order.total)}`, order.status === 'new' ? '' : t(statusText[order.status])].filter(Boolean).join(' · ');

  return (
    <Screen>
      <Failure>{error}</Failure>
      {orders.length === 0 && <Muted>{t('noOrders')}</Muted>}
      {orders.map((order) => {
        const step = (status: OrderStatus, label: Parameters<typeof t>[0], kind: 'primary' | 'soft' | 'danger' = 'primary') => (
          <Button kind={kind} label={t(label)} onPress={() => move(order, status)} disabled={!!busy} />
        );
        const bill = data.bills.find((b) => b.id === orderBillId(order.id));
        const finishing = paying === order.id && !bill;
        return (
          <Card key={order.id}>
            <Heading>{t(order.status === 'new' ? 'statusNewShop' : statusText[order.status])}</Heading>
            <Muted>
              {[
                t(order.fulfillment === 'delivery' ? 'delivery' : 'pickup'),
                order.phone ? t('orderFrom', { phone: order.phone }) : order.email || '',
                t('minutesAgo', { n: Math.max(0, Math.round((now - order.at) / 60000)) }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Muted>
            {order.fulfillment === 'delivery' && !!order.deliveryAddress && (
              <Muted>{`${t('deliveryAddress')}: ${order.deliveryAddress}`}</Muted>
            )}
            {!!order.note && <Muted>{order.note}</Muted>}
            <OrderLines lines={order.lines} total={order.total} deliveryFee={order.deliveryFee} />
            {order.status === 'new' && (
              <>
                {step('accepted', 'accept')}
                {step('declined', 'decline', 'danger')}
              </>
            )}
            {order.status === 'accepted' && !finishing && step('ready', 'markReady')}
            {order.fulfillment === 'delivery' && (order.status === 'accepted' || order.status === 'ready') && !finishing && (
              step('out_for_delivery', 'markOutForDelivery', order.status === 'ready' ? 'primary' : 'soft')
            )}
            {(order.status === 'accepted' || order.status === 'ready' || order.status === 'out_for_delivery') && !finishing && (
              <Button
                kind={order.status === 'out_for_delivery' || (order.fulfillment === 'pickup' && order.status === 'ready') ? 'primary' : 'soft'}
                label={t('markDone')}
                onPress={() => setPaying(order.id)}
                disabled={!!busy}
              />
            )}
            {/* For an order completed without a bill, such as when the connection dropped. */}
            {order.status === 'done' && !bill && !finishing && (
              <Button kind="soft" label={t('saveBill')} onPress={() => setPaying(order.id)} />
            )}
            {finishing && (
              <>
                <Heading>{t('howPaid')}</Heading>
                <View style={styles.row}>
                  {(['cash', 'upi', 'udhaar'] as const).map((method) => (
                    <View key={method} style={styles.flex}>
                      <Button label={methodName(method)} onPress={() => complete(order, method)} disabled={!!busy} />
                    </View>
                  ))}
                </View>
                <Button small kind="soft" label={t('back')} onPress={() => setPaying('')} />
              </>
            )}
            {bill && <Muted>{t('billSaved', { method: methodName(bill.method) })}</Muted>}
            {!!order.phone && (
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button small kind="soft" label={t('call')} onPress={() => callShop(order.phone)} />
                </View>
                <View style={styles.flex}>
                  <Button small kind="soft" label={t('remind')} onPress={() => openWhatsApp(order.phone, message(order))} />
                </View>
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
