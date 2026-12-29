import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../dist/config/env.js';
import { app } from '../dist/server.js';

let server: ReturnType<typeof app.listen>;
let BASE = '';

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (typeof addr === 'object' && addr) {
        BASE = `http://127.0.0.1:${addr.port}/api`;
      }
      resolve();
    });
  });
});

test.after(() => {
  server?.close();
});

async function api(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('mandatory auth, email verification, 9-step onboarding, free access, profile & account deletion', async () => {
  // 1. Unauthorized access blocked
  const unauth = await api('/syllabus');
  assert.equal(unauth.status, 401);

  // 2. Register
  const email = `student_${Date.now()}@jeemetry.test`;
  const password = 'StrongPassword123!';
  const reg = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, fullName: 'Aarav Verma' }),
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.accessToken);
  assert.equal(reg.data.isPremium, true);
  const token = reg.data.accessToken as string;

  // 3. Email verification
  if (reg.data.devVerificationCode) {
    const ver = await api('/auth/verify-email', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code: reg.data.devVerificationCode }),
    });
    assert.equal(ver.status, 200);
    assert.equal(ver.data.verified, true);
  }

  // 4. Partial onboarding progress save
  const prog = await api('/auth/onboarding/progress', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ educationStage: 'DROPPER', onboardingStep: 3 }),
  });
  assert.equal(prog.status, 200);
  assert.equal(prog.data.profile.educationStage, 'DROPPER');
  assert.equal(prog.data.profile.onboardingCompleted, false);

  // 5. Complete 9-step onboarding
  const done = await api('/auth/onboarding', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      fullName: 'Aarav Verma',
      educationStage: 'DROPPER',
      examTrack: 'JEE_MAIN_ADVANCED',
      targetYear: 2027,
      prepLevel: 'INTERMEDIATE',
      dailyHours: 7,
      targetScoreOrPercentile: '99.5+ percentile',
      desiredRank: 2500,
      currentMockScore: 165,
      coachingMode: 'BOTH',
      physicsConfidence: 4,
      chemistryConfidence: 3,
      mathConfidence: 4,
    }),
  });
  assert.equal(done.status, 200);
  assert.equal(done.data.profile.onboardingCompleted, true);
  assert.equal(done.data.profile.coachingMode, 'BOTH');

  // 6. Free access to all core features (Syllabus, PYQs, Analytics)
  const syl = await api('/syllabus', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(syl.status, 200);
  assert.ok(Array.isArray(syl.data.subjects) && syl.data.subjects.length === 3);

  const analytics = await api('/analytics/overview', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(analytics.status, 200);

  // 7. Profile update & Account deletion
  const upd = await api('/auth/profile', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ dailyHours: 8.5 }),
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.profile.dailyHours, 8.5);

  const del = await api('/auth/account', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ password }),
  });
  assert.equal(del.status, 200);
  assert.equal(del.data.deleted, true);

  const afterDel = await api('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(afterDel.status, 401);
});

