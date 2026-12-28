import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { cancelOrder, OrderStatus } from '../backend';
import { callShop, openDirections } from '../logic';
import { OrderLines, statusText, useMyOrders } from '../orders';
import { useStore } from '../store';
import { Button, Card, colors, Failure, Heading, Muted, Screen, styles } from '../ui';
import { ViewerNav } from '../viewer-nav';

const OBSIDIAN = '#111827';
const GREEN = '#22c55e';

const activeStep = (status: OrderStatus) => {
  if (status === 'new') return 0;
  if (status === 'accepted') return 1;
  if (status === 'ready' || status === 'out_for_delivery') return 2;
  if (status === 'done') return 3;
  return -1;
};

/** The orders this buyer has sent, with an Ola/Uber-style live step tracker. */
export default function MyOrders() {
  const { t } = useStore();
  const { orders, loaded, error, reload } = useMyOrders();
  const [armed, setArmed] = useState('');
  const [failed, setFailed] = useState('');

  const cancel = async (id: string) => {
    if (armed !== id) return setArmed(id);
    setArmed('');
    setFailed('');
    try {
      await cancelOrder(id);
    } catch (problem) {
      console.warn('Could not cancel', problem);
      setFailed(t('errOrderChange'));
    }
    await reload();
  };

  const activeOrders = orders.filter((order) => ['new', 'accepted', 'ready', 'out_for_delivery'].includes(order.status));
  const pastOrders = orders.filter((order) => ['done', 'declined', 'cancelled'].includes(order.status));

  return (
    <View style={styles.flex}>
      <Screen>
      {!loaded && !error && <ActivityIndicator color={colors.primary} />}
      {!!error && <Failure>{`${t('errLoad')} (${error})`}</Failure>}
      <Failure>{failed}</Failure>
      {loaded && orders.length === 0 && (
        <Card>
          <Heading>{t('noOrders')}</Heading>
          <Muted>{t('ordersEmptyLine')}</Muted>
          <Button label={t('browseNearby')} onPress={() => router.replace('/browse')} />
        </Card>
      )}
      {activeOrders.length > 0 && <Heading>{t('activeOrders')}</Heading>}
      {activeOrders.map((order) => {
        const step = activeStep(order.status);
        const steps = [
          t('stepPlaced'),
          t('stepAccepted'),
          order.fulfillment === 'delivery' ? t('stepDelivering') : t('stepOnWay'),
          t('stepDone'),
        ];
        return (
          <View key={order.id} style={own.liveCard}>
            <View style={own.liveHead}>
              <View style={own.liveLeft}>
                <View style={own.liveBadge}>
                  <View style={own.liveDot} />
                  <Text style={own.liveBadgeText}>{t('trackOrder')}</Text>
                </View>
                <Text style={own.liveShop}>{order.shopName}</Text>
                <Text style={own.liveStatus}>{t(statusText[order.status])}</Text>
              </View>
              <View style={own.modePill}>
                <Ionicons
                  name={order.fulfillment === 'delivery' ? 'bicycle' : 'bag-handle'}
                  size={14}
                  color="#fff"
                />
                <Text style={own.modeText}>
                  {t(order.fulfillment === 'delivery' ? 'delivery' : 'pickup')}
                </Text>
              </View>
            </View>

            {/* Uber/Ola-style step tracker */}
            <View style={own.stepsWrap}>
              {steps.map((label, idx) => {
                const done = idx <= step;
                return (
                  <View key={label} style={own.stepCol}>
                    <View style={[own.stepBar, { backgroundColor: done ? GREEN : 'rgba(255,255,255,0.2)' }]} />
                    <Text style={[own.stepText, done && own.stepTextOn]} numberOfLines={1}>
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={own.whiteInner}>
              {order.fulfillment === 'delivery' && !!order.deliveryAddress && (
                <Muted>{`${t('deliveryAddress')}: ${order.deliveryAddress}`}</Muted>
              )}
              <OrderLines lines={order.lines} total={order.total} deliveryFee={order.deliveryFee} />
              <View style={styles.row}>
                {!!order.phone && (
                  <View style={styles.flex}>
                    <Button small kind="soft" label={t('call')} onPress={() => callShop(order.phone)} />
                  </View>
                )}
                {order.lat !== null && order.lng !== null && (
                  <View style={styles.flex}>
                    <Button small kind="soft" label={t('directions')} onPress={() => openDirections(order.lat!, order.lng!)} />
                  </View>
                )}
              </View>
              <Button
                small
                kind="soft"
                label={t('view')}
                onPress={() => router.push(order.shopSlug ? `/s/${order.shopSlug}` : `/view-shop/${order.shopId}`)}
              />
              {order.status === 'new' && (
                <Button
                  small
                  kind="danger"
                  label={t(armed === order.id ? 'confirmCancel' : 'cancelOrder')}
                  onPress={() => cancel(order.id)}
                />
              )}
            </View>
          </View>
        );
      })}
      {pastOrders.length > 0 && <Heading>{t('pastOrders')}</Heading>}
      {pastOrders.map((order) => (
        <Card
          key={order.id}
          onPress={() => router.push(order.shopSlug ? `/s/${order.shopSlug}` : `/view-shop/${order.shopId}`)}
        >
          <Heading>{order.shopName}</Heading>
          <Muted>{`${t(order.fulfillment === 'delivery' ? 'delivery' : 'pickup')} · ${t(statusText[order.status])}`}</Muted>
          <OrderLines lines={order.lines} total={order.total} deliveryFee={order.deliveryFee} />
        </Card>
      ))}
      <View style={{ height: 78 }} />
      </Screen>
      <ViewerNav />
    </View>
  );
}

const own = StyleSheet.create({
  liveCard: {
    backgroundColor: OBSIDIAN,
    borderRadius: 20,
    padding: 14,
    gap: 12,
  },
  liveHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  liveLeft: { flex: 1, gap: 3 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: GREEN },
  liveBadgeText: { color: GREEN, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  liveShop: { color: '#fff', fontSize: 20, fontWeight: '800' },
  liveStatus: { color: '#9ca3af', fontSize: 13, fontWeight: '600' },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  stepsWrap: { flexDirection: 'row', gap: 6 },
  stepCol: { flex: 1, gap: 5 },
  stepBar: { height: 4, borderRadius: 2 },
  stepText: { color: '#6b7280', fontSize: 10, fontWeight: '700' },
  stepTextOn: { color: '#fff' },
  whiteInner: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
});
