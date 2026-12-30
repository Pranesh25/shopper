import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Keyboard,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  askShops,
  cancelRequest,
  DispatchState,
  expandRequestWave,
  findShops,
  FoundShop,
  isOpen,
  Offer,
  online,
  OrderStatus,
  requestOffers,
  selectRequestOffer,
  supabase,
} from '../backend';
import { discountPercent, safeColor, slugify, softTint } from '../brand';
import { AddButton, CartBar } from '../cart';
import { ITEM_CATEGORIES, SERVICE_CATEGORIES, SubCategory } from '../categories';
import { canSellOnline } from '../compliance';
import { Coords, currentPosition } from '../location';
import { money } from '../logic';
import { HoldConfirmButton, OriginMenu, ProgressButton, Skeleton, SkeletonHandoff } from '../motion';
import { statusText, useMyOrders } from '../orders';
import { prefixScore, rankSuggestions, SearchSuggestions, Suggestion } from '../search';
import { ShopMap } from '../shop-map';
import { useStore } from '../store';
import { ShopType, shopTypes, templates } from '../templates';
import { Button, Card, Chips, colors, Failure, Heading, Muted, Row, styles } from '../ui';
import { useNow } from '../use-now';
import { ViewerNav } from '../viewer-nav';
import { readSearch, Search } from '../words';

const reason = (problem: unknown) => String((problem as { message?: string })?.message ?? problem);

const OBSIDIAN = '#111827';
const BLINKIT_GREEN = '#0c831f';

type QuickFilter = 'all' | 'kirana' | 'fruits' | 'dairy' | 'barber' | 'repair' | 'pharmacy';

const CATEGORY_TILES: {
  value: QuickFilter;
  label: string;
  hi: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  tint: string;
}[] = [
  { value: 'all', label: 'All', hi: 'सभी', icon: 'grid', bg: '#111827', tint: '#ffffff' },
  { value: 'kirana', label: 'Kirana', hi: 'किराना', icon: 'basket', bg: '#fef3c7', tint: '#b45309' },
  { value: 'fruits', label: 'Produce', hi: 'फल-सब्ज़ी', icon: 'nutrition', bg: '#dcfce7', tint: '#15803d' },
  { value: 'dairy', label: 'Dairy', hi: 'डेयरी', icon: 'water', bg: '#dbeafe', tint: '#1d4ed8' },
  { value: 'barber', label: 'Salon', hi: 'सैलून', icon: 'cut', bg: '#fce7f3', tint: '#be185d' },
  { value: 'repair', label: 'Repair', hi: 'रिपेयर', icon: 'construct', bg: '#f3e8ff', tint: '#7e22ce' },
  { value: 'pharmacy', label: 'Health', hi: 'दवा', icon: 'medkit', bg: '#fee2e2', tint: '#b91c1c' },
];

const orderProgress = (status: OrderStatus) => {
  if (status === 'new') return 1;
  if (status === 'accepted') return 2;
  if (status === 'ready' || status === 'out_for_delivery') return 3;
  if (status === 'done') return 4;
  return 0;
};

