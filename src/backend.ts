// Everything that talks to Supabase. Without the two settings in .env.local the app
// stays in demo mode: no login codes, and data kept only on the device.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import type { Coords } from './location';
import type { Role, Shop, ShopData } from './store';
import { fromRow, Op, Table } from './sync';
import type { ShopMode, ShopType } from './templates';
import { getShopMode } from './templates';

WebBrowser.maybeCompleteAuthSession();

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const mockMode = process.env.EXPO_PUBLIC_MOCK_MODE === 'true';

export const supabase: SupabaseClient | null =
  !mockMode && url && key
    ? createClient(url, key, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === 'web',
          flowType: 'pkce',
        },
      })
    : null;

const PENDING_ROLE_KEY = 'shopper-oauth-role-v1';

export type AuthUserInfo = {
  id: string;
  phone: string;
  email: string;
  name: string;
};

export function readAuthUser(user: User): AuthUserInfo {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawPhone = String(user.phone || meta.dev_phone || '').replace(/\D/g, '');
  const phone = rawPhone.length >= 10 ? rawPhone.slice(-10) : '';
  const email = String(user.email || meta.email || '').trim();
  const name = String(meta.full_name || meta.name || '').trim();
  return { id: user.id, phone, email, name };
}

export async function savePendingRole(role: Role) {
  await AsyncStorage.setItem(PENDING_ROLE_KEY, role);
}

export async function peekPendingRole(): Promise<Role | null> {
  const saved = await AsyncStorage.getItem(PENDING_ROLE_KEY);
  return saved === 'customer' || saved === 'shop' ? saved : null;
}

export async function takePendingRole(): Promise<Role | null> {
  const saved = await peekPendingRole();
  if (saved) await AsyncStorage.removeItem(PENDING_ROLE_KEY);
  return saved;
}

export async function clearPendingRole() {
  await AsyncStorage.removeItem(PENDING_ROLE_KEY);
}

