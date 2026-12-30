import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { online, viewShopBySlug, ViewedShop } from '../../backend';
import { localShopToViewed } from '../../shop-preview';
import { StorefrontView } from '../../storefront';
import { useStore } from '../../store';
import { Button, Card, colors, Failure, Muted, Screen } from '../../ui';

/** Public storefront route opened by unique shop handle (/s/<slug>). */
export default function PublicStorefront() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, data } = useStore();
  const key = (slug ?? '').toLowerCase().trim();
  const localMatch =
    data?.shop && (data.shop.slug ?? '').toLowerCase() === key
      ? localShopToViewed({ ...data, shop: data.shop })
      : undefined;
  const [fetched, setFetched] = useState<{ shop?: ViewedShop | null; error?: string }>();

  useEffect(() => {
    if (localMatch || !online) return;
    let stale = false;
    viewShopBySlug(key).then(
      (shop) => !stale && setFetched({ shop }),
      (problem) => !stale && setFetched({ error: String((problem as { message?: string })?.message ?? problem) }),
    );
    return () => {
      stale = true;
    };
  }, [key, localMatch]);

  const result = localMatch ? { shop: localMatch } : !online ? { shop: null } : fetched;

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
