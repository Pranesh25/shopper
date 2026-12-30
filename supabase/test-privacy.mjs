// Runs schema.sql in a throwaway database on this computer and tries to break the privacy rules.
// Run with: npm run test:privacy
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const db = new PGlite();

// The parts of Supabase the schema relies on, including its open-by-default grants.
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key, phone text, email text, is_anonymous boolean not null default false,
    raw_user_meta_data jsonb not null default '{}', created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable security definer as
    $$ select jsonb_build_object('is_anonymous', (select is_anonymous from auth.users where id = auth.uid())) $$;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean not null default false,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select string_to_array(regexp_replace(name, '/[^/]*$', ''), '/') $$;
  grant usage on schema auth, public, storage to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`);
const migrationsDir = new URL('./migrations/', import.meta.url);
const migrationFiles = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
for (const file of migrationFiles) {
  await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'));
}

const RAJU = '11111111-1111-1111-1111-111111111111';
const GUPTA = '22222222-2222-2222-2222-222222222222';
await db.query('insert into auth.users (id, phone) values ($1, $2), ($3, $4)', [RAJU, '919000000000', GUPTA, '919000000001']);

const signIn = async (id) => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec(id ? 'set role authenticated' : 'set role anon');
};
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const changed = async (sql, params) => (await db.query(sql, params)).affectedRows;
const refused = (promise) => assert.rejects(promise, /permission denied|row-level security/);

let passed = 0;
const check = async (name, run) => {
  await run();
  passed += 1;
  console.log(`ok  ${name}`);
};

let rajuShop;
let guptaShop;

await check('each new shop gets its own ID and the login phone number', async () => {
  await signIn(RAJU);
  [rajuShop] = await rows("insert into shops (name, owner_name) values ('Raju Saloon', 'Raju') returning *");
  await signIn(GUPTA);
  [guptaShop] = await rows("insert into shops (name, owner_name) values ('गुप्ता स्टोर', 'Gupta') returning *");
  assert.match(rajuShop.code, /^RAJU-\d{4}$/);
  assert.match(guptaShop.code, /^SHOP-\d{4}$/);
  assert.equal(rajuShop.phone, '919000000000');
});

await check('a shopkeeper can save and read their own records', async () => {
  await signIn(RAJU);
  await db.query("insert into items (shop_id, id, name, price) values ($1, 'i1', 'Haircut', 100)", [rajuShop.id]);
  await db.query("insert into customers (shop_id, id, name, created_at) values ($1, 'c1', 'Ramesh', 1)", [rajuShop.id]);
  await db.query(
    "insert into bills (shop_id, id, customer_id, lines, total, method, at) values ($1, 'b1', 'c1', '[]', 100, 'udhaar', 1)",
    [rajuShop.id],
  );
  assert.equal((await rows('select * from items')).length, 1);
});

await check('another shopkeeper sees none of them', async () => {
  await signIn(GUPTA);
  for (const table of ['items', 'customers', 'bills', 'payments', 'appointments']) {
    assert.equal((await rows(`select * from ${table}`)).length, 0, table);
  }
  assert.deepEqual((await rows('select name from shops')).map((s) => s.name), ['गुप्ता स्टोर']);
});

await check('another shopkeeper cannot add to, change or delete them', async () => {
  await signIn(GUPTA);
  await refused(db.query("insert into items (shop_id, id, name, price) values ($1, 'x', 'Fake', 1)", [rajuShop.id]));
  assert.equal(await changed('update bills set total = 0'), 0);
  assert.equal(await changed('delete from customers'), 0);
  assert.equal(await changed("update shops set name = 'Taken' where id = $1", [rajuShop.id]), 0);
});

await check('a shopkeeper cannot move records into another shop', async () => {
  await signIn(GUPTA);
  await db.query("insert into items (shop_id, id, name, price) values ($1, 'g1', 'Nails', 90)", [guptaShop.id]);
  await refused(db.query('update items set shop_id = $1', [rajuShop.id]));
});

await check('the shop ID and owner cannot be chosen or changed by the app', async () => {
  await signIn(RAJU);
  await refused(db.query("update shops set code = 'AAAA-0000'"));
  await refused(db.query('update shops set owner_id = $1', [GUPTA]));
});

await check('someone who is not logged in gets nothing', async () => {
  await signIn('');
  for (const table of ['shops', 'items', 'customers', 'bills', 'payments', 'appointments']) {
    await refused(db.query(`select * from ${table}`));
  }
});

// Viewer mode. Gupta stands in for a customer looking at Raju's shop.
const find = (terms = [], lat = null, lng = null) => rows('select * from find_shops($1, $2, $3)', [terms, lat, lng]);
const view = async (id) => (await rows('select view_shop($1) as shop', [id]))[0].shop;

await check('a shop is hidden from customers until it chooses to be seen', async () => {
  await signIn(GUPTA);
  assert.equal((await find()).length, 0);
  assert.equal(await view(rajuShop.id), null);
});

await check('only the owner can change whether a shop is visible or where it is', async () => {
  await signIn(GUPTA);
  assert.equal(await changed('update shops set visible = true where id = $1', [rajuShop.id]), 0);
  await signIn(RAJU);
  assert.equal(await changed('update shops set visible = true, lat = 28.6, lng = 77.2'), 1);
});

await check('customers get only the public details of a visible shop', async () => {
  await signIn(GUPTA);
  const [found] = await find([], 28.61, 77.2);
  assert.deepEqual(Object.keys(found), [
    'id', 'slug', 'name', 'type', 'sells', 'bio', 'brand_color', 'logo_url', 'banner_url',
    'address', 'open_hours', 'is_open', 'offers_pickup', 'offers_delivery', 'delivery_fee',
    'delivery_eta', 'lat', 'lng', 'distance_km', 'matches',
  ]);
  assert.equal(found.distance_km, 1.1);
  assert.equal((await find())[0].distance_km, null);
  const shop = await view(rajuShop.id);
  assert.deepEqual(Object.keys(shop).sort(), [
    'address', 'bannerUrl', 'bio', 'brandColor', 'deliveryEta', 'deliveryFee', 'deliveryMin',
    'id', 'instagram', 'isOpen', 'items', 'lat', 'lng', 'logoUrl', 'name', 'offersDelivery',
    'offersPickup', 'openHours', 'phone', 'sells', 'slug', 'type', 'website',
  ]);
  assert.equal(shop.phone, '9000000000');
  assert.deepEqual(shop.items, [{
    id: 'i1', name: 'Haircut', price: 100, mrp: null, brand: '', category: '',
    description: '', imageUrl: '', featured: false,
  }]);
  for (const table of ['customers', 'bills', 'items']) {
    assert.equal((await rows(`select * from ${table} where shop_id = $1`, [rajuShop.id])).length, 0, table);
  }
});

await check('search finds items that are in stock and skips the rest', async () => {
  await signIn(RAJU);
  await db.query("insert into items (shop_id, id, name, price, stock, brand, category) values ($1, 'i2', 'Hair oil', 80, 0, 'Glow', 'Care')", [rajuShop.id]);
  await signIn(GUPTA);
  assert.deepEqual((await find([' HAIRCUT ']))[0].matches.map((m) => [m.name, Number(m.price)]), [['Haircut', 100]]);
  assert.equal((await find(['potato'])).length, 0);
  assert.equal((await find(['hair'])).length, 0, 'part of a word does not count');
  assert.equal((await find(['%'])).length, 0);
  assert.equal((await view(rajuShop.id)).items.length, 1);
});

await check('guests can browse visible storefronts by list or handle, never private data or requests', async () => {
  await signIn(RAJU);
  await db.query("update shops set slug = 'raju-studio', bio = 'Fresh cuts', brand_color = '#0f766e' where id = $1", [rajuShop.id]);
  await signIn('');
  assert.equal((await find()).length, 1);
  assert.equal((await rows("select view_shop_by_slug('raju-studio') as shop"))[0].shop.name, 'Raju Saloon');
  assert.equal((await rows("select view_shop_by_slug('missing-shop') as shop"))[0].shop, null);
  assert.equal((await rows("select is_slug_available('raju-studio') as ok"))[0].ok, false);
  assert.equal((await rows("select is_slug_available('brand-new-shop') as ok"))[0].ok, true);
  assert.equal((await rows("select is_slug_available('x') as ok"))[0].ok, false);
  assert.equal(await view(guptaShop.id), null, 'hidden shop stays hidden from guests');
  await refused(db.query("select ask_shops('potato', '{potato}', 'kirana')"));
  await refused(db.query('select * from incoming_requests()'));
  await refused(db.query('select * from items'));
});

// Asking shops. Raju lists potatoes, Gupta does not, the buyer is a third person.
const BUYER = '55555555-5555-5555-5555-555555555555';
const OTHER = '66666666-6666-6666-6666-666666666666';
await db.exec('reset role');
await db.query('insert into auth.users (id, phone) values ($1, $2), ($3, $4)', [BUYER, '919000000005', OTHER, '919000000006']);
await signIn(RAJU);
await db.query("update shops set type = 'kirana'");
await db.query("insert into items (shop_id, id, name, price) values ($1, 'i3', 'Potatoes (1 kg)', 30)", [rajuShop.id]);
await signIn(GUPTA);
await db.query("update shops set type = 'kirana', visible = true, lat = 28.601, lng = 77.2");
await db.query("insert into items (shop_id, id, name, price) values ($1, 'g2', 'Telephone wire', 40)", [guptaShop.id]);

const ask = async (word, lat = 28.6, lng = 77.2) =>
  (await rows('select ask_shops($1, $2, $3, $4, $5) as r', [word, [word], 'kirana', lat, lng]))[0].r;
const incoming = () => rows('select * from incoming_requests()');
const offers = (id) => rows('select * from request_offers($1)', [id]);
const answer = (id, action, price = null) => db.query('select answer_request($1, $2, $3)', [id, action, price]);
let potato;

await check('a request goes only to nearby shops of that kind that do not list the item', async () => {
  await signIn(BUYER);
  potato = await ask('potato');
  assert.equal(potato.asked, 1);
  assert.equal((await ask('potato')).id, potato.id, 'asking again reuses the request');
  assert.equal((await ask('tel')).asked, 2, '"tel" is not found inside "Telephone"');
  assert.equal((await ask('salt', 19.0, 72.8)).asked, 0, 'too far away');
  await signIn(RAJU);
  assert.ok(!(await incoming()).some((r) => r.word === 'potato'));
});

await check('a shop sees the word and distance, never who asked', async () => {
  await signIn(GUPTA);
  const seen = (await incoming()).find((r) => r.word === 'potato');
  assert.deepEqual(Object.keys(seen), ['id', 'word', 'distance_km', 'created_at']);
  for (const table of ['requests', 'offers', 'mutes']) await refused(db.query(`select * from ${table}`));
  await refused(db.query('select * from shops_to_ask($1)', [potato.id]));
});

await check('a reply with a price reaches only the buyer who asked', async () => {
  await signIn(GUPTA);
  await assert.rejects(answer(potato.id, 'offer', 0), /check constraint/);
  await answer(potato.id, 'offer', 28);
  await assert.rejects(answer(potato.id, 'offer', 1), /no longer open/);
  await signIn(OTHER);
  assert.equal((await offers(potato.id)).length, 0);
  await signIn(BUYER);
  assert.deepEqual((await offers(potato.id)).map((o) => [o.name, Number(o.price)]), [['गुप्ता स्टोर', 28]]);
});

await check('a shop cannot answer a request that was not sent to it', async () => {
  await signIn(RAJU);
  await assert.rejects(answer(potato.id, 'offer', 5), /no longer open/);
  await signIn(OTHER);
  await assert.rejects(answer(potato.id, 'offer', 5), /no longer open/);
});

await check('"not now" mutes a word for 24 hours, "I do not sell this" for good', async () => {
  await signIn(BUYER);
  const onion = await ask('onion');
  await signIn(GUPTA);
  await answer(onion.id, 'later');
  await signIn(OTHER);
  const second = await ask('onion');
  await signIn(GUPTA);
  assert.ok(!(await incoming()).some((r) => r.word === 'onion'));
  await db.exec('reset role');
  await db.exec("update mutes set until = now() - interval '1 minute'");
  await signIn(GUPTA);
  await answer(second.id, 'never');
  await db.exec('reset role');
  assert.equal((await rows("select until from mutes where word = 'onion'"))[0].until, null);
});

await check('one buyer cannot flood the shops with requests', async () => {
  await signIn(OTHER);
  await assert.rejects(async () => {
    for (let n = 0; n < 12; n += 1) await ask(`thing ${n}`);
  }, /too many requests/);
});

// Orders. The buyer orders potatoes from Raju.
const place = async (shop, lines) =>
  (await rows('select place_order($1, $2) as id', [shop, JSON.stringify(lines)]))[0].id;
const mine = () => rows('select * from my_orders()');
const forShop = () => rows('select * from shop_orders()');
const move = (id, status) => db.query('select set_order_status($1, $2)', [id, status]);
const cancel = (id) => db.query('select cancel_order($1)', [id]);
const potatoes = [{ name: 'Potatoes (1 kg)', qty: 2, price: 1 }];
let order;

await check("an order takes its prices from the shop's list, not from the buyer", async () => {
  await signIn(BUYER);
  order = await place(rajuShop.id, potatoes);
  const [placed] = await mine();
  assert.deepEqual(placed.lines, [{ name: 'Potatoes (1 kg)', price: 30, qty: 2 }]);
  assert.equal(Number(placed.total), 60);
  assert.equal(placed.status, 'new');
});

await check('unlisted or sold-out items, wrong amounts and hidden shops are refused', async () => {
  await signIn(BUYER);
  await assert.rejects(place(rajuShop.id, [{ name: 'Gold', qty: 1 }]), /not available/);
  await assert.rejects(place(rajuShop.id, [{ name: 'Hair oil', qty: 1 }]), /not available/);
  await assert.rejects(place(rajuShop.id, [{ name: 'Haircut', qty: 0 }]), /wrong quantity/);
  await assert.rejects(place(rajuShop.id, []), /empty or too long/);
  await signIn(RAJU);
  await db.query('update shops set visible = false');
  await signIn(BUYER);
  await assert.rejects(place(rajuShop.id, potatoes), /not taking orders/);
  await signIn(RAJU);
  await db.query('update shops set visible = true');
});

await check('only the shop it was sent to sees an order and the phone number', async () => {
  await signIn(RAJU);
  assert.deepEqual((await forShop()).map((o) => o.buyer_phone), ['9000000005']);
  for (const who of [GUPTA, OTHER]) {
    await signIn(who);
    assert.equal((await forShop()).length, 0);
    assert.equal((await mine()).length, 0);
    await assert.rejects(move(order, 'accepted'), /has changed/);
    await assert.rejects(cancel(order), /has changed/);
    await refused(db.query('select * from orders'));
  }
});

await check('an order moves only in order, and cannot be cancelled once accepted', async () => {
  await signIn(RAJU);
  await assert.rejects(move(order, 'done'), /has changed/);
  await move(order, 'accepted');
  await signIn(BUYER);
  assert.equal((await mine())[0].status, 'accepted');
  await assert.rejects(cancel(order), /has changed/);
  await assert.rejects(move(order, 'ready'), /has changed/);
  await signIn(RAJU);
  await move(order, 'ready');
  await move(order, 'done');
  await assert.rejects(move(order, 'accepted'), /has changed/);
});

await check('a cancelled order cannot be accepted, and the number is no longer shown', async () => {
  await signIn(BUYER);
  const second = await place(rajuShop.id, potatoes);
  await cancel(second);
  await signIn(RAJU);
  await assert.rejects(move(second, 'accepted'), /has changed/);
  assert.equal((await forShop()).find((o) => o.id === second).buyer_phone, '');
});

await check('someone who is not logged in cannot order or read orders', async () => {
  await signIn('');
  await refused(db.query('select place_order($1, $2)', [rajuShop.id, JSON.stringify(potatoes)]));
  await refused(db.query('select * from my_orders()'));
  await refused(db.query('select * from shop_orders()'));
});

await check('delivery orders validate address and take the fee from the shop', async () => {
  await signIn(RAJU);
  await db.query('update shops set offers_delivery = true, delivery_fee = 25, delivery_min = 50');
  await signIn(BUYER);
  await assert.rejects(
    rows("select place_order($1, $2, 'delivery', 'hi', '')", [rajuShop.id, JSON.stringify(potatoes)]),
    /delivery address/,
  );
  const delivered = (await rows(
    "select place_order($1, $2, 'delivery', '12 MG Road, Sector 4', 'Ring bell') as id",
    [rajuShop.id, JSON.stringify(potatoes)],
  ))[0].id;
  const mineRows = await mine();
  const found = mineRows.find((o) => o.id === delivered);
  assert.equal(found.fulfillment, 'delivery');
  assert.equal(Number(found.delivery_fee), 25);
  assert.equal(Number(found.total), 85);
  await signIn(RAJU);
  await move(delivered, 'accepted');
  await move(delivered, 'out_for_delivery');
  await move(delivered, 'done');
  assert.equal((await forShop()).find((o) => o.id === delivered).delivery_address, '12 MG Road, Sector 4');
});

await check('one buyer cannot flood a shop with orders', async () => {
  await signIn(OTHER);
  await assert.rejects(async () => {
    for (let n = 0; n < 12; n += 1) await place(rajuShop.id, potatoes);
  }, /too many orders/);
});

await db.exec('reset role');
await db.query('delete from auth.users where id in ($1, $2)', [BUYER, OTHER]);

// Development-only test login. The scheduling lines need Supabase, so they are left out here.
await db.exec('reset role');
await db.exec(readFileSync(new URL('./dev-mode.sql', import.meta.url), 'utf8').split('-- schedule')[0]);

const OLD = '33333333-3333-3333-3333-333333333333';
const NEW = '44444444-4444-4444-4444-444444444444';
await db.query(
  `insert into auth.users (id, is_anonymous, raw_user_meta_data) values
     ($1, true, '{"dev_phone":"9111111111"}'), ($2, true, '{"dev_phone":"9111111111"}')`,
  [OLD, NEW],
);

await check('test login: the typed number is kept and brings the same shop back', async () => {
  await signIn(OLD);
  const [shop] = await rows("insert into shops (name) values ('Test Shop') returning *");
  assert.equal(shop.phone, '919111111111');
  await db.query("insert into items (shop_id, id, name, price) values ($1, 't1', 'Tea', 10)", [shop.id]);
  await signIn(NEW);
  await db.query("select dev_claim_shop('9111111111')");
  assert.equal((await rows('select * from items')).length, 1);
  await signIn(OLD);
  assert.equal((await rows('select * from shops')).length, 0);
});

await check('test login cannot take a real shop', async () => {
  await signIn(NEW);
  await db.query("select dev_claim_shop('9000000000')");
  assert.deepEqual((await rows('select name from shops')).map((s) => s.name), ['Test Shop']);
  await signIn(GUPTA);
  await assert.rejects(db.query("select dev_claim_shop('9000000000')"), /test login only/);
});

await check('test login: a buyer gets their own requests back, and real ones stay put', async () => {
  await signIn(OLD);
  const { id } = (await rows("select ask_shops('soap', '{soap}', 'kirana') as r"))[0].r;
  await signIn(NEW);
  await db.query("select dev_claim_requests('9111111111')");
  await db.exec('reset role');
  assert.equal((await rows('select customer_id from requests where id = $1', [id]))[0].customer_id, NEW);
  await signIn(GUPTA);
  await assert.rejects(db.query("select dev_claim_requests('9111111111')"), /test login only/);
});

await check('test login: a buyer gets their orders back', async () => {
  await db.exec('reset role');
  await db.exec('update shops set visible = true');
  await signIn(OLD);
  const id = await place(rajuShop.id, potatoes);
  await signIn(NEW);
  assert.equal((await mine()).length, 0);
  await db.query("select dev_claim_requests('9111111111')");
  assert.deepEqual((await mine()).map((o) => o.id), [id]);
  await signIn(RAJU);
  assert.equal((await forShop()).find((o) => o.id === id).buyer_phone, '9111111111');
});

await check('the app cannot run the cleanup itself', async () => {
  await signIn(NEW);
  await refused(db.query('select dev_cleanup()'));
});

await check('cleanup removes only test data older than 24 hours', async () => {
  await db.exec('reset role');
  const count = async (table) => Number((await rows(`select count(*) from ${table}`))[0].count);
  await db.query('select dev_cleanup()');
  assert.equal(await count('shops'), 3);
  await db.exec("update shops set created_at = now() - interval '25 hours'");
  await db.exec("update auth.users set created_at = now() - interval '25 hours'");
  await db.query('select dev_cleanup()');
  assert.equal(await count('shops'), 2, 'real shops stay');
  assert.equal(await count('auth.users'), 2, 'real users stay');
  assert.equal((await rows("select * from items where id = 't1'")).length, 0);
});

const GOOGLE_SELLER = '77777777-7777-7777-7777-777777777777';
const GOOGLE_BUYER = '88888888-8888-8888-8888-888888888888';
await db.exec('reset role');
await db.query(
  'insert into auth.users (id, email) values ($1, $2), ($3, $4)',
  [GOOGLE_SELLER, 'seller@gmail.com', GOOGLE_BUYER, 'buyer@gmail.com'],
);

await check('Google Sign-In seller creates a shop without a phone number and gets slug + email', async () => {
  await signIn(GOOGLE_SELLER);
  const [shop] = await rows(
    "insert into shops (name, owner_name, whatsapp) values ('Fresh Corner', 'Maya', '9876543210') returning *",
  );
  await db.query('update shops set visible = true where id = $1', [shop.id]);
  assert.equal(shop.phone, '');
  assert.equal(shop.email, 'seller@gmail.com');
  assert.equal(shop.slug, 'fresh-corner');
  await db.query("insert into items (shop_id, id, name, price) values ($1, 'm1', 'Milk', 60)", [shop.id]);
  await signIn(GOOGLE_BUYER);
  assert.equal((await view(shop.id)).phone, '9876543210', 'falls back to whatsapp for public view');
});

await check('Google Sign-In buyer can place an order without a verified phone number', async () => {
  await signIn(GOOGLE_SELLER);
  const [shop] = await rows('select id from shops limit 1');
  await signIn(GOOGLE_BUYER);
  const orderId = (await rows(
    "select place_order($1, $2, 'pickup', '', 'Call on arrival', '9123456789') as id",
    [shop.id, JSON.stringify([{ name: 'Milk', qty: 2 }])],
  ))[0].id;
  await signIn(GOOGLE_SELLER);
  const seen = (await forShop()).find((o) => o.id === orderId);
  assert.equal(seen.buyer_phone, '9123456789');
  assert.equal(seen.buyer_email, 'buyer@gmail.com');
  await signIn(GOOGLE_BUYER);
  assert.equal((await mine())[0].shop_phone, '9876543210');
});

await check('cancelled Google buyer order hides both phone and email from seller', async () => {
  await signIn(GOOGLE_SELLER);
  const [shop] = await rows('select id from shops limit 1');
  await signIn(GOOGLE_BUYER);
  const orderId = (await rows(
    "select place_order($1, $2) as id",
    [shop.id, JSON.stringify([{ name: 'Milk', qty: 1 }])],
  ))[0].id;
  await cancel(orderId);
  await signIn(GOOGLE_SELLER);
  const seen = (await forShop()).find((o) => o.id === orderId);
  assert.equal(seen.buyer_phone, '');
  assert.equal(seen.buyer_email, '');
});

// Live dispatch wave expansion, dismiss, cancel, select, and push tokens.
await check('live dispatch: dismiss hides only one request, not future ones', async () => {
  await signIn(GOOGLE_SELLER);
  const [sellerShop] = await rows('select id from shops limit 1');
  await db.query("update shops set type = 'pharmacy', visible = true, is_open = true, lat = 28.605, lng = 77.2 where id = $1", [sellerShop.id]);

  await signIn(GOOGLE_BUYER);
  const req1 = (await rows("select ask_shops('dolo 650', '{dolo,paracetamol}', 'pharmacy', 28.6, 77.2) as r"))[0].r;
  assert.equal(req1.status, 'searching');
  assert.equal(req1.asked, 1);

  await signIn(GOOGLE_SELLER);
  assert.ok((await incoming()).some((r) => r.id === req1.id));
  await answer(req1.id, 'dismiss');
  assert.ok(!(await incoming()).some((r) => r.id === req1.id));

  await signIn(GOOGLE_BUYER);
  const req2 = (await rows("select ask_shops('crocin', '{crocin}', 'pharmacy', 28.6, 77.2) as r"))[0].r;
  await signIn(GOOGLE_SELLER);
  assert.ok((await incoming()).some((r) => r.id === req2.id), 'dismiss does not mute other words');
  await refused(db.query('select * from request_notifications'));
  await refused(db.query('select * from get_wave_push_targets($1)', [req2.id]));

  await signIn(GOOGLE_BUYER);
  const expanded = (await rows('select expand_request_wave($1) as r', [req2.id]))[0].r;
  assert.ok(expanded.wave >= 2);
  const cancelled = (await rows('select cancel_request($1) as r', [req2.id]))[0].r;
  assert.equal(cancelled.status, 'cancelled');

  await signIn(GOOGLE_SELLER);
  assert.ok(!(await incoming()).some((r) => r.id === req2.id), 'cancelled request stops reaching shops');
});

await check('live dispatch: push tokens are private and bound to the signed-in user', async () => {
  await signIn(GOOGLE_SELLER);
  await db.query("select register_push_token('ExponentPushToken[SELLER_TEST_1234]', 'android')");
  await refused(db.query('select * from device_tokens'));
  await signIn(GOOGLE_BUYER);
  await refused(db.query('select * from device_tokens'));
  await db.query("select unregister_push_token('ExponentPushToken[SELLER_TEST_1234]')");
  await db.exec('reset role');
  assert.equal((await rows('select * from device_tokens')).length, 1, 'buyer cannot delete seller token');
  await signIn(GOOGLE_SELLER);
  await db.query("select unregister_push_token('ExponentPushToken[SELLER_TEST_1234]')");
  await db.exec('reset role');
  assert.equal((await rows('select * from device_tokens')).length, 0);
});

await check('live dispatch: choosing an offer marks request fulfilled', async () => {
  await signIn(GOOGLE_SELLER);
  const [sellerShop] = await rows('select id from shops limit 1');
  await signIn(GOOGLE_BUYER);
  const req = (await rows("select ask_shops('insulin', '{insulin}', 'pharmacy', 28.6, 77.2) as r"))[0].r;
  await signIn(GOOGLE_SELLER);
  await answer(req.id, 'offer', 450);
  await signIn(GOOGLE_BUYER);
  const done = (await rows('select select_request_offer($1, $2) as r', [req.id, sellerShop.id]))[0].r;
  assert.equal(done.status, 'fulfilled');
  assert.equal(done.selected_shop_id, sellerShop.id);
});

console.log(`\n${passed} privacy checks passed`);
