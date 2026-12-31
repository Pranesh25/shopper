import { Linking, Platform, Share } from 'react-native';

import { Lang } from './i18n';
import { Bill, BillRevision, PayMethod, Payment, ShopData } from './store';

const DAY = 24 * 60 * 60 * 1000;

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;

/** Turns typed text into a number, or NaN when it is not a plain positive number. */
export const toNumber = (text: string) => (/^\d+(\.\d{1,2})?$/.test(text.trim()) ? Number(text.trim()) : NaN);

export const round = (value: number) => Math.round(value * 100) / 100;

export function dayKey(time: number) {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export const tomorrowKey = (now: number) => dayKey(now + DAY);

export function shortDate(time: number, lang: Lang) {
  const months =
    lang === 'hi'
      ? ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सितं', 'अक्टू', 'नवं', 'दिसं']
      : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const date = new Date(time);
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

export function shortDateTime(time: number, lang: Lang) {
  const date = new Date(time);
  const hours = date.getHours();
  const mins = String(date.getMinutes()).padStart(2, '0');
  const h12 = hours % 12 || 12;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  return `${shortDate(time, lang)}, ${h12}:${mins} ${ampm}`;
}

/**
 * Returns a bill's full commit history, NEWEST commit first (oldest original entry at the bottom),
 * combining explicit revisions and any payments linked to this bill.
 */
export function billCommits(bill: Bill, payments: Payment[]): { commits: BillRevision[]; paid: number; remaining: number } {
  const initialTotal = bill.originalTotal ?? bill.total;
  const linked = payments.filter((p) => p.billId === bill.id).sort((a, b) => a.at - b.at);
  const paid = round(linked.reduce((sum, p) => sum + p.amount, 0));

  // If the bill already stores explicit revision commits (newer records), show them newest-first.
  if (bill.revisions && bill.revisions.length > 0) {
    const sorted = [...bill.revisions].sort((a, b) => b.at - a.at);
    const remaining = bill.method === 'udhaar' ? Math.max(0, round(bill.total - paid)) : 0;
    return { commits: sorted, paid, remaining };
  }

  // Synthesize commit graph cleanly for older bills + linked partial payments.
  const chain: BillRevision[] = [
    {
      id: `${bill.id}-init`,
      kind: 'created',
      from: 0,
      to: initialTotal,
      delta: initialTotal,
      method: bill.method,
      at: bill.at,
    },
  ];
  let running = initialTotal;
  for (const p of linked) {
    const next = Math.max(0, round(running - p.amount));
    chain.push({
      id: p.id,
      kind: 'payment',
      from: running,
      to: next,
      delta: -p.amount,
      method: p.method,
      note: p.note,
      at: p.at,
    });
    running = next;
  }
  const remaining = bill.method === 'udhaar' ? running : 0;
  return { commits: chain.reverse(), paid, remaining };
}

/** How much a customer still owes: udhaar bills minus payments received. */
export function balance(data: ShopData, customerId: string) {
  const owed = data.bills
    .filter((bill) => bill.customerId === customerId && bill.method === 'udhaar')
    .reduce((sum, bill) => sum + bill.total, 0);
  const paid = data.payments
    .filter((payment) => payment.customerId === customerId)
    .reduce((sum, payment) => sum + payment.amount, 0);
  return round(owed - paid);
}

export function notSeenLately(data: ShopData) {
  return data.customers.filter((customer) => {
    const visits = data.bills.filter((bill) => bill.customerId === customer.id).map((bill) => bill.at);
    const last = visits.length ? Math.max(...visits) : customer.createdAt;
    return Date.now() - last > 30 * DAY;
  });
}

/** Saves a bill and takes the sold quantity out of stock. */
export function addBill(data: ShopData, bill: Bill): ShopData {
  return { ...data, bills: [bill, ...data.bills], items: moveStock(data, bill, -1) };
}

export function removeBill(data: ShopData, bill: Bill): ShopData {
  return { ...data, bills: data.bills.filter((b) => b.id !== bill.id), items: moveStock(data, bill, 1) };
}

/**
 * Applies a payment received from a customer to their oldest open udhaar bills first
 * so both customer balance and each bill's revision timeline stay in sync.
 */
export function applyCustomerPayment(
  data: ShopData,
  customerId: string,
  amount: number,
  method: 'cash' | 'upi',
  note?: string,
): ShopData {
  const now = Date.now();
  const cleanNote = note?.trim() || undefined;
  let left = round(amount);
  const newPayments: Payment[] = [];
  const openBills = data.bills
    .filter((b) => b.customerId === customerId && b.method === 'udhaar')
    .sort((a, b) => a.at - b.at);
  const billUpdates = new Map<string, Bill>();
  for (const bill of openBills) {
    if (left <= 0) break;
    const { remaining } = billCommits(bill, data.payments);
    if (remaining <= 0) continue;
    const take = round(Math.min(left, remaining));
    const nextRemaining = Math.max(0, round(remaining - take));
    left = round(left - take);
    const payment: Payment = {
      id: newId(),
      customerId,
      amount: take,
      method,
      at: now,
      billId: bill.id,
      note: cleanNote,
    };
    newPayments.push(payment);
    const seed: BillRevision[] =
      bill.revisions && bill.revisions.length > 0
        ? bill.revisions
        : [
            {
              id: `${bill.id}-init`,
              kind: 'created',
              from: 0,
              to: bill.originalTotal ?? bill.total,
              delta: bill.originalTotal ?? bill.total,
              method: bill.method,
              at: bill.at,
            },
          ];
    billUpdates.set(bill.id, {
      ...bill,
      originalTotal: bill.originalTotal ?? bill.total,
      revisions: [
        ...seed,
        {
          id: payment.id,
          kind: 'payment',
          from: remaining,
          to: nextRemaining,
          delta: -take,
          method,
          note: cleanNote,
          at: now,
        },
      ],
    });
  }
  const updatedBills = data.bills.map((b) => billUpdates.get(b.id) ?? b);
  if (left > 0) {
    newPayments.push({ id: newId(), customerId, amount: left, method, at: now, note: cleanNote });
  }
  return {
    ...data,
    bills: updatedBills,
    payments: [...newPayments, ...data.payments],
  };
}

function moveStock(data: ShopData, bill: Bill, direction: 1 | -1) {
  return data.items.map((item) => {
    const sold = bill.lines.find((line) => line.itemId === item.id);
    return sold && item.stock !== undefined ? { ...item, stock: item.stock + direction * sold.qty } : item;
  });
}

/** An order has one bill at most, so its ID comes from the order. */
export const orderBillId = (orderId: string) => `order-${orderId}`;

/** Records a completed order as a bill. The buyer joins the shop's customers, matched by phone. */
export function addOrderBill(
  data: ShopData,
  order: { id: string; phone: string; lines: { name: string; price: number; qty: number }[]; total: number },
  method: PayMethod,
): ShopData {
  const id = orderBillId(order.id);
  if (data.bills.some((bill) => bill.id === id)) return data;
  const known = data.customers.find((customer) => customer.phone === order.phone);
  const customer = known ?? { id: newId(), name: order.phone, phone: order.phone, createdAt: Date.now() };
  const lines = order.lines.map((line) => ({ ...line, itemId: data.items.find((item) => item.name === line.name)?.id }));
  const customers = known ? data.customers : [customer, ...data.customers];
  return addBill({ ...data, customers }, { id, customerId: customer.id, lines, total: order.total, method, at: Date.now() });
}

export function callShop(phone: string) {
  Linking.openURL(`tel:+91${phone}`).catch((error) => console.error('Could not call', error));
}

/** Opens Google Maps (the app if installed) with the road route to this spot. */
export function openDirections(lat: number, lng: number) {
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`).catch((error) =>
    console.error('Could not open directions', error),
  );
}

/** Opens WhatsApp with the message typed out. The shopkeeper decides whether to send it. */
export function openWhatsApp(phone: string, message: string) {
  const to = phone ? `91${phone}` : '';
  Linking.openURL(`https://wa.me/${to}?text=${encodeURIComponent(message)}`).catch((error) =>
    console.error('Could not open WhatsApp', error),
  );
}

/** Opens the SMS app with the message pre-filled. */
export function openSms(phone: string, message: string) {
  const to = phone ? `+91${phone}` : '';
  const sep = Platform.OS === 'ios' ? '&' : '?';
  Linking.openURL(`sms:${to}${sep}body=${encodeURIComponent(message)}`).catch((error) =>
    console.error('Could not open SMS', error),
  );
}

/** Opens native share sheet (or copies text on web when share API is unavailable). */
export async function shareText(title: string, message: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: message });
        return 'shared';
      } catch {
        // Fall through to clipboard when cancelled or unsupported.
      }
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(message);
      return 'copied';
    }
    return 'cancelled';
  }
  const result = await Share.share({ title, message });
  return result.action === Share.sharedAction ? 'shared' : 'cancelled';
}
