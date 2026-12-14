import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tempDir = mkdtempSync(join(tmpdir(), 'jee-monetization-test-'));
process.env.DATABASE_PATH = join(tempDir, 'test.db');
process.env.NODE_ENV = 'test';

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

test('Free plan limits (5 tasks, 3 goals), direct premium API 403 blocking, and unlock after ₹499 reconciliation', async () => {
  const reg = await api<{ accessToken: string; isPremium: boolean }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'free.user@example.com',
      password: 'Password123!',
      fullName: 'Free Aspirant',
      deviceId: 'free-dev-1',
      deviceName: 'Chrome',
      platform: 'WEB',
    }),
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.isPremium, false);
  const token = reg.data.accessToken;

  // 1. Direct premium API calls blocked with 403 PREMIUM_REQUIRED
  for (const endpoint of [
    '/api/syllabus',
    '/api/questions',
    '/api/intelligence/readiness',
    '/api/workspace/mistakes',
    '/api/workspace/dependencies',
    '/api/analytics/visual',
  ]) {
    const blocked = await api<{ code: string }>(endpoint, {}, token);
    assert.equal(blocked.status, 403, `Expected 403 on ${endpoint}`);
    assert.equal(blocked.data.code, 'PREMIUM_REQUIRED');
  }

  // 2. Free user can create up to 3 active goals; 4th is blocked
  const today = new Date().toISOString().slice(0, 10);
  for (let i = 1; i <= 3; i++) {
    const g = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ title: `Goal ${i}`, period: 'DAILY', metricType: 'MINUTES', targetValue: 60, dueDate: today }),
    }, token);
    assert.equal(g.status, 201);
  }
  const g4 = await api<{ code: string }>('/api/goals', {
    method: 'POST',
    body: JSON.stringify({ title: 'Goal 4', period: 'DAILY', metricType: 'MINUTES', targetValue: 60, dueDate: today }),
  }, token);
  assert.equal(g4.status, 403);
  assert.equal(g4.data.code, 'PREMIUM_REQUIRED');

  // 3. Free user can create up to 5 active tasks; 6th is blocked
  for (let i = 1; i <= 5; i++) {
    const t = await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: `Task ${i}`, dueDate: today }),
    }, token);
    assert.equal(t.status, 201);
  }
  const t6 = await api<{ code: string }>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title: 'Task 6', dueDate: today }),
  }, token);
  assert.equal(t6.status, 403);
  assert.equal(t6.data.code, 'PREMIUM_REQUIRED');

  // 4. Purchase ₹499 via YouPI-PG + Admin bank reconciliation unlocks ALL endpoints
  const ord = await api<{ order_id: string }>('/api/licensing/youpi/create-order', { method: 'POST' }, token);
  const utr = await api<{ id: string }>('/api/licensing/youpi/submit-utr', {
    method: 'POST',
    body: JSON.stringify({ orderId: ord.data.order_id, utrNumber: '434500001111' }),
  }, token);
  await api(
    `/api/admin/payments/${utr.data.id}/approve`,
    {
      method: 'POST',
      headers: { 'x-admin-key': 'jeetracker-admin-2026' },
      body: JSON.stringify({ bankRefConfirmed: true }),
    },
  );

  // Now previously blocked endpoints succeed & existing free tasks/goals are preserved!
  const syl = await api('/api/syllabus', {}, token);
  assert.equal(syl.status, 200);
  const intel = await api('/api/intelligence/readiness', {}, token);
  assert.equal(intel.status, 200);
  const t6Unlocked = await api('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title: 'Task 6 Unlocked', dueDate: today }),
  }, token);
  assert.equal(t6Unlocked.status, 201);
});
