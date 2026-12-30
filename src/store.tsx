import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  AuthUserInfo,
  clearPendingRole,
  fetchAccount,
  insertShop,
  online,
  peekPendingRole,
  readAuthUser,
  send,
  sendCode,
  signInAsTester,
  signInWithGoogle,
  supabase,
  testLogin,
  verifyCode,
} from './backend';
import { Lang, T, translator } from './i18n';
import type { DocKey } from './compliance';
import { changes, Op } from './sync';
import { ShopType } from './templates';

export type PayMethod = 'cash' | 'upi' | 'udhaar';
export type Shop = {
  id?: string;
  /** The short shop ID, such as RAJU-4821. */
  code?: string;
  /** Unique shop handle across all apps (e.g. sharma-fresh). */
  slug?: string;
  name: string;
  sells: string;
  type: ShopType;
  bio?: string;
  brandColor?: string;
  logoUrl?: string;
  bannerUrl?: string;
  instagram?: string;
  website?: string;
  whatsapp?: string;
  email?: string;
  address: string;
  upiId: string;
  /** Whether customers can find this shop. */
  visible?: boolean;
  openHours?: string;
  isOpen?: boolean;
  offersPickup?: boolean;
  offersDelivery?: boolean;
  deliveryFee?: number;
  deliveryMin?: number;
  deliveryEta?: string;
  /** 'listing' = discover & visit in person (no docs required). 'online' = verified online checkout. */
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
  verificationSubmittedAt?: number;
  gstNumber?: string;
  panNumber?: string;
  fssaiNumber?: string;
  drugLicenseNumber?: string;
  pharmacistRegNumber?: string;
  registrationNumber?: string;
  shopLicenseNumber?: string;
  documents?: Partial<Record<DocKey, string>>;
  /** Optional GST tax % applied to itemized online invoices (0, 5, 12, 18). */
  taxPercent?: number;
  lat?: number;
  lng?: number;
};
export type Role = 'customer' | 'shop';
export type AddressCategory = 'home' | 'work' | 'family' | 'custom';
export type SavedAddress = {
  id: string;
  category: AddressCategory;
  label: string;
  /** Combined single-line summary used across Browse pill and Cart. */
  address: string;
  houseNo?: string;
  street?: string;
  area?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  landmark?: string;
  /** Gate/building photo so the delivery rider knows where to stop. */
  landmarkPhotoUrl?: string;
  /** Written directions to reach (max 100 chars). */
  directions?: string;
  /** Voice message recorded for the rider. */
  voiceNoteUri?: string;
  voiceNoteSeconds?: number;
  lat?: number;
  lng?: number;
  isDefault?: boolean;
};
export type ViewerProfile = {
  name: string;
  phone: string;
  email?: string;
  addresses: SavedAddress[];
  selectedAddressId?: string;
};
/** One item on a buyer's shopping list. */
export type CartLine = {
  shopId: string;
  shopName: string;
  shopSlug?: string;
  name: string;
  price: number;
  qty: number;
  imageUrl?: string;
};
export type Item = {
  id: string;
  name: string;
  price: number;
  stock?: number;
  description?: string;
  brand?: string;
  category?: string;
  mrp?: number;
  imageUrl?: string;
  featured?: boolean;
};
export type Customer = {
  id: string;
  name: string;
  phone: string;
  createdAt: number;
  email?: string;
  note?: string;
  source?: 'manual' | 'contacts';
  /** Timestamp of the most recent Call / WhatsApp / SMS triggered from Shopper. */
  lastDialedAt?: number;
  lastChannel?: 'call' | 'whatsapp' | 'sms';
};
export type BillLine = { itemId?: string; name: string; price: number; qty: number };
/** One immutable commit entry in a record's history (like a git commit). */
export type BillRevision = {
  id: string;
  kind: 'created' | 'payment' | 'adjust';
  from: number;
  to: number;
  delta: number;
  method?: 'cash' | 'upi' | 'udhaar';
  note?: string;
  at: number;
};
export type Bill = {
  id: string;
  customerId?: string;
  lines: BillLine[];
  total: number;
  method: PayMethod;
  at: number;
  /** Original credited/billed amount before any later adjustments. */
  originalTotal?: number;
  /** Chronological commit log (oldest first in storage, rendered newest-first). */
  revisions?: BillRevision[];
};
export type Payment = {
  id: string;
  customerId: string;
  amount: number;
  method: 'cash' | 'upi';
  at: number;
  /** Optional link to the specific bill this partial payment applies to. */
  billId?: string;
  note?: string;
};
export type Appointment = { id: string; name: string; service: string; day: string; time: string; done: boolean };

