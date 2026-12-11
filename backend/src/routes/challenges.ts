import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { grantReward } from '../services/rewards.js';

export const challengesRouter = Router();
challengesRouter.use(requireAuth);

const PREDEFINED_TEMPLATES = [
  {
    key: 'tpl-7d-streak',
    title: '7-Day Study Streak',
    description: 'Log study activity, tasks, or practice on 7 consecutive days.',
    metricType: 'STREAK',
    targetValue: 7,
    durationDays: 14,
    xpReward: 180,
    coinsReward: 45,
  },
  {
    key: 'tpl-30-tasks',
    title: 'Finish 30 Custom Tasks',
    description: 'Complete 30 custom study or personal tasks within 30 days.',
    metricType: 'TASKS',
    targetValue: 30,
    durationDays: 30,
    xpReward: 250,
    coinsReward: 70,
  },
  {
    key: 'tpl-200-questions',
    title: 'Solve 200 Questions',
    description: 'Attempt 200 practice or PYQ problems this month.',
    metricType: 'QUESTIONS',
    targetValue: 200,
    durationDays: 30,
    xpReward: 300,
    coinsReward: 80,
  },
  {
    key: 'tpl-5-topics',
    title: 'Master 5 Syllabus Topics',
    description: 'Pass 5 topic verification challenges in 7 days.',
    metricType: 'TOPICS',
    targetValue: 5,
    durationDays: 7,
    xpReward: 220,
    coinsReward: 60,
  },
  {
    key: 'tpl-20h-focus',
    title: '20 Hours Deep Focus',
    description: 'Accumulate 20 hours in the Focus Timer this week.',
    metricType: 'FOCUS_HOURS',
    targetValue: 20,
    durationDays: 7,
    xpReward: 280,
    coinsReward: 75,
  },
];

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function computeChallengeProgress(userId: string, ch: Record<string, unknown>): number {
  const db = getDb();
  const start = String(ch.start_date);
  const end = String(ch.end_date);
  const metric = String(ch.metric_type);

  if (metric === 'TASKS') {
    return (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM tasks
           WHERE user_id = ? AND status = 'COMPLETED'
             AND substr(COALESCE(completed_at, updated_at), 1, 10) BETWEEN ? AND ?`,
        )
        .get(userId, start, end) as { cnt: number }
    ).cnt;
  }
  if (metric === 'QUESTIONS') {
    return (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM question_attempts
           WHERE user_id = ? AND substr(created_at, 1, 10) BETWEEN ? AND ?`,
        )
        .get(userId, start, end) as { cnt: number }
    ).cnt;
  }
  if (metric === 'TOPICS') {
    return (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM user_topic_progress
           WHERE user_id = ? AND status = 'MASTERED'
             AND substr(COALESCE(challenge_unlocked_at, updated_at), 1, 10) BETWEEN ? AND ?`,
        )
        .get(userId, start, end) as { cnt: number }
    ).cnt;
  }
  if (metric === 'FOCUS_HOURS') {
    const sec = (
      db
        .prepare(
          `SELECT COALESCE(SUM(duration_seconds), 0) as s FROM study_sessions
           WHERE user_id = ? AND substr(started_at, 1, 10) BETWEEN ? AND ?`,
        )
        .get(userId, start, end) as { s: number }
    ).s;
    return Math.floor(sec / 3600);
  }
  if (metric === 'STREAK') {
    const p = db.prepare('SELECT streak_days FROM profiles WHERE user_id = ?').get(userId) as
      | { streak_days: number }
      | undefined;
    return p?.streak_days ?? 0;
  }
  return Number(ch.current_value ?? 0);
}

challengesRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const rows = db
    .prepare('SELECT * FROM challenges WHERE user_id = ? ORDER BY status ASC, end_date ASC, created_at DESC')
    .all(userId) as Array<Record<string, unknown>>;

  const updated = rows.map((ch) => {
    const liveVal = computeChallengeProgress(userId, ch);
    const target = Number(ch.target_value);
    const currentValue = Math.max(Number(ch.current_value ?? 0), liveVal);

    let status = String(ch.status);
    let rewardGranted = Boolean(ch.reward_granted);

    if (status === 'ACTIVE' && currentValue >= target) {
      status = 'COMPLETED';
      db.prepare(
        `UPDATE challenges SET current_value = ?, status = 'COMPLETED', completed_at = COALESCE(completed_at, ?), reward_granted = 1 WHERE id = ?`,
      ).run(Math.min(currentValue, target), now, String(ch.id));

      if (!rewardGranted) {
        rewardGranted = true;
        grantReward({
          userId,
          eventType: 'CHALLENGE_COMPLETED',
          title: `Challenge Completed: ${String(ch.title)}`,
          description: `Reached target of ${target} ${String(ch.metric_type).toLowerCase()}.`,
          xpDelta: Number(ch.xp_reward),
          coinsDelta: Number(ch.coins_reward),
          metadata: { challengeId: ch.id },
        });
      }
    } else if (status === 'ACTIVE' && String(ch.end_date) < today) {
      status = 'EXPIRED';
      db.prepare(`UPDATE challenges SET current_value = ?, status = 'EXPIRED' WHERE id = ?`).run(
        currentValue,
        String(ch.id),
      );
    } else if (currentValue !== Number(ch.current_value)) {
      db.prepare(`UPDATE challenges SET current_value = ? WHERE id = ?`).run(currentValue, String(ch.id));
    }

    return {
      id: ch.id,
      title: ch.title,
      description: ch.description,
      metricType: ch.metric_type,
      targetValue: target,
      currentValue: Math.min(currentValue, target),
      durationDays: ch.duration_days,
      startDate: ch.start_date,
      endDate: ch.end_date,
      xpReward: ch.xp_reward,
      coinsReward: ch.coins_reward,
      status,
      isPredefined: Boolean(ch.is_predefined),
      completedAt: ch.completed_at,
      createdAt: ch.created_at,
    };
  });

  res.json({
    challenges: updated,
    templates: PREDEFINED_TEMPLATES,
  });
});

const createChallengeSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
  metricType: z.enum(['TASKS', 'TOPICS', 'CHAPTERS', 'QUESTIONS', 'FOCUS_HOURS', 'STREAK', 'REVISION']),
  targetValue: z.number().int().min(1).max(5000),
  durationDays: z.number().int().min(1).max(365),
  xpReward: z.number().int().min(20).max(1000).optional().default(120),
  coinsReward: z.number().int().min(5).max(300).optional().default(30),
  isPredefined: z.boolean().optional().default(false),
});

challengesRouter.post('/', requirePremium, (req: AuthenticatedRequest, res) => {
  const parsed = createChallengeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid challenge data' });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  const id = randomUUID();
  const startDate = new Date().toISOString().slice(0, 10);
  const endDate = addDaysIso(startDate, d.durationDays);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO challenges (
       id, user_id, title, description, metric_type, target_value, current_value,
       duration_days, start_date, end_date, xp_reward, coins_reward, status,
       is_predefined, reward_granted, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'ACTIVE', ?, 0, ?)`,
  ).run(
    id,
    req.userId!,
    d.title.trim(),
    d.description.trim(),
    d.metricType,
    d.targetValue,
    d.durationDays,
    startDate,
    endDate,
    d.xpReward,
    d.coinsReward,
    d.isPredefined ? 1 : 0,
    now,
  );

  res.status(201).json({ id });
});

