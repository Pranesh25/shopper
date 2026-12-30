// Orders & live requests sent to the logged-in shop.
// Uses Supabase Realtime Broadcast for instant Uber-style alerts + polling fallback + Expo push registration.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Incoming, incomingRequests, online, ShopOrder, shopOrders, supabase } from './backend';
import { attachNotificationTapListener, clearPushToken, syncPushToken } from './notifications';
import { useStore } from './store';

type LiveAlert = {
  id: string;
  word: string;
  distanceKm: number | null;
};

const IncomingContext = createContext<{ requests: Incoming[]; orders: ShopOrder[]; reload: () => Promise<void> }>({
  requests: [],
  orders: [],
  reload: async () => {},
});

export function IncomingProvider({ children }: { children: ReactNode }) {
  const { data, isViewer, t } = useStore();
  const { top } = useSafeAreaInsets();
  const signedIn = online && (!!data?.shop?.id || isViewer);
  const shopId = online && !isViewer ? data?.shop?.id : undefined;
  // Only shops that buyers can see, and that have a location, receive live requests.
  const listening = !!shopId && !!data?.shop?.visible && data.shop.lat !== undefined;

  const [requests, setRequests] = useState<Incoming[]>([]);
  // Kept with the shop's ID, so another login on this phone never sees these phone numbers.
  const [orders, setOrders] = useState<{ shopId: string; list: ShopOrder[] }>();
  const [alert, setAlert] = useState<LiveAlert | null>(null);
  const seen = useRef(new Set<string>());
  const initialized = useRef(false);
  const alertTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showLiveAlert = useCallback((next: LiveAlert) => {
    setAlert(next);
    if (alertTimer.current) clearTimeout(alertTimer.current);
    alertTimer.current = setTimeout(() => setAlert(null), 9000);
  }, []);

  const notifyIfNew = useCallback(
    (list: Incoming[]) => {
      const fresh = list.filter((req) => !seen.current.has(req.id));
      list.forEach((req) => seen.current.add(req.id));
      if (fresh.length === 0) return;
      if (initialized.current) {
        Vibration.vibrate([0, 220, 140, 220]);
        const newest = fresh[0];
        showLiveAlert({ id: newest.id, word: newest.word, distanceKm: newest.distance });
      }
      initialized.current = true;
    },
    [showLiveAlert],
  );

  const reload = useCallback(async () => {
    if (!shopId) return;
    await Promise.all([
      shopOrders().then(
        (list) => {
          const freshOrders = list.filter((order) => order.status === 'new' && !seen.current.has(order.id));
          list.filter((order) => order.status === 'new').forEach((order) => seen.current.add(order.id));
          if (freshOrders.length > 0 && initialized.current) Vibration.vibrate();
          setOrders({ shopId, list });
        },
        (problem) => console.warn('Could not check for orders', problem),
      ),
      listening &&
        incomingRequests().then(
          (list) => {
            notifyIfNew(list);
            setRequests(list);
          },
          (problem) => console.warn('Could not check for requests', problem),
        ),
    ]);
  }, [shopId, listening, notifyIfNew]);

  // Register Expo push token while signed in; clear on sign-out.
  useEffect(() => {
    const detach = attachNotificationTapListener();
    if (signedIn) {
      void syncPushToken();
    } else {
      void clearPushToken();
    }
    return detach;
  }, [signedIn, shopId]);

  // Polling fallback (every 8s) so requests still arrive even if a socket briefly drops.
  useEffect(() => {
    if (!shopId) {
      initialized.current = false;
      return;
    }
    const first = setTimeout(reload, 800);
    const timer = setInterval(reload, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [shopId, reload]);

  // Instant Supabase Realtime Broadcast channel for Uber-style zero-latency seller alerts.
  useEffect(() => {
    if (!listening || !shopId || !supabase) return;
    const channel = supabase
      .channel(`dispatch-shop:${shopId}`)
      .on('broadcast', { event: 'new_request' }, ({ payload }) => {
        Vibration.vibrate([0, 220, 140, 220]);
        if (payload?.requestId && payload?.word) {
          seen.current.add(String(payload.requestId));
          showLiveAlert({
            id: String(payload.requestId),
            word: String(payload.word),
            distanceKm: payload.distanceKm === null || payload.distanceKm === undefined ? null : Number(payload.distanceKm),
          });
        }
        void reload();
      })
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [listening, shopId, reload, showLiveAlert]);

  useEffect(() => {
    return () => {
      if (alertTimer.current) clearTimeout(alertTimer.current);
    };
  }, []);

  const value = {
    requests: listening ? requests : [],
    orders: orders && orders.shopId === shopId ? orders.list : [],
    reload,
  };

  return (
    <IncomingContext.Provider value={value}>
      {children}
      {alert && (
        <View style={[own.bannerWrap, { top: Math.max(10, top + 6) }]} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setAlert(null);
              router.push('/requests');
            }}
            style={own.banner}
          >
            <View style={own.iconDot}>
              <Ionicons name="radio" size={18} color="#fff" />
            </View>
            <View style={own.body}>
              <Text style={own.kicker}>{t('liveAlertTitle')}</Text>
              <Text style={own.title} numberOfLines={1}>
                {alert.distanceKm !== null
                  ? `${alert.word} · ${alert.distanceKm.toFixed(1)} km`
                  : alert.word}
              </Text>
            </View>
            <Text style={own.action}>{t('liveAlertOpen')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('cancel')}
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                setAlert(null);
              }}
            >
              <Ionicons name="close" size={18} color="#9ca3af" />
            </Pressable>
          </Pressable>
        </View>
      )}
    </IncomingContext.Provider>
  );
}

export const useIncoming = () => useContext(IncomingContext);

const own = StyleSheet.create({
  bannerWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 999,
    alignItems: 'center',
  },
  banner: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#111827',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#22c55e',
    elevation: 16,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  iconDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0c831f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 1 },
  kicker: { color: '#4ade80', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  title: { color: '#fff', fontSize: 15, fontWeight: '800' },
  action: { color: '#22c55e', fontSize: 12, fontWeight: '800' },
});
