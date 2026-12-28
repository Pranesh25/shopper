// Works out what changed in a shop, as a list of writes for the online database.
import type { Appointment, Bill, Customer, Item, Payment, ShopData } from './store';

export const tables = ['items', 'customers', 'bills', 'payments', 'appointments'] as const;
export type Table = (typeof tables)[number];

export type Row = Record<string, unknown> & { id?: string };

export type Op =
  | { kind: 'shop'; shopId: string; row: Row }
  | { kind: 'upsert'; table: Table; shopId: string; rows: Row[] }
  | { kind: 'delete'; table: Table; shopId: string; ids: string[] };

const toRow: { [T in Table]: (value: ShopData[T][number]) => Row } = {
  items: (i: Item) => ({
    id: i.id,
    name: i.name,
    price: i.price,
    stock: i.stock ?? null,
    description: i.description ?? '',
    brand: i.brand ?? '',
    category: i.category ?? '',
    mrp: i.mrp ?? null,
    image_url: i.imageUrl ?? '',
    featured: i.featured ?? false,
  }),
  customers: (c: Customer) => ({ id: c.id, name: c.name, phone: c.phone, created_at: c.createdAt }),
  bills: (b: Bill) => ({ id: b.id, customer_id: b.customerId ?? null, lines: b.lines, total: b.total, method: b.method, at: b.at }),
  payments: (p: Payment) => ({ id: p.id, customer_id: p.customerId, amount: p.amount, method: p.method, at: p.at }),
  appointments: (a: Appointment) => ({ id: a.id, name: a.name, service: a.service, day: a.day, time: a.time, done: a.done }),
};

export const fromRow = {
  items: (r: any): Item => ({
    id: r.id,
    name: r.name,
    price: Number(r.price),
    stock: r.stock === null || r.stock === undefined ? undefined : Number(r.stock),
    description: r.description ?? '',
    brand: r.brand ?? '',
    category: r.category ?? '',
    mrp: r.mrp === null || r.mrp === undefined ? undefined : Number(r.mrp),
    imageUrl: r.image_url ?? '',
    featured: !!r.featured,
  }),
  customers: (r: any): Customer => ({ id: r.id, name: r.name, phone: r.phone, createdAt: Number(r.created_at) }),
  bills: (r: any): Bill => ({
    id: r.id,
    customerId: r.customer_id ?? undefined,
    lines: r.lines,
    total: Number(r.total),
    method: r.method,
    at: Number(r.at),
  }),
  payments: (r: any): Payment => ({ id: r.id, customerId: r.customer_id, amount: Number(r.amount), method: r.method, at: Number(r.at) }),
  appointments: (r: any): Appointment => ({ id: r.id, name: r.name, service: r.service, day: r.day, time: r.time, done: r.done }),
};

/** Screens never edit records in place, so a changed record is always a new object. */
export function changes(before: ShopData, after: ShopData): Op[] {
  const shop = after.shop;
  if (!shop?.id) return [];
  const shopId = shop.id;
  const ops: Op[] = [];

  if (before.shop && before.shop !== shop) {
    const {
      slug,
      name,
      sells,
      type,
      bio = '',
      brandColor = '#0f766e',
      logoUrl = '',
      bannerUrl = '',
      instagram = '',
      website = '',
      whatsapp = '',
      email = '',
      address,
      upiId,
      visible = false,
      openHours = '',
      isOpen = true,
      offersPickup = true,
      offersDelivery = false,
      deliveryFee = 0,
      deliveryMin = 0,
      deliveryEta = '',
      lat = null,
      lng = null,
    } = shop;
    const row = {
      owner_name: after.ownerName,
      slug: slug || null,
      name,
      sells,
      type,
      bio,
      brand_color: brandColor,
      logo_url: logoUrl,
      banner_url: bannerUrl,
      instagram,
      website,
      whatsapp,
      email,
      address,
      upi_id: upiId,
      visible,
      open_hours: openHours,
      is_open: isOpen,
      offers_pickup: offersPickup,
      offers_delivery: offersDelivery,
      delivery_fee: deliveryFee,
      delivery_min: deliveryMin,
      delivery_eta: deliveryEta,
      lat,
      lng,
    };
    ops.push({ kind: 'shop', shopId, row });
  }

  for (const table of tables) {
    if (before[table] === after[table]) continue;
    const old = new Map<string, unknown>(before[table].map((value) => [value.id, value]));
    const changed = after[table].filter((value) => old.get(value.id) !== value);
    const kept = new Set(after[table].map((value) => value.id));
    const removed = before[table].filter((value) => !kept.has(value.id)).map((value) => value.id);
    const convert = toRow[table] as (value: unknown) => Row;
    if (changed.length) ops.push({ kind: 'upsert', table, shopId, rows: changed.map(convert) });
    if (removed.length) ops.push({ kind: 'delete', table, shopId, ids: removed });
  }

  return ops;
}
