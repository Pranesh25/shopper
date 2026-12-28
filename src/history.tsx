import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { billCommits, money, newId, openSms, openWhatsApp, removeBill, round, shareText, shortDateTime, toNumber } from './logic';
import { Bill, BillRevision, Payment, useShop } from './store';
import { Button, Chips, colors, DeleteButton, Failure, Muted, styles } from './ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';
const BLUE = '#2563eb';

type UpdateMode = 'payment' | 'adjust';

/**
 * Immutable ledger history (oldest entry at bottom, newest update at top).
 * - On Records (showNames=true): clean row with side arrow (›) opening the customer's full history.
 * - On Customer page / Walk-in: expandable newest-top timeline + inline Update + WhatsApp/SMS/Share.
 */
export function History({
  bills,
  payments,
  showNames,
  hideLinkedPayments,
}: {
  bills: Bill[];
  payments: Payment[];
  showNames?: boolean;
  /** When true, payments already nested inside a bill's timeline are not duplicated below. */
  hideLinkedPayments?: boolean;
}) {
  const { t, lang, data, update } = useShop();
  const [editingId, setEditingId] = useState<string>('');
  const [mode, setMode] = useState<UpdateMode>('payment');
  const [amountText, setAmountText] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi'>('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const customerOf = (id?: string) => data.customers.find((c) => c.id === id);
  const nameOf = (id?: string) => customerOf(id)?.name ?? t('walkIn');
  const methodLabel = { cash: t('cash'), upi: t('upiPay'), udhaar: t('udhaar') };

  const visiblePayments = hideLinkedPayments
    ? payments.filter((p) => !p.billId || !bills.some((b) => b.id === p.billId))
    : payments;

  const entries = [
    ...bills.map((bill) => {
      const info = billCommits(bill, data.payments);
      const latestAt = info.commits[0]?.at ?? bill.at;
      return { sortAt: latestAt, bill, payment: undefined, info };
    }),
    ...visiblePayments.map((payment) => ({
      sortAt: payment.at,
      bill: undefined,
      payment,
      info: undefined,
    })),
  ].sort((a, b) => b.sortAt - a.sortAt);

  const openEditor = (bill: Bill, remaining: number) => {
    if (editingId === bill.id) {
      setEditingId('');
      setError('');
      return;
    }
    const nextMode: UpdateMode = bill.method === 'udhaar' && remaining > 0 ? 'payment' : 'adjust';
    setEditingId(bill.id);
    setMode(nextMode);
    setAmountText('');
    setPayMethod('cash');
    setNote('');
    setError('');
  };

  const ensureSeedRevisions = (bill: Bill): BillRevision[] => {
    if (bill.revisions && bill.revisions.length > 0) return bill.revisions;
    const initTotal = bill.originalTotal ?? bill.total;
    return [
      {
        id: `${bill.id}-init`,
        kind: 'created',
        from: 0,
        to: initTotal,
        delta: initTotal,
        method: bill.method,
        at: bill.at,
      },
    ];
  };

  const buildBillMessage = (bill: Bill, paid: number, remaining: number) => {
    const customer = customerOf(bill.customerId);
    const original = bill.originalTotal ?? bill.total;
    const items = bill.lines.map((line) => `• ${line.name} × ${line.qty} = ${money(line.price * line.qty)}`).join('\n');
    return [
      `${data.shop.name} — ${t('bill')}`,
      customer ? `${t('customer')}: ${customer.name}` : '',
      shortDateTime(bill.at, lang),
      items,
      `${t('originalLabel')}: ${money(original)}`,
      bill.method === 'udhaar' ? `${t('paidLabel')}: ${money(paid)}` : `${t('paidBy')}: ${methodLabel[bill.method]}`,
      bill.method === 'udhaar' ? `${t('pendingBalance')}: ${money(remaining)}` : `${t('total')}: ${money(bill.total)}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const submitUpdate = (bill: Bill, remaining: number) => {
    const val = toNumber(amountText);
    if (!(val > 0) && !(mode === 'adjust' && val === 0)) {
      return setError(t('errAmount'));
    }

    const now = Date.now();
    if (mode === 'payment') {
      // "Money received today" ALWAYS subtracts from remaining pending balance:
      // e.g., pending ₹60, received ₹10 -> new pending ₹50 (never swaps 10 and 50).
      if (val > remaining) return setError(t('errExceedsRemaining'));
      const nextRemaining = Math.max(0, round(remaining - val));
      const newPayment: Payment = {
        id: newId(),
        customerId: bill.customerId ?? '',
        amount: val,
        method: payMethod,
        at: now,
        billId: bill.id,
        note: note.trim() || undefined,
      };
      const commit: BillRevision = {
        id: newPayment.id,
        kind: 'payment',
        from: remaining,
        to: nextRemaining,
        delta: -val,
        method: payMethod,
        note: note.trim() || undefined,
        at: now,
      };
      update((d) => ({
        ...d,
        payments: [newPayment, ...d.payments],
        bills: d.bills.map((b) =>
          b.id === bill.id
            ? {
                ...b,
                originalTotal: b.originalTotal ?? b.total,
                revisions: [...ensureSeedRevisions(b), commit],
              }
            : b,
        ),
      }));
    } else {
      const prevTotal = bill.total;
      const commit: BillRevision = {
        id: newId(),
        kind: 'adjust',
        from: prevTotal,
        to: val,
        delta: round(val - prevTotal),
        method: bill.method,
        note: note.trim() || undefined,
        at: now,
      };
      update((d) => ({
        ...d,
        bills: d.bills.map((b) =>
          b.id === bill.id
            ? {
                ...b,
                originalTotal: b.originalTotal ?? b.total,
                total: val,
                revisions: [...ensureSeedRevisions(b), commit],
              }
            : b,
        ),
      }));
    }

    setExpanded((old) => ({ ...old, [bill.id]: true }));
    setEditingId('');
    setAmountText('');
    setNote('');
    setError('');
  };

  return (
    <View style={own.list}>
      {entries.map(({ bill, payment, info }) => {
        if (payment) {
          const openCustomer =
            showNames && payment.customerId
              ? () => router.push(`/customer/${payment.customerId}`)
              : undefined;
          const paymentContent = (
            <>
              <View style={[own.iconDot, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="arrow-down" size={16} color={GREEN} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>
                  {showNames ? nameOf(payment.customerId) : t('paymentReceived')}
                </Text>
                <Muted>
                  {`${shortDateTime(payment.at, lang)} · ${t('paymentReceived')} · ${methodLabel[payment.method]}`}
                </Muted>
                {!!payment.note && <Muted>{payment.note}</Muted>}
              </View>
              <Text style={[own.amount, { color: GREEN }]}>{`+${money(payment.amount)}`}</Text>
              {openCustomer && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
            </>
          );
          return (
            <View key={payment.id} style={own.card}>
              {openCustomer ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={openCustomer}
                  style={({ pressed }) => [own.header, pressed && styles.pressed]}
                >
                  {paymentContent}
                </Pressable>
              ) : (
                <View style={own.header}>{paymentContent}</View>
              )}
              <View style={own.footerRow}>
                <DeleteButton
                  small
                  onConfirm={() => update((d) => ({ ...d, payments: d.payments.filter((p) => p.id !== payment.id) }))}
                />
              </View>
            </View>
          );
        }

        const b = bill!;
        const customer = customerOf(b.customerId);
        const { commits, paid, remaining } = info!;
        const isUdhaar = b.method === 'udhaar';
        const isSettled = isUdhaar && remaining <= 0;
        const original = b.originalTotal ?? b.total;
        const hasHistory = commits.length > 1;
        const showCommits = expanded[b.id] ?? hasHistory;
        const isEditing = editingId === b.id;

        const typedVal = toNumber(amountText);
        const previewFrom = mode === 'payment' ? remaining : b.total;
        const previewTo =
          mode === 'payment'
            ? !Number.isNaN(typedVal)
              ? Math.max(0, round(remaining - typedVal))
              : remaining
            : !Number.isNaN(typedVal)
              ? typedVal
              : b.total;

        const openHistory = () => {
          if (showNames && b.customerId) {
            router.push(`/customer/${b.customerId}`);
            return;
          }
          setExpanded((old) => ({ ...old, [b.id]: !showCommits }));
        };

        const message = () => buildBillMessage(b, paid, remaining);

        const headerContent = (
          <>
            <View
              style={[
                own.iconDot,
                {
                  backgroundColor: isSettled
                    ? '#dcfce7'
                    : isUdhaar
                      ? '#fef2f2'
                      : '#f0fdfa',
                },
              ]}
            >
              <Ionicons
                name={isSettled ? 'checkmark-circle' : isUdhaar ? 'time-outline' : 'receipt-outline'}
                size={17}
                color={isSettled ? GREEN : isUdhaar ? colors.danger : colors.primary}
              />
            </View>
            <View style={styles.flex}>
              <Text style={styles.title}>{showNames ? nameOf(b.customerId) : t('bill')}</Text>
              <Muted>
                {`${shortDateTime(commits[0]?.at ?? b.at, lang)} · ${methodLabel[b.method]}`}
              </Muted>
              {b.lines.length > 0 && (
                <Muted>{b.lines.map((line) => `${line.name} × ${line.qty}`).join(', ')}</Muted>
              )}
            </View>
            <View style={own.amountCol}>
              <Text
                style={[
                  own.amount,
                  { color: isSettled ? GREEN : isUdhaar ? colors.danger : colors.text },
                ]}
              >
                {isSettled ? money(0) : money(isUdhaar ? remaining : b.total)}
              </Text>
              {isUdhaar && (
                <Text style={[own.statusTag, isSettled ? own.statusSettled : own.statusDue]}>
                  {isSettled ? t('settledBadge') : t('remainingAmount')}
                </Text>
              )}
              {(paid > 0 || original !== b.total) && (
                <Text style={own.origText}>{`${t('originalLabel')} ${money(original)}`}</Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </>
        );

        return (
          <View key={b.id} style={[own.card, isUdhaar && !isSettled && own.cardCredit]}>
            {/* Card header: tapping opens the customer's full history page */}
            <Pressable
              accessibilityRole="button"
              onPress={openHistory}
              style={({ pressed }) => [own.header, pressed && styles.pressed]}
            >
              {headerContent}
            </Pressable>

            {/* Primary action bar: bigger, icon-free Update button + History (on customer page) + Delete */}
            <View style={own.actionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openEditor(b, remaining)}
                style={({ pressed }) => [own.updateBtn, isEditing && own.updateBtnOn, pressed && styles.pressed]}
              >
                <Text style={[own.updateBtnText, isEditing && own.updateBtnTextOn]}>
                  {isEditing ? t('hideHistory') : t('updateRecord')}
                </Text>
              </Pressable>

              {(!showNames || !b.customerId) && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpanded((old) => ({ ...old, [b.id]: !showCommits }))}
                  style={({ pressed }) => [own.historyPill, pressed && styles.pressed]}
                >
                  <Text style={own.historyPillText}>
                    {showCommits ? t('hideHistory') : t('showHistory')}
                  </Text>
                  <Ionicons name={showCommits ? 'chevron-up' : 'chevron-down'} size={14} color={BLUE} />
                </Pressable>
              )}

              <View style={styles.flex} />
              <DeleteButton small onConfirm={() => update((d) => removeBill(d, b))} />
            </View>

            {/* Share row: WhatsApp, SMS & Share */}
            <View style={own.shareRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openWhatsApp(customer?.phone ?? '', message())}
                style={({ pressed }) => [own.shareChip, own.shareWa, pressed && styles.pressed]}
              >
                <Ionicons name="logo-whatsapp" size={14} color={GREEN} />
                <Text style={[own.shareText, { color: GREEN }]}>{t('remind')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => openSms(customer?.phone ?? '', message())}
                style={({ pressed }) => [own.shareChip, pressed && styles.pressed]}
              >
                <Ionicons name="chatbox-ellipses-outline" size={14} color={OBSIDIAN} />
                <Text style={own.shareText}>{t('sms')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={async () => {
                  const res = await shareText(data.shop.name, message());
                  if (res === 'copied') {
                    setCopiedId(b.id);
                    setTimeout(() => setCopiedId(''), 1800);
                  }
                }}
                style={({ pressed }) => [own.shareChip, pressed && styles.pressed]}
              >
                <Ionicons name="share-outline" size={14} color={OBSIDIAN} />
                <Text style={own.shareText}>{copiedId === b.id ? t('billCopied') : t('shareBill')}</Text>
              </Pressable>
            </View>

            {/* Inline Update Drawer: clean Amount input (Money received today for pending udhaar) */}
            {isEditing && (
              <View style={own.editor}>
                <Text style={own.fieldLabel}>
                  {t(mode === 'payment' ? 'moneyReceivedToday' : 'newBillTotal')}
                </Text>
                <TextInput
                  accessibilityLabel={t(mode === 'payment' ? 'moneyReceivedToday' : 'newBillTotal')}
                  placeholder={t('amount')}
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                  value={amountText}
                  onChangeText={(val) => {
                    setAmountText(val);
                    setError('');
                  }}
                  style={own.input}
                />
                {mode === 'payment' && (
                  <Chips
                    options={[
                      { value: 'cash', label: t('cash') },
                      { value: 'upi', label: t('upiPay') },
                    ]}
                    value={payMethod}
                    onChange={setPayMethod}
                  />
                )}
                <TextInput
                  accessibilityLabel={t('noteOptional')}
                  placeholder={t('noteOptional')}
                  placeholderTextColor="#9ca3af"
                  value={note}
                  onChangeText={setNote}
                  style={own.input}
                />
                {!Number.isNaN(typedVal) && (
                  <View style={own.previewStrip}>
                    <Ionicons name="arrow-forward-circle-outline" size={14} color={BLUE} />
                    <Text style={own.previewText}>
                      {mode === 'payment'
                        ? t('receivedPreview', {
                            paid: money(typedVal),
                            from: money(previewFrom),
                            to: money(previewTo),
                          })
                        : t('totalPreview', {
                            from: money(previewFrom),
                            to: money(previewTo),
                          })}
                    </Text>
                  </View>
                )}
                <Failure>{error}</Failure>
                <Button
                  label={t(mode === 'payment' ? 'savePayment' : 'saveChange')}
                  onPress={() => submitUpdate(b, remaining)}
                />
              </View>
            )}

            {/* Full timeline (newest at top, oldest original at bottom) inside customer page or walk-in bill */}
            {(!showNames || !b.customerId) && showCommits && (
              <View style={own.gitBox}>
                {commits.map((commit, index) => {
                  const isNewest = index === 0;
                  const isOldest = index === commits.length - 1;
                  const dotColor =
                    commit.kind === 'payment'
                      ? GREEN
                      : commit.kind === 'adjust'
                        ? BLUE
                        : isUdhaar
                          ? colors.danger
                          : colors.primary;
                  return (
                    <View key={commit.id} style={own.commitRow}>
                      <View style={own.railCol}>
                        <View style={[own.commitDot, { backgroundColor: dotColor }]} />
                        {!isOldest && <View style={own.railLine} />}
                      </View>
                      <View style={own.commitBody}>
                        <View style={own.commitTop}>
                          <Text style={own.commitTitle}>
                            {commit.kind === 'created'
                              ? `${money(commit.to)} ${b.method === 'udhaar' ? t('creditedLabel') : methodLabel[b.method]}`
                              : commit.kind === 'payment'
                                ? t('receivedLine', {
                                    paid: money(Math.abs(commit.delta)),
                                    method: commit.method ? methodLabel[commit.method] : '',
                                    left: money(commit.to),
                                  })
                                : `${money(commit.to)} (${commit.delta >= 0 ? '+' : '−'}${money(Math.abs(commit.delta))})`}
                          </Text>
                          {isNewest && commits.length > 1 && (
                            <Text style={own.headBadge}>{t('latestBadge')}</Text>
                          )}
                        </View>
                        <Text style={own.commitMeta}>
                          {[
                            commit.kind === 'created'
                              ? t('initialEntry')
                              : `${money(commit.from)} → ${money(commit.to)}`,
                            shortDateTime(commit.at, lang),
                            commit.note ?? '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const own = StyleSheet.create({
  list: { gap: 12 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardCredit: { borderColor: '#fecaca' },
  footerRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  iconDot: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  amountCol: { alignItems: 'flex-end', gap: 2 },
  amount: { fontSize: 17, fontWeight: '800', color: OBSIDIAN },
  statusTag: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  statusDue: { color: colors.danger, backgroundColor: '#fef2f2' },
  statusSettled: { color: GREEN, backgroundColor: '#dcfce7' },
  origText: { fontSize: 11, color: colors.muted, textDecorationLine: 'line-through' },

  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 10,
  },
  updateBtn: {
    backgroundColor: OBSIDIAN,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 11,
    minWidth: 112,
    alignItems: 'center',
  },
  updateBtnOn: { backgroundColor: '#374151' },
  updateBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  updateBtnTextOn: { color: '#fff' },
  historyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  historyPillText: { fontSize: 13, fontWeight: '800', color: BLUE },

  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shareChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  shareWa: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  shareText: { fontSize: 12, fontWeight: '700', color: OBSIDIAN },

  editor: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: colors.text,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  previewText: { fontSize: 13, fontWeight: '800', color: BLUE },

  gitBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  commitRow: { flexDirection: 'row', gap: 10, minHeight: 40 },
  railCol: { alignItems: 'center', width: 14 },
  commitDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  railLine: { width: 2, flex: 1, backgroundColor: '#cbd5e1', marginTop: 2 },
  commitBody: { flex: 1, paddingBottom: 10, gap: 2 },
  commitTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  commitTitle: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  headBadge: {
    fontSize: 9,
    fontWeight: '900',
    color: '#fff',
    backgroundColor: OBSIDIAN,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    letterSpacing: 0.4,
  },
  commitMeta: { fontSize: 11, color: '#64748b', fontWeight: '600' },
});
