import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  applyDailyCheckin,
  generateStudyPlan,
  getMotivationSummary,
} from '../services/studyPlanner.js';

export const plannerRouter = Router();
plannerRouter.use(requireAuth);

const generateSchema = z.object({
  durationMonths: z.number().min(0.25).max(24),
  totalDays: z.number().int().min(7).max(365).optional(),
  examDate: z.string().optional(),
  dailyHours: z.number().min(1).max(16),
  completedChapterIds: z.array(z.string()).optional(),
  studyingChapterIds: z.array(z.string()).optional(),
  weakChapterIds: z.array(z.string()).optional(),
  revisionChapterIds: z.array(z.string()).optional(),
});

plannerRouter.get('/current', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const plan = db
    .prepare(`SELECT * FROM study_plans WHERE user_id = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1`)
    .get(userId) as Record<string, unknown> | undefined;

  if (!plan) {
    res.json({ plan: null, days: [] });
    return;
  }

  const days = db
    .prepare('SELECT * FROM study_plan_days WHERE user_id = ? AND plan_id = ? ORDER BY plan_date ASC')
    .all(userId, String(plan.id)) as Array<Record<string, unknown>>;

  const tasks = db
    .prepare('SELECT * FROM study_plan_tasks WHERE user_id = ? AND plan_id = ? ORDER BY sort_order ASC')
    .all(userId, String(plan.id)) as Array<Record<string, unknown>>;

  const tasksByDay = new Map<string, Array<Record<string, unknown>>>();
  for (const t of tasks) {
    const key = String(t.plan_day_id);
    const arr = tasksByDay.get(key) ?? [];
    arr.push(t);
    tasksByDay.set(key, arr);
  }

  res.json({
    plan: {
      ...plan,
      coverageSummary: JSON.parse(String(plan.coverage_summary_json || '{}')),
    },
    days: days.map((d) => ({
      ...d,
      tasks: tasksByDay.get(String(d.id)) ?? [],
    })),
  });
});

plannerRouter.post('/generate', (req: AuthenticatedRequest, res) => {
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid plan configuration' });
    return;
  }
  const result = generateStudyPlan({
    userId: req.userId!,
    ...parsed.data,
  });
  res.status(201).json(result);
});

plannerRouter.get('/day/:date', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const dateStr = String(req.params.date).slice(0, 10);
  const day = db
    .prepare('SELECT * FROM study_plan_days WHERE user_id = ? AND plan_date = ?')
    .get(userId, dateStr) as Record<string, unknown> | undefined;

  if (!day) {
    res.json({ day: null, tasks: [] });
    return;
  }
  const tasks = db
    .prepare('SELECT * FROM study_plan_tasks WHERE plan_day_id = ? ORDER BY sort_order ASC')
    .all(String(day.id));
  res.json({ day, tasks });
});

plannerRouter.patch('/tasks/:taskId', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const taskId = String(req.params.taskId);
  const status = String(req.body?.status || 'COMPLETED');
  const actualMinutes = req.body?.actualMinutes !== undefined ? Number(req.body.actualMinutes) : undefined;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE study_plan_tasks
     SET status = ?,
         actual_minutes = COALESCE(?, actual_minutes),
         completed_at = CASE WHEN ? = 'COMPLETED' THEN ? ELSE completed_at END
     WHERE id = ? AND user_id = ?`,
  ).run(status, actualMinutes ?? null, status, now, taskId, userId);

  const updated = db.prepare('SELECT * FROM study_plan_tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
  res.json({ task: updated });
});

plannerRouter.post('/checkin', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    planDate: z.string().min(8),
    overallStatus: z.enum(['COMPLETED', 'PARTIAL', 'NOT_COMPLETED']),
    note: z.string().max(400).optional(),
    taskFeedback: z.array(
      z.object({
        taskId: z.string(),
        status: z.enum(['COMPLETED', 'PARTIAL', 'NOT_COMPLETED', 'NEEDS_REVISION']),
        confidence: z.number().int().min(1).max(5).optional(),
        actualMinutes: z.number().int().min(0).max(600).optional(),
      }),
    ),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid check-in data' });
    return;
  }
  const result = applyDailyCheckin({
    userId: req.userId!,
    ...parsed.data,
  });
  res.json(result);
});

plannerRouter.get('/motivation', (req: AuthenticatedRequest, res) => {
  res.json(getMotivationSummary(req.userId!));
});

plannerRouter.delete('/current', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM study_plans WHERE user_id = ?').run(req.userId!);
  res.json({ deleted: true });
});
