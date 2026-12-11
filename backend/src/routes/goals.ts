import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { grantReward, touchStudyStreak } from '../services/rewards.js';

export const goalsRouter = Router();
goalsRouter.use(requireAuth);
goalsRouter.use(requirePremium);

const goalCreateSchema = z.object({
  title: z.string().min(2).max(120),
  period: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
  metricType: z.enum(['TOPICS', 'QUESTIONS', 'MINUTES', 'CHAPTERS', 'MOCK_TESTS']),
  targetValue: z.number().int().min(1).max(1000),
  topicId: z.string().nullable().optional(),
  chapterId: z.string().nullable().optional(),
  subjectId: z.string().nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const goalUpdateSchema = z.object({
  title: z.string().min(2).max(120).optional(),
  targetValue: z.number().int().min(1).max(1000).optional(),
  currentValue: z.number().int().min(0).max(10000).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['ACTIVE', 'COMPLETED', 'MISSED']).optional(),
});

function refreshMissedGoals(userId: string) {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(
    `UPDATE goals SET status = 'MISSED'
     WHERE user_id = ? AND status = 'ACTIVE' AND due_date < ?`,
  ).run(userId, today);
}

goalsRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  refreshMissedGoals(userId);

  const goals = db
    .prepare(
      `SELECT g.*, t.name as topic_name, c.name as chapter_name, s.name as subject_name, s.code as subject_code
       FROM goals g
       LEFT JOIN topics t ON t.id = g.topic_id
       LEFT JOIN chapters c ON c.id = g.chapter_id
       LEFT JOIN subjects s ON s.id = g.subject_id
       WHERE g.user_id = ?
       ORDER BY
         CASE g.status WHEN 'ACTIVE' THEN 0 WHEN 'COMPLETED' THEN 1 ELSE 2 END,
         g.due_date ASC,
         g.created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const total = goals.length;
  const completed = goals.filter((g) => g.status === 'COMPLETED').length;
  const missed = goals.filter((g) => g.status === 'MISSED').length;
  const active = goals.filter((g) => g.status === 'ACTIVE').length;

  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const weeklyGoals = goals.filter((g) => String(g.due_date) >= weekAgo);
  const weeklyCompleted = weeklyGoals.filter((g) => g.status === 'COMPLETED').length;
  const weeklyCompletionRate =
    weeklyGoals.length > 0 ? Math.round((weeklyCompleted / weeklyGoals.length) * 100) : 0;

  res.json({
    goals: goals.map((g) => ({
      id: g.id,
      title: g.title,
      period: g.period,
      metricType: g.metric_type,
      targetValue: g.target_value,
      currentValue: g.current_value,
      topicId: g.topic_id,
      topicName: g.topic_name,
      chapterId: g.chapter_id,
      chapterName: g.chapter_name,
      subjectId: g.subject_id,
      subjectName: g.subject_name,
      subjectCode: g.subject_code,
      dueDate: g.due_date,
      status: g.status,
      completedAt: g.completed_at,
      createdAt: g.created_at,
    })),
    summary: {
      total,
      active,
      completed,
      missed,
      weeklyCompletionRate,
    },
  });
});

goalsRouter.post('/', (req: AuthenticatedRequest, res) => {
  const parsed = goalCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid goal data' });
    return;
  }

  const db = getDb();
  if (!req.isPremium) {
    const activeCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM goals WHERE user_id = ? AND status = 'ACTIVE'`)
        .get(req.userId!) as { cnt: number }
    ).cnt;
    if (activeCount >= 2) {
      res.status(403).json({
        error: 'Free tier allows up to 2 active goals. Upgrade to Pro (₹99) for unlimited goals.',
        code: 'PREMIUM_REQUIRED',
      });
      return;
    }
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  const d = parsed.data;

  db.prepare(
    `INSERT INTO goals (
       id, user_id, title, period, metric_type, target_value, current_value,
       topic_id, chapter_id, subject_id, due_date, status, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'ACTIVE', ?)`,
  ).run(
    id,
    req.userId!,
    d.title.trim(),
    d.period,
    d.metricType,
    d.targetValue,
    d.topicId ?? null,
    d.chapterId ?? null,
    d.subjectId ?? null,
    d.dueDate,
    now,
  );

  res.status(201).json({ id });
});

goalsRouter.patch('/:id', (req: AuthenticatedRequest, res) => {
  const parsed = goalUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid goal update' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const goalId = String(req.params.id);

  const existing = db
    .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
    .get(goalId, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Goal not found' });
    return;
  }

  const nextTitle = parsed.data.title?.trim() ?? String(existing.title);
  const nextTarget = parsed.data.targetValue ?? Number(existing.target_value);
  const nextCurrent = parsed.data.currentValue ?? Number(existing.current_value);
  const nextDue = parsed.data.dueDate ?? String(existing.due_date);

  let nextStatus = parsed.data.status ?? String(existing.status);
  if (nextCurrent >= nextTarget && nextStatus !== 'COMPLETED') {
    nextStatus = 'COMPLETED';
  }

  const wasCompleted = existing.status === 'COMPLETED';
  const nowCompleted = nextStatus === 'COMPLETED';
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE goals
     SET title = ?, target_value = ?, current_value = ?, due_date = ?, status = ?,
         completed_at = CASE WHEN ? = 1 AND completed_at IS NULL THEN ? ELSE completed_at END
     WHERE id = ? AND user_id = ?`,
  ).run(
    nextTitle,
    nextTarget,
    Math.min(nextCurrent, nextTarget),
    nextDue,
    nextStatus,
    nowCompleted ? 1 : 0,
    now,
    goalId,
    userId,
  );

  let reward = null;
  if (!wasCompleted && nowCompleted) {
    touchStudyStreak(userId);
    const period = String(existing.period);
    const xpDelta = period === 'MONTHLY' ? 90 : period === 'WEEKLY' ? 50 : 25;
    const coinsDelta = period === 'MONTHLY' ? 30 : period === 'WEEKLY' ? 15 : 8;

    reward = grantReward({
      userId,
      eventType: `GOAL_${period}`,
      title: `Goal Completed: ${nextTitle}`,
      description: `Finished your ${period.toLowerCase()} target.`,
      xpDelta,
      coinsDelta,
      metadata: { goalId },
    });
  }

  res.json({
    id: goalId,
    status: nextStatus,
    currentValue: Math.min(nextCurrent, nextTarget),
    reward,
  });
});

goalsRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM goals WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Goal not found' });
    return;
  }
  res.json({ deleted: true });
});