challengesRouter.patch('/:id', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    currentValue: z.number().int().min(0).max(5000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'currentValue required' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM challenges WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Challenge not found' });
    return;
  }

  const target = Number(existing.target_value);
  const nextVal = Math.min(target, parsed.data.currentValue);
  const completed = nextVal >= target;
  const now = new Date().toISOString();
  const alreadyRewarded = Boolean(existing.reward_granted);

  db.prepare(
    `UPDATE challenges
     SET current_value = ?,
         status = CASE WHEN ? = 1 THEN 'COMPLETED' ELSE status END,
         completed_at = CASE WHEN ? = 1 AND completed_at IS NULL THEN ? ELSE completed_at END,
         reward_granted = CASE WHEN ? = 1 THEN 1 ELSE reward_granted END
     WHERE id = ? AND user_id = ?`,
  ).run(
    nextVal,
    completed ? 1 : 0,
    completed ? 1 : 0,
    now,
    completed && !alreadyRewarded ? 1 : 0,
    id,
    userId,
  );

  let reward = null;
  if (completed && !alreadyRewarded) {
    reward = grantReward({
      userId,
      eventType: 'CHALLENGE_COMPLETED',
      title: `Challenge Completed: ${String(existing.title)}`,
      description: `Completed personal challenge target (${target}).`,
      xpDelta: Number(existing.xp_reward),
      coinsDelta: Number(existing.coins_reward),
      metadata: { challengeId: id },
    });
  }

  res.json({ id, currentValue: nextVal, status: completed ? 'COMPLETED' : existing.status, reward });
});

challengesRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM challenges WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Challenge not found' });
    return;
  }
  res.json({ deleted: true });
});
