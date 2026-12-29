import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { computeStudentEvaluation } from '../services/evaluationEngine.js';

export const intelligenceRouter = Router();
intelligenceRouter.use(requireAuth);
intelligenceRouter.use(requirePremium);

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getOrCreateTarget(userId: string) {
  const db = getDb();
  let row = db.prepare('SELECT * FROM student_targets WHERE user_id = ?').get(userId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    const profile = db
      .prepare('SELECT target_score_or_percentile, daily_hours, target_exam_date FROM profiles WHERE user_id = ?')
      .get(userId) as
      | { target_score_or_percentile?: string; daily_hours?: number; target_exam_date?: string }
      | undefined;
    const now = new Date().toISOString();
    const dailyMins = Math.round((profile?.daily_hours ?? 4) * 60);
    db.prepare(
      `INSERT INTO student_targets
        (user_id, target_percentile, target_score, target_exam_date, target_daily_minutes, physics_target_pct, chemistry_target_pct, math_target_pct, updated_at)
       VALUES (?, 99.0, 220, ?, ?, 85, 85, 85, ?)`,
    ).run(userId, profile?.target_exam_date || '', dailyMins, now);
    row = db.prepare('SELECT * FROM student_targets WHERE user_id = ?').get(userId) as Record<string, unknown>;
  }
  return {
    targetPercentile: Number(row.target_percentile ?? 99),
    targetScore: Number(row.target_score ?? 220),
    targetExamDate: String(row.target_exam_date ?? ''),
    targetDailyMinutes: Number(row.target_daily_minutes ?? 240),
    physicsTargetPct: Number(row.physics_target_pct ?? 85),
    chemistryTargetPct: Number(row.chemistry_target_pct ?? 85),
    mathTargetPct: Number(row.math_target_pct ?? 85),
  };
}

function syncSpacedRevisions(userId: string) {
  const db = getDb();
  const studiedTopics = db
    .prepare(
      `SELECT topic_id, status, last_studied_at, updated_at
       FROM user_topic_progress
       WHERE user_id = ? AND status != 'NOT_STARTED'`,
    )
    .all(userId) as Array<{
    topic_id: string;
    status: string;
    last_studied_at: string | null;
    updated_at: string;
  }>;

  const now = new Date().toISOString();
  const stages = [
    { stage: 'REV_1', days: 1 },
    { stage: 'REV_2', days: 7 },
    { stage: 'REV_3', days: 21 },
  ];

  for (const t of studiedTopics) {
    const baseDate = (t.last_studied_at || t.updated_at || now).slice(0, 10);
    for (const st of stages) {
      db.prepare(
        `INSERT OR IGNORE INTO revision_schedule
          (id, user_id, topic_id, stage, due_date, completed_at, accuracy_pct, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, '', ?, ?)`,
      ).run(randomUUID(), userId, t.topic_id, st.stage, addDaysIso(baseDate, st.days), now, now);
    }
  }
}

