import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tempDir = mkdtempSync(join(tmpdir(), 'jee-intel-test-'));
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
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('intelligence features A-F: readiness, planner, PYQ diagnostics, revisions, performance, target', async () => {
  const regA = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'intel.a@example.com',
      password: 'Password123!',
      fullName: 'Intel A',
      deviceId: 'dev-ia',
      deviceName: 'Test IA',
      platform: 'WEB',
    }),
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.accessToken;

  const regB = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'intel.b@example.com',
      password: 'Password123!',
      fullName: 'Intel B',
      deviceId: 'dev-ib',
      deviceName: 'Test IB',
      platform: 'WEB',
    }),
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.accessToken;

  // Activate ₹499 entitlement for Intel A so premium intelligence routes are authorized
  const { getDb } = await import('../dist/db/client.js');
  const db = getDb();
  const now = new Date().toISOString();
  for (const em of ['intel.a@example.com', 'intel.b@example.com']) {
    const u = db.prepare('SELECT id FROM users WHERE email = ?').get(em) as { id: string };
    db.prepare(
      `INSERT INTO purchase_entitlements (id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, activated_at)
       VALUES (?, ?, 'PRO_LIFETIME', 'RAZORPAY', ?, ?, 499, 'ACTIVE', ?, ?, ?)`,
    ).run(`ent-${u.id}`, u.id, `ord-${u.id}`, `pay-${u.id}`, now, now, now);
  }

  // F. Configure Target
  const tPut = await api<{ target: { targetScore: number; physicsTargetPct: number } }>(
    '/api/intelligence/target',
    {
      method: 'PUT',
      body: JSON.stringify({
        targetPercentile: 99.5,
        targetScore: 250,
        targetExamDate: '2027-01-24',
        targetDailyMinutes: 300,
        physicsTargetPct: 90,
        chemistryTargetPct: 88,
        mathTargetPct: 85,
      }),
    },
    tokenA,
  );
  assert.equal(tPut.status, 200);
  assert.equal(tPut.data.target.targetScore, 250);

  // Verify isolation for Student B
  const tGetB = await api<{ target: { targetScore: number } }>('/api/intelligence/target', {}, tokenB);
  assert.equal(tGetB.data.target.targetScore, 220);

  // A. Readiness
  const ready = await api<{ overallReadiness: number; subjects: unknown[]; workloadEstimate: { isEstimate: boolean } }>(
    '/api/intelligence/readiness',
    {},
    tokenA,
  );
  assert.equal(ready.status, 200);
  assert.equal(ready.data.subjects.length, 3);
  assert.equal(ready.data.workloadEstimate.isEstimate, true);

  // B. Daily Planner (accept creates real task without overwriting)
  const plan = await api<{ recommendations: Array<{ id: string; title: string }> }>('/api/intelligence/planner', {}, tokenA);
  assert.equal(plan.status, 200);
  assert.ok(plan.data.recommendations.length > 0);
  const firstRec = plan.data.recommendations[0];

  const accept = await api<{ recommendation: { status: string }; createdTaskId: string }>(
    `/api/intelligence/planner/${firstRec.id}`,
    { method: 'PATCH', body: JSON.stringify({ action: 'ACCEPT', estimatedMinutes: 55 }) },
    tokenA,
  );
  assert.equal(accept.status, 200);
  assert.equal(accept.data.recommendation.status, 'ACCEPTED');
  assert.ok(accept.data.createdTaskId);

  // D. Mark first real syllabus topic studied -> Spaced Revision scheduled & completed
  const syl = await api<{ subjects: Array<{ chapters: Array<{ topics: Array<{ id: string }> }> }> }>(
    '/api/syllabus',
    {},
    tokenA,
  );
  const firstTopicId = syl.data.subjects[0].chapters[0].topics[0].id;
  await api(
    `/api/syllabus/topics/${firstTopicId}/progress`,
    { method: 'PATCH', body: JSON.stringify({ status: 'LEARNING', completionPct: 60 }) },
    tokenA,
  );
  const revs = await api<{ revisions: Array<{ topic_id: string; stage: string }> }>('/api/intelligence/revisions', {}, tokenA);
  assert.equal(revs.status, 200);
  assert.ok(revs.data.revisions.some((r) => r.topic_id === firstTopicId && r.stage === 'REV_1'));

  const revDone = await api<{ completed: boolean }>(
    `/api/intelligence/revisions/${firstTopicId}/complete`,
    { method: 'POST', body: JSON.stringify({ stage: 'REV_1', accuracyPct: 85 }) },
    tokenA,
  );
  assert.equal(revDone.status, 200);
  assert.equal(revDone.data.completed, true);

  // C & E. PYQ Diagnostics & Performance Intelligence
  const pyq = await api<{ totals: { attempted: number } }>('/api/intelligence/pyq-analytics', {}, tokenA);
  assert.equal(pyq.status, 200);
  const perf = await api<{ weekly: unknown[]; monthly: unknown[] }>('/api/intelligence/performance', {}, tokenA);
  assert.equal(perf.status, 200);
  assert.equal(perf.data.weekly.length, 8);
  assert.equal(perf.data.monthly.length, 6);

  // Mistake Notebook CRUD + reattempt + isolation
  const mis = await api<{ mistake: { id: string; category: string } }>(
    '/api/workspace/mistakes',
    {
      method: 'POST',
      body: JSON.stringify({
        questionRef: 'Q7 Rotational',
        subjectLabel: 'Physics',
        category: 'CALCULATION',
        reason: 'Dropped factor of 1/2 in I_cm',
      }),
    },
    tokenA,
  );
  assert.equal(mis.status, 201);
  const misRe = await api<{ mistake: { reattempt_count: number } }>(
    `/api/workspace/mistakes/${mis.data.mistake.id}/reattempt`,
    { method: 'POST' },
    tokenA,
  );
  assert.equal(misRe.data.mistake.reattempt_count, 1);
  const misB = await api<{ mistakes: unknown[] }>('/api/workspace/mistakes', {}, tokenB);
  assert.equal(misB.data.mistakes.length, 0);

  // Weekly Insights & Personal Bests
  const weekly = await api<{ productiveHoursThisWeek: number; personalBests: { longestStreakDays: number } }>(
    '/api/intelligence/weekly-insights',
    {},
    tokenA,
  );
  assert.equal(weekly.status, 200);
  assert.equal(typeof weekly.data.productiveHoursThisWeek, 'number');
});
