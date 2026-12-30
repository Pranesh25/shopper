import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { online, viewShop, ViewedShop } from '../../backend';
import { localShopToViewed } from '../../shop-preview';
import { StorefrontView } from '../../storefront';
import { useStore } from '../../store';
import { colors, Failure, Muted, Screen } from '../../ui';

/** What a buyer sees of one shop when opened by shop ID. */
export default function ViewShop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, data } = useStore();
  const localMatch = data?.shop && data.shop.id === id ? localShopToViewed({ ...data, shop: data.shop }) : undefined;
  const [fetched, setFetched] = useState<{ shop?: ViewedShop | null; error?: string }>();

  useEffect(() => {
    if (localMatch || !online) return;
    let stale = false;
    viewShop(id).then(
      (shop) => !stale && setFetched({ shop }),
      (problem) => !stale && setFetched({ error: String((problem as { message?: string })?.message ?? problem) }),
    );
    return () => {
      stale = true;
    };
  }, [id, localMatch]);

  const result = localMatch ? { shop: localMatch } : !online ? { shop: null } : fetched;

  if (!result || result.error || !result.shop) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {!result && <ActivityIndicator color={colors.primary} />}
        {!!result?.error && <Failure>{`${t('errLoad')} (${result.error})`}</Failure>}
        {result?.shop === null && <Muted>{t('shopGone')}</Muted>}
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: result.shop.name }} />
      <StorefrontView shop={result.shop} />
    </>
  );
}