/* A & F: JEE READINESS INTELLIGENCE + TARGET PROGRESS */
intelligenceRouter.get('/readiness', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const target = getOrCreateTarget(userId);

  const subjectRows = db
    .prepare(
      `SELECT s.id, s.code, s.name,
              COUNT(t.id) as total_topics,
              SUM(CASE WHEN utp.status IN ('PRACTICING', 'MASTERED') THEN 1 ELSE 0 END) as completed_topics,
              COALESCE(AVG(COALESCE(utp.completion_pct, 0)), 0) as avg_completion,
              COALESCE(SUM(utp.questions_attempted), 0) as attempted,
              COALESCE(SUM(utp.correct_answers), 0) as correct
       FROM subjects s
       JOIN chapters c ON c.subject_id = s.id
       JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       GROUP BY s.id
       ORDER BY s.sort_order`,
    )
    .all(userId) as Array<{
    id: string;
    code: string;
    name: string;
    total_topics: number;
    completed_topics: number;
    avg_completion: number;
    attempted: number;
    correct: number;
  }>;

  const mockStats = db
    .prepare(
      `SELECT COUNT(*) as test_count,
              COALESCE(SUM(correct_count), 0) as correct,
              COALESCE(SUM(correct_count + incorrect_count), 0) as attempted
       FROM test_reviews WHERE user_id = ?`,
    )
    .get(userId) as { test_count: number; correct: number; attempted: number };

  const mockAccuracyPct =
    mockStats.attempted > 0 ? Math.round((mockStats.correct / mockStats.attempted) * 100) : null;

  let activeDays14 = 0;
  let totalFocus14Min = 0;
  for (let i = 0; i < 14; i++) {
    const day = addDaysIso(new Date().toISOString().slice(0, 10), -i);
    const sec = (
      db
        .prepare(
          `SELECT COALESCE(SUM(duration_seconds), 0) as s
           FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) = ?`,
        )
        .get(userId, day) as { s: number }
    ).s;
    const att = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM question_attempts WHERE user_id = ? AND substr(created_at, 1, 10) = ?`,
        )
        .get(userId, day) as { c: number }
    ).c;
    if (sec > 0 || att > 0) activeDays14++;
    totalFocus14Min += Math.round(sec / 60);
  }
  const consistencyPct = Math.round((activeDays14 / 14) * 100);

  const totalTopics = subjectRows.reduce((a, b) => a + b.total_topics, 0);
  const completedTopics = subjectRows.reduce((a, b) => a + b.completed_topics, 0);
  const remainingTopics = Math.max(0, totalTopics - completedTopics);
  const overallSyllabusPct =
    subjectRows.length > 0
      ? Math.round(subjectRows.reduce((a, b) => a + b.avg_completion, 0) / subjectRows.length)
      : 0;

  const totalAttempted = subjectRows.reduce((a, b) => a + b.attempted, 0);
  const totalCorrect = subjectRows.reduce((a, b) => a + b.correct, 0);
  const overallPyqAcc = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  // Explainable score: if mock tests exist -> 35% Syllabus + 30% PYQ + 20% Mock + 15% Consistency
  // If no mock tests yet -> 45% Syllabus + 35% PYQ + 20% Consistency
  const overallReadiness =
    mockAccuracyPct !== null
      ? Math.round(
          overallSyllabusPct * 0.35 +
            overallPyqAcc * 0.3 +
            mockAccuracyPct * 0.2 +
            consistencyPct * 0.15,
        )
      : Math.round(overallSyllabusPct * 0.45 + overallPyqAcc * 0.35 + consistencyPct * 0.2);

  const subjects = subjectRows.map((s) => {
    const pyqAcc = s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0;
    const strength = Math.round(s.avg_completion * 0.55 + pyqAcc * 0.45);
    const targetPct =
      s.code === 'PHY'
        ? target.physicsTargetPct
        : s.code === 'CHEM'
          ? target.chemistryTargetPct
          : target.mathTargetPct;
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      totalTopics: s.total_topics,
      completedTopics: s.completed_topics,
      completionPct: Math.round(s.avg_completion),
      pyqAttempted: s.attempted,
      pyqAccuracyPct: pyqAcc,
      readinessStrength: strength,
      targetPct,
      gapToTarget: Math.max(0, targetPct - strength),
    };
  });

  const avgTargetPct = Math.round(
    (target.physicsTargetPct + target.chemistryTargetPct + target.mathTargetPct) / 3,
  );
  const estimatedHoursRemaining = Number((remainingTopics * 2.5).toFixed(1));
  const avgDailyHours14 = Number((totalFocus14Min / 60 / 14).toFixed(1));
  const daysNeededEstimate =
    target.targetDailyMinutes > 0
      ? Math.ceil((estimatedHoursRemaining * 60) / target.targetDailyMinutes)
      : null;

  res.json({
    overallReadiness,
    targetReadinessPct: avgTargetPct,
    gapToTarget: Math.max(0, avgTargetPct - overallReadiness),
    explainability: {
      formula:
        mockAccuracyPct !== null
          ? '35% Syllabus Completion + 30% PYQ Accuracy + 20% Mock Test Accuracy + 15% 14-Day Consistency'
          : '45% Syllabus Completion + 35% PYQ Accuracy + 20% 14-Day Consistency (no mock tests logged yet)',
      syllabusPct: overallSyllabusPct,
      pyqAccuracyPct: overallPyqAcc,
      mockAccuracyPct,
      mockTestCount: mockStats.test_count,
      consistencyPct,
      activeDaysLast14: activeDays14,
    },
    subjects,
    target,
    workloadEstimate: {
      isEstimate: true,
      disclaimer: 'Estimate based on remaining topics (2.5 hrs/topic baseline) and your configured daily goal — not a guaranteed exam outcome.',
      totalTopics,
      completedTopics,
      remainingTopics,
      estimatedHoursRemaining,
      avgDailyHoursLast14: avgDailyHours14,
      estimatedDaysAtTargetPace: daysNeededEstimate,
    },
  });
});

const targetSchema = z.object({
  targetPercentile: z.number().min(50).max(100),
  targetScore: z.number().int().min(30).max(300),
  targetExamDate: z.string().max(20).optional().default(''),
  targetDailyMinutes: z.number().int().min(30).max(900),
  physicsTargetPct: z.number().int().min(10).max(100),
  chemistryTargetPct: z.number().int().min(10).max(100),
  mathTargetPct: z.number().int().min(10).max(100),
});

intelligenceRouter.get('/target', (req: AuthenticatedRequest, res) => {
  res.json({ target: getOrCreateTarget(req.userId!) });
});

intelligenceRouter.put('/target', (req: AuthenticatedRequest, res) => {
  const parsed = targetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid target configuration' });
    return;
  }
  const db = getDb();
  const now = new Date().toISOString();
  const d = parsed.data;
  getOrCreateTarget(req.userId!);
  db.prepare(
    `UPDATE student_targets
     SET target_percentile = ?, target_score = ?, target_exam_date = ?, target_daily_minutes = ?,
         physics_target_pct = ?, chemistry_target_pct = ?, math_target_pct = ?, updated_at = ?
     WHERE user_id = ?`,
  ).run(
    d.targetPercentile,
    d.targetScore,
    d.targetExamDate,
    d.targetDailyMinutes,
    d.physicsTargetPct,
    d.chemistryTargetPct,
    d.mathTargetPct,
    now,
    req.userId!,
  );
  res.json({ target: getOrCreateTarget(req.userId!) });
});

/* B: INTELLIGENT DAILY STUDY PLANNER */
function buildRecommendations(userId: string) {
  const db = getDb();
  syncSpacedRevisions(userId);
  const today = new Date().toISOString().slice(0, 10);

  // Clear only PENDING recommendations for today so accepted/rejected ones are preserved
  db.prepare(`DELETE FROM study_plan_recommendations WHERE user_id = ? AND plan_date = ? AND status = 'PENDING'`).run(
    userId,
    today,
  );

  const candidates: Array<{ topicId: string | null; title: string; reason: string; score: number; minutes: number }> = [];

  // 1. Overdue spaced revisions
  const overdueRevs = db
    .prepare(
      `SELECT r.topic_id, r.stage, r.due_date, t.name as topic_name, s.name as subject_name
       FROM revision_schedule r
       JOIN topics t ON t.id = r.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE r.user_id = ? AND r.completed_at IS NULL AND r.due_date <= ?
       ORDER BY r.due_date ASC LIMIT 3`,
    )
    .all(userId, today) as Array<{ topic_id: string; stage: string; due_date: string; topic_name: string; subject_name: string }>;

  for (const rev of overdueRevs) {
    candidates.push({
      topicId: rev.topic_id,
      title: `Revise ${rev.topic_name} (${rev.subject_name})`,
      reason: `${rev.stage.replace('_', ' ')} revision due since ${rev.due_date}`,
      score: 95,
      minutes: 35,
    });
  }

  // 2. Weak topics (accuracy < 65% with >= 2 attempts or REVISION_REQUIRED)
  const weakTopics = db
    .prepare(
      `SELECT t.id as topic_id, t.name as topic_name, s.name as subject_name,
              utp.questions_attempted, utp.correct_answers, utp.status
       FROM user_topic_progress utp
       JOIN topics t ON t.id = utp.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE utp.user_id = ?
         AND (utp.status = 'REVISION_REQUIRED' OR (utp.questions_attempted >= 2 AND (utp.correct_answers * 100.0 / utp.questions_attempted) < 65))
       LIMIT 3`,
    )
    .all(userId) as Array<{
    topic_id: string;
    topic_name: string;
    subject_name: string;
    questions_attempted: number;
    correct_answers: number;
    status: string;
  }>;

  for (const w of weakTopics) {
    if (candidates.some((c) => c.topicId === w.topic_id)) continue;
    const acc = w.questions_attempted > 0 ? Math.round((w.correct_answers / w.questions_attempted) * 100) : 0;
    candidates.push({
      topicId: w.topic_id,
      title: `Strengthen ${w.topic_name} (${w.subject_name})`,
      reason: `Accuracy is ${acc}% across ${w.questions_attempted} attempts — targeted PYQ practice recommended`,
      score: 88,
      minutes: 45,
    });
  }

  // 3. Unfinished / overdue tasks reminder
  const openTasks = db
    .prepare(
      `SELECT title, due_date, priority FROM tasks
       WHERE user_id = ? AND status != 'COMPLETED' AND due_date <= ?
       ORDER BY due_date ASC LIMIT 2`,
    )
    .all(userId, today) as Array<{ title: string; due_date: string; priority: string }>;

  for (const t of openTasks) {
    candidates.push({
      topicId: null,
      title: `Finish pending task: ${t.title}`,
      reason: `Due ${t.due_date} (${t.priority} priority)`,
      score: 80,
      minutes: 30,
    });
  }

  // 4. Next unstarted topics so even new students get actionable daily plan
  if (candidates.length < 4) {
    const nextTopics = db
      .prepare(
        `SELECT t.id as topic_id, t.name as topic_name, s.name as subject_name
         FROM topics t
         JOIN chapters c ON c.id = t.chapter_id
         JOIN subjects s ON s.id = c.subject_id
         LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
         WHERE utp.status IS NULL OR utp.status = 'NOT_STARTED'
         ORDER BY s.sort_order, c.sort_order, t.sort_order
         LIMIT 4`,
      )
      .all(userId) as Array<{ topic_id: string; topic_name: string; subject_name: string }>;

    for (const nt of nextTopics) {
      if (candidates.length >= 5) break;
      if (candidates.some((c) => c.topicId === nt.topic_id)) continue;
      candidates.push({
        topicId: nt.topic_id,
        title: `Study ${nt.topic_name} (${nt.subject_name})`,
        reason: 'Next foundational topic in your syllabus sequence',
        score: 70,
        minutes: 50,
      });
    }
  }

  const now = new Date().toISOString();
  for (const c of candidates.slice(0, 6)) {
    const existingActioned = db
      .prepare(
        `SELECT id FROM study_plan_recommendations
         WHERE user_id = ? AND plan_date = ? AND title = ? AND status != 'PENDING'`,
      )
      .get(userId, today, c.title);
    if (existingActioned) continue;

    db.prepare(
      `INSERT INTO study_plan_recommendations
        (id, user_id, plan_date, topic_id, title, reason, priority_score, estimated_minutes, status, task_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, ?, ?)`,
    ).run(randomUUID(), userId, today, c.topicId, c.title, c.reason, c.score, c.minutes, now, now);
  }
}

intelligenceRouter.get('/planner', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);
  const existing = db
    .prepare('SELECT * FROM study_plan_recommendations WHERE user_id = ? AND plan_date = ? ORDER BY priority_score DESC')
    .all(userId, today);
  if (existing.length === 0) {
    buildRecommendations(userId);
  }
  const recommendations = db
    .prepare('SELECT * FROM study_plan_recommendations WHERE user_id = ? AND plan_date = ? ORDER BY priority_score DESC')
    .all(userId, today);
  res.json({ planDate: today, recommendations });
});

intelligenceRouter.post('/planner/generate', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);
  buildRecommendations(userId);
  const recommendations = db
    .prepare('SELECT * FROM study_plan_recommendations WHERE user_id = ? AND plan_date = ? ORDER BY priority_score DESC')
    .all(userId, today);
  res.json({ planDate: today, recommendations });
});

intelligenceRouter.patch('/planner/:id', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    action: z.enum(['ACCEPT', 'REJECT']),
    title: z.string().min(1).max(160).optional(),
    estimatedMinutes: z.number().int().min(5).max(360).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid planner action' });
    return;
  }
  const db = getDb();
  const recId = String(req.params.id);
  const rec = db
    .prepare('SELECT * FROM study_plan_recommendations WHERE id = ? AND user_id = ?')
    .get(recId, req.userId!) as Record<string, unknown> | undefined;
  if (!rec) {
    res.status(404).json({ error: 'Recommendation not found' });
    return;
  }
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  let taskId: string | null = null;

  if (parsed.data.action === 'ACCEPT' && rec.status !== 'ACCEPTED') {
    taskId = randomUUID();
    const taskTitle = parsed.data.title ?? String(rec.title);
    const estMins = parsed.data.estimatedMinutes ?? Number(rec.estimated_minutes || 45);
    db.prepare(
      `INSERT INTO tasks
        (id, user_id, title, description, category_id, jee_topic_id, subject_label, topic_label, priority, sort_order, start_date, due_date, recurrence, estimated_minutes, actual_minutes, checklist_json, progress_pct, status, notes, reward_granted, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, 'JEE Study', '', 'HIGH', 0, ?, ?, 'NONE', ?, 0, '[]', 0, 'TODO', ?, 0, NULL, ?, ?)`,
    ).run(
      taskId,
      req.userId!,
      taskTitle,
      String(rec.reason),
      rec.topic_id ? String(rec.topic_id) : null,
      today,
      today,
      estMins,
      'Created from Intelligent Study Planner',
      now,
      now,
    );
  }

  db.prepare(
    `UPDATE study_plan_recommendations
     SET status = ?, title = ?, estimated_minutes = ?, task_id = COALESCE(?, task_id), updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    parsed.data.action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
    parsed.data.title ?? String(rec.title),
    parsed.data.estimatedMinutes ?? Number(rec.estimated_minutes || 45),
    taskId,
    now,
    recId,
    req.userId!,
  );

  const updated = db.prepare('SELECT * FROM study_plan_recommendations WHERE id = ? AND user_id = ?').get(recId, req.userId!);
  res.json({ recommendation: updated, createdTaskId: taskId });
});

