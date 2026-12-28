// What the buyer's and the seller's order screens share.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Vibration } from 'react-native';

import { MyOrder, myOrders, online, OrderLine, OrderStatus } from './backend';
import type { TKey } from './i18n';
import { money } from './logic';
import { useStore } from './store';
import { Heading, Row } from './ui';

/** How each status reads to the buyer. */
export const statusText: Record<OrderStatus, TKey> = {
  new: 'statusNew',
  accepted: 'statusAccepted',
  ready: 'statusReady',
  out_for_delivery: 'statusOutForDelivery',
  done: 'statusDone',
  declined: 'statusDeclined',
  cancelled: 'statusCancelled',
};

export function OrderLines({ lines, total, deliveryFee = 0 }: { lines: OrderLine[]; total: number; deliveryFee?: number }) {
  const { t } = useStore();
  return (
    <>
      {lines.map((line) => (
        <Row key={line.name} title={`${line.name} × ${line.qty}`} subtitle={money(line.price * line.qty)} />
      ))}
      {deliveryFee > 0 && <Row title={t('deliveryFee')} subtitle={money(deliveryFee)} />}
      <Row title={t('total')} right={<Heading>{money(total)}</Heading>} />
    </>
  );
}

// The last status seen for each order, to buzz the phone when a shop changes one.
const lastSeen = new Map<string, OrderStatus>();

/** The buyer's orders, checked every few seconds while the screen is open. */
export function useMyOrders() {
  const { isViewer } = useStore();
  const [orders, setOrders] = useState<MyOrder[]>();
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!online || !isViewer) {
      setOrders([]);
      setError('');
      return;
    }
    try {
      const list = await myOrders();
      const answered = list.some((o) => lastSeen.has(o.id) && lastSeen.get(o.id) !== o.status && o.status !== 'cancelled');
      if (answered) Vibration.vibrate();
      list.forEach((o) => lastSeen.set(o.id, o.status));
      setOrders(list);
      setError('');
    } catch (problem) {
      console.warn('Could not load orders', problem);
      setError(String((problem as { message?: string })?.message ?? problem));
    }
  }, [isViewer]);

  useFocusEffect(
    useCallback(() => {
      const first = setTimeout(reload, 0);
      const timer = setInterval(reload, 6000);
      return () => {
        clearTimeout(first);
        clearInterval(timer);
      };
    }, [reload]),
  );

  return { orders: orders ?? [], loaded: orders !== undefined, error, reload };
}
