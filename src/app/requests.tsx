import { useState } from 'react';
import { View } from 'react-native';

import { answerRequest, Incoming } from '../backend';
import { useIncoming } from '../incoming';
import { newId, toNumber } from '../logic';
import { useShop } from '../store';
import { Button, Card, Failure, Field, Heading, Muted, Screen, styles } from '../ui';
import { useNow } from '../use-now';

/** Requests from nearby buyers for things this shop does not list yet. */
export default function Requests() {
  const { t, data, hasShop, update } = useShop();
  const { requests, reload } = useIncoming();
  const now = useNow();
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  if (!hasShop) return null;

  const answer = async (request: Incoming, action: 'offer' | 'dismiss' | 'later' | 'never') => {
    const price = toNumber(prices[request.id] ?? '');
    setSent(false);
    if (action === 'offer' && !(price > 0)) return setError(t('errAmount'));
    setError('');
    setBusy(request.id);
    try {
      await answerRequest(request.id, action, action === 'offer' ? price : undefined, data.shop.id);
      if (action === 'offer') {
        // The item joins the shop's list, so buyers find it directly next time.
        const name = request.word.charAt(0).toUpperCase() + request.word.slice(1);
        update((d) =>
          d.items.some((item) => item.name.toLowerCase() === name.toLowerCase())
            ? d
            : { ...d, items: [...d.items, { id: newId(), name, price }] },
        );
        setSent(true);
      }
    } catch (problem) {
      console.warn('Could not answer', problem);
      setError(t('errAnswer'));
    }
    await reload();
    setBusy('');
  };

  return (
    <Screen>
      {sent && <Muted>{t('sentPrice')}</Muted>}
      <Failure>{error}</Failure>
      {requests.length === 0 && <Muted>{t('noRequests')}</Muted>}
      {requests.map((request) => (
        <Card key={request.id}>
          <Muted>{t('wants')}</Muted>
          <Heading>{request.word}</Heading>
          <Muted>
            {[
              request.distance === null ? '' : t('kmAway', { n: request.distance }),
              t('minutesAgo', { n: Math.max(0, Math.round((now - request.at) / 60000)) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Muted>
          <Field
            label={t('yourPrice')}
            value={prices[request.id] ?? ''}
            onChangeText={(value) => setPrices((old) => ({ ...old, [request.id]: value }))}
            keyboardType="decimal-pad"
          />
          <Button label={busy === request.id ? t('wait') : t('haveIt')} onPress={() => answer(request, 'offer')} disabled={!!busy} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button small kind="soft" label={t('notInStockBtn')} onPress={() => answer(request, 'dismiss')} disabled={!!busy} />
            </View>
            <View style={styles.flex}>
              <Button small kind="soft" label={t('notNow')} onPress={() => answer(request, 'later')} disabled={!!busy} />
            </View>
          </View>
          <Button small kind="danger" label={t('neverSell')} onPress={() => answer(request, 'never')} disabled={!!busy} />
        </Card>
      ))}
    </Screen>
  );
}
