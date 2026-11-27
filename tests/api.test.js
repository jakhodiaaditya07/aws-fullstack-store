const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key';

const { initDatabase, closeDb } = require('../src/db/database');
const { createApp } = require('../src/app');

let server;
let baseUrl;
let tempDbPath;

test.before(async () => {
  tempDbPath = path.join(os.tmpdir(), `novamarket-test-${Date.now()}.db`);
  initDatabase(tempDbPath);
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
});

test('GET /api/health returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
});

test('GET /api/products returns seeded catalog and supports filtering', async () => {
  const res = await fetch(`${baseUrl}/api/products?category=Audio`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.products.length >= 2);
  assert.ok(body.products.every((p) => p.category === 'Audio'));
});

test('Customer registration, order placement, stock decrement, and admin fulfillment flow', async () => {
  // 1. Register new customer
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Taylor Cloud',
      email: 'taylor@example.com',
      password: 'Password123!',
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  assert.ok(regBody.token);
  const customerToken = regBody.token;

  // 2. Fetch product #1 before order
  const prodBeforeRes = await fetch(`${baseUrl}/api/products/1`);
  const { product: prodBefore } = await prodBeforeRes.json();

  // 3. Place order
  const orderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: JSON.stringify({
      customer_name: 'Taylor Cloud',
      customer_email: 'taylor@example.com',
      shipping_address: '420 AWS Way',
      shipping_city: 'Seattle',
      shipping_postal: '98101',
      items: [{ product_id: 1, quantity: 2 }],
    }),
  });
  assert.equal(orderRes.status, 201);
  const { order } = await orderRes.json();
  assert.equal(order.subtotal_cents, prodBefore.price_cents * 2);
  assert.equal(order.status, 'pending');

  // 4. Verify stock decremented
  const prodAfterRes = await fetch(`${baseUrl}/api/products/1`);
  const { product: prodAfter } = await prodAfterRes.json();
  assert.equal(prodAfter.stock, prodBefore.stock - 2);

  // 5. Verify /api/orders/my returns the order
  const myOrdersRes = await fetch(`${baseUrl}/api/orders/my`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(myOrdersRes.status, 200);
  const myOrdersBody = await myOrdersRes.json();
  assert.equal(myOrdersBody.orders.length, 1);

  // 6. Admin login & status update
  const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@novamarket.local',
      password: 'Admin123!ChangeMe',
    }),
  });
  assert.equal(adminLoginRes.status, 200);
  const { token: adminToken } = await adminLoginRes.json();

  const patchRes = await fetch(`${baseUrl}/api/orders/${order.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: 'shipped' }),
  });
  assert.equal(patchRes.status, 200);
  const patchBody = await patchRes.json();
  assert.equal(patchBody.order.status, 'shipped');
});