/* C: ADVANCED PYQ TRACKER */
intelligenceRouter.get('/pyq-analytics', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const totals = db
    .prepare(
      `SELECT COUNT(*) as attempted, COALESCE(SUM(is_correct), 0) as correct
       FROM question_attempts WHERE user_id = ?`,
    )
    .get(userId) as { attempted: number; correct: number };

  const difficultyRows = db
    .prepare(
      `SELECT q.difficulty, COUNT(*) as attempted, COALESCE(SUM(qa.is_correct), 0) as correct
       FROM question_attempts qa
       JOIN questions q ON q.id = qa.question_id
       WHERE qa.user_id = ?
       GROUP BY q.difficulty`,
    )
    .all(userId) as Array<{ difficulty: string; attempted: number; correct: number }>;

  const topicRows = db
    .prepare(
      `SELECT qa.topic_id, t.name as topic_name, s.name as subject_name,
              COUNT(*) as attempted, COALESCE(SUM(qa.is_correct), 0) as correct,
              AVG(qa.time_taken_seconds) as avg_seconds
       FROM question_attempts qa
       JOIN topics t ON t.id = qa.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE qa.user_id = ?
       GROUP BY qa.topic_id
       ORDER BY (COALESCE(SUM(qa.is_correct), 0) * 1.0 / COUNT(*)) ASC`,
    )
    .all(userId) as Array<{
    topic_id: string;
    topic_name: string;
    subject_name: string;
    attempted: number;
    correct: number;
    avg_seconds: number;
  }>;

  // Improvement across attempts per topic (compare first half vs second half)
  const topicAnalytics = topicRows.map((row) => {
    const seq = db
      .prepare(
        `SELECT is_correct FROM question_attempts
         WHERE user_id = ? AND topic_id = ? ORDER BY created_at ASC`,
      )
      .all(userId, row.topic_id) as Array<{ is_correct: number }>;
    let improvementDeltaPct = 0;
    if (seq.length >= 4) {
      const mid = Math.floor(seq.length / 2);
      const firstHalf = seq.slice(0, mid);
      const secondHalf = seq.slice(mid);
      const firstAcc = (firstHalf.reduce((a, b) => a + b.is_correct, 0) / firstHalf.length) * 100;
      const secondAcc = (secondHalf.reduce((a, b) => a + b.is_correct, 0) / secondHalf.length) * 100;
      improvementDeltaPct = Math.round(secondAcc - firstAcc);
    }
    const accuracyPct = Math.round((row.correct / Math.max(1, row.attempted)) * 100);
    return {
      topicId: row.topic_id,
      topicName: row.topic_name,
      subjectName: row.subject_name,
      attempted: row.attempted,
      correct: row.correct,
      incorrect: row.attempted - row.correct,
      accuracyPct,
      avgSeconds: Math.round(row.avg_seconds || 0),
      improvementDeltaPct,
      needsPractice: accuracyPct < 65 || row.attempted < 3,
    };
  });

  const repeatedMistakes = db
    .prepare(
      `SELECT qa.question_id, q.prompt, t.name as topic_name, s.name as subject_name,
              COUNT(*) as wrong_count
       FROM question_attempts qa
       JOIN questions q ON q.id = qa.question_id
       JOIN topics t ON t.id = qa.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE qa.user_id = ? AND qa.is_correct = 0
       GROUP BY qa.question_id
       HAVING COUNT(*) >= 2
       ORDER BY wrong_count DESC LIMIT 10`,
    )
    .all(userId);

  res.json({
    totals: {
      attempted: totals.attempted,
      correct: totals.correct,
      incorrect: totals.attempted - totals.correct,
      accuracyPct: totals.attempted > 0 ? Math.round((totals.correct / totals.attempted) * 100) : 0,
    },
    byDifficulty: difficultyRows.map((d) => ({
      difficulty: d.difficulty,
      attempted: d.attempted,
      correct: d.correct,
      accuracyPct: d.attempted > 0 ? Math.round((d.correct / d.attempted) * 100) : 0,
    })),
    topicAnalytics,
    repeatedMistakes,
    topicsNeedingPractice: topicAnalytics.filter((t) => t.needsPractice),
  });
});

