import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateAchievements, grantReward, touchStudyStreak } from '../services/rewards.js';

export const focusRouter = Router();
focusRouter.use(requireAuth);

const createSessionSchema = z.object({
  subjectId: z.string().min(1),
  chapterId: z.string().nullable().optional(),
  topicId: z.string().nullable().optional(),
  startedAt: z.string(),
  endedAt: z.string(),
  durationSeconds: z.number().int().min(10).max(12 * 3600),
  sessionNotes: z.string().max(1500).optional().default(''),
  questionsSolved: z.number().int().min(0).max(500).optional().default(0),
  sessionOutcome: z.enum(['PRODUCTIVE', 'REVISION', 'PRACTICE', 'NEEDS_REVIEW']).optional().default('PRODUCTIVE'),
});

focusRouter.get('/summary', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);

  const totalSeconds = (
    db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions WHERE user_id = ?')
      .get(userId) as { total: number }
  ).total;

  const todaySeconds = (
    db
      .prepare(
        `SELECT COALESCE(SUM(duration_seconds), 0) as total
         FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) = ?`,
      )
      .get(userId, today) as { total: number }
  ).total;

  const weekSeconds = (
    db
      .prepare(
        `SELECT COALESCE(SUM(duration_seconds), 0) as total
         FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) >= ?`,
      )
      .get(userId, weekAgo) as { total: number }
  ).total;

  const bySubject = db
    .prepare(
      `SELECT s.id, s.code, s.name, COALESCE(SUM(ss.duration_seconds), 0) as duration_seconds
       FROM subjects s
       LEFT JOIN study_sessions ss ON ss.subject_id = s.id AND ss.user_id = ?
       GROUP BY s.id
       ORDER BY s.sort_order`,
    )
    .all(userId) as Array<{ id: string; code: string; name: string; duration_seconds: number }>;

  const recentSessions = db
    .prepare(
      `SELECT ss.*, s.name as subject_name, s.code as subject_code,
              c.name as chapter_name, t.name as topic_name
       FROM study_sessions ss
       JOIN subjects s ON s.id = ss.subject_id
       LEFT JOIN chapters c ON c.id = ss.chapter_id
       LEFT JOIN topics t ON t.id = ss.topic_id
       WHERE ss.user_id = ?
       ORDER BY ss.started_at DESC
       LIMIT 30`,
    )
    .all(userId);

  res.json({
    totalSeconds,
    todaySeconds,
    weekSeconds,
    bySubject: bySubject.map((r) => ({
      subjectId: r.id,
      code: r.code,
      name: r.name,
      durationSeconds: r.duration_seconds,
    })),
    sessions: recentSessions,
  });
});

focusRouter.post('/sessions', (req: AuthenticatedRequest, res) => {
  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid study session' });
    return;
  }

  const { subjectId, chapterId, topicId, startedAt, endedAt, durationSeconds, sessionNotes, questionsSolved, sessionOutcome } = parsed.data;
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    res.status(400).json({ error: 'Invalid session timestamps' });
    return;
  }

  // Guard against inflated elapsed time beyond actual wall-clock window (+60s grace)
  const wallClockSeconds = Math.max(10, Math.round((endMs - startMs) / 1000) + 60);
  const verifiedSeconds = Math.min(durationSeconds, wallClockSeconds);

  const db = getDb();
  const userId = req.userId!;
  const now = new Date().toISOString();
  const id = randomUUID();

  db.prepare(
    `INSERT INTO study_sessions (
       id, user_id, subject_id, chapter_id, topic_id, started_at, ended_at, duration_seconds, session_notes, questions_solved, session_outcome, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    subjectId,
    chapterId ?? null,
    topicId ?? null,
    startedAt,
    endedAt,
    verifiedSeconds,
    sessionNotes,
    questionsSolved,
    sessionOutcome,
    now,
  );

  if (topicId) {
    db.prepare(
      `INSERT INTO user_topic_progress (
         user_id, topic_id, status, completion_pct, time_spent_seconds, last_studied_at, updated_at
       ) VALUES (?, ?, 'LEARNING', 15, ?, ?, ?)
       ON CONFLICT(user_id, topic_id) DO UPDATE SET
         status = CASE WHEN user_topic_progress.status = 'NOT_STARTED' THEN 'LEARNING' ELSE user_topic_progress.status END,
         time_spent_seconds = user_topic_progress.time_spent_seconds + ?,
         last_studied_at = excluded.last_studied_at,
         updated_at = excluded.updated_at`,
    ).run(userId, topicId, verifiedSeconds, now, now, verifiedSeconds);
  }

  touchStudyStreak(userId);

  let reward = null;
  if (verifiedSeconds >= 25 * 60) {
    const mins = Math.round(verifiedSeconds / 60);
    reward = grantReward({
      userId,
      eventType: 'FOCUS_SESSION',
      title: `Deep Focus: ${mins}m`,
      description: 'Completed a verified focus study session.',
      xpDelta: Math.min(60, Math.round(mins * 0.8)),
      coinsDelta: Math.min(15, Math.floor(mins / 15) * 3),
      metadata: { sessionId: id, durationSeconds: verifiedSeconds },
    });
  } else {
    evaluateAchievements(userId);
  }

  res.status(201).json({
    id,
    durationSeconds: verifiedSeconds,
    reward,
  });
});
