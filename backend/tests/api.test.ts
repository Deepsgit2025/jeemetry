import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tempDir = mkdtempSync(join(tmpdir(), 'jee-tracker-test-'));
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

test('health endpoint returns seeded syllabus and question counts', async () => {
  const res = await api<{ ok: boolean; counts: { subjects: number; chapters: number; topics: number; questions: number } }>(
    '/api/health',
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.counts.subjects, 3);
  assert.ok(res.data.counts.chapters >= 20);
  assert.ok(res.data.counts.topics >= 30);
  assert.ok(res.data.counts.questions >= 90);
});

test('full student workflow: register, onboard, challenge, goals, focus, analytics, isolation', async () => {
  const regA = await api<{ accessToken: string; user: { id: string } }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'studentA@example.com',
      password: 'Password123!',
      fullName: 'Aarav Sharma',
    }),
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.accessToken;

  const regB = await api<{ accessToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'studentB@example.com',
      password: 'Password123!',
      fullName: 'Diya Patel',
    }),
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.accessToken;

  // Onboarding
  const onboard = await api<{ profile: { onboardingCompleted: boolean } }>(
    '/api/auth/onboarding',
    {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: 'Aarav Sharma',
        examTrack: 'JEE_MAIN_ADVANCED',
        targetYear: 2027,
        prepLevel: 'INTERMEDIATE',
        dailyHours: 6,
        targetScoreOrPercentile: '99.5 percentile',
      }),
    },
    tokenA,
  );
  assert.equal(onboard.status, 200);
  assert.equal(onboard.data.profile.onboardingCompleted, true);

  // Free user should be gated from Syllabus, PYQs, Visual Analytics, and JEE Topic linking in Tasks
  const freeSyllabus = await api<{ code: string }>('/api/syllabus', {}, tokenA);
  assert.equal(freeSyllabus.status, 403);
  assert.equal(freeSyllabus.data.code, 'PREMIUM_REQUIRED');

  const freeVisual = await api<{ code: string }>('/api/analytics/visual', {}, tokenA);
  assert.equal(freeVisual.status, 403);
  assert.equal(freeVisual.data.code, 'PREMIUM_REQUIRED');

  const freeJeeTask = await api<{ code: string }>(
    '/api/tasks',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Blocked JEE Topic Task',
        dueDate: new Date().toISOString().slice(0, 10),
        jeeTopicId: 'phy-kin-1d',
      }),
    },
    tokenA,
  );
  assert.equal(freeJeeTask.status, 403);
  assert.equal(freeJeeTask.data.code, 'PREMIUM_REQUIRED');

  // Verify UPI ID 9644570828@fam in licensing status and submit UTR
  const licStatus = await api<{ isPremium: boolean; upiId: string; upiPayUri: string }>(
    '/api/licensing/status',
    {},
    tokenA,
  );
  assert.equal(licStatus.status, 200);
  assert.equal(licStatus.data.isPremium, false);
  assert.equal(licStatus.data.upiId, '9644570828@fam');
  assert.ok(licStatus.data.upiPayUri.includes('9644570828%40fam'));

  const upiSub = await api<{ id: string; status: string }>(
    '/api/licensing/upi-submit',
    {
      method: 'POST',
      body: JSON.stringify({ utrNumber: '434599887766', payerUpi: 'aarav@okaxis' }),
    },
    tokenA,
  );
  assert.equal(upiSub.status, 201);
  assert.equal(upiSub.data.status, 'PENDING');

  // Secret Admin Panel: wrong key rejected, valid key approves payment -> unlocks Pro
  const badAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { 'x-admin-key': 'wrong-key' },
  });
  assert.equal(badAdmin.status, 401);

  const approveRes = await fetch(`${baseUrl}/api/admin/payments/${upiSub.data.id}/approve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-key': 'jeetracker-admin-2026',
    },
    body: JSON.stringify({ note: 'Verified in FamPay' }),
  });
  assert.equal(approveRes.status, 200);

  const licAfter = await api<{ isPremium: boolean }>('/api/licensing/status', {}, tokenA);
  assert.equal(licAfter.data.isPremium, true);

  // Start 2-question challenge on phy-kin-1d (now Pro!)
  const startChallenge = await api<{ questions: Array<{ id: string }> }>(
    '/api/syllabus/topics/phy-kin-1d/challenge/start',
    { method: 'POST', body: JSON.stringify({ excludeQuestionIds: [] }) },
    tokenA,
  );
  assert.equal(startChallenge.status, 200);
  assert.equal(startChallenge.data.questions.length, 2);

  // Submit correct answers for the known starter questions in phy-kin-1d
  const answerMap: Record<string, string> = {
    'q-phy-kin-1d-1': '18',
    'q-phy-kin-1d-2': '48 km/h',
    'q-phy-kin-1d-3': '0',
  };
  const submitChallenge = await api<{ passed: boolean; reward: { xpDelta: number; coinsDelta: number } | null }>(
    '/api/syllabus/topics/phy-kin-1d/challenge/submit',
    {
      method: 'POST',
      body: JSON.stringify({
        answers: startChallenge.data.questions.map((q) => ({
          questionId: q.id,
          studentAnswer: answerMap[q.id],
          timeTakenSeconds: 30,
        })),
      }),
    },
    tokenA,
  );
  assert.equal(submitChallenge.status, 200);
  assert.equal(submitChallenge.data.passed, true);
  assert.ok((submitChallenge.data.reward?.xpDelta ?? 0) >= 60);

  // Create & complete a goal for Student A
  const today = new Date().toISOString().slice(0, 10);
  const createGoal = await api<{ id: string }>(
    '/api/goals',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Master Kinematics 1D',
        period: 'DAILY',
        metricType: 'TOPICS',
        targetValue: 1,
        subjectId: 'phy',
        topicId: 'phy-kin-1d',
        dueDate: today,
      }),
    },
    tokenA,
  );
  assert.equal(createGoal.status, 201);

  const completeGoal = await api<{ status: string; reward: { xpDelta: number } | null }>(
    `/api/goals/${createGoal.data.id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ currentValue: 1, status: 'COMPLETED' }),
    },
    tokenA,
  );
  assert.equal(completeGoal.status, 200);
  assert.equal(completeGoal.data.status, 'COMPLETED');
  assert.ok((completeGoal.data.reward?.xpDelta ?? 0) > 0);

  // Student B (Free tier) is blocked from Goals and must not see Student A's tasks
  const goalsB = await api<{ code: string }>('/api/goals', {}, tokenB);
  assert.equal(goalsB.status, 403);
  assert.equal(goalsB.data.code, 'PREMIUM_REQUIRED');

  const tasksB = await api<{ tasks: unknown[] }>('/api/tasks', {}, tokenB);
  assert.equal(tasksB.status, 200);
  assert.equal(tasksB.data.tasks.length, 0);

  // Analytics reflects Student A's real progress
  const analyticsA = await api<{ totals: { questionsAttempted: number; accuracyPct: number } }>(
    '/api/analytics/overview',
    {},
    tokenA,
  );
  assert.equal(analyticsA.status, 200);
  assert.equal(analyticsA.data.totals.questionsAttempted, 2);
  assert.equal(analyticsA.data.totals.accuracyPct, 100);

  // Custom Category + Recurring Custom Task + Duplicate Reward Prevention
  const catRes = await api<{ id: string }>(
    '/api/tasks/categories',
    { method: 'POST', body: JSON.stringify({ name: 'Coding & Algorithms', color: '#9BD7B4' }) },
    tokenA,
  );
  assert.equal(catRes.status, 201);

  const taskRes = await api<{ id: string }>(
    '/api/tasks',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Solve 50 Physics Numericals',
        categoryId: catRes.data.id,
        jeeTopicId: 'phy-kin-1d',
        subjectLabel: 'Physics',
        priority: 'HIGH',
        dueDate: today,
        recurrence: 'DAILY',
        estimatedMinutes: 60,
        checklist: [
          { text: 'Part A', done: false },
          { text: 'Part B', done: false },
        ],
      }),
    },
    tokenA,
  );
  assert.equal(taskRes.status, 201);

  // Complete task -> grants reward once, spawns next daily instance, unlocks FIRST_STEP badge
  const completeTask = await api<{
    status: string;
    reward: { xpDelta: number; unlockedAchievements: Array<{ code: string }> } | null;
    spawnedNextTaskId: string | null;
  }>(
    `/api/tasks/${taskRes.data.id}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'COMPLETED' }) },
    tokenA,
  );
  assert.equal(completeTask.status, 200);
  assert.equal(completeTask.data.status, 'COMPLETED');
  assert.equal(completeTask.data.reward?.xpDelta, 40);
  assert.ok(completeTask.data.spawnedNextTaskId);
  assert.ok(completeTask.data.reward?.unlockedAchievements.some((a) => a.code === 'FIRST_STEP'));

  // Toggle incomplete and re-complete -> must NOT grant duplicate reward
  await api(`/api/tasks/${taskRes.data.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'TODO' }) }, tokenA);
  const reComplete = await api<{ reward: unknown }>(
    `/api/tasks/${taskRes.data.id}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'COMPLETED' }) },
    tokenA,
  );
  assert.equal(reComplete.data.reward, null);

  // Challenge syncs automatically with completed task
  const chCreate = await api<{ id: string }>(
    '/api/challenges',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Complete 1 Custom Task',
        metricType: 'TASKS',
        targetValue: 1,
        durationDays: 7,
        xpReward: 100,
        coinsReward: 25,
      }),
    },
    tokenA,
  );
  assert.equal(chCreate.status, 201);

  const chList = await api<{ challenges: Array<{ id: string; status: string; currentValue: number }> }>(
    '/api/challenges',
    {},
    tokenA,
  );
  assert.equal(chList.status, 200);
  const synced = chList.data.challenges.find((c) => c.id === chCreate.data.id);
  assert.equal(synced?.status, 'COMPLETED');
  assert.equal(synced?.currentValue, 1);

  // Visual Analytics returns real heatmap + range series
  const visual = await api<{ heatmap: unknown[]; series: unknown[]; streaks: { currentStreak: number } }>(
    '/api/analytics/visual?range=WEEKLY',
    {},
    tokenA,
  );
  assert.equal(visual.status, 200);
  assert.equal(visual.data.heatmap.length, 365);
  assert.equal(visual.data.series.length, 7);
  assert.ok(visual.data.streaks.currentStreak >= 1);
});