// Everything one shopkeeper owns. Screens only ever receive the logged-in one.
export type ShopData = {
  ownerName: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  shop?: Shop;
  items: Item[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  appointments: Appointment[];
};

// Accounts are keyed by phone number in demo mode and by user ID when online.
// "pending" holds changes that have not reached the online database yet.
// "viewer" is set instead of "current" while someone is logged in as a customer.
type DB = {
  lang: Lang;
  current: string | null;
  accounts: Record<string, ShopData>;
  pending: Record<string, Op[]>;
  viewer?: { id: string; phone: string; email?: string; name?: string } | null;
  /** Buyer/viewer settings: name, phone, email, and multiple categorized addresses. */
  viewerProfile?: ViewerProfile;
  /** Shopping lists, by buyer ID (falls back to legacy phone key if present). */
  carts?: Record<string, CartLine[]>;
  /** Shopping list while browsing as a guest before signing in. */
  guestCart?: CartLine[];
};

const KEY = 'shopper-db-v1';
const emptyDB: DB = { lang: 'en', current: null, accounts: {}, pending: {} };
const newAccount = (phone: string): ShopData => ({
  ownerName: '',
  phone,
  items: [],
  customers: [],
  bills: [],
  payments: [],
  appointments: [],
});

type Store = {
  ready: boolean;
  data: ShopData | null;
  lang: Lang;
  t: T;
  /** True while changes are waiting because the server could not be reached. */
  notSaved: boolean;
  setLang: (lang: Lang) => void;
  /** True while logged in as a customer. */
  isViewer: boolean;
  viewerProfile: ViewerProfile;
  updateViewerProfile: (patch: Partial<Pick<ViewerProfile, 'name' | 'phone'>>) => void;
  saveAddress: (address: SavedAddress) => void;
  deleteAddress: (id: string) => void;
  selectAddress: (id: string | undefined) => void;
  /** The logged-in buyer's shopping list. */
  cart: CartLine[];
  /** Sets how many of an item are on the list; 0 takes it off. */
  setQty: (item: Omit<CartLine, 'qty'>, qty: number) => void;
  clearShop: (shopId: string) => void;
  /** Sends a login code, or logs straight in when no code is needed. */
  startLogin: (phone: string, role: Role) => Promise<'code' | 'in'>;
  confirmCode: (phone: string, code: string, role: Role) => Promise<void>;
  /** Starts Google OAuth via Supabase (web redirect or mobile auth browser). */
  startGoogleLogin: (role: Role) => Promise<'redirect' | 'in' | 'cancel'>;
  hasLocalShop: (phone: string) => boolean;
  createShop: (ownerName: string, shop: Shop, items: Item[]) => Promise<void>;
  logout: () => void;
  update: (change: (data: ShopData) => ShopData) => void;
};

const StoreContext = createContext<Store | null>(null);

async function readSaved(): Promise<DB> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return emptyDB;
  try {
    return { ...emptyDB, ...JSON.parse(raw) };
  } catch {
    // Keep the unreadable copy instead of overwriting it.
    await AsyncStorage.setItem(`${KEY}-unreadable`, raw);
    return emptyDB;
  }
}

