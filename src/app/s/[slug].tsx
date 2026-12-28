import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { online, viewShopBySlug, ViewedShop } from '../../backend';
import { demoViewShopBySlug, isDemoShopId, localShopToViewed } from '../../demo-shops';
import { StorefrontView } from '../../storefront';
import { useStore } from '../../store';
import { Button, Card, colors, Failure, Muted, Screen } from '../../ui';

/** Public storefront route opened by unique shop handle (/s/<slug>). */
export default function PublicStorefront() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, data } = useStore();
  const key = (slug ?? '').toLowerCase().trim();
  const localMatch =
    data?.shop && ((data.shop.slug ?? '').toLowerCase() === key || (!data.shop.slug && key))
      ? localShopToViewed({ ...data, shop: data.shop })
      : undefined;
  const demo = isDemoShopId(key) ? demoViewShopBySlug(key) : localMatch;
  const [fetched, setFetched] = useState<{ shop?: ViewedShop | null; error?: string }>();

  useEffect(() => {
    if (demo || !online) return;
    let stale = false;
    viewShopBySlug(key).then(
      (shop) => !stale && setFetched({ shop }),
      () => !stale && setFetched({ shop: demoViewShopBySlug(key) }),
    );
    return () => {
      stale = true;
    };
  }, [key, demo]);

  const result = demo ? { shop: demo } : !online ? { shop: null } : fetched;

  if (!result) {
    return (
      <Screen>
        <Stack.Screen options={{ title: slug ? `@${slug}` : '' }} />
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  if (result.error || !result.shop) {
    return (
      <Screen>
        <Stack.Screen options={{ title: slug ? `@${slug}` : '' }} />
        <Card>
          {result.error ? <Failure>{`${t('errLoad')} (${result.error})`}</Failure> : <Muted>{t('shopNotFound')}</Muted>}
          <Button kind="soft" label={t('browseNearby')} onPress={() => router.replace('/browse')} />
        </Card>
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
