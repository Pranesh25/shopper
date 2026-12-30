import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { IncomingProvider } from '../incoming';
import { SplashScreen } from '../splash';
import { StoreProvider, useStore } from '../store';
import { colors } from '../ui';

const SPLASH_KEY = 'shopper-splash-seen';
let splashShownThisRun = false;

export default function RootLayout() {
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <IncomingProvider>
        <Screens />
      </IncomingProvider>
    </StoreProvider>
  );
}

function isOAuthReturnOnWeb() {
  if (typeof window === 'undefined') return false;
  return /[?&](code|access_token|error)=/.test(window.location.search + window.location.hash);
}

function shouldSkipSplash() {
  if (splashShownThisRun) return true;
  if (typeof window === 'undefined') return false;
  if (isOAuthReturnOnWeb()) return true;
  try {
    if (window.sessionStorage.getItem(SPLASH_KEY) === '1') return true;
    const nav = window.performance?.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type === 'reload') return true;
  } catch {
    // Storage may be unavailable in restricted browsing contexts.
  }
  return false;
}

function markSplashSeen() {
  splashShownThisRun = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SPLASH_KEY, '1');
  } catch {
    // Ignore storage errors.
  }
}

function Screens() {
  const { ready, data, isViewer, t } = useStore();
  const [splashDone, setSplashDone] = useState(() => shouldSkipSplash());

  const showSplash = ready && !splashDone && !data && !isViewer;

  // Prevent mobile browser auto-zoom and horizontal overflow on web SPA mode.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      'content',
      'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover',
    );
    document.documentElement.style.overflowX = 'hidden';
    document.body.style.overflowX = 'hidden';
    document.body.style.overscrollBehaviorY = 'none';
  }, []);

  useEffect(() => {
    if (showSplash) markSplashSeen();
    else if (ready && (data || isViewer)) markSplashSeen();
  }, [showSplash, ready, data, isViewer]);

  const finishSplash = useCallback(() => {
    markSplashSeen();
    setSplashDone(true);
  }, []);

  // Wait silently for local hydration instead of flashing the dark splash screen on refreshes.
  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  if (showSplash) {
    return (
      <>
        <StatusBar style="light" />
        <SplashScreen onDone={finishSplash} />
      </>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.primary,
        headerBackButtonDisplayMode: 'minimal',
        // Newer iPhones make the header see-through by default, which puts the top of each form under it.
        headerTransparent: false,
        headerStyle: { backgroundColor: colors.card },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={!!data?.shop} redirectTo={data ? 'setup' : isViewer ? 'browse' : 'login'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="new-bill" options={{ title: t('newBill') }} />
        <Stack.Screen name="customer-form" options={{ title: t('addCustomer') }} />
        <Stack.Screen name="customer/[id]" options={{ title: t('customer') }} />
        <Stack.Screen name="item-form" options={{ title: '' }} />
        <Stack.Screen name="appointments" options={{ title: t('appointments') }} />
        <Stack.Screen name="requests" options={{ title: t('requestsTitle') }} />
        <Stack.Screen name="shop-orders" options={{ title: t('orders') }} />
      </Stack.Protected>
      <Stack.Protected guard={!!data && !data.shop} redirectTo={isViewer ? 'browse' : 'login'}>
        <Stack.Screen name="setup" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!data && !isViewer} redirectTo={data?.shop ? '(tabs)' : data ? 'setup' : 'browse'}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Public storefronts & discovery stay reachable via shared links or "Continue as guest". */}
      <Stack.Screen name="browse" options={{ headerShown: false, title: t('findShops') }} />
      <Stack.Screen name="s/[slug]" options={{ title: '' }} />
      <Stack.Screen name="view-shop/[id]" options={{ title: '' }} />
      <Stack.Screen name="cart" options={{ title: t('myList') }} />
      <Stack.Screen name="profile" options={{ title: t('mySettings') }} />
      <Stack.Protected guard={isViewer}>
        <Stack.Screen name="my-orders" options={{ title: t('myOrders') }} />
      </Stack.Protected>
    </Stack>
  );
}