/* D: SMART REVISION SYSTEM (SPACED REPETITION) */
intelligenceRouter.get('/revisions', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  syncSpacedRevisions(userId);
  const today = new Date().toISOString().slice(0, 10);

  const rows = db
    .prepare(
      `SELECT r.*, t.name as topic_name, c.name as chapter_name, s.name as subject_name,
              COALESCE(utp.questions_attempted, 0) as attempted,
              COALESCE(utp.correct_answers, 0) as correct
       FROM revision_schedule r
       JOIN topics t ON t.id = r.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = r.topic_id AND utp.user_id = r.user_id
       WHERE r.user_id = ?
       ORDER BY (r.completed_at IS NOT NULL) ASC, r.due_date ASC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const items = rows.map((r) => {
    const due = String(r.due_date);
    const overdueDays =
      !r.completed_at && due < today
        ? Math.ceil((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${due}T00:00:00Z`).getTime()) / 86400_000)
        : 0;
    const attempted = Number(r.attempted || 0);
    const correct = Number(r.correct || 0);
    const topicAcc = attempted > 0 ? Math.round((correct / attempted) * 100) : 60;
    const forgettingRisk = r.completed_at ? 0 : Math.min(100, overdueDays * 15 + Math.max(0, 80 - topicAcc));
    return {
      ...r,
      completed_at: r.completed_at ?? null,
      overdueDays,
      isOverdue: !r.completed_at && due < today,
      forgettingRisk,
    };
  });

  res.json({
    revisions: items.sort((a, b) => Number(Boolean(a.completed_at)) - Number(Boolean(b.completed_at)) || b.forgettingRisk - a.forgettingRisk),
    overdueCount: items.filter((i) => i.isOverdue).length,
  });
});

