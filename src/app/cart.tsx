import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fulfillment, online, placeOrder, viewShop, ViewedShop } from '../backend';
import { AddButton, cartTotal } from '../cart';
import { demoViewShop, isDemoShopId, localShopToViewed } from '../demo-shops';
import { callShop, money, openDirections, openWhatsApp, round, shareText, shortDateTime } from '../logic';
import { useStore } from '../store';
import { Button, Card, Chips, colors, Failure, Field, Heading, Muted, Row, Screen, styles } from '../ui';
import { ViewerNav } from '../viewer-nav';

/** The buyer's shopping list, one card per shop, with pickup/delivery and itemized tax invoice. */
export default function Cart() {
  const { t, lang, cart, clearShop, isViewer, data, viewerProfile } = useStore();
  const defaultSavedAddr =
    viewerProfile.addresses.find((a) => a.id === viewerProfile.selectedAddressId)?.address ??
    viewerProfile.addresses.find((a) => a.isDefault)?.address ??
    '';
  const [shops, setShops] = useState<Record<string, ViewedShop | null>>({});
  const [modes, setModes] = useState<Record<string, Fulfillment>>({});
  const [addresses, setAddresses] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [failed, setFailed] = useState<{ id: string; reason: string }>();
  const [invoiceStamp] = useState(() => {
    const now = Date.now();
    return { at: now, suffix: String(now).slice(-5) };
  });
  const ids = [...new Set(cart.map((line) => line.shopId))].join(',');

  useEffect(() => {
    if (!ids) return;
    let stale = false;
    Promise.all(
      ids.split(',').map(async (id) => {
        if (isDemoShopId(id)) return [id, demoViewShop(id)] as const;
        if (data?.shop && data.shop.id === id) return [id, localShopToViewed({ ...data, shop: data.shop })] as const;
        if (!online) return [id, null] as const;
        try {
          return [id, await viewShop(id)] as const;
        } catch {
          return [id, demoViewShop(id)] as const;
        }
      }),
    ).then(
      (found) => !stale && setShops(Object.fromEntries(found)),
      (problem) => !stale && setError(String(problem?.message ?? problem)),
    );
    return () => {
      stale = true;
    };
  }, [ids, data]);

  const order = async (
    id: string,
    lines: { name: string; qty: number }[],
    fulfillment: Fulfillment,
    deliveryAddress: string,
    note: string,
  ) => {
    if (!isViewer) {
      router.push('/login');
      return;
    }
    if (fulfillment === 'delivery' && deliveryAddress.trim().length < 5) {
      setFailed({ id, reason: t('errDeliveryAddress') });
      return;
    }
    if (!online || isDemoShopId(id)) {
      clearShop(id);
      router.replace('/browse');
      return;
    }
    setSending(id);
    setFailed(undefined);
    try {
      await placeOrder(id, lines, { fulfillment, deliveryAddress: deliveryAddress.trim(), note: note.trim() });
      clearShop(id);
      router.replace('/my-orders');
    } catch (problem) {
      console.warn('Could not place the order', problem);
      setFailed({ id, reason: String((problem as { message?: string })?.message ?? problem) });
    }
    setSending('');
  };

  return (
    <View style={styles.flex}>
      <Screen>
        {!cart.length && (
          <Card>
            <Muted>{t('emptyList')}</Muted>
            <Button kind="soft" label={t('browseNearby')} onPress={() => router.replace('/browse')} />
          </Card>
        )}
        {!!error && <Failure>{`${t('errLoad')} (${error})`}</Failure>}
        {(ids ? ids.split(',') : []).map((id) => {
          const shop = shops[id];
          const lines = cart
            .filter((line) => line.shopId === id)
            .map((line) => {
              const listed = shop?.items.find((item) => item.name === line.name);
              return { ...line, price: listed?.price ?? line.price, missing: !!shop && !listed };
            });
          const subtotal = cartTotal(lines);
          const canDeliver = !!shop?.offersDelivery;
          const canPickup = shop ? shop.offersPickup !== false : true;
          const fulfillment: Fulfillment =
            modes[id] ?? (canPickup ? 'pickup' : canDeliver ? 'delivery' : 'pickup');
          const fee = fulfillment === 'delivery' && shop ? shop.deliveryFee : 0;
          const taxPercent = shop?.taxPercent ?? 0;
          const taxAmount = taxPercent > 0 ? round((subtotal * taxPercent) / 100) : 0;
          const halfTax = round(taxAmount / 2);
          const totalNum = round(subtotal + taxAmount + fee);
          const total = money(totalNum);
          const belowMin =
            fulfillment === 'delivery' && !!shop?.deliveryMin && subtotal < shop.deliveryMin;
          const deliveryAddress = addresses[id] ?? defaultSavedAddr;
          const note = notes[id] ?? '';
          const invCode = `INV-${invoiceStamp.suffix}-${id.slice(-3).toUpperCase()}`;

          const invoiceMessage = () =>
            [
              `${lines[0].shopName} — ${t('invoiceTitle')}`,
              `${t('invoiceNumber')}${invCode}`,
              shortDateTime(invoiceStamp.at, lang),
              shop?.gstNumber ? `GSTIN: ${shop.gstNumber}` : '',
              viewerProfile.name ? `${t('customer')}: ${viewerProfile.name}` : '',
              viewerProfile.phone ? `${t('phone')}: ${viewerProfile.phone}` : '',
              fulfillment === 'delivery' && deliveryAddress ? `${t('deliveryAddress')}: ${deliveryAddress}` : `${t('pickup')}`,
              '---',
              ...lines.map((line) => `• ${line.name} × ${line.qty} @ ${money(line.price)} = ${money(line.price * line.qty)}`),
              '---',
              `${t('subtotal')}: ${money(subtotal)}`,
              taxPercent > 0 ? `${t('cgstLabel', { p: taxPercent / 2 })}: ${money(halfTax)}` : '',
              taxPercent > 0 ? `${t('sgstLabel', { p: taxPercent / 2 })}: ${money(round(taxAmount - halfTax))}` : '',
              fee > 0 ? `${t('deliveryFee')}: ${money(fee)}` : '',
              `${t('grandTotal')}: ${total}`,
              note ? `Note: ${note}` : '',
            ]
              .filter(Boolean)
              .join('\n');

          return (
            <Card key={id}>
              <Heading>{lines[0].shopName}</Heading>
              {shop === null && <Failure>{t('shopGone')}</Failure>}
              {lines.map((line) => (
                <Row
                  key={line.name}
                  title={line.name}
                  subtitle={`${money(line.price)} × ${line.qty} = ${money(line.price * line.qty)}${line.missing ? ` · ${t('notListed')}` : ''}`}
                  right={<AddButton item={line} />}
                />
              ))}

              {shop && (canPickup || canDeliver) && (
                <>
                  <Chips
                    options={[
                      ...(canPickup ? [{ value: 'pickup' as const, label: t('pickup') }] : []),
                      ...(canDeliver
                        ? [{
                            value: 'delivery' as const,
                            label: shop.deliveryFee > 0 ? `${t('delivery')} (+${money(shop.deliveryFee)})` : t('freeDelivery'),
                          }]
                        : []),
                    ]}
                    value={fulfillment}
                    onChange={(value) => setModes((old) => ({ ...old, [id]: value }))}
                  />
                  {fulfillment === 'delivery' && (
                    <>
                      {viewerProfile.addresses.length > 0 && (
                        <Chips
                          options={viewerProfile.addresses.map((a) => ({ value: a.id, label: a.label }))}
                          value={viewerProfile.addresses.find((a) => a.address === deliveryAddress)?.id}
                          onChange={(addrId) => {
                            const picked = viewerProfile.addresses.find((a) => a.id === addrId);
                            if (picked) setAddresses((old) => ({ ...old, [id]: picked.address }));
                          }}
                        />
                      )}
                      <Field
                        label={t('deliveryAddress')}
                        placeholder={t('deliveryAddressHint')}
                        value={deliveryAddress}
                        onChangeText={(val) => setAddresses((old) => ({ ...old, [id]: val }))}
                        multiline
                      />
                      {belowMin && <Failure>{t('minOrderNote', { amount: money(shop.deliveryMin) })}</Failure>}
                    </>
                  )}
                  <Field
                    label={t('orderNoteHint')}
                    value={note}
                    onChangeText={(val) => setNotes((old) => ({ ...old, [id]: val }))}
                  />
                </>
              )}

              {/* Itemized Billing & Tax Invoice Breakdown */}
              <View style={own.invoiceBox}>
                <View style={own.invHead}>
                  <Text style={own.invTitle}>{t('invoiceTitle')}</Text>
                  <Text style={own.invCode}>{invCode}</Text>
                </View>
                <Text style={own.invMeta}>{shortDateTime(invoiceStamp.at, lang)}</Text>
                {!!shop?.gstNumber && <Text style={own.invMeta}>{`GSTIN: ${shop.gstNumber}`}</Text>}
                {(!!viewerProfile.name || !!viewerProfile.phone) && (
                  <Text style={own.invMeta}>
                    {`${t('buyerDetails')}: ${[viewerProfile.name, viewerProfile.phone].filter(Boolean).join(' · ')}`}
                  </Text>
                )}

                <View style={own.invDivider} />
                {lines.map((line) => (
                  <View key={`inv-${line.name}`} style={own.invRow}>
                    <Text style={own.invLine} numberOfLines={1}>{`${line.name} × ${line.qty}`}</Text>
                    <Text style={own.invVal}>{money(line.price * line.qty)}</Text>
                  </View>
                ))}
                <View style={own.invDivider} />
                <View style={own.invRow}>
                  <Text style={own.invSub}>{t('subtotal')}</Text>
                  <Text style={own.invSub}>{money(subtotal)}</Text>
                </View>
                {taxPercent > 0 && (
                  <>
                    <View style={own.invRow}>
                      <Text style={own.invSub}>{t('cgstLabel', { p: taxPercent / 2 })}</Text>
                      <Text style={own.invSub}>{money(halfTax)}</Text>
                    </View>
                    <View style={own.invRow}>
                      <Text style={own.invSub}>{t('sgstLabel', { p: taxPercent / 2 })}</Text>
                      <Text style={own.invSub}>{money(round(taxAmount - halfTax))}</Text>
                    </View>
                  </>
                )}
                {fee > 0 && (
                  <View style={own.invRow}>
                    <Text style={own.invSub}>{t('deliveryFee')}</Text>
                    <Text style={own.invSub}>{money(fee)}</Text>
                  </View>
                )}
                <View style={own.invTotalRow}>
                  <Text style={own.invTotalLabel}>{t('grandTotal')}</Text>
                  <Text style={own.invTotalVal}>{total}</Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={async () => {
                    const res = await shareText(lines[0].shopName, invoiceMessage());
                    if (res === 'copied') {
                      setCopiedId(id);
                      setTimeout(() => setCopiedId(''), 1800);
                    }
                  }}
                  style={({ pressed }) => [own.shareBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="share-outline" size={15} color="#111827" />
                  <Text style={own.shareBtnText}>{copiedId === id ? t('billCopied') : t('shareInvoice')}</Text>
                </Pressable>
              </View>

              {!!shop && (
                <>
                  <Muted>{t('orderNote')}</Muted>
                  <Button
                    label={
                      !isViewer
                        ? t('signInToOrder')
                        : sending === id
                          ? t('wait')
                          : t('placeOrder')
                    }
                    onPress={() => order(id, lines, fulfillment, deliveryAddress, note)}
                    disabled={!!sending || lines.some((line) => line.missing) || (isViewer && belowMin)}
                  />
                </>
              )}
              {failed?.id === id && <Failure>{`${t('errOrder')} (${failed.reason})`}</Failure>}
              {!!shop?.phone && (
                <>
                  <Button kind="soft" label={t('sendOrder')} onPress={() => openWhatsApp(shop.phone, invoiceMessage())} />
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Button kind="soft" label={t('call')} onPress={() => callShop(shop.phone)} />
                    </View>
                    {shop.lat !== null && shop.lng !== null && (
                      <View style={styles.flex}>
                        <Button kind="soft" label={t('directions')} onPress={() => openDirections(shop.lat!, shop.lng!)} />
                      </View>
                    )}
                  </View>
                </>
              )}
              <Button small kind="danger" label={t('clear')} onPress={() => clearShop(id)} />
            </Card>
          );
        })}
        {isViewer && <Button kind="soft" label={t('myOrders')} onPress={() => router.push('/my-orders')} />}
        <View style={{ height: 78 }} />
      </Screen>
      <ViewerNav />
    </View>
  );
}

const own = StyleSheet.create({
  invoiceBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  invHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  invTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  invCode: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  invMeta: { fontSize: 12, color: '#64748b', fontWeight: '500' },
  invDivider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 4 },
  invRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  invLine: { flex: 1, fontSize: 13, fontWeight: '600', color: '#1e293b' },
  invVal: { fontSize: 13, fontWeight: '700', color: '#1e293b' },
  invSub: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  invTotalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 },
  invTotalLabel: { fontSize: 15, fontWeight: '900', color: '#111827' },
  invTotalVal: { fontSize: 16, fontWeight: '900', color: '#0c831f' },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingVertical: 8,
  },
  shareBtnText: { fontSize: 13, fontWeight: '700', color: '#111827' },
});
