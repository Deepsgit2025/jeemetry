import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tempDir = mkdtempSync(join(tmpdir(), 'jee-workspace-test-'));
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

test('all 10 workspace features: CRUD, persistence, isolation, export/import', async () => {
  const regA = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'student.a@example.com',
      password: 'Password123!',
      fullName: 'Student A',
      deviceId: 'dev-a',
      deviceName: 'Test A',
      platform: 'WEB',
    }),
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.accessToken;

  const regB = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'student.b@example.com',
      password: 'Password123!',
      fullName: 'Student B',
      deviceId: 'dev-b',
      deviceName: 'Test B',
      platform: 'WEB',
    }),
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.accessToken;

  // Activate ₹499 entitlement for Student A & B so premium workspace endpoints are authorized
  const { getDb } = await import('../dist/db/client.js');
  const db = getDb();
  const now = new Date().toISOString();
  for (const em of ['student.a@example.com', 'student.b@example.com']) {
    const u = db.prepare('SELECT id FROM users WHERE email = ?').get(em) as { id: string };
    db.prepare(
      `INSERT INTO purchase_entitlements (id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, activated_at)
       VALUES (?, ?, 'PRO_LIFETIME', 'RAZORPAY', ?, ?, 499, 'ACTIVE', ?, ?, ?)`,
    ).run(`ent-${u.id}`, u.id, `ord-${u.id}`, `pay-${u.id}`, now, now, now);
  }

  // 1. Journal
  const jPost = await api<{ entry: { id: string } }>(
    '/api/workspace/journal',
    {
      method: 'POST',
      body: JSON.stringify({ entryDate: '2026-12-13', studied: 'Rotational Motion', learnings: 'Torque = dL/dt' }),
    },
    tokenA,
  );
  assert.equal(jPost.status, 201);
  const jListB = await api<{ entries: unknown[] }>('/api/workspace/journal', {}, tokenB);
  assert.equal(jListB.data.entries.length, 0);

  // 2. Doubts
  const dPost = await api<{ doubt: { id: string } }>(
    '/api/workspace/doubts',
    {
      method: 'POST',
      body: JSON.stringify({ subjectLabel: 'Physics', description: 'Why does rolling friction do zero work?' }),
    },
    tokenA,
  );
  assert.equal(dPost.status, 201);
  const dPatch = await api<{ doubt: { status: string } }>(
    `/api/workspace/doubts/${dPost.data.doubt.id}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'RESOLVED', resolutionNotes: 'Instantaneous contact point is at rest.' }) },
    tokenA,
  );
  assert.equal(dPatch.data.doubt.status, 'RESOLVED');

  // 3. Study Materials
  const mPost = await api<{ material: { id: string } }>(
    '/api/workspace/materials',
    {
      method: 'POST',
      body: JSON.stringify({ title: 'HC Verma Notes', subjectLabel: 'Physics', resourceType: 'LINK', urlOrRef: 'https://example.com' }),
    },
    tokenA,
  );
  assert.equal(mPost.status, 201);

  // 4. Topic Notes
  const nPut = await api<{ note: { formulas: string } }>(
    '/api/workspace/notes/topic/top-phy-kin-1d',
    {
      method: 'PUT',
      body: JSON.stringify({ subjectLabel: 'Physics', topicLabel: '1D Motion', formulas: 'v = u + at' }),
    },
    tokenA,
  );
  assert.equal(nPut.status, 200);
  assert.equal(nPut.data.note.formulas, 'v = u + at');

  // 5. Dependencies
  const deps = await api<{ nodes: Array<{ id: string; prerequisites: string[] }> }>('/api/workspace/dependencies', {}, tokenA);
  assert.equal(deps.status, 200);
  assert.ok(deps.data.nodes.length > 0);

  // 6. Test Reviews
  const tPost = await api<{ id: string }>(
    '/api/workspace/tests',
    {
      method: 'POST',
      body: JSON.stringify({
        testName: 'Mock 1',
        testDate: '2026-12-13',
        totalQuestions: 75,
        correctCount: 52,
        incorrectCount: 15,
        unattemptedCount: 8,
        timeTakenMinutes: 175,
      }),
    },
    tokenA,
  );
  assert.equal(tPost.status, 201);
  const tqPost = await api<{ id: string }>(
    `/api/workspace/tests/${tPost.data.id}/questions`,
    {
      method: 'POST',
      body: JSON.stringify({
        questionRef: 'Q12',
        subjectLabel: 'Mathematics',
        isCorrect: false,
        mistakeReason: 'Sign error',
        toRevise: true,
      }),
    },
    tokenA,
  );
  assert.equal(tqPost.status, 201);

  // 7. Exam Calendar
  const cPost = await api<{ event: { id: string } }>(
    '/api/workspace/calendar',
    { method: 'POST', body: JSON.stringify({ title: 'JEE Main Target', eventType: 'JEE_MAIN', eventDate: '2027-01-22' }) },
    tokenA,
  );
  assert.equal(cPost.status, 201);

  // 8. Reminders
  const rPost = await api<{ reminder: { id: string } }>(
    '/api/workspace/reminders',
    { method: 'POST', body: JSON.stringify({ title: 'Revise Electrostatics', category: 'REVISION', remindAt: '2026-12-14T18:00' }) },
    tokenA,
  );
  assert.equal(rPost.status, 201);

  // 10. Export & Safe Import
  const exp = await api<{ version: string; journalEntries: unknown[]; doubts: unknown[] }>('/api/workspace/export', {}, tokenA);
  assert.equal(exp.status, 200);
  assert.equal(exp.data.journalEntries.length, 1);
  assert.equal(exp.data.doubts.length, 1);

  const imp = await api<{ importedCount: number }>('/api/workspace/import', { method: 'POST', body: JSON.stringify(exp.data) }, tokenB);
  assert.equal(imp.status, 200);
  assert.ok(imp.data.importedCount >= 3);
});