intelligenceRouter.post('/revisions/:topicId/complete', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    stage: z.enum(['REV_1', 'REV_2', 'REV_3']),
    accuracyPct: z.number().int().min(0).max(100).optional(),
    notes: z.string().max(1000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid revision completion payload' });
    return;
  }
  const db = getDb();
  const topicId = String(req.params.topicId);
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM revision_schedule WHERE user_id = ? AND topic_id = ? AND stage = ?')
    .get(req.userId!, topicId, parsed.data.stage) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE revision_schedule SET completed_at = ?, accuracy_pct = ?, notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(now, parsed.data.accuracyPct ?? null, parsed.data.notes, now, existing.id, req.userId!);
  } else {
    db.prepare(
      `INSERT INTO revision_schedule (id, user_id, topic_id, stage, due_date, completed_at, accuracy_pct, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      req.userId!,
      topicId,
      parsed.data.stage,
      now.slice(0, 10),
      now,
      parsed.data.accuracyPct ?? null,
      parsed.data.notes,
      now,
      now,
    );
  }
  res.json({ completed: true });
});

/* E: PERFORMANCE INTELLIGENCE */
intelligenceRouter.get('/performance', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);

  const weekly: Array<{ weekLabel: string; focusHours: number; attempts: number; accuracyPct: number }> = [];
  for (let w = 7; w >= 0; w--) {
    const start = addDaysIso(today, -(w * 7 + 6));
    const end = addDaysIso(today, -(w * 7));
    const sec = (
      db
        .prepare(
          `SELECT COALESCE(SUM(duration_seconds), 0) as s
           FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) BETWEEN ? AND ?`,
        )
        .get(userId, start, end) as { s: number }
    ).s;
    const att = db
      .prepare(
        `SELECT COUNT(*) as total, COALESCE(SUM(is_correct), 0) as correct
         FROM question_attempts WHERE user_id = ? AND substr(created_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(userId, start, end) as { total: number; correct: number };
    weekly.push({
      weekLabel: start.slice(5),
      focusHours: Number((sec / 3600).toFixed(1)),
      attempts: att.total,
      accuracyPct: att.total > 0 ? Math.round((att.correct / att.total) * 100) : 0,
    });
  }

  const monthly: Array<{ month: string; focusHours: number; attempts: number; accuracyPct: number }> = [];
  for (let m = 5; m >= 0; m--) {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() - m);
    const ym = d.toISOString().slice(0, 7);
    const sec = (
      db
        .prepare(
          `SELECT COALESCE(SUM(duration_seconds), 0) as s
           FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 7) = ?`,
        )
        .get(userId, ym) as { s: number }
    ).s;
    const att = db
      .prepare(
        `SELECT COUNT(*) as total, COALESCE(SUM(is_correct), 0) as correct
         FROM question_attempts WHERE user_id = ? AND substr(created_at, 1, 7) = ?`,
      )
      .get(userId, ym) as { total: number; correct: number };
    monthly.push({
      month: ym,
      focusHours: Number((sec / 3600).toFixed(1)),
      attempts: att.total,
      accuracyPct: att.total > 0 ? Math.round((att.correct / att.total) * 100) : 0,
    });
  }

  const activeWeeks = weekly.filter((w) => w.focusHours > 0 || w.attempts > 0);
  const bestWeek =
    activeWeeks.length > 0
      ? [...activeWeeks].sort((a, b) => b.focusHours + b.accuracyPct / 20 - (a.focusHours + a.accuracyPct / 20))[0]
      : null;
  const worstWeek =
    activeWeeks.length > 1
      ? [...activeWeeks].sort((a, b) => a.focusHours + a.accuracyPct / 20 - (b.focusHours + b.accuracyPct / 20))[0]
      : null;

  res.json({
    weekly,
    monthly,
    bestPeriod: bestWeek,
    worstPeriod: worstWeek,
    consistencyScore: Math.round((activeWeeks.length / 8) * 100),
  });
});