/** Ola/Uber map-first hero + Blinkit instant-commerce bottom sheet discovery experience. */
export default function Browse() {
  const { t, lang, logout, isViewer, data, cart, setLang, viewerProfile, selectAddress } = useStore();
  const { bottom, top } = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [text, setText] = useState('');
  const [search, setSearch] = useState<Search | null>(null);
  const [chosen, setChosen] = useState<ShopType>();
  const [at, setAt] = useState<Coords>();
  const [locating, setLocating] = useState(true);
  const [result, setResult] = useState<{ search: Search | null; shops?: FoundShop[]; error?: string }>();
  const [request, setRequest] = useState<{ search: Search; state?: DispatchState; sending?: boolean; error?: string }>();
  const [replies, setReplies] = useState<{ id: string; offers: Offer[] }>();
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [selectedSubCat, setSelectedSubCat] = useState<SubCategory | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [catFilterQuery, setCatFilterQuery] = useState('');
  const [mapMode, setMapMode] = useState<'compact' | 'split' | 'expanded'>('split');
  const [mapHidden, setMapHidden] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picked, setPicked] = useState<string>();
  const { orders } = useMyOrders();
  const now = useNow();

  const isGuest = !isViewer && !data;
  const selectedAddr = viewerProfile.addresses.find((a) => a.id === viewerProfile.selectedAddressId) ?? viewerProfile.addresses.find((a) => a.isDefault);

  const mapHeight = useMemo(() => {
    const clamped = Math.max(520, Math.min(windowHeight, 920));
    if (mapMode === 'expanded') return Math.round(clamped * 0.56);
    if (mapMode === 'compact') return Math.max(138, top + 64);
    return Math.round(clamped * 0.34);
  }, [mapMode, windowHeight, top]);

  const targetMapHeight = mapHidden ? 0 : mapHeight;
  const [mapAnim] = useState(() => new Animated.Value(targetMapHeight));
  const lastScrollY = useRef(0);
  const hiddenRef = useRef(false);
  const scrollLockUntil = useRef(0);

  useEffect(() => {
    Animated.timing(mapAnim, {
      toValue: targetMapHeight,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [mapAnim, targetMapHeight]);

  const setMapVisibility = useCallback((hide: boolean) => {
    if (hiddenRef.current === hide) return;
    hiddenRef.current = hide;
    scrollLockUntil.current = Date.now() + 500;
    setMapHidden(hide);
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = Math.max(0, event.nativeEvent.contentOffset.y);
      const delta = y - lastScrollY.current;
      lastScrollY.current = y;

      // Ignore synthetic scroll shifts triggered by the map collapsing/expanding.
      if (Date.now() < scrollLockUntil.current) return;

      // Swipe up (scrolling down into results) → hide map swiftly so full screen is yours.
      if (!hiddenRef.current && y > 32 && delta > 8) {
        setMapVisibility(true);
        return;
      }

      // Only reveal automatically once scrolled all the way back to the very top.
      if (hiddenRef.current && y <= 2 && delta < -2) {
        setMapVisibility(false);
      }
    },
    [setMapVisibility],
  );

  const locate = useCallback(
    () =>
      currentPosition()
        .then(setAt, (problem) => console.warn('No location', problem))
        .finally(() => setLocating(false)),
    [],
  );

  useEffect(() => {
    void locate();
  }, [locate]);

  const submit = () => {
    Keyboard.dismiss();
    setChosen(undefined);
    setPicked(undefined);
    const parsed = readSearch(text);
    setSearch(parsed);
    setAttempt((n) => n + 1);
    // Uber-style: keep the map OPEN on search so buyers see all nearby matching shops on the map + list below.
    hiddenRef.current = false;
    setMapHidden(false);
    setMapMode(parsed ? 'expanded' : 'split');
  };

  useFocusEffect(
    useCallback(() => {
      let stale = false;
      const filterKind = (list: FoundShop[]) => (search?.shopKind ? list.filter((s) => s.type === search.type) : list);
      if (!online) {
        setResult({ search, shops: [] });
        return;
      }
      const queryTerms = search?.shopKind ? [] : (search?.terms ?? []);
      findShops(queryTerms, at).then(
        (shops) => {
          if (stale) return;
          setResult({ search, shops: filterKind(shops) });
        },
        (problem) => {
          if (stale) return;
          console.warn('Could not load shops', reason(problem));
          setResult({ search, error: reason(problem) });
        },
      );
      return () => {
        stale = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- "attempt" asks for a fresh load
    }, [search, at, attempt]),
  );

  const loaded = result && result.search === search ? result : undefined;
  const item = search && !search.shopKind ? search : null;
  const askType = item ? (chosen ?? item.type ?? loaded?.shops?.find((s) => s.matches.length)?.type) : undefined;

  const sent = request && request.search === search ? request : undefined;
  const dispatch = sent?.state;
  const requestId = dispatch?.id;
  const isSearchingLive = dispatch?.status === 'searching';

  const startLiveSearch = useCallback(async () => {
    if (!item || !askType || !at || !isViewer) return;
    setRequest({ search: item, sending: true });
    try {
      const next = await askShops(item.word, item.terms, askType, at);
      setRequest({ search: item, state: next });
    } catch (problem) {
      setRequest({ search: item, error: reason(problem) });
    }
  }, [item, askType, at, isViewer]);

  const stopLiveSearch = useCallback(async () => {
    if (!requestId || !item) return;
    setDispatchBusy(true);
    try {
      const next = await cancelRequest(requestId);
      setRequest({ search: item, state: next });
    } catch (problem) {
      console.warn('Could not cancel request', problem);
    } finally {
      setDispatchBusy(false);
    }
  }, [requestId, item]);

  const widenLiveSearch = useCallback(async () => {
    if (!requestId || !item) return;
    setDispatchBusy(true);
    try {
      const next = await expandRequestWave(requestId);
      setRequest({ search: item, state: next });
    } catch (problem) {
      console.warn('Could not expand wave', problem);
    } finally {
      setDispatchBusy(false);
    }
  }, [requestId, item]);

  const chooseOffer = useCallback(
    async (shopId: string) => {
      setPicked(shopId);
      hiddenRef.current = false;
      setMapHidden(false);
      setMapMode('expanded');
      if (requestId && item && isSearchingLive) {
        try {
          const next = await selectRequestOffer(requestId, shopId);
          setRequest({ search: item, state: next });
        } catch (problem) {
          console.warn('Could not mark offer selected', problem);
        }
      }
    },
    [requestId, item, isSearchingLive],
  );

  // Instant Supabase Realtime Broadcast for offers + 5s polling fallback.
  useFocusEffect(
    useCallback(() => {
      if (!requestId) return;
      let stale = false;
      const check = () =>
        requestOffers(requestId).then(
          (nextOffers) => !stale && setReplies({ id: requestId, offers: nextOffers }),
          (problem) => console.warn('Could not check for replies', problem),
        );
      void check();
      const timer = setInterval(check, 5000);
      const channel = supabase
        ? supabase
            .channel(`dispatch-request:${requestId}`)
            .on('broadcast', { event: 'new_offer' }, () => {
              void check();
            })
            .subscribe()
        : null;
      return () => {
        stale = true;
        clearInterval(timer);
        if (channel && supabase) void supabase.removeChannel(channel);
      };
    }, [requestId]),
  );

  // Uber-style auto-expanding wave timer: every 25s step radius wider (1 -> 3 -> 5 -> 10 km).
  useEffect(() => {
    if (!requestId || !item || !isSearchingLive || !dispatch || dispatch.wave >= 4) return;
    let stale = false;
    const timer = setTimeout(() => {
      expandRequestWave(requestId).then(
        (next) => !stale && setRequest({ search: item, state: next }),
        (problem) => console.warn('Auto wave expand failed', problem),
      );
    }, 25000);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [requestId, item, isSearchingLive, dispatch]);

  const timeLeftLabel = (() => {
    if (!dispatch?.expiresAt) return '';
    const secs = Math.max(0, Math.round((Date.parse(dispatch.expiresAt) - now) / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  })();

  const offers = replies && replies.id === requestId ? replies.offers : [];
  const shops = loaded?.shops?.filter((shop) => !offers.some((offer) => offer.shopId === shop.id));
  const label = (type: ShopType) => templates[type].label[lang === 'hi' ? 1 : 0];
  const away = (distance: number | null) => (distance === null ? '' : t('kmAway', { n: distance }));
  const distanceBadge = (distance: number | null) => {
    if (distance === null) return '';
    if (distance < 1) return `${Math.max(100, Math.round((distance * 1000) / 100) * 100)} m`;
    return `${distance.toFixed(distance < 10 ? 1 : 0)} km`;
  };
  const etaBadge = (shop: FoundShop) => {
    if (shop.deliveryEta) return shop.deliveryEta;
    if (shop.distance !== null) {
      const mins = Math.max(8, Math.round(shop.distance * 7 + 5));
      return `${mins} min`;
    }
    return shop.offersDelivery ? t('delivery') : t('pickupOnly');
  };
  const openShop = (shop: { id: string; slug?: string | null }) =>
    router.push(shop.slug ? `/s/${shop.slug}` : `/view-shop/${shop.id}`);

  const havingIt =
    search && at
      ? [...offers.map((o) => o.shopId), ...(shops ?? []).filter((s) => s.matches.length).map((s) => s.id)].slice(0, 5)
      : [];
  const main = picked && havingIt.includes(picked) ? picked : havingIt[0];
  const route = (id: string) => (id === main ? ('main' as const) : havingIt.includes(id) ? ('other' as const) : undefined);
  const itemName = search ? search.word.charAt(0).toUpperCase() + search.word.slice(1) : '';

  const allSubCategories = useMemo(() => [...ITEM_CATEGORIES, ...SERVICE_CATEGORIES], []);
  const filterModalItems = useMemo(() => {
    const q = catFilterQuery.trim().toLowerCase();
    const matchesQ = (c: SubCategory) =>
      !q || c.label[0].toLowerCase().includes(q) || c.label[1].toLowerCase().includes(q) || c.id.toLowerCase().includes(q);
    return {
      items: ITEM_CATEGORIES.filter(matchesQ),
      services: SERVICE_CATEGORIES.filter(matchesQ),
    };
  }, [catFilterQuery]);

  const applySubCategory = (cat: SubCategory | null) => {
    setSelectedSubCat(cat);
    setQuickFilter('all');
    setFilterOpen(false);
    setCatFilterQuery('');
    setPicked(undefined);
    if (cat) {
      setText(cat.label[lang === 'hi' ? 1 : 0]);
      setSearch({
        word: cat.label[0].toLowerCase(),
        terms: templates[cat.type].keywords,
        type: cat.type,
        shopKind: true,
      });
      hiddenRef.current = false;
      setMapHidden(false);
      setMapMode('expanded');
    } else {
      setText('');
      setSearch(null);
      hiddenRef.current = false;
      setMapHidden(false);
      setMapMode('split');
    }
    setAttempt((n) => n + 1);
  };

  const visibleShops = shops
    ?.map((shop) => {
      if (selectedSubCat) {
        const sellsMatch =
          shop.sells.toLowerCase().includes(selectedSubCat.label[0].toLowerCase()) ||
          shop.sells.toLowerCase().includes(selectedSubCat.label[1].toLowerCase()) ||
          shop.sells.toLowerCase().includes(selectedSubCat.id.toLowerCase());
        if (!sellsMatch && shop.type !== selectedSubCat.type) return { shop, score: -1 };
      } else {
        if (quickFilter === 'fruits' && shop.type !== 'fruits') return { shop, score: -1 };
        if (quickFilter === 'kirana' && shop.type !== 'kirana') return { shop, score: -1 };
        if (quickFilter === 'dairy' && shop.type !== 'dairy') return { shop, score: -1 };
        if (quickFilter === 'barber' && shop.type !== 'barber' && shop.type !== 'spa') return { shop, score: -1 };
        if (quickFilter === 'repair' && shop.type !== 'repair') return { shop, score: -1 };
        if (quickFilter === 'pharmacy' && shop.type !== 'pharmacy') return { shop, score: -1 };
      }

      if (search?.shopKind && shop.type === search.type) {
        return { shop, score: 0 };
      }

      const q = text.trim().toLowerCase();
      if (!q) return { shop, score: 0 };
      const candidates = [
        shop.name,
        shop.slug ?? '',
        shop.sells ?? '',
        label(shop.type),
        ...shop.matches.flatMap((m) => [m.name, m.brand ?? '']),
      ];
      const scores = candidates.map((c) => prefixScore(c, q)).filter((s) => s >= 0);
      if (scores.length) return { shop, score: Math.min(...scores) };
      if (shop.matches.length > 0) return { shop, score: 1 };
      return { shop, score: -1 };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => {
      // Nearest first (like Uber), then best match score, then name.
      const da = a.shop.distance ?? Number.POSITIVE_INFINITY;
      const db = b.shop.distance ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return a.score - b.score || a.shop.name.localeCompare(b.shop.name);
    })
    .map((entry) => entry.shop);

  // Live prefix suggestions: SHOP CATEGORIES FIRST (e.g. typing "m" -> Medical / Pharmacy), then stores & products.
  const searchSuggestions = useMemo(() => {
    const q = text.trim();
    if (!q) return [];
    const catSuggestions: Suggestion[] = allSubCategories
      .filter((cat) => {
        const scoreEn = prefixScore(cat.label[0], q);
        const scoreHi = prefixScore(cat.label[1], q);
        const kwMatch = templates[cat.type].keywords.some((kw) => prefixScore(kw, q) >= 0);
        return scoreEn >= 0 || scoreHi >= 0 || kwMatch;
      })
      .slice(0, 4)
      .map((cat) => ({
        id: `cat-${cat.id}`,
        label: cat.label[lang === 'hi' ? 1 : 0],
        subtitle: t('shopCategoryTag'),
        icon: cat.icon,
        onSelect: () => {
          Keyboard.dismiss();
          setSelectedSubCat(cat);
          setQuickFilter('all');
          setFilterOpen(false);
          setCatFilterQuery('');
          setPicked(undefined);
          setText(cat.label[lang === 'hi' ? 1 : 0]);
          setSearch({
            word: cat.label[0].toLowerCase(),
            terms: templates[cat.type].keywords,
            type: cat.type,
            shopKind: true,
          });
          setMapHidden(false);
          setMapMode('expanded');
          setAttempt((n) => n + 1);
        },
      }));

    const storeSuggestions: Suggestion[] = (loaded?.shops ?? shops ?? []).map((shop) => ({
      id: `store-${shop.id}`,
      label: shop.name,
      subtitle: `${label(shop.type)} · @${shop.slug || slugify(shop.name)}`,
      icon: 'storefront-outline',
      onSelect: () => {
        setText(shop.name);
        openShop(shop);
      },
    }));
    const productPool = (loaded?.shops ?? []).flatMap((shop) =>
      shop.matches.map((m) => ({
        id: `${shop.id}-${m.name}`,
        shopId: shop.id,
        shopSlug: shop.slug,
        shopName: shop.name,
        name: m.name,
        price: m.price,
      })),
    );
    const productSuggestions: Suggestion[] = productPool.map((p) => ({
      id: `prod-${p.id}`,
      label: p.name,
      subtitle: `${p.shopName} · ${money(p.price)}`,
      icon: 'pricetag-outline',
        onSelect: () => {
          Keyboard.dismiss();
          setText(p.name);
          setSelectedSubCat(null);
          setSearch(readSearch(p.name));
          setMapHidden(false);
          setMapMode('expanded');
        },
    }));
    return [...catSuggestions, ...rankSuggestions([...storeSuggestions, ...productSuggestions], q, 5)].slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, loaded, data, lang, allSubCategories]);

  // Blinkit-style 2-column quick-add grid derived from matching products.
  const quickMatches = useMemo(
    () =>
      (visibleShops ?? [])
        .filter((shop) => shop.sellMode === undefined || canSellOnline(shop))
        .flatMap((shop) =>
        shop.matches.map((match) => ({
          shopId: shop.id,
          shopName: shop.name,
          shopSlug: shop.slug || slugify(shop.name),
          shopType: shop.type,
          accent: safeColor(shop.brandColor),
          eta: etaBadge(shop),
          ...match,
        })),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleShops],
  );

  const suggestions = lang === 'hi' ? ['दूध', 'सेब', 'आलू', 'हेयरकट'] : ['milk', 'apple', 'potato', 'haircut'];

  const resetFilters = () => {
    setText('');
    setSearch(null);
    setQuickFilter('all');
    hiddenRef.current = false;
    setMapHidden(false);
    setMapMode('split');
  };

  const fallbackImage = (type: ShopType) => {
    if (type === 'dairy') return require('../../images/crops/milk-dairy.jpg');
    if (type === 'fruits') return require('../../images/crops/fruits.jpg');
    if (type === 'kirana') return require('../../images/crops/grocery.jpg');
    return require('../../images/crops/shop.jpg');
  };

  const pins = [
    ...offers.flatMap((o) =>
      o.lat === null || o.lng === null
        ? []
        : [{
            id: o.shopId,
            lat: o.lat,
            lng: o.lng,
            title: o.name,
            subtitle: money(o.price),
            badge: money(o.price),
            highlight: true,
            route: route(o.shopId),
          }],
    ),
    ...(visibleShops ?? []).flatMap((s) =>
      s.lat === null || s.lng === null
        ? []
        : [{
            id: s.id,
            lat: s.lat,
            lng: s.lng,
            title: s.name,
            subtitle: s.matches[0] ? money(s.matches[0].price) : label(s.type),
            color: safeColor(s.brandColor),
            badge: s.matches[0]
              ? [distanceBadge(s.distance), money(s.matches[0].price)].filter(Boolean).join(' · ')
              : (distanceBadge(s.distance) || s.name.split(' ')[0]),
            highlight: s.id === picked,
            route: route(s.id),
          }],
    ),
  ];

  const activeOrders = isViewer
    ? orders
        .filter((order) => isOpen(order.status) || (order.status === 'declined' && now - order.at < 2 * 3600000))
        .slice(0, 2)
    : [];

  const cycleMap = () => {
    if (hiddenRef.current) {
      setMapVisibility(false);
      setMapMode('split');
      return;
    }
    setMapMode((mode) => (mode === 'split' ? 'expanded' : 'split'));
  };

  return (
    <View style={own.root}>
      {/* OLA/UBER HERO: Full-bleed interactive map that hides on scroll down and returns on scroll up */}
      <Animated.View style={[own.mapHero, { height: mapAnim }]}>
        <ShopMap center={at} pins={pins} onOpen={(id) => router.push(`/view-shop/${id}`)} />

        <LinearGradient
          colors={['rgba(17,24,39,0.28)', 'rgba(17,24,39,0)']}
          style={own.topScrim}
          pointerEvents="none"
        />

        {/* Bottom-right Uber/Ola map FABs */}
        <View style={own.mapFabs}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('useLocation')}
            onPress={() => {
              setLocating(true);
              void locate();
            }}
            style={({ pressed }) => [own.fab, pressed && styles.pressed]}
          >
            <Ionicons name="locate" size={18} color={OBSIDIAN} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={cycleMap}
            style={({ pressed }) => [own.fabPill, pressed && styles.pressed]}
          >
            <Ionicons name={mapMode === 'expanded' ? 'list' : 'map'} size={15} color={OBSIDIAN} />
            <Text style={own.fabText}>{t(mapMode === 'expanded' ? 'showCatalog' : 'showFullMap')}</Text>
          </Pressable>
        </View>
      </Animated.View>

      {/* Persistent floating top controls: stay clear of the status bar whether map is shown or hidden */}
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={[own.floatingTop, mapHidden && own.floatingTopSolid]}
        pointerEvents="box-none"
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => setPickerOpen(true)}
          style={({ pressed }) => [own.locationPill, pressed && styles.pressed]}
        >
          <View style={own.liveDot} />
          <View style={own.locTextWrap}>
            <Text style={own.locLabel} numberOfLines={1}>
              {selectedAddr ? selectedAddr.label : locating ? t('locating') : at ? t('nearbyShops') : t('useLocation')}
            </Text>
            {!!loaded?.shops && (
              <Text style={own.locSub}>{t('shopsCount', { n: loaded.shops.length })}</Text>
            )}
          </View>
          <Ionicons name="chevron-down" size={14} color="#d1d5db" />
        </Pressable>

        <View style={own.topActions}>
          {mapHidden && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('showFullMap')}
              onPress={() => {
                setMapVisibility(false);
              }}
              style={({ pressed }) => [own.circleBtn, pressed && styles.pressed]}
            >
              <Ionicons name="map-outline" size={17} color={OBSIDIAN} />
            </Pressable>
          )}
          <OriginMenu
            accessibilityLabel="Menu"
            triggerStyle={own.circleBtn}
            items={[
              {
                label: lang === 'en' ? 'हिंदी में देखें' : 'Switch to English',
                icon: 'language-outline',
                onPress: () => setLang(lang === 'en' ? 'hi' : 'en'),
              },
              ...(isViewer
                ? [
                    { label: t('myOrders'), icon: 'receipt-outline' as const, onPress: () => router.push('/my-orders') },
                    { label: t('mySettings'), icon: 'person-outline' as const, onPress: () => router.push('/profile') },
                  ]
                : []),
              ...(search || text.trim()
                ? [{ label: t('clearFilter'), icon: 'refresh-outline' as const, onPress: resetFilters }]
                : []),
              ...(!isGuest
                ? [{ label: t('logout'), icon: 'log-out-outline' as const, danger: true, onPress: logout }]
                : []),
            ]}
          >
            <Ionicons name="ellipsis-vertical" size={17} color={OBSIDIAN} />
          </OriginMenu>

          {isGuest ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/login')}
              style={({ pressed }) => [own.authPill, pressed && styles.pressed]}
            >
              <Ionicons name="person" size={14} color="#fff" />
              <Text style={own.authPillText}>{t('signIn')}</Text>
            </Pressable>
          ) : data?.shop ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/shop')}
              style={({ pressed }) => [own.authPill, pressed && styles.pressed]}
            >
              <Ionicons name="storefront" size={14} color="#fff" />
              <Text style={own.authPillText}>{t('shop')}</Text>
            </Pressable>
          ) : data ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/setup')}
              style={({ pressed }) => [own.authPill, pressed && styles.pressed]}
            >
              <Ionicons name="storefront" size={14} color="#fff" />
              <Text style={own.authPillText}>{t('setupTitle')}</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('myOrders')}
                onPress={() => router.push('/my-orders')}
                style={({ pressed }) => [own.circleBtn, pressed && styles.pressed]}
              >
                <Ionicons name="receipt-outline" size={18} color={OBSIDIAN} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('mySettings')}
                onPress={() => router.push('/profile')}
                style={({ pressed }) => [own.circleBtn, pressed && styles.pressed]}
              >
                <Ionicons name="person-outline" size={18} color={OBSIDIAN} />
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>

      {/* BLINKIT BOTTOM SHEET: Instant search, icon tiles, fast picks, quick-add grid, branded stores */}
      <View style={[own.sheet, mapHidden && own.sheetFlat]}>
        <Pressable accessibilityRole="button" onPress={cycleMap} style={own.grabWrap}>
          <View style={own.grabHandle} />
        </Pressable>

        {/* Sticky Search Bar + Category Filter Button inside Sheet */}
        <View style={own.searchWrap}>
          <View style={own.searchRow}>
            <View style={own.searchBar}>
              <Ionicons name="search" size={19} color={OBSIDIAN} />
              <TextInput
                accessibilityLabel={t('searchHint')}
                placeholder={t('searchHint')}
                placeholderTextColor="#6b7280"
                style={own.input}
                value={text}
                onChangeText={(value) => {
                  setText(value);
                  if (!value) {
                    setSearch(null);
                    setSelectedSubCat(null);
                  }
                }}
                onSubmitEditing={submit}
                returnKeyType="search"
                autoCorrect={false}
              />
              {!!text && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('clear')}
                  hitSlop={10}
                  onPress={() => {
                    setText('');
                    setSearch(null);
                    setSelectedSubCat(null);
                    setPicked(undefined);
                    hiddenRef.current = false;
                    setMapHidden(false);
                    setMapMode('split');
                  }}
                >
                  <Ionicons name="close-circle" size={20} color="#6b7280" />
                </Pressable>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('allCategories')}
              onPress={() => setFilterOpen(true)}
              style={({ pressed }) => [
                own.filterBtn,
                (selectedSubCat || quickFilter !== 'all') && own.filterBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="options-outline"
                size={20}
                color={selectedSubCat || quickFilter !== 'all' ? '#fff' : OBSIDIAN}
              />
            </Pressable>
          </View>
          {selectedSubCat && (
            <View style={own.activeFilterRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => applySubCategory(null)}
                style={own.activeFilterChip}
              >
                <Ionicons name={selectedSubCat.icon} size={13} color={BLINKIT_GREEN} />
                <Text style={own.activeFilterText}>{selectedSubCat.label[lang === 'hi' ? 1 : 0]}</Text>
                <Ionicons name="close" size={14} color={BLINKIT_GREEN} />
              </Pressable>
            </View>
          )}
          {searchSuggestions.length > 0 && (
            <View style={own.suggestDropdown}>
              <SearchSuggestions items={searchSuggestions} query={text} />
            </View>
          )}
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={[own.sheetBody, { paddingBottom: (cart.length ? 186 : 108) + bottom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          scrollEventThrottle={16}
          onScroll={handleScroll}
          refreshControl={<RefreshControl refreshing={false} onRefresh={() => setAttempt((n) => n + 1)} />}
        >
          {/* Quick Suggestion Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.suggestRow}>
            {suggestions.map((term) => (
              <Pressable
                key={term}
                accessibilityRole="button"
                onPress={() => {
                  setText(term);
                  setSelectedSubCat(null);
                  setSearch(readSearch(term));
                  hiddenRef.current = false;
                  setMapHidden(false);
                  setMapMode('expanded');
                }}
                style={({ pressed }) => [own.suggestPill, pressed && styles.pressed]}
              >
                <Ionicons name="trending-up" size={12} color={BLINKIT_GREEN} />
                <Text style={own.suggestText}>{term}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* UBER/BLINKIT Live Active Order Tracker */}
          {activeOrders.map((order) => {
            const step = orderProgress(order.status);
            return (
              <Pressable
                key={order.id}
                accessibilityRole="button"
                onPress={() => router.push('/my-orders')}
                style={({ pressed }) => [own.liveOrderCard, pressed && styles.pressed]}
              >
                <View style={own.liveOrderTop}>
                  <View style={own.liveOrderBadge}>
                    <View style={own.liveOrderDot} />
                    <Text style={own.liveOrderLabel}>{t('trackOrder')}</Text>
                  </View>
                  <Text style={own.liveOrderEta}>{t(order.fulfillment === 'delivery' ? 'delivery' : 'pickup')}</Text>
                </View>
                <Text style={own.liveOrderTitle}>{t('yourOrder', { shop: order.shopName })}</Text>
                <Text style={own.liveOrderSub}>{t(statusText[order.status])}</Text>
                <View style={own.progressTrack}>
                  {[1, 2, 3, 4].map((idx) => (
                    <View
                      key={idx}
                      style={[
                        own.progressSeg,
                        { backgroundColor: idx <= step ? '#22c55e' : 'rgba(255,255,255,0.18)' },
                      ]}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}

          {/* Blinkit-style Squircle Category Tiles */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.tileRow}>
            {CATEGORY_TILES.map((tile) => {
              const active = quickFilter === tile.value;
              return (
                <Pressable
                  key={tile.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setQuickFilter(tile.value)}
                  style={({ pressed }) => [own.tileWrap, pressed && styles.pressed]}
                >
                  <View
                    style={[
                      own.tileIconBox,
                      { backgroundColor: tile.bg },
                      active && own.tileIconActive,
                    ]}
                  >
                    <Ionicons name={tile.icon} size={22} color={tile.tint} />
                  </View>
                  <Text style={[own.tileLabel, active && own.tileLabelActive]} numberOfLines={1}>
                    {lang === 'hi' ? tile.hi : tile.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Offers / Live Shop Replies */}
          {offers.length > 0 && (
            <View style={own.section}>
              <Text style={own.sectionTitle}>{t('replies')}</Text>
              {offers.map((offer) => (
                <Card key={offer.shopId}>
                  <Row
                    onPress={() => openShop({ id: offer.shopId })}
                    title={offer.name}
                    subtitle={[t('hasIt'), away(offer.distance)].filter(Boolean).join(' · ')}
                    right={
                      havingIt.includes(offer.shopId) &&
                      offer.lat !== null && (
                        <Button
                          small
                          kind={offer.shopId === main ? 'primary' : 'soft'}
                          label={t(offer.shopId === main ? 'chooseOfferBtn' : 'route')}
                          onPress={() => void chooseOffer(offer.shopId)}
                        />
                      )
                    }
                  />
                  <Row
                    title={itemName}
                    subtitle={money(offer.price)}
                    right={
                      <AddButton
                        item={{ shopId: offer.shopId, shopName: offer.name, name: itemName, price: offer.price }}
                      />
                    }
                  />
                </Card>
              ))}
            </View>
          )}

          {/* Error / Skeleton handoff / Empty states */}
          {!loaded && (
            <SkeletonHandoff
              ready={false}
              skeleton={
                <View style={own.skeletonList}>
                  {[0, 1, 2].map((idx) => (
                    <View key={idx} style={own.skeletonCard}>
                      <Skeleton width={56} height={56} rounded={16} />
                      <View style={own.skeletonBody}>
                        <Skeleton width="68%" height={16} />
                        <Skeleton width="44%" height={12} />
                      </View>
                    </View>
                  ))}
                </View>
              }
            >
              <View />
            </SkeletonHandoff>
          )}
          {!!loaded?.error && <Failure>{`${t('errLoad')} (${loaded.error})`}</Failure>}
          {visibleShops?.length === 0 && offers.length === 0 && (
            <View style={own.emptyCard}>
              <View style={own.emptyIcon}>
                <Ionicons name="storefront-outline" size={28} color={colors.muted} />
              </View>
              <Heading>{t(search || text.trim() ? 'noMatch' : 'noShops')}</Heading>
              <Muted>
                {lang === 'hi'
                  ? 'कोई मिलती दुकान नहीं मिली। खोज या फ़िल्टर बदलें।'
                  : 'No matching store found. Try another search or reset filters.'}
              </Muted>
              <Button
                small
                kind="soft"
                label={lang === 'hi' ? 'फ़िल्टर रीसेट करें' : 'Reset filters'}
                onPress={resetFilters}
              />
            </View>
          )}

          {/* Blinkit 2-column Quick-Add Product Grid (when searching) */}
          {quickMatches.length > 0 && (
            <View style={own.section}>
              <View style={own.sectionHead}>
                <Text style={own.sectionTitle}>{t('quickAdd')}</Text>
                <Text style={own.sectionCount}>{quickMatches.length}</Text>
              </View>
              <View style={own.grid}>
                {quickMatches.slice(0, 6).map((prod) => {
                  const off = discountPercent(prod.price, prod.mrp);
                  return (
                    <View key={`${prod.shopId}-${prod.name}`} style={own.gridCard}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openShop({ id: prod.shopId, slug: prod.shopSlug })}
                        style={[own.gridImgBox, { backgroundColor: softTint(prod.accent, 0.1) }]}
                      >
                        {prod.imageUrl ? (
                          <Image source={{ uri: prod.imageUrl }} style={own.gridImg} resizeMode="cover" />
                        ) : (
                          <Ionicons name={templates[prod.shopType].icon} size={30} color={prod.accent} />
                        )}
                        {off > 0 && (
                          <View style={own.offTag}>
                            <Text style={own.offTagText}>{t('offBadge', { n: off })}</Text>
                          </View>
                        )}
                        <View style={own.gridEta}>
                          <Text style={own.gridEtaText}>{prod.eta}</Text>
                        </View>
                      </Pressable>
                      <View style={own.gridInfo}>
                        <Text style={own.gridBrand} numberOfLines={1}>
                          {prod.brand || prod.shopName}
                        </Text>
                        <Text style={own.gridTitle} numberOfLines={2}>{prod.name}</Text>
                        <View style={own.gridBottom}>
                          <View>
                            <Text style={own.gridPrice}>{money(prod.price)}</Text>
                            {off > 0 && !!prod.mrp && <Text style={own.gridMrp}>{money(prod.mrp)}</Text>}
                          </View>
                          <AddButton
                            compact
                            item={{
                              shopId: prod.shopId,
                              shopName: prod.shopName,
                              shopSlug: prod.shopSlug,
                              name: prod.name,
                              price: prod.price,
                              imageUrl: prod.imageUrl,
                            }}
                          />
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Fast Picks Horizontal Strip (Uber ETA + Blinkit speed cards) */}
          {!!visibleShops?.length && !search && (
            <View style={own.section}>
              <View style={own.sectionHead}>
                <Text style={own.sectionTitle}>{t('openNearby')}</Text>
                <Text style={own.sectionMeta}>{t('shopsCount', { n: visibleShops.length })}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.fastRow}>
                {visibleShops.slice(0, 6).map((shop) => {
                  const accent = safeColor(shop.brandColor);
                  return (
                    <Pressable
                      key={`fast-${shop.id}`}
                      accessibilityRole="button"
                      onPress={() => openShop(shop)}
                      style={({ pressed }) => [own.fastCard, pressed && styles.pressed]}
                    >
                      <View style={[own.fastLogo, { borderColor: accent }]}>
                        {shop.logoUrl ? (
                          <Image source={{ uri: shop.logoUrl }} style={own.avatarImg} resizeMode="cover" />
                        ) : (
                          <Ionicons name={templates[shop.type].icon} size={22} color={accent} />
                        )}
                      </View>
                      <View style={own.fastEtaPill}>
                        <View style={[own.openDot, { backgroundColor: shop.isOpen ? '#22c55e' : '#ef4444' }]} />
                        <Text style={own.fastEtaText} numberOfLines={1}>{etaBadge(shop)}</Text>
                      </View>
                      <Text style={own.fastName} numberOfLines={1}>{shop.name}</Text>
                      <Text style={own.fastType} numberOfLines={1}>{label(shop.type)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Full Branded Storefront Feed */}
          {!!visibleShops?.length && (
            <View style={own.section}>
              <Text style={own.sectionTitle}>
                {search ? t('resultsFor', { word: search.word }) : t('allStoresNearby')}
              </Text>

              {visibleShops.map((shop) => {
                const accent = safeColor(shop.brandColor);
                const tint = softTint(accent, 0.12);
                const handle = shop.slug || slugify(shop.name);
                return (
                  <Pressable
                    key={shop.id}
                    accessibilityRole="button"
                    onPress={() => openShop(shop)}
                    style={({ pressed }) => [own.storeCard, pressed && styles.pressed]}
                  >
                    <View style={[own.storeBanner, { backgroundColor: accent }]}>
                      <Image
                        source={shop.bannerUrl ? { uri: shop.bannerUrl } : fallbackImage(shop.type)}
                        style={StyleSheet.absoluteFill}
                        resizeMode="cover"
                      />
                      <LinearGradient colors={['rgba(17,24,39,0.08)', 'rgba(17,24,39,0.62)']} style={own.storeScrim}>
                        <View style={own.etaDarkPill}>
                          <Ionicons name="flash" size={12} color="#facc15" />
                          <Text style={own.etaDarkText}>{etaBadge(shop)}</Text>
                          {distanceBadge(shop.distance) ? (
                            <Text style={own.etaDarkDim}>{`· ${distanceBadge(shop.distance)}`}</Text>
                          ) : null}
                        </View>
                        <View
                          style={[
                            own.openBadge,
                            { backgroundColor: shop.isOpen ? 'rgba(12,131,31,0.94)' : 'rgba(180,35,24,0.92)' },
                          ]}
                        >
                          <Text style={own.openBadgeText}>{t(shop.isOpen ? 'openNow' : 'closedNow')}</Text>
                        </View>
                      </LinearGradient>
                    </View>

                    <View style={own.storeBody}>
                      <View style={own.storeHeader}>
                        <View style={[own.storeAvatar, { borderColor: accent }]}>
                          {shop.logoUrl ? (
                            <Image source={{ uri: shop.logoUrl }} style={own.avatarImg} resizeMode="cover" />
                          ) : (
                            <Ionicons name={templates[shop.type].icon} size={22} color={accent} />
                          )}
                        </View>
                        <View style={styles.flex}>
                          <Text style={own.storeName} numberOfLines={1}>{shop.name}</Text>
                          <Text style={[own.storeHandle, { color: accent }]} numberOfLines={1}>
                            {`@${handle} · ${label(shop.type)}`}
                          </Text>
                        </View>
                        <View style={[own.arrowCircle, { backgroundColor: tint }]}>
                          <Ionicons name="arrow-forward" size={16} color={accent} />
                        </View>
                      </View>

                      {!!shop.bio && <Text style={own.storeBio} numberOfLines={2}>{shop.bio}</Text>}

                      <View style={own.chipRow}>
                        {shop.sellMode === undefined || canSellOnline(shop) ? (
                          <View style={own.deliveryChip}>
                            <Ionicons name="shield-checkmark" size={12} color={BLINKIT_GREEN} />
                            <Text style={own.deliveryChipText}>{t('verifiedOnlineBadge')}</Text>
                          </View>
                        ) : (
                          <View style={own.visitChip}>
                            <Ionicons name="storefront-outline" size={12} color="#b45309" />
                            <Text style={own.visitChipText}>{t('visitShopOnlyBadge')}</Text>
                          </View>
                        )}
                        {(shop.sellMode === undefined || canSellOnline(shop)) && shop.offersDelivery && (
                          <View style={own.deliveryChip}>
                            <Ionicons name="bicycle" size={12} color={BLINKIT_GREEN} />
                            <Text style={own.deliveryChipText}>
                              {shop.deliveryFee > 0 ? `${t('delivery')} · ${money(shop.deliveryFee)}` : t('freeDelivery')}
                            </Text>
                          </View>
                        )}
                        {shop.offersPickup && (
                          <View style={own.neutralChip}>
                            <Text style={own.neutralChipText}>{t('pickup')}</Text>
                          </View>
                        )}
                        {!!shop.openHours && (
                          <View style={own.neutralChip}>
                            <Text style={own.neutralChipText}>{shop.openHours}</Text>
                          </View>
                        )}
                      </View>

                      {shop.matches.length > 0 && (
                        <View style={own.matchList}>
                          {shop.matches.slice(0, 3).map((found) => {
                            const off = discountPercent(found.price, found.mrp);
                            return (
                              <View key={found.name} style={own.matchItem}>
                                {found.imageUrl ? (
                                  <Image source={{ uri: found.imageUrl }} style={own.matchThumb} resizeMode="cover" />
                                ) : null}
                                <View style={styles.flex}>
                                  <Text style={own.matchName} numberOfLines={1}>{found.name}</Text>
                                  <View style={own.priceInline}>
                                    <Text style={own.matchPrice}>{money(found.price)}</Text>
                                    {off > 0 && !!found.mrp && <Text style={own.matchMrp}>{money(found.mrp)}</Text>}
                                    {off > 0 && <Text style={own.matchOff}>{t('offBadge', { n: off })}</Text>}
                                  </View>
                                </View>
                                {(shop.sellMode === undefined || canSellOnline(shop)) && (
                                  <AddButton
                                    compact
                                    item={{
                                      shopId: shop.id,
                                      shopName: shop.name,
                                      shopSlug: handle,
                                      name: found.name,
                                      price: found.price,
                                      imageUrl: found.imageUrl,
                                    }}
                                  />
                                )}
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {isViewer && item && !!at && loaded && !dispatch && quickMatches.length === 0 && offers.length === 0 && (
            <View style={own.radarCard}>
              <View style={own.radarHead}>
                <View style={own.radarPulse}>
                  <Ionicons name="radio-outline" size={20} color="#fff" />
                </View>
                <View style={styles.flex}>
                  <Text style={own.radarTitle}>{t('liveSearchTitle', { word: itemName })}</Text>
                  <Text style={own.radarSub}>
                    {askType
                      ? t('liveSearchSub', { type: label(askType) })
                      : t('askWhich')}
                  </Text>
                </View>
              </View>
              {!askType && (
                <Chips options={shopTypes.map((value) => ({ value, label: label(value) }))} value={chosen} onChange={setChosen} />
              )}
              {askType && (
                <ProgressButton
                  kind="dark"
                  label={t('askNearbyBtn', { type: label(askType) })}
                  loadingLabel={t('wait')}
                  loading={!!sent?.sending}
                  onPress={() => void startLiveSearch()}
                />
              )}
            </View>
          )}

          {dispatch && (
            <View style={[own.radarCard, dispatch.status !== 'searching' && own.radarCardIdle]}>
              <View style={own.radarHead}>
                <View style={[own.radarPulse, dispatch.status !== 'searching' && own.radarPulseDone]}>
                  <Ionicons
                    name={
                      dispatch.status === 'fulfilled'
                        ? 'checkmark'
                        : dispatch.status === 'searching'
                          ? 'radio'
                          : 'close'
                    }
                    size={20}
                    color="#fff"
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={own.radarTitle}>
                    {dispatch.status === 'searching'
                      ? t('radarSearching', { type: askType ? label(askType) : '', km: dispatch.radiusKm })
                      : dispatch.status === 'fulfilled'
                        ? t('radarFulfilled')
                        : dispatch.status === 'cancelled'
                          ? t('radarCancelled')
                          : t('radarExpired')}
                  </Text>
                  <Text style={own.radarSub}>
                    {dispatch.status === 'searching'
                      ? t('radarWave', { w: dispatch.wave, n: dispatch.asked, t: timeLeftLabel })
                      : dispatch.asked > 0
                        ? t('asked', { n: dispatch.asked })
                        : t('askedNone')}
                  </Text>
                </View>
              </View>
              {dispatch.status === 'searching' && (
                <View style={styles.row}>
                  {dispatch.wave < 4 && (
                    <View style={styles.flex}>
                      <Button small kind="soft" label={t('radarExpand')} onPress={() => void widenLiveSearch()} disabled={dispatchBusy} />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <HoldConfirmButton
                      small
                      label={t('radarCancel')}
                      holdingLabel={t('radarCancel')}
                      disabled={dispatchBusy}
                      onConfirm={() => void stopLiveSearch()}
                    />
                  </View>
                </View>
              )}
            </View>
          )}
          {!!sent?.error && <Failure>{`${t('errAsk')} (${sent.error})`}</Failure>}

          {(!isGuest || (isViewer && orders.length > 0)) && (
            <View style={own.footer}>
              {isViewer && orders.length > 0 && (
                <Button kind="soft" label={t('myOrders')} onPress={() => router.push('/my-orders')} />
              )}
              {!isGuest && (
                <Button kind="soft" label={t('logout')} onPress={logout} />
              )}
            </View>
          )}
        </ScrollView>
      </View>

      <CartBar aboveNav />
      <ViewerNav />

      {/* All Categories Filter Modal */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={own.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFilterOpen(false)} />
          <View style={own.modalSheet}>
            <View style={own.modalHead}>
              <Text style={own.modalTitle}>{t('allCategories')}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setFilterOpen(false)}
                style={own.modalClose}
              >
                <Ionicons name="close" size={20} color={OBSIDIAN} />
              </Pressable>
            </View>
            <View style={own.modalBody}>
              <View style={own.searchBar}>
                <Ionicons name="search" size={17} color="#6b7280" />
                <TextInput
                  value={catFilterQuery}
                  onChangeText={setCatFilterQuery}
                  placeholder={t('searchCategoryHint')}
                  placeholderTextColor="#6b7280"
                  style={own.input}
                />
                {!!catFilterQuery && (
                  <Pressable onPress={() => setCatFilterQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color="#6b7280" />
                  </Pressable>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => applySubCategory(null)}
                style={[
                  own.pickerRow,
                  !selectedSubCat && quickFilter === 'all' && own.pickerRowActive,
                ]}
              >
                <View style={own.pickerIcon}>
                  <Ionicons name="grid-outline" size={18} color={OBSIDIAN} />
                </View>
                <Text style={[styles.title, styles.flex]}>{t('clearFilter')} / {lang === 'hi' ? 'सभी' : 'All'}</Text>
                {!selectedSubCat && quickFilter === 'all' && (
                  <Ionicons name="checkmark-circle" size={20} color={BLINKIT_GREEN} />
                )}
              </Pressable>
            </View>
            <ScrollView style={own.modalScroll} contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>
              {filterModalItems.items.length > 0 && (
                <>
                  <Text style={own.modalSectionTitle}>{t('sellItems')}</Text>
                  <View style={own.catFilterGrid}>
                    {filterModalItems.items.map((cat) => {
                      const active = selectedSubCat?.id === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          accessibilityRole="button"
                          onPress={() => applySubCategory(cat)}
                          style={[own.catFilterTile, active && own.catFilterTileActive]}
                        >
                          <Ionicons name={cat.icon} size={17} color={active ? '#fff' : OBSIDIAN} />
                          <Text style={[own.catFilterText, active && own.catFilterTextActive]} numberOfLines={2}>
                            {cat.label[lang === 'hi' ? 1 : 0]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
              {filterModalItems.services.length > 0 && (
                <>
                  <Text style={own.modalSectionTitle}>{t('offerServices')}</Text>
                  <View style={own.catFilterGrid}>
                    {filterModalItems.services.map((cat) => {
                      const active = selectedSubCat?.id === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          accessibilityRole="button"
                          onPress={() => applySubCategory(cat)}
                          style={[own.catFilterTile, active && own.catFilterTileActive]}
                        >
                          <Ionicons name={cat.icon} size={17} color={active ? '#fff' : OBSIDIAN} />
                          <Text style={[own.catFilterText, active && own.catFilterTextActive]} numberOfLines={2}>
                            {cat.label[lang === 'hi' ? 1 : 0]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Location & Nearby Shops Picker Modal */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={own.modalBackdrop}>
          <Pressable style={own.modalDismiss} onPress={() => setPickerOpen(false)} />
          <View style={[own.modalSheet, { paddingBottom: Math.max(20, bottom) }]}>
            <View style={own.modalHead}>
              <Text style={own.modalTitle}>{t('chooseLocationOrShop')}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('clear')}
                onPress={() => setPickerOpen(false)}
                style={own.modalClose}
              >
                <Ionicons name="close" size={20} color={OBSIDIAN} />
              </Pressable>
            </View>

            <ScrollView style={own.modalScroll} contentContainerStyle={own.modalBody}>
              {/* Current GPS Option */}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  selectAddress(undefined);
                  setLocating(true);
                  void locate();
                  setPickerOpen(false);
                }}
                style={({ pressed }) => [
                  own.pickerRow,
                  !selectedAddr && own.pickerRowActive,
                  pressed && styles.pressed,
                ]}
              >
                <View style={own.pickerIcon}>
                  <Ionicons name="locate" size={18} color={BLINKIT_GREEN} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.title}>{t('usingGps')}</Text>
                  <Muted>{locating ? t('locating') : t('nearbyShops')}</Muted>
                </View>
                {!selectedAddr && <Ionicons name="checkmark-circle" size={20} color={BLINKIT_GREEN} />}
              </Pressable>

              {/* Saved Addresses */}
              <View style={own.modalSectionHead}>
                <Text style={own.modalSectionTitle}>{t('savedAddresses')}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setPickerOpen(false);
                    router.push('/profile');
                  }}
                >
                  <Text style={own.manageLink}>{t('manageAddresses')}</Text>
                </Pressable>
              </View>

              {viewerProfile.addresses.length === 0 ? (
                <Muted>{t('noSavedAddresses')}</Muted>
              ) : (
                viewerProfile.addresses.map((addr) => {
                  const active = selectedAddr?.id === addr.id;
                  const iconName: keyof typeof Ionicons.glyphMap =
                    addr.category === 'home'
                      ? 'home-outline'
                      : addr.category === 'work'
                        ? 'briefcase-outline'
                        : addr.category === 'family'
                          ? 'people-outline'
                          : 'bookmark-outline';
                  return (
                    <Pressable
                      key={addr.id}
                      accessibilityRole="button"
                      onPress={() => {
                        selectAddress(addr.id);
                        setPickerOpen(false);
                      }}
                      style={({ pressed }) => [
                        own.pickerRow,
                        active && own.pickerRowActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={own.pickerIcon}>
                        <Ionicons name={iconName} size={18} color={OBSIDIAN} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.title}>{addr.label}</Text>
                        <Muted>{addr.address}</Muted>
                      </View>
                      {active && <Ionicons name="checkmark-circle" size={20} color={BLINKIT_GREEN} />}
                    </Pressable>
                  );
                })
              )}

              {/* All Nearby Shops List */}
              <Text style={own.modalSectionTitle}>{t('shopsListHeading')}</Text>
              {(loaded?.shops ?? shops ?? []).length === 0 ? (
                <Muted>{t('noShops')}</Muted>
              ) : (
                (loaded?.shops ?? shops ?? []).map((shop) => {
                  const accent = safeColor(shop.brandColor);
                  return (
                    <Pressable
                      key={`pick-${shop.id}`}
                      accessibilityRole="button"
                      onPress={() => {
                        setPickerOpen(false);
                        openShop(shop);
                      }}
                      style={({ pressed }) => [own.pickerRow, pressed && styles.pressed]}
                    >
                      <View style={[own.shopPickLogo, { borderColor: accent }]}>
                        {shop.logoUrl ? (
                          <Image source={{ uri: shop.logoUrl }} style={own.avatarImg} resizeMode="cover" />
                        ) : (
                          <Ionicons name={templates[shop.type].icon} size={18} color={accent} />
                        )}
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.title} numberOfLines={1}>{shop.name}</Text>
                        <Muted>
                          {[label(shop.type), etaBadge(shop), distanceBadge(shop.distance)].filter(Boolean).join(' · ')}
                        </Muted>
                      </View>
                      <View style={[own.openDot, { backgroundColor: shop.isOpen ? '#22c55e' : '#ef4444' }]} />
                      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const own = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#eef2f6' },
  mapHero: { width: '100%', position: 'relative', overflow: 'hidden' },
  topScrim: { position: 'absolute', left: 0, right: 0, top: 0, height: 84 },
  floatingTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
  },
  floatingTopSolid: {
    position: 'relative',
    backgroundColor: '#fff',
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(17,24,39,0.92)',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 13,
    maxWidth: '62%',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' },
  locTextWrap: { flexShrink: 1 },
  locLabel: { color: '#fff', fontSize: 13, fontWeight: '700' },
  locSub: { color: '#9ca3af', fontSize: 10, fontWeight: '600' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  langChipText: { color: OBSIDIAN, fontSize: 12, fontWeight: '800' },
  authPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: OBSIDIAN,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 13,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  authPillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  mapFabs: {
    position: 'absolute',
    right: 14,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fab: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  fabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 13,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  fabText: { color: OBSIDIAN, fontSize: 12, fontWeight: '800' },

  sheet: {
    flex: 1,
    marginTop: -18,
    backgroundColor: '#f8fafc',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
  },
  sheetFlat: {
    marginTop: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  grabWrap: { alignItems: 'center', paddingTop: 10, paddingBottom: 6, backgroundColor: '#fff' },
  grabHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#cbd5e1' },
  searchWrap: { backgroundColor: '#fff', paddingHorizontal: 14, paddingBottom: 12, borderBottomWidth: 1, borderColor: '#e5e7eb' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#f3f4f6',
    borderRadius: 14,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: {
    backgroundColor: OBSIDIAN,
    borderColor: OBSIDIAN,
  },
  activeFilterRow: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexDirection: 'row',
    marginTop: 8,
  },
  activeFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activeFilterText: { fontSize: 12, fontWeight: '800', color: BLINKIT_GREEN },
  catFilterGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catFilterTile: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f8fafc',
  },
  catFilterTileActive: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  catFilterText: { flex: 1, fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  catFilterTextActive: { color: '#fff' },
  input: { flex: 1, paddingVertical: 11, fontSize: 16, fontWeight: '500', color: OBSIDIAN },
  suggestDropdown: { width: '100%', maxWidth: 560, alignSelf: 'center', marginTop: 8 },
  sheetBody: { padding: 14, gap: 14, width: '100%', maxWidth: 588, alignSelf: 'center' },

  suggestRow: { gap: 8 },
  suggestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  suggestText: { color: OBSIDIAN, fontSize: 12, fontWeight: '700' },

  liveOrderCard: {
    backgroundColor: OBSIDIAN,
    borderRadius: 18,
    padding: 15,
    gap: 6,
  },
  liveOrderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveOrderBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveOrderDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' },
  liveOrderLabel: { color: '#22c55e', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  liveOrderEta: { color: '#d1d5db', fontSize: 12, fontWeight: '700' },
  liveOrderTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  liveOrderSub: { color: '#9ca3af', fontSize: 13 },
  progressTrack: { flexDirection: 'row', gap: 5, marginTop: 6 },
  progressSeg: { flex: 1, height: 4, borderRadius: 2 },

  tileRow: { gap: 12, paddingVertical: 2 },
  tileWrap: { alignItems: 'center', width: 64, gap: 5 },
  tileIconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tileIconActive: { borderColor: BLINKIT_GREEN, transform: [{ scale: 1.04 }] },
  tileLabel: { fontSize: 11, fontWeight: '600', color: '#4b5563' },
  tileLabelActive: { color: BLINKIT_GREEN, fontWeight: '800' },

  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: OBSIDIAN },
  sectionMeta: { fontSize: 12, fontWeight: '700', color: '#6b7280' },
  sectionCount: {
    fontSize: 11,
    fontWeight: '800',
    color: BLINKIT_GREEN,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },

  centerState: { paddingVertical: 20, alignItems: 'center' },
  previewNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  previewNoticeText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#1e40af' },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarCard: {
    backgroundColor: OBSIDIAN,
    borderRadius: 18,
    padding: 15,
    gap: 12,
    borderWidth: 1,
    borderColor: '#22c55e',
  },
  radarCardIdle: {
    borderColor: '#374151',
  },
  radarHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  radarPulse: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: BLINKIT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarPulseDone: { backgroundColor: '#4b5563' },
  radarTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  radarSub: { color: '#d1d5db', fontSize: 12, fontWeight: '600', marginTop: 2 },
  skeletonList: { gap: 16, paddingVertical: 8 },
  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  skeletonBody: { flex: 1, gap: 8 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    overflow: 'hidden',
  },
  gridImgBox: { height: 112, alignItems: 'center', justifyContent: 'center' },
  gridImg: { width: '100%', height: '100%' },
  offTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#2563eb',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  offTagText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  gridEta: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(17,24,39,0.85)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  gridEtaText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  gridInfo: { padding: 10, gap: 4 },
  gridBrand: { fontSize: 10, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase' },
  gridTitle: { fontSize: 13, fontWeight: '700', color: OBSIDIAN, minHeight: 34 },
  gridBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  gridPrice: { fontSize: 14, fontWeight: '800', color: OBSIDIAN },
  gridMrp: { fontSize: 11, color: '#9ca3af', textDecorationLine: 'line-through' },

  fastRow: { gap: 10, paddingVertical: 2 },
  fastCard: {
    width: 116,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  fastLogo: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fastEtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f3f4f6',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  openDot: { width: 6, height: 6, borderRadius: 3 },
  fastEtaText: { fontSize: 10, fontWeight: '800', color: OBSIDIAN },
  fastName: { fontSize: 12, fontWeight: '800', color: OBSIDIAN, textAlign: 'center' },
  fastType: { fontSize: 10, color: '#6b7280', fontWeight: '600' },

  storeCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  storeBanner: { height: 138, width: '100%' },
  storeScrim: { flex: 1, padding: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  etaDarkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(17,24,39,0.88)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  etaDarkText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  etaDarkDim: { color: '#d1d5db', fontSize: 11, fontWeight: '600' },
  openBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  openBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  storeBody: { padding: 12, gap: 8 },
  storeHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -24 },
  storeAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 3,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  storeName: { fontSize: 17, fontWeight: '800', color: OBSIDIAN },
  storeHandle: { fontSize: 12, fontWeight: '700' },
  arrowCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  storeBio: { fontSize: 13, color: '#4b5563', lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  deliveryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  deliveryChipText: { color: BLINKIT_GREEN, fontSize: 11, fontWeight: '800' },
  visitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  visitChipText: { color: '#b45309', fontSize: 11, fontWeight: '800' },
  neutralChip: { backgroundColor: '#f3f4f6', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  neutralChipText: { color: '#4b5563', fontSize: 11, fontWeight: '700' },

  matchList: { borderTopWidth: 1, borderColor: '#f1f5f9', paddingTop: 8, gap: 8 },
  matchItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  matchThumb: { width: 42, height: 42, borderRadius: 8, backgroundColor: '#f3f4f6' },
  matchName: { fontSize: 14, fontWeight: '700', color: OBSIDIAN },
  priceInline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  matchPrice: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  matchMrp: { fontSize: 11, color: '#9ca3af', textDecorationLine: 'line-through' },
  matchOff: { fontSize: 11, fontWeight: '800', color: '#2563eb' },

  footer: { paddingTop: 6, gap: 10 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.5)',
    justifyContent: 'flex-end',
  },
  modalDismiss: { flex: 1 },
  modalSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '78%',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: '#e5e7eb',
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: OBSIDIAN },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: { maxHeight: 460 },
  modalBody: { gap: 10, paddingVertical: 14 },
  modalSectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  modalSectionTitle: { fontSize: 13, fontWeight: '800', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  manageLink: { fontSize: 13, fontWeight: '800', color: BLINKIT_GREEN },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f8fafc',
  },
  pickerRowActive: { borderColor: BLINKIT_GREEN, backgroundColor: '#f0fdf4' },
  pickerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  shopPickLogo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