function getOAuthRedirectUri(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/login`;
  }
  return makeRedirectUri({ scheme: 'shopper', path: 'login' });
}

function extractParam(rawUrl: string, name: string): string | null {
  const [, afterHash] = rawUrl.split('#');
  const queryPart = rawUrl.split('?')[1]?.split('#')[0] ?? '';
  if (queryPart) {
    const val = new URLSearchParams(queryPart).get(name);
    if (val) return val;
  }
  if (afterHash) {
    const val = new URLSearchParams(afterHash).get(name);
    if (val) return val;
  }
  return null;
}

/**
 * Starts Google OAuth via Supabase.
 * - On web, redirects the browser (and saves the chosen role so startup restores Buyer vs Seller).
 * - On iOS/Android, opens the in-app auth browser session and exchanges the PKCE code.
 */
export async function signInWithGoogle(
  role: Role,
): Promise<{ status: 'redirect' } | { status: 'cancel' } | { status: 'in'; user: AuthUserInfo }> {
  const db = client();
  await savePendingRole(role);
  const redirectTo = getOAuthRedirectUri();

  if (Platform.OS === 'web') {
    const { error } = await db.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      await clearPendingRole();
      throw error;
    }
    return { status: 'redirect' };
  }

  const { data, error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error || !data?.url) {
    await clearPendingRole();
    throw error ?? new Error('No OAuth URL returned from Supabase');
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    await clearPendingRole();
    return { status: 'cancel' };
  }

  const oauthError = extractParam(result.url, 'error_description') || extractParam(result.url, 'error');
  if (oauthError) {
    await clearPendingRole();
    throw new Error(decodeURIComponent(oauthError));
  }

  const code = extractParam(result.url, 'code');
  if (code) {
    const { data: exchanged, error: exchangeError } = await db.auth.exchangeCodeForSession(code);
    if (exchangeError || !exchanged.user) {
      await clearPendingRole();
      throw exchangeError ?? new Error('Could not complete Google sign-in');
    }
    await clearPendingRole();
    return { status: 'in', user: readAuthUser(exchanged.user) };
  }

  const accessToken = extractParam(result.url, 'access_token');
  const refreshToken = extractParam(result.url, 'refresh_token');
  if (accessToken && refreshToken) {
    const { data: set, error: setError } = await db.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (setError || !set.user) {
      await clearPendingRole();
      throw setError ?? new Error('Could not establish Google session');
    }
    await clearPendingRole();
    return { status: 'in', user: readAuthUser(set.user) };
  }

  await clearPendingRole();
  throw new Error('Missing auth code in Google redirect');
}

export const online = supabase !== null;

/** Development only: log in with any number, without a code. Needs supabase/dev-mode.sql. */
export const testLogin = online && process.env.EXPO_PUBLIC_TEST_LOGIN === 'true';

function client() {
  if (!supabase) throw new Error('Supabase is not set up');
  return supabase;
}

const fullNumber = (phone: string) => {
  const trimmed = phone.trim();
  if (trimmed.startsWith('+')) return `+${trimmed.replace(/\D/g, '')}`;
  return `+91${trimmed.replace(/\D/g, '')}`;
};

/** Runs one of the database functions. */
async function call(name: string, args?: Record<string, unknown>): Promise<any> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data;
}

export async function sendCode(phone: string) {
  const { error } = await client().auth.signInWithOtp({ phone: fullNumber(phone) });
  if (error) throw error;
}

/** Checks the code and returns the user's ID. */
export async function verifyCode(phone: string, token: string) {
  const { data, error } = await client().auth.verifyOtp({ phone: fullNumber(phone), token, type: 'sms' });
  if (error) throw error;
  if (!data.user) throw new Error('No user returned');
  return data.user.id;
}

/** Signs in as a throwaway test user. A shopkeeper also takes back this number's test shop. */
export async function signInAsTester(phone: string, claimShop: boolean) {
  const { data, error } = await client().auth.signInAnonymously({ options: { data: { dev_phone: phone } } });
  if (error) throw error;
  if (!data.user) throw new Error('No user returned');
  // Takes back what this number made under an earlier test login.
  await call(claimShop ? 'dev_claim_shop' : 'dev_claim_requests', { p_phone: phone });
  return data.user.id;
}

async function allRows(table: Table, shopId: string) {
  const rows: any[] = [];
  // The database returns at most 1000 rows at a time.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client()
      .from(table)
      .select('*')
      .eq('shop_id', shopId)
      .order('seq')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

/** Downloads everything belonging to the logged in shopkeeper. */
export async function fetchAccount(phone: string, email = '', ownerName = ''): Promise<ShopData> {
  const empty: ShopData = {
    ownerName,
    phone,
    email,
    items: [],
    customers: [],
    bills: [],
    payments: [],
    appointments: [],
  };
  const { data: shops, error } = await client().from('shops').select('*').limit(1);
  if (error) throw error;
  const row = shops[0];
  if (!row) return empty;

  const [items, customers, bills, payments, appointments] = await Promise.all([
    allRows('items', row.id),
    allRows('customers', row.id),
    allRows('bills', row.id),
    allRows('payments', row.id),
    allRows('appointments', row.id),
  ]);

  return {
    ownerName: row.owner_name || ownerName,
    phone: (row.phone ? String(row.phone).slice(-10) : '') || phone,
    whatsapp: row.whatsapp ?? '',
    email: row.email || email,
    shop: {
      id: row.id,
      code: row.code,
      slug: row.slug ?? undefined,
      name: row.name,
      sells: row.sells,
      type: row.type,
      bio: row.bio ?? '',
      brandColor: row.brand_color ?? '#0f766e',
      logoUrl: row.logo_url ?? '',
      bannerUrl: row.banner_url ?? '',
      instagram: row.instagram ?? '',
      website: row.website ?? '',
      whatsapp: row.whatsapp ?? '',
      email: row.email ?? '',
      address: row.address,
      upiId: row.upi_id,
      visible: row.visible,
      openHours: row.open_hours ?? '',
      isOpen: row.is_open ?? true,
      offersPickup: row.offers_pickup ?? true,
      offersDelivery: row.offers_delivery ?? false,
      deliveryFee: Number(row.delivery_fee ?? 0),
      deliveryMin: Number(row.delivery_min ?? 0),
      deliveryEta: row.delivery_eta ?? '',
      lat: row.lat ?? undefined,
      lng: row.lng ?? undefined,
    },
    items: items.map(fromRow.items),
    customers: customers.map(fromRow.customers).sort((a, b) => b.createdAt - a.createdAt),
    bills: bills.map(fromRow.bills).sort((a, b) => b.at - a.at),
    payments: payments.map(fromRow.payments).sort((a, b) => b.at - a.at),
    appointments: appointments.map(fromRow.appointments),
  };
}

export async function checkSlugAvailable(slug: string): Promise<boolean | null> {
  if (!supabase) return true;
  try {
    const ok = await call('is_slug_available', { p_slug: slug });
    return Boolean(ok);
  } catch {
    return null;
  }
}

export async function insertShop(ownerName: string, shop: Shop): Promise<Shop> {
  const { data, error } = await client()
    .from('shops')
    .insert({
      owner_name: ownerName,
      slug: shop.slug || null,
      name: shop.name,
      sells: shop.sells,
      type: shop.type,
      bio: shop.bio ?? '',
      brand_color: shop.brandColor ?? '#0f766e',
      address: shop.address,
      upi_id: shop.upiId,
      open_hours: shop.openHours ?? '',
      is_open: shop.isOpen ?? true,
      offers_pickup: shop.offersPickup ?? true,
      offers_delivery: shop.offersDelivery ?? false,
      delivery_fee: shop.deliveryFee ?? 0,
      delivery_eta: shop.deliveryEta ?? '',
      whatsapp: shop.whatsapp ?? '',
      email: shop.email ?? '',
    })
    .select('*')
    .single();
  if (error) throw error;

  // visible, lat, and lng are update-only columns per RLS grants — save them right after creation.
  const patch: Record<string, unknown> = {};
  if (shop.visible !== undefined) patch.visible = shop.visible;
  if (shop.lat !== undefined) patch.lat = shop.lat;
  if (shop.lng !== undefined) patch.lng = shop.lng;

  let finalLogoUrl = shop.logoUrl ?? '';
  if (finalLogoUrl.startsWith('data:')) {
    const match = finalLogoUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      finalLogoUrl = await uploadShopMedia(data.id, 'logo', match[2], match[1]);
      patch.logo_url = finalLogoUrl;
    }
  }

  if (Object.keys(patch).length > 0) {
    const { error: updateErr } = await client().from('shops').update(patch).eq('id', data.id);
    if (updateErr) console.warn('Could not save shop location/visibility/logo', updateErr);
  }

  return { ...shop, id: data.id, code: data.code, slug: data.slug ?? shop.slug, logoUrl: finalLogoUrl };
}

/** Uploads a picked image (base64) to Supabase Storage "shop-media", or falls back to a data URI. */
export async function uploadShopMedia(shopId: string, kind: 'logo' | 'banner' | 'item', base64: string, mime = 'image/jpeg'): Promise<string> {
  const dataUri = `data:${mime};base64,${base64}`;
  if (!supabase) return dataUri;
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const ext = mime.includes('png') ? 'png' : 'jpg';
    const path = `${shopId}/${kind}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('shop-media').upload(path, bytes, {
      contentType: mime,
      upsert: true,
    });
    if (error) {
      console.warn('Storage bucket unavailable, using inline image preview', error);
      return dataUri;
    }
    const { data } = supabase.storage.from('shop-media').getPublicUrl(path);
    return data.publicUrl;
  } catch (problem) {
    console.warn('Image upload fell back to inline preview', problem);
    return dataUri;
  }
}

