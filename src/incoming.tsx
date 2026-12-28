// Orders sent to the logged-in shop, and what nearby buyers are asking it for. Checked every
// few seconds while the app is open; the phone buzzes when something new arrives.
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';

import { Incoming, incomingRequests, online, ShopOrder, shopOrders } from './backend';
import { useStore } from './store';

const IncomingContext = createContext<{ requests: Incoming[]; orders: ShopOrder[]; reload: () => Promise<void> }>({
  requests: [],
  orders: [],
  reload: async () => {},
});

export function IncomingProvider({ children }: { children: ReactNode }) {
  const { data, isViewer } = useStore();
  const shopId = online && !isViewer ? data?.shop?.id : undefined;
  // Only shops that buyers can see, and that have a location, receive requests.
  const listening = !!shopId && !!data?.shop?.visible && data.shop.lat !== undefined;
  const [requests, setRequests] = useState<Incoming[]>([]);
  // Kept with the shop's ID, so another login on this phone never sees these phone numbers.
  const [orders, setOrders] = useState<{ shopId: string; list: ShopOrder[] }>();
  const seen = useRef(new Set<string>());

  const buzzIfNew = (ids: string[]) => {
    if (ids.some((id) => !seen.current.has(id))) Vibration.vibrate();
    ids.forEach((id) => seen.current.add(id));
  };

  const reload = useCallback(async () => {
    if (!shopId) return;
    await Promise.all([
      shopOrders().then(
        (list) => {
          buzzIfNew(list.filter((order) => order.status === 'new').map((order) => order.id));
          setOrders({ shopId, list });
        },
        (problem) => console.warn('Could not check for orders', problem),
      ),
      listening &&
        incomingRequests().then(
          (list) => {
            buzzIfNew(list.map((request) => request.id));
            setRequests(list);
          },
          (problem) => console.warn('Could not check for requests', problem),
        ),
    ]);
  }, [shopId, listening]);

  useEffect(() => {
    if (!shopId) return;
    const first = setTimeout(reload, 1000);
    const timer = setInterval(reload, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [shopId, reload]);

  const value = {
    requests: listening ? requests : [],
    orders: orders && orders.shopId === shopId ? orders.list : [],
    reload,
  };
  return <IncomingContext.Provider value={value}>{children}</IncomingContext.Provider>;
}

export const useIncoming = () => useContext(IncomingContext);
