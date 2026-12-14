import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tempDir = mkdtempSync(join(tmpdir(), 'jee-youpi-test-'));
process.env.DATABASE_PATH = join(tempDir, 'test.db');
process.env.NODE_ENV = 'test';
process.env.YOUPI_PG_WEBHOOK_SECRET = 'youpi_wh_secret_123';

const { app } = await import('../dist/server.js');
const { closeDb } = await import('../dist/db/client.js');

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

test('YouPI-PG ₹499 checkout, duplicate order protection, UTR validation, OBSERVED_SUCCESS vs manual bank reconciliation', async () => {
  const regA = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'youpi.a@example.com',
      password: 'Password123!',
      fullName: 'YouPI Student A',
      deviceId: 'yp-dev-1',
      deviceName: 'Chrome',
      platform: 'WEB',
    }),
  });
  const tokenA = regA.data.accessToken;

  const regB = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'youpi.b@example.com',
      password: 'Password123!',
      fullName: 'YouPI Student B',
      deviceId: 'yp-dev-2',
      deviceName: 'Chrome',
      platform: 'WEB',
    }),
  });
  const tokenB = regB.data.accessToken;

  // 1. Create order + duplicate order protection
  const ord1 = await api<{ order_id: string; amount_paise: number; upi_uri: string; reused: boolean }>(
    '/api/licensing/youpi/create-order',
    { method: 'POST' },
    tokenA,
  );
  assert.equal(ord1.status, 201);
  assert.equal(ord1.data.amount_paise, 39900);
  assert.ok(ord1.data.upi_uri.includes('am=399'));

  const ord2 = await api<{ order_id: string; reused: boolean }>(
    '/api/licensing/youpi/create-order',
    { method: 'POST' },
    tokenA,
  );
  assert.equal(ord2.status, 200);
  assert.equal(ord2.data.reused, true);
  assert.equal(ord2.data.order_id, ord1.data.order_id);

  // 2. Invalid UTR rejected
  const badUtr = await api('/api/licensing/youpi/submit-utr', {
    method: 'POST',
    body: JSON.stringify({ orderId: ord1.data.order_id, utrNumber: '123' }),
  }, tokenA);
  assert.equal(badUtr.status, 400);

  // 3. Valid UTR -> PENDING_VERIFICATION (premium still false!)
  const subUtr = await api<{ id: string; status: string }>('/api/licensing/youpi/submit-utr', {
    method: 'POST',
    body: JSON.stringify({ orderId: ord1.data.order_id, utrNumber: '434512349988', payerUpi: 'student@okaxis' }),
  }, tokenA);
  assert.equal(subUtr.status, 201);
  assert.equal(subUtr.data.status, 'PENDING_VERIFICATION');

  // 4. Duplicate UTR rejected on another account
  const ordB = await api<{ order_id: string }>('/api/licensing/youpi/create-order', { method: 'POST' }, tokenB);
  const dupUtrB = await api('/api/licensing/youpi/submit-utr', {
    method: 'POST',
    body: JSON.stringify({ orderId: ordB.data.order_id, utrNumber: '434512349988' }),
  }, tokenB);
  assert.equal(dupUtrB.status, 409);

  // 5. OBSERVED_SUCCESS webhook does NOT activate premium!
  const obsPayload = JSON.stringify({ event: 'OBSERVED_SUCCESS', referenceId: ord1.data.order_id, amount: 39900, currency: 'INR' });
  const obsSig = createHmac('sha256', 'youpi_wh_secret_123').update(obsPayload).digest('hex');
  const whObs = await api('/api/licensing/youpi/webhook', {
    method: 'POST',
    headers: { 'x-youpi-signature': obsSig, 'x-gateway-event': 'OBSERVED_SUCCESS' },
    body: obsPayload,
  });
  assert.equal(whObs.status, 200);
  const stBeforeApprove = await api<{ isPremium: boolean }>('/api/licensing/status', {}, tokenA);
  assert.equal(stBeforeApprove.data.isPremium, false);

  // 6. Admin approve requires bankRefConfirmed: true
  const approveNoBank = await api(
    `/api/admin/payments/${subUtr.data.id}/approve`,
    { method: 'POST', headers: { 'x-admin-key': 'jeetracker-admin-2026' }, body: JSON.stringify({}) },
  );
  assert.equal(approveNoBank.status, 400);

  const approveOk = await api<{ approved: boolean }>(
    `/api/admin/payments/${subUtr.data.id}/approve`,
    {
      method: 'POST',
      headers: { 'x-admin-key': 'jeetracker-admin-2026' },
      body: JSON.stringify({ bankRefConfirmed: true, note: 'HDFC statement matched' }),
    },
  );
  assert.equal(approveOk.status, 200);
  assert.equal(approveOk.data.approved, true);

  // Idempotent repeat approval
  const approveAgain = await api<{ alreadyApproved: boolean }>(
    `/api/admin/payments/${subUtr.data.id}/approve`,
    {
      method: 'POST',
      headers: { 'x-admin-key': 'jeetracker-admin-2026' },
      body: JSON.stringify({ bankRefConfirmed: true }),
    },
  );
  assert.equal(approveAgain.data.alreadyApproved, true);

  // Premium active & audit log recorded
  const stAfter = await api<{ isPremium: boolean }>('/api/licensing/status', {}, tokenA);
  assert.equal(stAfter.data.isPremium, true);

  const auditRes = await api<{ logs: Array<{ admin_action: string }> }>('/api/admin/audit-logs', {
    headers: { 'x-admin-key': 'jeetracker-admin-2026' },
  });
  assert.ok(auditRes.data.logs.some((l) => l.admin_action === 'APPROVE_RECONCILED'));

  // 7. Student B cancel checkout
  const cancelB = await api<{ cancelled: boolean }>(
    '/api/licensing/youpi/cancel',
    { method: 'POST', body: JSON.stringify({ orderId: ordB.data.order_id }) },
    tokenB,
  );
  assert.equal(cancelB.data.cancelled, true);
});
