import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tempDir = mkdtempSync(join(tmpdir(), 'jee-licensing-test-'));
process.env.DATABASE_PATH = join(tempDir, 'test.db');
process.env.NODE_ENV = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key_123';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_456';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_789';

const { app } = await import('../dist/server.js');
const { closeDb, getDb } = await import('../dist/db/client.js');

let server: Server;
let baseUrl: string;

before(async () => {
  server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Invalid test server address');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(() => {
  server.close();
  closeDb();
  rmSync(tempDir, { recursive: true, force: true });
});

async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers as Record<string, string> | undefined) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('₹499 Razorpay verification, webhook idempotency, refund revocation, and strict single-device policy', async () => {
  const regA = await api<{ accessToken: string; isPremium: boolean }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'pay.student@example.com',
      password: 'Password123!',
      fullName: 'Pay Student',
      deviceId: 'device-1',
      deviceName: 'Chrome Windows',
      platform: 'WEB',
    }),
  });
  assert.equal(regA.status, 201);
  assert.equal(regA.data.isPremium, false);
  const tokenA = regA.data.accessToken;

  const regB = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'other.student@example.com',
      password: 'Password123!',
      fullName: 'Other Student',
      deviceId: 'device-other',
      deviceName: 'Firefox',
      platform: 'WEB',
    }),
  });
  const tokenB = regB.data.accessToken;

  // Seed a server-side ₹499 order in payment_orders (simulating /create-order result)
  const db = getDb();
  const userA = db.prepare('SELECT id FROM users WHERE email = ?').get('pay.student@example.com') as { id: string };
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO payment_orders (id, user_id, provider, order_id, amount_paise, currency, status, created_at, updated_at)
     VALUES ('ord-row-1', ?, 'RAZORPAY', 'order_test_499', 49900, 'INR', 'CREATED', ?, ?)`,
  ).run(userA.id, now, now);

  // 1. Invalid signature rejected
  const badSig = await api('/api/licensing/verify-purchase', {
    method: 'POST',
    body: JSON.stringify({
      razorpayOrderId: 'order_test_499',
      razorpayPaymentId: 'pay_test_1',
      razorpaySignature: 'bad_signature',
    }),
  }, tokenA);
  assert.equal(badSig.status, 400);

  // 2. Order ownership mismatch rejected (Student B cannot verify Student A's order)
  const validSig = createHmac('sha256', 'rzp_test_secret_456')
    .update('order_test_499|pay_test_1')
    .digest('hex');
  const wrongOwner = await api('/api/licensing/verify-purchase', {
    method: 'POST',
    body: JSON.stringify({
      razorpayOrderId: 'order_test_499',
      razorpayPaymentId: 'pay_test_1',
      razorpaySignature: validSig,
    }),
  }, tokenB);
  assert.equal(wrongOwner.status, 403);

  // 3. Successful verification activates ₹499 entitlement
  const verifyOk = await api<{ verified: boolean }>('/api/licensing/verify-purchase', {
    method: 'POST',
    body: JSON.stringify({
      razorpayOrderId: 'order_test_499',
      razorpayPaymentId: 'pay_test_1',
      razorpaySignature: validSig,
    }),
  }, tokenA);
  assert.equal(verifyOk.status, 200);
  assert.equal(verifyOk.data.verified, true);

  // 4. Duplicate webhook idempotency & amount mismatch
  const badAmtWebhook = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_test_2', order_id: 'order_test_499', amount: 9900, currency: 'INR' } } },
  });
  const badAmtSig = createHmac('sha256', 'rzp_webhook_secret_789').update(badAmtWebhook).digest('hex');
  const whBadAmt = await api('/api/licensing/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-signature': badAmtSig, 'x-razorpay-event-id': 'evt_bad_amt' },
    body: badAmtWebhook,
  });
  assert.equal(whBadAmt.status, 400);

  const okWebhook = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_test_1', order_id: 'order_test_499', amount: 49900, currency: 'INR' } } },
  });
  const okWhSig = createHmac('sha256', 'rzp_webhook_secret_789').update(okWebhook).digest('hex');
  const wh1 = await api('/api/licensing/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-signature': okWhSig, 'x-razorpay-event-id': 'evt_cap_1' },
    body: okWebhook,
  });
  assert.equal(wh1.status, 200);
  const whDup = await api<{ duplicate?: boolean }>('/api/licensing/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-signature': okWhSig, 'x-razorpay-event-id': 'evt_cap_1' },
    body: okWebhook,
  });
  assert.equal(whDup.data.duplicate, true);

  // 5. Second device login blocked for premium while Device 1 is active
  const loginDev2 = await api<{ accessToken: string; isPremium: boolean; deviceConflict: boolean }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'pay.student@example.com',
      password: 'Password123!',
      deviceId: 'device-2',
      deviceName: 'Android Phone',
      platform: 'ANDROID',
    }),
  });
  assert.equal(loginDev2.status, 200);
  assert.equal(loginDev2.data.deviceConflict, true);
  assert.equal(loginDev2.data.isPremium, false);

  const restoreConflict = await api<{ code: string }>('/api/licensing/restore', {
    method: 'POST',
    body: JSON.stringify({ deviceId: 'device-2' }),
  }, loginDev2.data.accessToken);
  assert.equal(restoreConflict.status, 403);
  assert.equal(restoreConflict.data.code, 'DEVICE_CONFLICT');

  // 6. Device transfer revokes Device 1 and activates Device 2
  const transfer = await api<{ transferred: boolean }>('/api/licensing/device-transfer', {
    method: 'POST',
    body: JSON.stringify({
      confirmEmail: 'pay.student@example.com',
      deviceId: 'device-2',
      deviceName: 'Android Phone',
      platform: 'ANDROID',
    }),
  }, loginDev2.data.accessToken);
  assert.equal(transfer.status, 200);
  assert.equal(transfer.data.transferred, true);

  const meDev2 = await api<{ isPremium: boolean; deviceConflict: boolean }>('/api/auth/me', {}, loginDev2.data.accessToken);
  assert.equal(meDev2.data.isPremium, true);
  assert.equal(meDev2.data.deviceConflict, false);

  // 7. Logout releases Device 2 so Device 3 can log in cleanly
  await api('/api/auth/logout', { method: 'POST' }, loginDev2.data.accessToken);
  const loginDev3 = await api<{ accessToken: string; isPremium: boolean; deviceConflict: boolean }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'pay.student@example.com',
      password: 'Password123!',
      deviceId: 'device-3',
      deviceName: 'Safari Mac',
      platform: 'WEB',
    }),
  });
  assert.equal(loginDev3.data.isPremium, true);
  assert.equal(loginDev3.data.deviceConflict, false);

  // 8. Refund webhook revokes premium entitlement
  const refundWebhook = JSON.stringify({
    event: 'refund.processed',
    payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_test_1', amount: 49900 } } },
  });
  const refundSig = createHmac('sha256', 'rzp_webhook_secret_789').update(refundWebhook).digest('hex');
  const whRefund = await api('/api/licensing/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-signature': refundSig, 'x-razorpay-event-id': 'evt_refund_1' },
    body: refundWebhook,
  });
  assert.equal(whRefund.status, 200);

  const statusAfterRefund = await api<{ isPremium: boolean; transactions: Array<{ status: string }> }>(
    '/api/licensing/status',
    {},
    loginDev3.data.accessToken,
  );
  assert.equal(statusAfterRefund.status, 200);
  assert.equal(statusAfterRefund.data.isPremium, false);
  assert.equal(statusAfterRefund.data.transactions[0].status, 'REFUNDED');
});