/* PREMIUM WEEKLY INSIGHTS & PERSONAL BESTS */
intelligenceRouter.get('/weekly-insights', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);
  const thisWeekStart = addDaysIso(today, -6);
  const prevWeekStart = addDaysIso(today, -13);
  const prevWeekEnd = addDaysIso(today, -7);

  const thisSec = (
    db
      .prepare(
        `SELECT COALESCE(SUM(duration_seconds), 0) as s
         FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(userId, thisWeekStart, today) as { s: number }
  ).s;

  const prevSec = (
    db
      .prepare(
        `SELECT COALESCE(SUM(duration_seconds), 0) as s
         FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) BETWEEN ? AND ?`,
      )
      .get(userId, prevWeekStart, prevWeekEnd) as { s: number }
  ).s;

  const subjectPerf = db
    .prepare(
      `SELECT s.name, s.code,
              COALESCE(SUM(CASE WHEN substr(qa.created_at, 1, 10) BETWEEN ? AND ? THEN 1 ELSE 0 END), 0) as this_att,
              COALESCE(SUM(CASE WHEN substr(qa.created_at, 1, 10) BETWEEN ? AND ? AND qa.is_correct = 1 THEN 1 ELSE 0 END), 0) as this_corr,
              COALESCE(SUM(CASE WHEN substr(qa.created_at, 1, 10) BETWEEN ? AND ? THEN 1 ELSE 0 END), 0) as prev_att,
              COALESCE(SUM(CASE WHEN substr(qa.created_at, 1, 10) BETWEEN ? AND ? AND qa.is_correct = 1 THEN 1 ELSE 0 END), 0) as prev_corr
       FROM subjects s
       JOIN chapters c ON c.subject_id = s.id
       JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN question_attempts qa ON qa.topic_id = t.id AND qa.user_id = ?
       GROUP BY s.id`,
    )
    .all(thisWeekStart, today, thisWeekStart, today, prevWeekStart, prevWeekEnd, prevWeekStart, prevWeekEnd, userId) as Array<{
    name: string;
    code: string;
    this_att: number;
    this_corr: number;
    prev_att: number;
    prev_corr: number;
  }>;

  const improved: string[] = [];
  const weakened: string[] = [];
  let attentionSubject: { name: string; accuracy: number } | null = null;

  for (const s of subjectPerf) {
    const thisAcc = s.this_att > 0 ? Math.round((s.this_corr / s.this_att) * 100) : null;
    const prevAcc = s.prev_att > 0 ? Math.round((s.prev_corr / s.prev_att) * 100) : null;
    if (thisAcc !== null && prevAcc !== null) {
      if (thisAcc > prevAcc) improved.push(`${s.name} accuracy rose from ${prevAcc}% to ${thisAcc}%`);
      if (thisAcc < prevAcc) weakened.push(`${s.name} accuracy dipped from ${prevAcc}% to ${thisAcc}%`);
    } else if (thisAcc !== null && thisAcc >= 75) {
      improved.push(`${s.name} maintained ${thisAcc}% PYQ accuracy this week`);
    }
    if (thisAcc !== null && (!attentionSubject || thisAcc < attentionSubject.accuracy)) {
      attentionSubject = { name: s.name, accuracy: thisAcc };
    }
  }

  const weakTopics = db
    .prepare(
      `SELECT t.name, s.name as subject_name, utp.questions_attempted, utp.correct_answers
       FROM user_topic_progress utp
       JOIN topics t ON t.id = utp.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE utp.user_id = ? AND (utp.status = 'REVISION_REQUIRED' OR (utp.questions_attempted >= 2 AND (utp.correct_answers * 100.0 / utp.questions_attempted) < 65))
       LIMIT 4`,
    )
    .all(userId) as Array<{ name: string; subject_name: string; questions_attempted: number; correct_answers: number }>;

  const profile = db
    .prepare('SELECT streak_days, longest_streak, xp FROM profiles WHERE user_id = ?')
    .get(userId) as { streak_days: number; longest_streak: number; xp: number } | undefined;

  const bestSessionSec = (
    db
      .prepare('SELECT COALESCE(MAX(duration_seconds), 0) as m FROM study_sessions WHERE user_id = ?')
      .get(userId) as { m: number }
  ).m;

  const bestMockScore = (
    db
      .prepare('SELECT COALESCE(MAX(total_score), 0) as m FROM test_reviews WHERE user_id = ?')
      .get(userId) as { m: number }
  ).m;

  const productiveHoursThisWeek = Number((thisSec / 3600).toFixed(1));
  const productiveHoursLastWeek = Number((prevSec / 3600).toFixed(1));

  if (productiveHoursThisWeek > productiveHoursLastWeek) {
    improved.push(`Focus time increased from ${productiveHoursLastWeek}h to ${productiveHoursThisWeek}h`);
  } else if (productiveHoursLastWeek > 0 && productiveHoursThisWeek < productiveHoursLastWeek) {
    weakened.push(`Focus time dropped from ${productiveHoursLastWeek}h to ${productiveHoursThisWeek}h`);
  }

  const nextWeekPriorities: string[] = [];
  if (weakTopics.length > 0) {
    nextWeekPriorities.push(`Revisit ${weakTopics.slice(0, 2).map((w) => w.name).join(' & ')} before new chapters.`);
  }
  if (attentionSubject) {
    nextWeekPriorities.push(`Allocate extra practice blocks to ${attentionSubject.name} (${attentionSubject.accuracy}% accuracy).`);
  }
  if (nextWeekPriorities.length === 0) {
    nextWeekPriorities.push('Log at least 3 focused study sessions and attempt 10 PYQs to build weekly diagnostics.');
  }

  res.json({
    productiveHoursThisWeek,
    productiveHoursLastWeek,
    improved,
    weakened,
    topicsNeedingAttention: weakTopics.map((w) => ({
      name: w.name,
      subjectName: w.subject_name,
      accuracyPct: w.questions_attempted > 0 ? Math.round((w.correct_answers / w.questions_attempted) * 100) : 0,
    })),
    subjectNeedingAttention: attentionSubject?.name ?? 'Balanced / Insufficient data',
    nextWeekPriorities,
    personalBests: {
      longestStreakDays: Math.max(profile?.longest_streak ?? 0, profile?.streak_days ?? 0),
      longestFocusMinutes: Math.round(bestSessionSec / 60),
      highestMockScore: bestMockScore,
      totalXp: profile?.xp ?? 0,
    },
  });
});

/* G: 7-STEP DIAGNOSTICS & ACTUAL STUDENT EVALUATION ENGINE */
intelligenceRouter.get('/diagnostics', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const diag = db
    .prepare('SELECT * FROM student_diagnostics WHERE user_id = ?')
    .get(userId) as Record<string, string> | undefined;
  const chapterAssessments = db
    .prepare('SELECT * FROM chapter_self_assessments WHERE user_id = ?')
    .all(userId);

  const parse = (raw?: string) => {
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  };

  res.json({
    education: parse(diag?.education_json),
    background: parse(diag?.background_json),
    targets: parse(diag?.targets_json),
    mock: parse(diag?.mock_json),
    subjectAssessment: parse(diag?.subject_assessment_json),
    habits: parse(diag?.habits_json),
    chapterAssessments,
  });
});

intelligenceRouter.put('/diagnostics', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT * FROM student_diagnostics WHERE user_id = ?')
    .get(userId) as Record<string, string> | undefined;

  const mergeJson = (key: string, existingRaw?: string) => {
    const incoming = req.body?.[key];
    if (incoming === undefined) return existingRaw ?? '{}';
    return JSON.stringify(incoming);
  };

  const eduJson = mergeJson('education', existing?.education_json);
  const bgJson = mergeJson('background', existing?.background_json);
  const tgtJson = mergeJson('targets', existing?.targets_json);
  const mockJson = mergeJson('mock', existing?.mock_json);
  const subJson = mergeJson('subjectAssessment', existing?.subject_assessment_json);
  const habitsJson = mergeJson('habits', existing?.habits_json);

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO student_diagnostics
        (user_id, education_json, background_json, targets_json, mock_json, subject_assessment_json, habits_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
        education_json = excluded.education_json,
        background_json = excluded.background_json,
        targets_json = excluded.targets_json,
        mock_json = excluded.mock_json,
        subject_assessment_json = excluded.subject_assessment_json,
        habits_json = excluded.habits_json,
        updated_at = excluded.updated_at`,
    ).run(userId, eduJson, bgJson, tgtJson, mockJson, subJson, habitsJson, now);

    // Chapter self-assessments (Step F) - stored separately from verified 2-PYQ topic mastery
    const chapters = req.body?.chapterAssessments;
    if (Array.isArray(chapters)) {
      const upsert = db.prepare(
        `INSERT INTO chapter_self_assessments
          (user_id, chapter_id, status, confidence, approx_pyq_accuracy, questions_practised, last_revision_date, struggle_type, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, chapter_id) DO UPDATE SET
          status = excluded.status,
          confidence = excluded.confidence,
          approx_pyq_accuracy = excluded.approx_pyq_accuracy,
          questions_practised = excluded.questions_practised,
          last_revision_date = excluded.last_revision_date,
          struggle_type = excluded.struggle_type,
          updated_at = excluded.updated_at`,
      );
      for (const ch of chapters) {
        if (!ch?.chapterId) continue;
        upsert.run(
          userId,
          String(ch.chapterId),
          String(ch.status || 'NOT_STARTED'),
          Number(ch.confidence ?? 3),
          ch.approxPyqAccuracy !== undefined && ch.approxPyqAccuracy !== null && ch.approxPyqAccuracy !== ''
            ? Number(ch.approxPyqAccuracy)
            : null,
          ch.questionsPractised !== undefined && ch.questionsPractised !== null && ch.questionsPractised !== ''
            ? Number(ch.questionsPractised)
            : null,
          ch.lastRevisionDate ? String(ch.lastRevisionDate) : null,
          String(ch.struggleType || 'NONE'),
          now,
        );
      }
    }

    if (req.body?.completeOnboarding) {
      const edu = req.body?.education || {};
      const tgt = req.body?.targets || {};
      const habits = req.body?.habits || {};
      db.prepare(
        `UPDATE profiles SET
          full_name = COALESCE(NULLIF(?, ''), full_name),
          education_stage = COALESCE(NULLIF(?, ''), education_stage),
          exam_track = COALESCE(NULLIF(?, ''), exam_track),
          target_year = COALESCE(?, target_year),
          daily_hours = COALESCE(?, daily_hours),
          target_score_or_percentile = COALESCE(NULLIF(?, ''), target_score_or_percentile),
          onboarding_completed = 1,
          onboarding_step = 7,
          updated_at = ?
         WHERE user_id = ?`,
      ).run(
        String(edu.fullName || ''),
        String(edu.currentClass || ''),
        String(edu.targetExam || ''),
        edu.targetYear ? Number(edu.targetYear) : null,
        habits.dailyStudyHours ? Number(habits.dailyStudyHours) : null,
        tgt.desiredPercentile ? String(tgt.desiredPercentile) : '',
        now,
        userId,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ saved: true });
});

intelligenceRouter.get('/evaluation', (req: AuthenticatedRequest, res) => {
  res.json(computeStudentEvaluation(req.userId!));
});

intelligenceRouter.post('/recommendations/:key/action', (req: AuthenticatedRequest, res) => {
  const status = req.body?.action === 'COMPLETE' ? 'COMPLETED' : 'DISMISSED';
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO recommendation_actions (user_id, rec_key, status, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, rec_key) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
  ).run(req.userId!, String(req.params.key), status, now);
  res.json({ ok: true, status });
});