// What buyers & guests may see. The database hands out nothing else (supabase/storefront.sql).
export type PublicItem = {
  id: string;
  name: string;
  price: number;
  mrp?: number | null;
  brand?: string;
  category?: string;
  description?: string;
  imageUrl?: string;
  featured?: boolean;
};

export type FoundShop = {
  id: string;
  slug: string | null;
  name: string;
  type: ShopType;
  mode: ShopMode;
  sells: string;
  bio: string;
  brandColor: string;
  logoUrl: string;
  bannerUrl: string;
  address: string;
  openHours: string;
  isOpen: boolean;
  offersPickup: boolean;
  offersDelivery: boolean;
  deliveryFee: number;
  deliveryEta: string;
  /** Allows online ordering only when shop chose online selling and is verified. */
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
  gstNumber?: string;
  fssaiNumber?: string;
  drugLicenseNumber?: string;
  pharmacistRegNumber?: string;
  registrationNumber?: string;
  shopLicenseNumber?: string;
  taxPercent?: number;
  lat: number | null;
  lng: number | null;
  /** Kilometres away, or null when either side has no location. */
  distance: number | null;
  /** Items matching the search. */
  matches: {
    id?: string;
    name: string;
    price: number;
    mrp?: number | null;
    brand?: string;
    category?: string;
    imageUrl?: string;
    featured?: boolean;
  }[];
};
export type ViewedShop = {
  id: string;
  slug: string | null;
  name: string;
  type: ShopType;
  mode: ShopMode;
  sells: string;
  bio: string;
  brandColor: string;
  logoUrl: string;
  bannerUrl: string;
  instagram: string;
  website: string;
  address: string;
  openHours: string;
  isOpen: boolean;
  offersPickup: boolean;
  offersDelivery: boolean;
  deliveryFee: number;
  deliveryMin: number;
  deliveryEta: string;
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
  gstNumber?: string;
  fssaiNumber?: string;
  drugLicenseNumber?: string;
  pharmacistRegNumber?: string;
  registrationNumber?: string;
  shopLicenseNumber?: string;
  taxPercent?: number;
  phone: string;
  lat: number | null;
  lng: number | null;
  items: PublicItem[];
};
/** A shop's reply to a buyer's request. */
export type Offer = {
  shopId: string;
  name: string;
  price: number;
  distance: number | null;
  lat: number | null;
  lng: number | null;
};
/** What a seller sees of a request: never who sent it. */
export type Incoming = { id: string; word: string; distance: number | null; at: number };