/** Removes one account and its unsent changes from this device. */
function forget(db: DB, key: string): DB {
  const accounts = { ...db.accounts };
  const pending = { ...db.pending };
  delete accounts[key];
  delete pending[key];
  return { ...db, accounts, pending, current: db.current === key ? null : db.current };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDB] = useState<DB>(emptyDB);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const sending = useRef(false);

  const queue = db.current ? (db.pending[db.current] ?? []) : [];

  const mergeViewerInto = (
    old: DB,
    id: string,
    phone: string,
    email = '',
    name = '',
  ): DB => {
    const existing = old.carts?.[id] ?? (phone ? old.carts?.[phone] : undefined) ?? [];
    const guest = old.guestCart ?? [];
    const merged = [...existing];
    for (const line of guest) {
      const index = merged.findIndex((m) => m.shopId === line.shopId && m.name === line.name);
      if (index >= 0) merged[index] = { ...merged[index], qty: Math.min(99, merged[index].qty + line.qty) };
      else merged.push(line);
    }
    return {
      ...old,
      current: null,
      viewer: { id, phone, email: email || old.viewer?.email, name: name || old.viewer?.name },
      viewerProfile: {
        name: old.viewerProfile?.name || name,
        phone: old.viewerProfile?.phone || phone,
        email: email || old.viewerProfile?.email,
        addresses: old.viewerProfile?.addresses ?? [],
        selectedAddressId: old.viewerProfile?.selectedAddressId,
      },
      carts: guest.length || !old.carts?.[id] ? { ...old.carts, [id]: merged } : old.carts,
      guestCart: [],
    };
  };

  const stripOAuthParamsOnWeb = () => {
    if (typeof window === 'undefined' || !window.location.search) return;
    if (!/[?&](code|state|error|error_description)=/.test(window.location.search)) return;
    const clean = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, '', clean || '/');
  };

  useEffect(() => {
    let active = true;
    (async () => {
      let saved = await readSaved();
      if (supabase) {
        const { data, error } = await supabase.auth.getSession();
        const sessionUser = data.session?.user;
        if (sessionUser) {
          const info = readAuthUser(sessionUser);
          const pendingRole = await peekPendingRole();
          if (pendingRole === 'customer' || (!pendingRole && saved.viewer && saved.viewer.id === info.id)) {
            saved = mergeViewerInto(saved, info.id, info.phone, info.email, info.name);
            if (pendingRole) await clearPendingRole();
          } else {
            saved.viewer = null;
            if (saved.accounts[info.id] && !pendingRole) {
              saved.current = info.id;
            } else {
              try {
                const fetched = await fetchAccount(info.phone, info.email, info.name);
                // Keep any local draft if the account already existed without a shop yet.
                saved.accounts[info.id] = fetched.shop
                  ? fetched
                  : (saved.accounts[info.id] ?? fetched);
                saved.current = info.id;
                if (pendingRole) await clearPendingRole();
              } catch (problem) {
                console.warn('Could not download the shop', problem);
                saved.accounts[info.id] = saved.accounts[info.id] ?? {
                  ownerName: info.name,
                  phone: info.phone,
                  email: info.email,
                  items: [],
                  customers: [],
                  bills: [],
                  payments: [],
                  appointments: [],
                };
                saved.current = info.id;
                if (pendingRole) await clearPendingRole();
              }
            }
          }
          stripOAuthParamsOnWeb();
        } else if (!error || (!saved.viewer && !saved.accounts[saved.current ?? ''])) {
          // With an error (usually no internet) we stay logged in as before.
          saved.current = null;
          saved.viewer = null;
        }
      }
      if (!active) return;
      setDB(saved);
      setReady(true);
    })().catch((error) => console.error('Could not load saved data', error));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(KEY, JSON.stringify(db)).catch((error) => console.error('Could not save', error));
  }, [db, ready]);

  // Send waiting changes one at a time, oldest first, so they arrive in order.
  const next = queue[0];
  const user = db.current;
  useEffect(() => {
    if (!ready || !online || !user || !next || sending.current) return;
    sending.current = true;
    send(next).then(
      () => {
        sending.current = false;
        setFailed(false);
        setDB((old) => ({
          ...old,
          pending: { ...old.pending, [user]: (old.pending[user] ?? []).filter((op) => op !== next) },
        }));
      },
      (error) => {
        console.warn('Could not save online, will retry', error);
        setFailed(true);
        setTimeout(() => {
          sending.current = false;
          setRetry((n) => n + 1);
        }, 8000);
      },
    );
  }, [ready, user, next, retry]);

  // Pick up changes made on another phone, when the app opens or comes back to the front.
  const latest = useRef(db);
  useEffect(() => {
    latest.current = db;
  }, [db]);

  useEffect(() => {
    if (!ready || !supabase) return;

    const refresh = async () => {
      const { current, accounts, pending } = latest.current;
      if (!current || (!testLogin && pending[current]?.length)) return;
      const before = accounts[current];
      try {
        const fresh = await fetchAccount(before.phone);
        if (testLogin && before.shop && !fresh.shop) {
          // The test data is gone from the server, so drop this phone's copy and start again.
          setDB((old) => forget(old, current));
          await supabase!.auth.signOut({ scope: 'local' });
          return;
        }
        if (latest.current.pending[current]?.length) return;
        // Drop the download if anything was typed while it was on its way.
        setDB((old) =>
          old.accounts[current] === before && !old.pending[current]?.length && fresh.shop
            ? { ...old, accounts: { ...old.accounts, [current]: fresh } }
            : old,
        );
      } catch (error) {
        console.warn('Could not refresh', error);
      }
    };

    void refresh();
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return void supabase!.auth.stopAutoRefresh();
      void supabase!.auth.startAutoRefresh();
      void refresh();
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setDB((old) => ({ ...old, current: null, viewer: null }));
        return;
      }
      if (event === 'SIGNED_IN' && session?.user) {
        const info = readAuthUser(session.user);
        const state = latest.current;
        if (state.current === info.id || state.viewer?.id === info.id) return;
        void (async () => {
          const pendingRole = await peekPendingRole();
          if (pendingRole === 'customer') {
            setDB((old) => mergeViewerInto(old, info.id, info.phone, info.email, info.name));
            await clearPendingRole();
            stripOAuthParamsOnWeb();
            return;
          }
          try {
            const account = await fetchAccount(info.phone, info.email, info.name);
            setDB((old) => ({
              ...old,
              viewer: null,
              current: info.id,
              accounts: { ...old.accounts, [info.id]: account },
            }));
          } catch (problem) {
            console.warn('Could not load account after sign-in', problem);
            setDB((old) => ({
              ...old,
              viewer: null,
              current: info.id,
              accounts: {
                ...old.accounts,
                [info.id]: old.accounts[info.id] ?? {
                  ownerName: info.name,
                  phone: info.phone,
                  email: info.email,
                  items: [],
                  customers: [],
                  bills: [],
                  payments: [],
                  appointments: [],
                },
              },
            }));
          }
          if (pendingRole) await clearPendingRole();
          stripOAuthParamsOnWeb();
        })();
      }
    });
    return () => {
      app.remove();
      data.subscription.unsubscribe();
    };
  }, [ready]);

  const enterAsViewer = (id: string, phone: string, email = '', name = '') =>
    setDB((old) => mergeViewerInto(old, id, phone, email, name));

  const completeOAuthSession = async (info: AuthUserInfo, role: Role) => {
    if (role === 'customer') {
      enterAsViewer(info.id, info.phone, info.email, info.name);
      return;
    }
    const keep = db.pending[info.id]?.length ? db.accounts[info.id] : undefined;
    const account = keep ?? (await fetchAccount(info.phone, info.email, info.name));
    setDB((old) => ({
      ...old,
      viewer: null,
      current: info.id,
      accounts: { ...old.accounts, [info.id]: account },
    }));
  };

  const startGoogleLogin: Store['startGoogleLogin'] = async (role) => {
    const outcome = await signInWithGoogle(role);
    if (outcome.status === 'in') {
      await completeOAuthSession(outcome.user, role);
      return 'in';
    }
    return outcome.status;
  };

  const startLogin: Store['startLogin'] = async (phone, role) => {
    if (testLogin) {
      const userId = await signInAsTester(phone, role === 'shop');
      if (role === 'customer') {
        enterAsViewer(userId, phone);
        return 'in';
      }
      const fresh = await fetchAccount(phone);
      // Changes this phone had not sent yet for the same number move to the new test user.
      const earlier = Object.keys(db.accounts).find((id) => db.accounts[id].phone === phone && db.pending[id]?.length);
      setDB((old) => {
        const waiting = fresh.shop && earlier ? old.pending[earlier] : undefined;
        const account = waiting && earlier ? old.accounts[earlier] : fresh;
        const next = earlier ? forget(old, earlier) : old;
        return {
          ...next,
          current: userId,
          accounts: { ...next.accounts, [userId]: account },
          pending: waiting ? { ...next.pending, [userId]: waiting } : next.pending,
        };
      });
      return 'in';
    }
    if (online) {
      await sendCode(phone);
      return 'code';
    }
    if (role === 'customer') {
      enterAsViewer(`local-${phone}`, phone);
      return 'in';
    }
    setDB((old) => ({
      ...old,
      current: phone,
      viewer: null,
      accounts: { ...old.accounts, [phone]: old.accounts[phone] ?? newAccount(phone) },
    }));
    return 'in';
  };

  const confirmCode: Store['confirmCode'] = async (phone, code, role) => {
    const userId = await verifyCode(phone, code);
    if (role === 'customer') return enterAsViewer(userId, phone);
    // If this phone still has unsent changes for the user, its copy is the newest.
    const keep = db.pending[userId]?.length ? db.accounts[userId] : undefined;
    const account = keep ?? (await fetchAccount(phone));
    setDB((old) => ({ ...old, current: userId, accounts: { ...old.accounts, [userId]: account } }));
  };

  // Applies a change to the logged-in shop and queues whatever needs sending.
  const apply = (old: DB, change: (data: ShopData) => ShopData): DB => {
    const key = old.current;
    if (!key) return old;
    const before = old.accounts[key];
    const after = change(before);
    const ops = online ? changes(before, after) : [];
    return {
      ...old,
      accounts: { ...old.accounts, [key]: after },
      pending: ops.length ? { ...old.pending, [key]: [...(old.pending[key] ?? []), ...ops] } : old.pending,
    };
  };

  const update: Store['update'] = (change) => setDB((old) => apply(old, change));

  const createShop: Store['createShop'] = async (ownerName, shop, items) => {
    let saved: Shop;
    if (online) {
      try {
        saved = await insertShop(ownerName, shop);
      } catch (problem) {
        // The shop may already exist, if an earlier try succeeded but the reply was lost.
        const current = db.current;
        const existing = current ? await fetchAccount(db.accounts[current].phone) : undefined;
        if (!current || !existing?.shop) throw problem;
        setDB((old) => ({ ...old, accounts: { ...old.accounts, [current]: existing } }));
        return;
      }
    } else {
      const localId = shop.id ?? `local-${Date.now().toString(36)}`;
      saved = { ...shop, id: localId, code: `SHOP-${Math.floor(1000 + Math.random() * 9000)}` };
    }
    setDB((old) => {
      // First the shop appears, then the items are added as a normal change so they get sent.
      const withShop = apply(old, (data) => ({ ...data, ownerName, shop: saved }));
      return apply(withShop, (data) => ({ ...data, items }));
    });
  };

  const logout = () => {
    void clearPendingRole();
    setDB((old) => ({ ...old, current: null, viewer: null }));
    supabase?.auth.signOut({ scope: 'local' }).catch((error) => console.warn('Could not sign out', error));
  };

  const changeCart = (change: (lines: CartLine[]) => CartLine[]) =>
    setDB((old) => {
      const v = old.viewer;
      if (!v) return { ...old, guestCart: change(old.guestCart ?? []) };
      const key = v.id;
      const current = old.carts?.[key] ?? (v.phone ? old.carts?.[v.phone] : undefined) ?? [];
      return { ...old, carts: { ...old.carts, [key]: change(current) } };
    });

  const setQty: Store['setQty'] = ({ shopId, shopName, shopSlug, name, price, imageUrl }, qty) =>
    changeCart((lines) => {
      const same = (line: CartLine) => line.shopId === shopId && line.name === name;
      const next: CartLine = { shopId, shopName, shopSlug, name, price, imageUrl, qty: Math.min(qty, 99) };
      if (qty <= 0) return lines.filter((line) => !same(line));
      return lines.some(same) ? lines.map((line) => (same(line) ? next : line)) : [...lines, next];
    });

  const emptyProfile: ViewerProfile = {
    name: db.viewerProfile?.name ?? db.viewer?.name ?? '',
    phone: db.viewerProfile?.phone || db.viewer?.phone || '',
    email: db.viewerProfile?.email || db.viewer?.email || '',
    addresses: db.viewerProfile?.addresses ?? [],
    selectedAddressId: db.viewerProfile?.selectedAddressId,
  };

  const updateViewerProfile: Store['updateViewerProfile'] = (patch) =>
    setDB((old) => ({
      ...old,
      viewerProfile: {
        name: old.viewerProfile?.name ?? old.viewer?.name ?? '',
        phone: old.viewerProfile?.phone || old.viewer?.phone || '',
        email: old.viewerProfile?.email || old.viewer?.email || '',
        addresses: old.viewerProfile?.addresses ?? [],
        selectedAddressId: old.viewerProfile?.selectedAddressId,
        ...patch,
      },
    }));

  const saveAddress: Store['saveAddress'] = (addr) =>
    setDB((old) => {
      const prev = old.viewerProfile ?? {
        name: '',
        phone: old.viewer?.phone || '',
        addresses: [],
      };
      const exists = prev.addresses.some((a) => a.id === addr.id);
      const nextList = exists
        ? prev.addresses.map((a) => (a.id === addr.id ? addr : a))
        : [...prev.addresses, addr];
      const normalized = addr.isDefault
        ? nextList.map((a) => ({ ...a, isDefault: a.id === addr.id }))
        : nextList.length === 1
          ? [{ ...nextList[0], isDefault: true }]
          : nextList;
      return {
        ...old,
        viewerProfile: {
          ...prev,
          addresses: normalized,
          selectedAddressId: addr.isDefault || !prev.selectedAddressId ? addr.id : prev.selectedAddressId,
        },
      };
    });

  const deleteAddress: Store['deleteAddress'] = (id) =>
    setDB((old) => {
      const prev = old.viewerProfile;
      if (!prev) return old;
      const nextList = prev.addresses.filter((a) => a.id !== id);
      const nextSelected = prev.selectedAddressId === id ? nextList[0]?.id : prev.selectedAddressId;
      return {
        ...old,
        viewerProfile: { ...prev, addresses: nextList, selectedAddressId: nextSelected },
      };
    });

  const selectAddress: Store['selectAddress'] = (id) =>
    setDB((old) => {
      const prev = old.viewerProfile ?? { name: '', phone: old.viewer?.phone || '', addresses: [] };
      return {
        ...old,
        viewerProfile: {
          ...prev,
          selectedAddressId: id,
          addresses: id ? prev.addresses.map((a) => ({ ...a, isDefault: a.id === id })) : prev.addresses,
        },
      };
    });

  const store: Store = {
    ready,
    data: db.current ? (db.accounts[db.current] ?? null) : null,
    lang: db.lang,
    t: translator(db.lang),
    notSaved: failed && queue.length > 0,
    setLang: (lang) => setDB((old) => ({ ...old, lang })),
    isViewer: !!db.viewer,
    viewerProfile: emptyProfile,
    updateViewerProfile,
    saveAddress,
    deleteAddress,
    selectAddress,
    cart: (db.viewer ? (db.carts?.[db.viewer.id] ?? (db.viewer.phone ? db.carts?.[db.viewer.phone] : undefined)) : db.guestCart) || [],
    setQty,
    clearShop: (shopId) => changeCart((lines) => lines.filter((line) => line.shopId !== shopId)),
    startLogin,
    confirmCode,
    startGoogleLogin,
    hasLocalShop: (phone) => !!db.accounts[phone]?.shop,
    createShop,
    logout,
    update,
  };

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore needs StoreProvider');
  return store;
}

/** For screens that are only reachable after shop setup. */
export function useShop() {
  const store = useStore();
  const data = store.data;
  return { ...store, data: data as ShopData & { shop: Shop }, hasShop: !!data?.shop };
}
