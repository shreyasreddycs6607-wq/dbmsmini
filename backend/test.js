// test.js — end-to-end API tests. Run: npm test
// Uses its own scratch database (canteen_test), rebuilt every run; canteen_db is never touched.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path   = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
Object.assign(process.env, { DB_NAME: 'canteen_test', VENDOR_PIN: '9753', UPI_ID: '' });

const db = f => path.join(__dirname, '../db', f);
let server, base, pool, token;

const call = async (method, url, body, auth) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: `Bearer ${auth}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const staff = (m, u, b) => call(m, u, b, token);
const stock = async id => (await call('GET', `/menu/${id}`)).body.stock_qty;
const PHONE = '9000000001';
const order = items => call('POST', '/orders', { phone: PHONE, items });

before(async () => {
  pool = require('./db');
  const mysql = require('mysql2/promise');
  const c = await mysql.createConnection({
    host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  });
  await c.query('DROP DATABASE IF EXISTS canteen_test');
  await c.end();
  await require('./sql').run([db('schema.sql'), db('seed.sql'), db('upgrade_tokens_and_guards.sql')], { create: true });
  server = require('./server').listen(0);
  base = `http://localhost:${server.address().port}/api`;
  token = (await call('POST', '/auth/vendor', { pin: '9753' })).body.token;
});
after(async () => {
  await pool.query('DROP DATABASE canteen_test');
  await pool.end();
  server.close();
});

test('staff routes refuse anonymous callers', async () => {
  for (const [m, u] of [['GET', '/customers'], ['GET', '/orders'], ['GET', '/orders/1'], ['GET', '/payments'],
    ['GET', '/reports/popular-items'], ['POST', '/menu'], ['DELETE', '/menu/1'], ['POST', '/payments'],
    ['POST', '/customers'], ['PATCH', '/orders/14/status'], ['PATCH', '/menu/1/availability']]) {
    assert.equal((await call(m, u, m === 'GET' ? undefined : {})).status, 401, `${m} ${u}`);
  }
  assert.equal((await call('GET', '/orders', undefined, 'made-up')).status, 401);
  assert.equal((await call('GET', '/orders/live', undefined, 'expired')).status, 401);
  assert.equal((await staff('GET', '/orders')).status, 200);
});

test('student registers, looks up, and orders by phone', async () => {
  assert.equal((await call('POST', '/customers/lookup', { phone: PHONE })).status, 404);
  assert.equal((await call('POST', '/customers/register', { full_name: 'Test Student', phone: PHONE, role: 'Staff' })).status, 201);
  const [[c]] = await pool.query('SELECT role FROM Customer WHERE phone = ?', [PHONE]);
  assert.equal(c.role, 'Student');
  assert.deepEqual((await call('POST', '/customers/lookup', { phone: PHONE })).body, { full_name: 'Test Student' });
  assert.equal((await call('POST', '/orders', { customer_id: 1, items: [{ item_id: 1, quantity: 1 }] })).status, 400);

  const before = await stock(1);
  const r = await order([{ item_id: 1, quantity: 2 }]);
  assert.equal(r.status, 201);
  assert.equal(await stock(1), before - 2);
  // staff using the student page while signed in
  const s = await staff('POST', '/orders', { phone: PHONE, items: [{ item_id: 1, quantity: 1 }] });
  assert.equal(s.status, 201);
  await staff('PATCH', `/orders/${s.body.order_id}/status`, { status: 'Cancelled' });
});

test('public token board hides names, amounts and items', async () => {
  const [o] = (await call('GET', '/orders/live')).body.filter(x => x.full_name === 'Test');
  assert.equal((await call('GET', '/orders/live')).body.length, 1);   // the seed's old open orders are hidden
  assert.deepEqual(Object.keys(o).sort(), ['full_name', 'order_id', 'status', 'token_number']);
  assert.ok((await staff('GET', '/orders/live')).body[0].items.length);
});

test('ten simultaneous orders get ten different tokens', async () => {
  const rs = await Promise.all(Array.from({ length: 10 }, () => order([{ item_id: 2, quantity: 1 }])));
  assert.ok(rs.every(r => r.status === 201), JSON.stringify(rs.find(r => r.status !== 201)));
  assert.equal(new Set(rs.map(r => r.body.token_number)).size, 10);
});