const normalizeViewed = (shop: any): ViewedShop => ({
  ...shop,
  slug: shop.slug ?? null,
  bio: shop.bio ?? '',
  brandColor: shop.brandColor ?? shop.brand_color ?? '#0f766e',
  logoUrl: shop.logoUrl ?? shop.logo_url ?? '',
  bannerUrl: shop.bannerUrl ?? shop.banner_url ?? '',
  instagram: shop.instagram ?? '',
  website: shop.website ?? '',
  openHours: shop.openHours ?? shop.open_hours ?? '',
  isOpen: shop.isOpen ?? shop.is_open ?? true,
  offersPickup: shop.offersPickup ?? shop.offers_pickup ?? true,
  offersDelivery: shop.offersDelivery ?? shop.offers_delivery ?? false,
  deliveryFee: Number(shop.deliveryFee ?? shop.delivery_fee ?? 0),
  deliveryMin: Number(shop.deliveryMin ?? shop.delivery_min ?? 0),
  deliveryEta: shop.deliveryEta ?? shop.delivery_eta ?? '',
  gstNumber: shop.gstNumber ?? shop.gst_number ?? undefined,
  fssaiNumber: shop.fssaiNumber ?? shop.fssai_number ?? undefined,
  drugLicenseNumber: shop.drugLicenseNumber ?? shop.drug_license_number ?? undefined,
  pharmacistRegNumber: shop.pharmacistRegNumber ?? shop.pharmacist_reg_number ?? undefined,
  registrationNumber: shop.registrationNumber ?? shop.registration_number ?? undefined,
  shopLicenseNumber: shop.shopLicenseNumber ?? shop.shop_license_number ?? undefined,
  mode: getShopMode(shop.type),
  items: (shop.items ?? []).map((item: any) => ({
    id: item.id,
    name: item.name,
    price: Number(item.price),
    mrp: item.mrp === null || item.mrp === undefined ? null : Number(item.mrp),
    brand: item.brand ?? '',
    category: item.category ?? '',
    description: item.description ?? '',
    imageUrl: item.imageUrl ?? item.image_url ?? '',
    featured: !!item.featured,
  })),
});

