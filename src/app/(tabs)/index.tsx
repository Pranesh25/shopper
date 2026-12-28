import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isOpen as isOrderOpen, online } from '../../backend';
import { safeColor, shareStorefront, slugify } from '../../brand';
import { useIncoming } from '../../incoming';
import { balance, dayKey, money, notSeenLately, openWhatsApp, round, toNumber, withSampleCustomers } from '../../logic';
import { Shop, useShop } from '../../store';
import { templates } from '../../templates';
import { Button, Card, colors, Failure, Field, Heading, Muted, Row, Screen, styles } from '../../ui';
import { useNow } from '../../use-now';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';
const ETA_PRESETS = ['15 min', '25 min', '40 min'];

export default function Home() {
  const { t, lang, data, hasShop, update } = useShop();
  const now = useNow();
  const { requests, orders } = useIncoming();
  const [toast, setToast] = useState('');
  const [customFeeOpen, setCustomFeeOpen] = useState(false);
  const [feeText, setFeeText] = useState('');
  const [customEtaOpen, setCustomEtaOpen] = useState(false);
  const [etaText, setEtaText] = useState('');
  if (!hasShop) return null;

  const shop = data.shop;
  const accent = safeColor(shop.brandColor);
  const slug = shop.slug || slugify(shop.name);
  const isShopOpen = shop.isOpen !== false;
  const currentFee = shop.deliveryFee ?? 0;
  const showCustomFee = customFeeOpen || currentFee > 0;
  const feeValue = customFeeOpen ? feeText : currentFee > 0 ? String(currentFee) : '';
  const feeInvalid = showCustomFee && feeValue.trim() !== '' && Number.isNaN(toNumber(feeValue));

  const currentEta = shop.deliveryEta ?? '';
  const isPresetEta = !!currentEta && ETA_PRESETS.includes(currentEta);
  const showCustomEta = customEtaOpen || (!!currentEta && !isPresetEta);
  const etaValue = customEtaOpen ? etaText : showCustomEta ? currentEta : '';
  const template = templates[shop.type];
  const today = dayKey(now);
  const todayBills = data.bills.filter((bill) => dayKey(bill.at) === today);
  const sales = round(todayBills.reduce((sum, bill) => sum + bill.total, 0));
  const received = round(
    todayBills.filter((bill) => bill.method !== 'udhaar').reduce((sum, bill) => sum + bill.total, 0) +
      data.payments.filter((p) => dayKey(p.at) === today).reduce((sum, p) => sum + p.amount, 0),
  );
  const debtors = data.customers
    .map((customer) => ({ customer, due: balance(data, customer.id) }))
    .filter((entry) => entry.due > 0)
    .sort((a, b) => b.due - a.due);
  const udhaar = round(debtors.reduce((sum, entry) => sum + entry.due, 0));
  const away = notSeenLately(data);
  const low = template.hasStock ? data.items.filter((item) => item.stock !== undefined && item.stock <= 5) : [];
  const waiting = data.appointments.filter((a) => a.day === today && !a.done).length;
  const newOrders = orders.filter((order) => order.status === 'new').length;
  const openOrdersCount = orders.filter((order) => isOrderOpen(order.status)).length;

  const patchShop = (changed: Partial<Shop>) =>
    update((d) => ({ ...d, shop: { ...d.shop!, ...changed } }));

  const onShare = async () => {
    const res = await shareStorefront(shop.name, slug);
    if (res === 'copied') {
      setToast(t('linkCopied'));
      setTimeout(() => setToast(''), 2000);
    }
  };

  // Storefront discovery readiness checklist (directly tied to what buyers see on /browse).
  const checks = [
    { label: t('addLogoTip'), done: !!shop.logoUrl, onPress: () => router.push('/shop') },
    { label: t('addBannerTip'), done: !!shop.bannerUrl, onPress: () => router.push('/shop') },
    { label: t('addItemsTip'), done: data.items.length >= 3, onPress: () => router.push('/items') },
    { label: t('addPinTip'), done: shop.lat !== undefined, onPress: () => router.push('/shop') },
    { label: t('addGoLiveTip'), done: !online || !!shop.visible, onPress: () => router.push('/shop') },
  ];
  const doneCount = checks.filter((c) => c.done).length;
  const pct = Math.round((doneCount / checks.length) * 100);

  return (
    <Screen>
      {/* DARK OBSIDIAN COMMAND HEADER (matches Ola/Uber + Blinkit aesthetic) */}
      <View style={own.hero}>
        <View style={own.heroTop}>
          <View style={styles.flex}>
            <Text style={own.heroHandle}>{`@${slug}`}</Text>
            <Text style={own.heroName} numberOfLines={1}>{shop.name}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => patchShop({ isOpen: !isShopOpen })}
            style={({ pressed }) => [
              own.statusToggle,
              { backgroundColor: isShopOpen ? GREEN : '#991b1b' },
              pressed && styles.pressed,
            ]}
          >
            <View style={[own.statusDot, { backgroundColor: isShopOpen ? '#86efac' : '#fca5a5' }]} />
            <Text style={own.statusToggleText}>{t(isShopOpen ? 'openNow' : 'closedNow')}</Text>
          </Pressable>
        </View>
        <Text style={own.heroSub}>
          {t(isShopOpen ? 'onlineTakingOrders' : 'offlinePaused')}
        </Text>

        {/* Storefront Readiness Progress Bar */}
        <View style={own.scoreBox}>
          <View style={own.scoreHead}>
            <Text style={own.scoreLabel}>{t('storefrontScore')}</Text>
            <Text style={own.scorePct}>{`${doneCount}/${checks.length} · ${pct}%`}</Text>
          </View>
          <View style={own.progressBg}>
            <View style={[own.progressFill, { width: `${pct}%`, backgroundColor: pct === 100 ? '#22c55e' : '#facc15' }]} />
          </View>
          {doneCount < checks.length && (
            <View style={own.checkPills}>
              {checks.map((c) => (
                <Pressable
                  key={c.label}
                  accessibilityRole="button"
                  onPress={c.onPress}
                  style={[own.checkPill, c.done && own.checkPillDone]}
                >
                  <Ionicons
                    name={c.done ? 'checkmark-circle' : 'add-circle-outline'}
                    size={13}
                    color={c.done ? '#86efac' : '#fde047'}
                  />
                  <Text style={[own.checkPillText, c.done && own.checkPillTextDone]}>{c.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>

      {/* LIVE ACTION ALERTS */}
      {orders.length > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/shop-orders')}
          style={({ pressed }) => [own.alertCard, newOrders > 0 && own.alertCardHot, pressed && styles.pressed]}
        >
          <View style={[own.alertIcon, { backgroundColor: newOrders > 0 ? '#dcfce7' : colors.soft }]}>
            <Ionicons name="bag-check" size={20} color={newOrders > 0 ? GREEN : colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.title}>{newOrders ? t('newOrders', { n: newOrders }) : t('orders')}</Text>
            <Muted>{t('openOrders', { n: openOrdersCount })}</Muted>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      )}
      {requests.length > 0 && (
        <Card onPress={() => router.push('/requests')}>
          <Row
            title={t('requestsCount', { n: requests.length })}
            subtitle={`${requests.map((r) => r.word).join(', ')} · ${t('answerNow')}`}
            right={<Muted>›</Muted>}
          />
        </Card>
      )}
      {online && !shop.visible && (
        <Card onPress={() => router.push('/shop')}>
          <Row title={t('notVisible')} subtitle={t('turnOn')} right={<Muted>›</Muted>} />
        </Card>
      )}

      {/* TODAY'S NUMBERS */}
      <View style={own.statsRow}>
        <View style={own.statCard}>
          <Text style={own.statLabel}>{t('todaySales')}</Text>
          <Text style={own.statVal}>{money(sales)}</Text>
        </View>
        <View style={own.statCard}>
          <Text style={own.statLabel}>{t('todayReceived')}</Text>
          <Text style={[own.statVal, { color: GREEN }]}>{money(received)}</Text>
        </View>
        <View style={own.statCard}>
          <Text style={own.statLabel}>{t('pendingUdhaar')}</Text>
          <Text style={[own.statVal, { color: udhaar > 0 ? colors.danger : colors.text }]}>{money(udhaar)}</Text>
        </View>
      </View>

      {/* QUICK ACTIONS 2x2 GRID */}
      <View style={own.actionsGrid}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/new-bill')}
          style={({ pressed }) => [own.actionTile, { backgroundColor: accent }, pressed && styles.pressed]}
        >
          <Ionicons name="receipt-outline" size={20} color="#fff" />
          <Text style={own.actionTileTextLight}>{t('newBill')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/item-form')}
          style={({ pressed }) => [own.actionTile, pressed && styles.pressed]}
        >
          <Ionicons name="add-circle-outline" size={20} color={OBSIDIAN} />
          <Text style={own.actionTileText}>{t('addItem')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onShare}
          style={({ pressed }) => [own.actionTile, pressed && styles.pressed]}
        >
          <Ionicons name="share-social-outline" size={20} color={OBSIDIAN} />
          <Text style={own.actionTileText}>{t('shareWhatsApp')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(shop.slug ? `/s/${shop.slug}` : `/view-shop/${shop.id}`)}
          style={({ pressed }) => [own.actionTile, pressed && styles.pressed]}
        >
          <Ionicons name="eye-outline" size={20} color={OBSIDIAN} />
          <Text style={own.actionTileText}>{t('storefrontPreview')}</Text>
        </Pressable>
      </View>
      {!!toast && <Text style={own.toast}>{`${toast} · @${slug}`}</Text>}

      {/* ONE-TAP DELIVERY FEE & FULFILLMENT CARD */}
      <Card>
        <View style={own.scoreHead}>
          <Heading>{t('quickDelivery')}</Heading>
          {shop.offersDelivery && (
            <Text style={own.savedDeliveryBadge}>
              {`${currentFee === 0 ? t('freeChip') : money(currentFee)}${currentEta ? ` · ${currentEta}` : ''}`}
            </Text>
          )}
        </View>
        <View style={own.chipRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => patchShop({ offersPickup: shop.offersPickup === false })}
            style={[own.pill, shop.offersPickup !== false && own.pillOn]}
          >
            <Ionicons name="bag-handle-outline" size={14} color={shop.offersPickup !== false ? '#fff' : OBSIDIAN} />
            <Text style={[own.pillText, shop.offersPickup !== false && own.pillTextOn]}>{t('pickup')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => patchShop({ offersDelivery: !shop.offersDelivery })}
            style={[own.pill, shop.offersDelivery && own.pillOnGreen]}
          >
            <Ionicons name="bicycle-outline" size={14} color={shop.offersDelivery ? '#fff' : OBSIDIAN} />
            <Text style={[own.pillText, shop.offersDelivery && own.pillTextOn]}>{t('delivery')}</Text>
          </Pressable>
        </View>
        {shop.offersDelivery && (
          <>
            <Muted>{t('deliveryFee')}</Muted>
            <View style={own.chipRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCustomFeeOpen(false);
                  setFeeText('');
                  patchShop({ deliveryFee: 0 });
                }}
                style={[own.preset, !showCustomFee && own.presetOn]}
              >
                <Text style={[own.presetText, !showCustomFee && own.presetTextOn]}>{t('freeChip')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCustomFeeOpen(true);
                  setFeeText(currentFee > 0 ? String(currentFee) : '');
                }}
                style={[own.preset, showCustomFee && own.presetOn]}
              >
                <Text style={[own.presetText, showCustomFee && own.presetTextOn]}>{t('customPriceChip')}</Text>
              </Pressable>
            </View>
            {showCustomFee && (
              <>
                <Field
                  label={t('customPriceInput')}
                  value={feeValue}
                  onChangeText={(value) => {
                    setCustomFeeOpen(true);
                    setFeeText(value);
                    if (value.trim() === '') return;
                    const parsed = toNumber(value);
                    if (!Number.isNaN(parsed)) patchShop({ deliveryFee: parsed });
                  }}
                  placeholder="e.g. 25"
                  keyboardType="decimal-pad"
                />
                {feeInvalid && <Failure>{t('errAmount')}</Failure>}
              </>
            )}
            <Muted>{t('deliveryEta')}</Muted>
            <View style={own.chipRow}>
              {ETA_PRESETS.map((eta) => {
                const active = !showCustomEta && currentEta === eta;
                return (
                  <Pressable
                    key={eta}
                    accessibilityRole="button"
                    onPress={() => {
                      setCustomEtaOpen(false);
                      setEtaText(eta);
                      patchShop({ deliveryEta: eta });
                    }}
                    style={[own.preset, active && own.presetOn]}
                  >
                    <Text style={[own.presetText, active && own.presetTextOn]}>{eta}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCustomEtaOpen(true);
                  setEtaText(isPresetEta ? '' : currentEta);
                }}
                style={[own.preset, showCustomEta && own.presetOn]}
              >
                <Text style={[own.presetText, showCustomEta && own.presetTextOn]}>{t('customTimeChip')}</Text>
              </Pressable>
            </View>
            {showCustomEta && (
              <Field
                label={t('customTimeInput')}
                value={etaValue}
                onChangeText={(value) => {
                  setCustomEtaOpen(true);
                  setEtaText(value);
                  patchShop({ deliveryEta: value.trim() || undefined });
                }}
                placeholder={t('customTimePlaceholder')}
              />
            )}
          </>
        )}
      </Card>

      {template.hasAppointments && (
        <Card onPress={() => router.push('/appointments')}>
          <Row title={t('appointments')} subtitle={t('todayCount', { n: waiting })} right={<Muted>›</Muted>} />
        </Card>
      )}

      <Button kind="soft" label={t('addCustomer')} onPress={() => router.push('/customer-form')} />

      {data.customers.length === 0 && (
        <Button
          kind="soft"
          label={t('sample')}
          onPress={() =>
            update((d) => withSampleCustomers(d, lang === 'hi' ? ['रमेश', 'सुनीता', 'इमरान'] : ['Ramesh', 'Sunita', 'Imran']))
          }
        />
      )}

      {debtors.length > 0 && <Heading>{t('toCollect')}</Heading>}
      {debtors.map(({ customer, due }) => (
        <Card key={customer.id}>
          <Row
            onPress={() => router.push(`/customer/${customer.id}`)}
            title={customer.name}
            subtitle={money(due)}
            right={
              <Button
                small
                kind="soft"
                label={t('remind')}
                onPress={() =>
                  openWhatsApp(customer.phone, t('msgUdhaar', { name: customer.name, amount: money(due), shop: shop.name }))
                }
              />
            }
          />
        </Card>
      ))}

      {away.length > 0 && <Heading>{t('comeBack')}</Heading>}
      {away.map((customer) => (
        <Card key={customer.id}>
          <Row
            onPress={() => router.push(`/customer/${customer.id}`)}
            title={customer.name}
            subtitle={customer.phone}
            right={
              <Button
                small
                kind="soft"
                label={t('remind')}
                onPress={() => openWhatsApp(customer.phone, t('msgComeBack', { name: customer.name, shop: shop.name }))}
              />
            }
          />
        </Card>
      ))}

      {low.length > 0 && <Heading>{t('lowStock')}</Heading>}
      {low.map((item) => (
        <Card key={item.id} onPress={() => router.push(`/item-form?id=${item.id}`)}>
          <Row title={item.name} subtitle={t('left', { n: item.stock ?? 0 })} />
        </Card>
      ))}
    </Screen>
  );
}

const own = StyleSheet.create({
  hero: {
    backgroundColor: OBSIDIAN,
    borderRadius: 20,
    padding: 16,
    gap: 10,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heroHandle: { color: '#9ca3af', fontSize: 12, fontWeight: '700' },
  heroName: { color: '#fff', fontSize: 22, fontWeight: '800' },
  heroSub: { color: '#d1d5db', fontSize: 13, fontWeight: '600' },
  statusToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusToggleText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  scoreBox: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  scoreHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreLabel: { color: '#e5e7eb', fontSize: 12, fontWeight: '700' },
  scorePct: { color: '#fff', fontSize: 12, fontWeight: '800' },
  progressBg: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  checkPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  checkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(250,204,21,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  checkPillDone: { backgroundColor: 'rgba(34,197,94,0.16)' },
  checkPillText: { color: '#fef08a', fontSize: 11, fontWeight: '700' },
  checkPillTextDone: { color: '#bbf7d0' },

  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  alertCardHot: { borderColor: GREEN, backgroundColor: '#f0fdf4' },
  alertIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  statLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  statVal: { fontSize: 17, color: OBSIDIAN, fontWeight: '800' },

  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionTile: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  actionTileText: { color: OBSIDIAN, fontSize: 14, fontWeight: '800' },
  actionTileTextLight: { color: '#fff', fontSize: 14, fontWeight: '800' },
  toast: { fontSize: 12, fontWeight: '700', color: GREEN },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pillOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  pillOnGreen: { backgroundColor: GREEN, borderColor: GREEN },
  pillText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  pillTextOn: { color: '#fff' },
  preset: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  presetOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  presetText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  presetTextOn: { color: '#fff' },
  savedDeliveryBadge: { fontSize: 12, fontWeight: '800', color: GREEN },
});
