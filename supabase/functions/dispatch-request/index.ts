// Supabase Edge Function: dispatch-request
// Sends Expo Push notifications + Supabase Realtime Broadcast alerts to the shops
// targeted in a live dispatch wave (or notifies a buyer instantly when a shop replies).
//
// Deploy with:
//   supabase functions deploy dispatch-request
// Optional secret (for Expo Enhanced Security if enabled):
//   supabase secrets set EXPO_ACCESS_TOKEN=...
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type Payload =
  | { action: 'dispatch_wave'; requestId: string; wave?: number }
  | { action: 'notify_offer'; requestId: string; shopId: string; price: number };

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

async function sendExpoPush(messages: Record<string, unknown>[]) {
  if (messages.length === 0) return { sent: 0 };
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (expoToken) headers.Authorization = `Bearer ${expoToken}`;

  const chunks: Record<string, unknown>[][] = [];
  for (let i = 0; i < messages.length; i += 100) {
    chunks.push(messages.slice(i, i + 100));
  }

  let sent = 0;
  for (const chunk of chunks) {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(chunk),
    });
    if (res.ok) sent += chunk.length;
    else console.error('Expo push failed', res.status, await res.text());
  }
  return { sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader) return json({ error: 'missing authorization' }, 401);

  // Verify the caller is an authenticated user (never allow anonymous broadcast spam).
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !userData.user) return json({ error: 'unauthorized' }, 401);

  const body = (await req.json().catch(() => null)) as Payload | null;
  if (!body || !('action' in body) || !body.requestId) {
    return json({ error: 'invalid payload' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);

  if (body.action === 'dispatch_wave') {
    // Verify the caller owns this request before fanning out notifications.
    const { data: requestRow } = await admin
      .from('requests')
      .select('id, customer_id, word, status')
      .eq('id', body.requestId)
      .single();
    if (!requestRow || requestRow.customer_id !== userData.user.id) {
      return json({ error: 'forbidden' }, 403);
    }
    if (requestRow.status !== 'searching') {
      return json({ notified: 0, pushed: 0, status: requestRow.status });
    }

    const { data: targets, error } = await admin.rpc('get_wave_push_targets', {
      p_request: body.requestId,
      p_wave: body.wave ?? null,
    });
    if (error) return json({ error: error.message }, 500);

    const rows = (targets ?? []) as {
      shop_id: string;
      word: string;
      distance_km: number | null;
      wave: number;
      radius_km: number;
      expo_push_token: string | null;
    }[];

    const seenShops = new Set<string>();
    const pushMessages: Record<string, unknown>[] = [];
    const seenTokens = new Set<string>();

    // Broadcast live in-app alert to every targeted shop channel (zero PII exposed).
    for (const row of rows) {
      if (!seenShops.has(row.shop_id)) {
        seenShops.add(row.shop_id);
        const channel = admin.channel(`dispatch-shop:${row.shop_id}`);
        await channel.httpSend('new_request', {
          requestId: body.requestId,
          word: row.word,
          distanceKm: row.distance_km,
          wave: row.wave,
          radiusKm: row.radius_km,
        });
      }
      if (row.expo_push_token && !seenTokens.has(row.expo_push_token)) {
        seenTokens.add(row.expo_push_token);
        const distText =
          row.distance_km === null ? 'Nearby' : `${Number(row.distance_km).toFixed(1)} km away`;
        pushMessages.push({
          to: row.expo_push_token,
          sound: 'default',
          priority: 'high',
          channelId: 'live-requests',
          title: `Live request: ${row.word}`,
          body: `${distText} — tap to confirm stock & price`,
          data: { route: '/requests', requestId: body.requestId },
        });
      }
    }

    const pushResult = await sendExpoPush(pushMessages);
    return json({ notified: seenShops.size, pushed: pushResult.sent });
  }

  if (body.action === 'notify_offer') {
    // Verify the caller owns the responding shop before alerting the buyer.
    const { data: shopRow } = await admin
      .from('shops')
      .select('id, name, owner_id')
      .eq('id', body.shopId)
      .single();
    if (!shopRow || shopRow.owner_id !== userData.user.id) {
      return json({ error: 'forbidden' }, 403);
    }

    const { data: requestRow } = await admin
      .from('requests')
      .select('id, customer_id, word')
      .eq('id', body.requestId)
      .single();
    if (!requestRow) return json({ error: 'not found' }, 404);

    // Instant Realtime ping to buyer's live radar card.
    const channel = admin.channel(`dispatch-request:${body.requestId}`);
    await channel.httpSend('new_offer', {
      requestId: body.requestId,
      shopId: shopRow.id,
      shopName: shopRow.name,
      price: body.price,
    });

    // Also push to buyer's registered phone tokens if the app is backgrounded.
    const { data: buyerTokens } = await admin
      .from('device_tokens')
      .select('expo_push_token')
      .eq('user_id', requestRow.customer_id);

    const pushMessages = (buyerTokens ?? []).map((t: { expo_push_token: string }) => ({
      to: t.expo_push_token,
      sound: 'default',
      priority: 'high',
      channelId: 'live-requests',
      title: `${shopRow.name} has ${requestRow.word}!`,
      body: `Quoted ₹${body.price} — tap to view on map`,
      data: { route: '/browse', requestId: body.requestId },
    }));

    const pushResult = await sendExpoPush(pushMessages);
    return json({ notifiedBuyer: true, pushed: pushResult.sent });
  }

  return json({ error: 'unknown action' }, 400);
});