export async function findShops(terms: string[], at?: Coords): Promise<FoundShop[]> {
  const rows: any[] = await call('find_shops', { p_terms: terms, p_lat: at?.lat ?? null, p_lng: at?.lng ?? null });
  return rows.map(({ distance_km, brand_color, logo_url, banner_url, open_hours, is_open, offers_pickup, offers_delivery, delivery_fee, delivery_eta, ...shop }) => ({
    ...shop,
    slug: shop.slug ?? null,
    bio: shop.bio ?? '',
    brandColor: brand_color ?? '#0f766e',
    logoUrl: logo_url ?? '',
    bannerUrl: banner_url ?? '',
    openHours: open_hours ?? '',
    isOpen: is_open ?? true,
    offersPickup: offers_pickup ?? true,
    offersDelivery: offers_delivery ?? false,
    deliveryFee: Number(delivery_fee ?? 0),
    deliveryEta: delivery_eta ?? '',
    mode: getShopMode(shop.type),
    distance: distance_km,
    matches: (shop.matches ?? []).map((m: any) => ({
      ...m,
      price: Number(m.price),
      mrp: m.mrp === null || m.mrp === undefined ? null : Number(m.mrp),
    })),
  }));
}

export async function viewShop(id: string): Promise<ViewedShop | null> {
  const shop = await call('view_shop', { p_id: id });
  return shop ? normalizeViewed(shop) : null;
}

export async function viewShopBySlug(slug: string): Promise<ViewedShop | null> {
  const shop = await call('view_shop_by_slug', { p_slug: slug });
  return shop ? normalizeViewed(shop) : null;
}

export type DispatchStatus = 'searching' | 'fulfilled' | 'cancelled' | 'expired';
export type DispatchState = {
  id: string;
  status: DispatchStatus;
  wave: number;
  radiusKm: number;
  expiresAt: string;
  selectedShopId: string | null;
  offersCount: number;
  asked: number;
  newTargets?: number;
};

const normalizeDispatch = (row: any): DispatchState => ({
  id: String(row.id),
  status: (row.status ?? 'searching') as DispatchStatus,
  wave: Number(row.wave ?? 1),
  radiusKm: Number(row.radius_km ?? 1),
  expiresAt: String(row.expires_at ?? new Date(Date.now() + 10 * 60000).toISOString()),
  selectedShopId: row.selected_shop_id ?? null,
  offersCount: Number(row.offers_count ?? 0),
  asked: Number(row.asked ?? 0),
  newTargets: row.new_targets === undefined ? undefined : Number(row.new_targets),
});

/** Fires the Edge Function to fan out Expo Push + Realtime Broadcast alerts (best-effort). */
export async function triggerDispatchWave(requestId: string, wave?: number) {
  if (!supabase) return;
  try {
    await supabase.functions.invoke('dispatch-request', {
      body: { action: 'dispatch_wave', requestId, wave },
    });
  } catch (problem) {
    console.warn('Edge dispatch skipped (fallback polling/Realtime active)', problem);
  }
}

export async function triggerOfferAlert(requestId: string, shopId: string, price: number) {
  if (!supabase) return;
  try {
    await supabase.functions.invoke('dispatch-request', {
      body: { action: 'notify_offer', requestId, shopId, price },
    });
  } catch (problem) {
    console.warn('Offer push alert skipped', problem);
  }
}

export async function askShops(word: string, terms: string[], type: ShopType, at: Coords): Promise<DispatchState> {
  const row = await call('ask_shops', { p_word: word, p_terms: terms, p_type: type, p_lat: at.lat, p_lng: at.lng });
  const state = normalizeDispatch(row);
  void triggerDispatchWave(state.id, state.wave);
  return state;
}

export async function expandRequestWave(id: string): Promise<DispatchState> {
  const row = await call('expand_request_wave', { p_request: id });
  const state = normalizeDispatch(row);
  if ((state.newTargets ?? 0) > 0) {
    void triggerDispatchWave(state.id, state.wave);
  }
  return state;
}

export async function cancelRequest(id: string): Promise<DispatchState> {
  return normalizeDispatch(await call('cancel_request', { p_request: id }));
}

export async function selectRequestOffer(requestId: string, shopId: string): Promise<DispatchState> {
  return normalizeDispatch(await call('select_request_offer', { p_request: requestId, p_shop: shopId }));
}

export async function requestOffers(id: string): Promise<Offer[]> {
  const rows: any[] = await call('request_offers', { p_request: id });
  return rows.map((r) => ({
    shopId: r.shop_id,
    name: r.name,
    price: Number(r.price),
    distance: r.distance_km,
    lat: r.lat,
    lng: r.lng,
  }));
}

