import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';

import { IncomingProvider } from '../incoming';
import { SplashScreen } from '../splash';
import { StoreProvider, useStore } from '../store';
import { colors } from '../ui';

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

function Screens() {
  const { ready, data, isViewer, t } = useStore();
  const [splashDone, setSplashDone] = useState(() => isOAuthReturnOnWeb());

  if (!ready || !splashDone) {
    return (
      <>
        <StatusBar style="light" />
        <SplashScreen onDone={() => setSplashDone(true)} />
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