test('concurrent orders never oversell the last items', async () => {
  await pool.query('UPDATE Menu_Item SET stock_qty = 3 WHERE item_id = 3');
  const rs = await Promise.all(Array.from({ length: 6 }, () => order([{ item_id: 3, quantity: 1 }])));
  assert.equal(rs.filter(r => r.status === 201).length, 3);
  assert.ok(rs.filter(r => r.status !== 201).every(r => r.body.error === 'Insufficient stock for this item'));
  assert.equal(await stock(3), 0);
});

test('sold-out and unknown items are refused and nothing is half-saved', async () => {
  await staff('PATCH', '/menu/4/availability', { is_available: false });
  const s = await stock(1);
  const r = await order([{ item_id: 1, quantity: 1 }, { item_id: 4, quantity: 1 }]);
  assert.deepEqual([r.status, r.body.error], [409, 'This item is sold out']);
  assert.equal(await stock(1), s);
  assert.equal((await order([{ item_id: 9999, quantity: 1 }])).body.error, 'This item does not exist');
});

test('order lifecycle: pay completes, unpaid cannot complete, closed is final', async () => {
  const id = (await order([{ item_id: 1, quantity: 1 }])).body.order_id;
  const set = status => staff('PATCH', `/orders/${id}/status`, { status });
  assert.equal((await set('Preparing')).status, 200);
  assert.equal((await set('Ready')).status, 200);
  assert.equal((await set('Completed')).body.error, 'Record the payment before completing this order');
  assert.equal((await staff('POST', '/payments', { order_id: id, payment_method: 'UPI', amount_paid: 1 })).status, 400);
  assert.equal((await staff('POST', '/payments', { order_id: id, payment_method: 'UPI' })).status, 201);
  assert.equal((await staff('GET', `/orders/${id}`)).body.status, 'Completed');
  assert.equal((await set('Pending')).status, 409);
  assert.equal((await staff('POST', '/payments', { order_id: id, payment_method: 'UPI' })).status, 409);
});

test('cancel and remove-item restore stock; the last item must be cancelled', async () => {
  const s1 = await stock(1), s6 = await stock(6);
  const id = (await order([{ item_id: 1, quantity: 2 }, { item_id: 6, quantity: 3 }])).body.order_id;
  const { items } = (await staff('GET', `/orders/${id}`)).body;
  assert.equal((await staff('DELETE', `/orders/${id}/items/${items[0].order_item_id}`)).status, 200);
  assert.equal((await staff('DELETE', `/orders/${id}/items/${items[1].order_item_id}`)).status, 409);
  assert.equal((await staff('PATCH', `/orders/${id}/status`, { status: 'Cancelled' })).status, 200);
  assert.deepEqual([await stock(1), await stock(6)], [s1, s6]);
});

test('every report runs, and dates are not shifted', async () => {
  for (const id of ['popular-items', 'daily-revenue', 'high-value-orders', 'unsold-items', 'category-breakdown', 'high-spenders',
    'payment-breakdown', 'status-overview', 'low-stock', 'category-price-stats', 'revenue-trend', 'peak-hours']) {
    const r = await staff('GET', `/reports/${id}`);
    assert.equal(r.status, 200, id);
    assert.ok(Array.isArray(r.body.results), id);
  }
  const days = (await staff('GET', '/reports/daily-revenue')).body.results.map(r => r.sale_date);
  assert.ok(days.includes('2026-12-01') && days.every(d => /^\d{4}-\d\d-\d\d$/.test(d)), String(days));
});

test('five wrong PINs lock sign-in; existing sessions keep working', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/auth/vendor', { pin: 'x' })).status, 401);
  assert.equal((await call('POST', '/auth/vendor', { pin: '9753' })).status, 429);
  assert.equal((await staff('GET', '/orders')).status, 200);
  await staff('POST', '/auth/logout', {});
  assert.equal((await staff('GET', '/orders')).status, 401);
});