export async function incomingRequests(): Promise<Incoming[]> {
  const rows: any[] = await call('incoming_requests');
  return rows.map((r) => ({ id: r.id, word: r.word, distance: r.distance_km, at: Date.parse(r.created_at) }));
}

export async function answerRequest(
  id: string,
  action: 'offer' | 'dismiss' | 'later' | 'never',
  price?: number,
  shopId?: string,
) {
  await call('answer_request', { p_request: id, p_action: action, p_price: price ?? null });
  if (action === 'offer' && shopId && price) {
    void triggerOfferAlert(id, shopId, price);
  }
}

export async function registerPushToken(token: string, platform: 'ios' | 'android' | 'web') {
  if (!supabase) return;
  await call('register_push_token', { p_token: token, p_platform: platform });
}

export async function unregisterPushToken(token: string) {
  if (!supabase) return;
  await call('unregister_push_token', { p_token: token });
}

export type Fulfillment = 'pickup' | 'delivery';
export type OrderStatus = 'new' | 'accepted' | 'ready' | 'out_for_delivery' | 'done' | 'declined' | 'cancelled';
export type OrderLine = { name: string; price: number; qty: number };
type Order = {
  id: string;
  lines: OrderLine[];
  total: number;
  status: OrderStatus;
  fulfillment: Fulfillment;
  deliveryAddress: string;
  note: string;
  deliveryFee: number;
  at: number;
};
/** An order as the seller sees it. */
export type ShopOrder = Order & { phone: string; email?: string };
/** An order as the buyer who sent it sees it. */
export type MyOrder = Order & { shopId: string; shopName: string; shopSlug: string | null; phone: string; lat: number | null; lng: number | null };

/** Still waiting for something to happen. */
export const isOpen = (status: OrderStatus) => status === 'new' || status === 'accepted' || status === 'ready' || status === 'out_for_delivery';

const order = (r: any): Order => ({
  id: r.id,
  lines: r.lines,
  total: Number(r.total),
  status: r.status,
  fulfillment: r.fulfillment === 'delivery' ? 'delivery' : 'pickup',
  deliveryAddress: r.delivery_address ?? '',
  note: r.note ?? '',
  deliveryFee: Number(r.delivery_fee ?? 0),
  at: Date.parse(r.created_at),
});

export async function placeOrder(
  shopId: string,
  lines: { name: string; qty: number }[],
  opts?: { fulfillment?: Fulfillment; deliveryAddress?: string; note?: string; buyerPhone?: string },
) {
  await call('place_order', {
    p_shop: shopId,
    p_lines: lines.map(({ name, qty }) => ({ name, qty })),
    p_fulfillment: opts?.fulfillment ?? 'pickup',
    p_delivery_address: opts?.deliveryAddress ?? '',
    p_note: opts?.note ?? '',
    p_buyer_phone: opts?.buyerPhone ?? '',
  });
}

export async function myOrders(): Promise<MyOrder[]> {
  const rows: any[] = await call('my_orders');
  return rows.map((r) => ({
    ...order(r),
    shopId: r.shop_id,
    shopName: r.shop_name,
    shopSlug: r.shop_slug ?? null,
    phone: r.shop_phone,
    lat: r.lat,
    lng: r.lng,
  }));
}

export async function cancelOrder(id: string) {
  await call('cancel_order', { p_order: id });
}

export async function shopOrders(): Promise<ShopOrder[]> {
  const rows: any[] = await call('shop_orders');
  return rows.map((r) => ({ ...order(r), phone: r.buyer_phone ?? '', email: r.buyer_email ?? '' }));
}

export async function setOrderStatus(id: string, status: OrderStatus) {
  await call('set_order_status', { p_order: id, p_status: status });
}

export async function send(op: Op) {
  const db = client();
  const { error } =
    op.kind === 'shop'
      ? await db.from('shops').update(op.row).eq('id', op.shopId)
      : op.kind === 'delete'
        ? await db.from(op.table).delete().eq('shop_id', op.shopId).in('id', op.ids)
        : await db.from(op.table).upsert(
            op.rows.map((row) => ({ ...row, shop_id: op.shopId })),
            { onConflict: 'shop_id,id' },
          );
  if (error) throw error;
}