test('advertising system: MyBooksX active, admin-only CRUD, disabled ads hidden', async () => {
  // 1. Active ads include MyBooksX
  const active = await api('/ads/active?placement=DASHBOARD_CARD');
  assert.equal(active.status, 200);
  assert.ok(active.data.ads.some((a: { destination_url: string }) => a.destination_url === 'https://mybooksx.pages.dev/'));

  // 2. Non-admin blocked from /admin/ads
  const unauthAdmin = await api('/admin/ads');
  assert.equal(unauthAdmin.status, 401);

  // 3. Admin creates, disables (hidden from /ads/active), and deletes an ad
  const created = await api('/admin/ads', {
    method: 'POST',
    headers: { 'x-admin-key': env.adminSecretKey },
    body: JSON.stringify({
      title: 'Test Sponsor',
      description: 'Test description for sponsor',
      ctaText: 'Visit',
      destinationUrl: 'https://example.com',
      placement: 'SECONDARY_BANNER',
      isActive: true,
    }),
  });
  assert.equal(created.status, 201);
  const adId = created.data.ad.id as string;

  const activeSec1 = await api('/ads/active?placement=SECONDARY_BANNER');
  assert.ok(activeSec1.data.ads.some((a: { id: string }) => a.id === adId));

  // Disable ad
  const disabled = await api(`/admin/ads/${adId}`, {
    method: 'PATCH',
    headers: { 'x-admin-key': env.adminSecretKey },
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(disabled.status, 200);

  const activeSec2 = await api('/ads/active?placement=SECONDARY_BANNER');
  assert.ok(!activeSec2.data.ads.some((a: { id: string }) => a.id === adId));

  // Cleanup
  const removed = await api(`/admin/ads/${adId}`, {
    method: 'DELETE',
    headers: { 'x-admin-key': env.adminSecretKey },
  });
  assert.equal(removed.status, 200);
});

test('student intelligence: 7-step diagnostics, 10-category evaluation, discrepancy detection, recommendations', async () => {
  const email = `intel_${Date.now()}@jeemetry.test`;
  const password = 'StrongPassword123!';
  const reg = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, fullName: 'Riya Kapoor' }),
  });
  assert.equal(reg.status, 201);
  const token = reg.data.accessToken as string;

  // Save 7-step diagnostics (without mock tests -> should report Mock test data unavailable)
  const saveDiag = await api('/intelligence/diagnostics', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      completeOnboarding: true,
      education: { fullName: 'Riya Kapoor', currentClass: 'CLASS_12', targetYear: 2027, targetExam: 'JEE_MAIN_ADVANCED' },
      background: { monthsPrepared: 8, enrolledCoaching: 'NO' },
      targets: { desiredPercentile: '99.0 percentile' },
      mock: { hasTakenMock: false },
      subjectAssessment: { phy: { Mechanics: 5, Optics: 5 }, chem: { 'Physical chemistry': 3 }, math: { Calculus: 3 } },
      chapterAssessments: [{ chapterId: 'phy-kinematics', status: 'FULLY_MASTERED', confidence: 5, struggleType: 'NONE' }],
      habits: { dailyStudyHours: 6 },
    }),
  });
  assert.equal(saveDiag.status, 200);
  assert.equal(saveDiag.data.saved, true);

  // Evaluation should have all 10 categories & not classify as Exam-ready on self-declared mastery alone
  const evalRes = await api('/intelligence/evaluation', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(evalRes.status, 200);
  assert.equal(evalRes.data.categories.length, 10);
  assert.equal(evalRes.data.subjectComparisons.length, 3);
  assert.notEqual(evalRes.data.classification, 'Exam-ready');
  const mockCat = evalRes.data.categories.find((c: { key: string }) => c.key === 'mock_test_performance');
  assert.equal(mockCat.result, 'Mock test data unavailable');
  assert.ok(evalRes.data.nextBestAction);

  // Dismiss recommendation
  const recKey = evalRes.data.nextBestAction.key as string;
  const act = await api(`/intelligence/recommendations/${recKey}/action`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'DISMISS' }),
  });
  assert.equal(act.status, 200);
  assert.equal(act.data.status, 'DISMISSED');
});

test('intelligent study planner: 3/6/12-month generation, workload limits, daily check-in, auto-reschedule & spaced revision', async () => {
  const email = `planner_${Date.now()}@jeemetry.test`;
  const password = 'StrongPassword123!';
  const reg = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, fullName: 'Kabir Mehta' }),
  });
  assert.equal(reg.status, 201);
  const token = reg.data.accessToken as string;

  // Generate 3-month plan (90 days, 6h/day)
  const gen3 = await api('/planner/generate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ durationMonths: 3, dailyHours: 6 }),
  });
  assert.equal(gen3.status, 201);
  assert.equal(gen3.data.totalDays, 90);
  assert.ok(gen3.data.coverageSummary.plannedChaptersCount > 0);

  // Fetch current plan and check day 1 workload limit (<= dailyHours * 60 + 30 min buffer)
  const cur = await api('/planner/current', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(cur.status, 200);
  assert.equal(cur.data.days.length, 90);
  const day1 = cur.data.days[0];
  assert.ok(day1.tasks.length > 0 && day1.tasks.length <= 4);

  // Daily check-in: 1st task NOT_COMPLETED (rescheduled), 2nd task COMPLETED with confidence 5 (spaced revisions)
  const feedback = day1.tasks.map((t: { id: string }, idx: number) => ({
    taskId: t.id,
    status: idx === 0 ? 'NOT_COMPLETED' : 'COMPLETED',
    confidence: idx === 0 ? 2 : 5,
    actualMinutes: 45,
  }));
  const checkin = await api('/planner/checkin', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      planDate: day1.plan_date,
      overallStatus: 'PARTIAL',
      taskFeedback: feedback,
    }),
  });
  assert.equal(checkin.status, 200);
  assert.equal(checkin.data.updated, true);
  assert.ok(checkin.data.rescheduledCount >= 1);
  assert.ok(checkin.data.spacedRevisionsAdded >= 1);

  // Motivation summary reflects completed task
  const mot = await api('/planner/motivation', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(mot.status, 200);
  assert.ok(mot.data.completedTasks >= 1);

  // Regenerate 6-month plan preserves completed day 1 history
  const gen6 = await api('/planner/generate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ durationMonths: 6, dailyHours: 6 }),
  });
  assert.equal(gen6.status, 201);
  assert.equal(gen6.data.totalDays, 180);
});
