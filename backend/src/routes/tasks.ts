import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { grantReward, touchStudyStreak } from '../services/rewards.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

const categoryCreateSchema = z.object({
  name: z.string().min(1).max(50),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default('#A995E8'),
});

const taskCreateSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(1000).optional().default(''),
  categoryId: z.string().nullable().optional(),
  jeeTopicId: z.string().nullable().optional(),
  subjectLabel: z.string().max(60).optional().default('General'),
  topicLabel: z.string().max(80).optional().default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('MEDIUM'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).optional().default('NONE'),
  estimatedMinutes: z.number().int().min(5).max(1440).optional().default(30),
  checklist: z.array(z.object({ text: z.string().min(1), done: z.boolean() })).optional().default([]),
  notes: z.string().max(2000).optional().default(''),
});

const taskUpdateSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  description: z.string().max(1000).optional(),
  categoryId: z.string().nullable().optional(),
  subjectLabel: z.string().max(60).optional(),
  topicLabel: z.string().max(80).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).optional(),
  estimatedMinutes: z.number().int().min(5).max(1440).optional(),
  actualMinutes: z.number().int().min(0).max(2880).optional(),
  checklist: z.array(z.object({ text: z.string().min(1), done: z.boolean() })).optional(),
  progressPct: z.number().int().min(0).max(100).optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(),
  notes: z.string().max(2000).optional(),
});

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function nextRecurrenceDate(dueDate: string, recurrence: string): string {
  if (recurrence === 'DAILY') return addDaysIso(dueDate, 1);
  if (recurrence === 'WEEKLY') return addDaysIso(dueDate, 7);
  if (recurrence === 'MONTHLY') {
    const d = new Date(`${dueDate}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 10);
  }
  return dueDate;
}

const PRIORITY_REWARD: Record<string, { xp: number; coins: number }> = {
  LOW: { xp: 15, coins: 4 },
  MEDIUM: { xp: 25, coins: 8 },
  HIGH: { xp: 40, coins: 12 },
  URGENT: { xp: 55, coins: 18 },
};

tasksRouter.get('/categories', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, name, color, created_at FROM custom_categories WHERE user_id = ? ORDER BY name ASC')
    .all(req.userId!);
  res.json({ categories: rows });
});

tasksRouter.post('/categories', (req: AuthenticatedRequest, res) => {
  const parsed = categoryCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid category' });
    return;
  }

  const db = getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    db.prepare(
      'INSERT INTO custom_categories (id, user_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(id, req.userId!, parsed.data.name.trim(), parsed.data.color, now);
    res.status(201).json({ id, name: parsed.data.name.trim(), color: parsed.data.color });
  } catch {
    res.status(409).json({ error: 'Category already exists' });
  }
});

tasksRouter.delete('/categories/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM custom_categories WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  res.json({ deleted: true });
});

tasksRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const today = new Date().toISOString().slice(0, 10);
  const weekEnd = addDaysIso(today, 7);

  const rows = db
    .prepare(
      `SELECT t.*, c.name as category_name, c.color as category_color,
              jt.name as jee_topic_name, jc.name as jee_chapter_name, js.name as jee_subject_name
       FROM tasks t
       LEFT JOIN custom_categories c ON c.id = t.category_id
       LEFT JOIN topics jt ON jt.id = t.jee_topic_id
       LEFT JOIN chapters jc ON jc.id = jt.chapter_id
       LEFT JOIN subjects js ON js.id = jc.subject_id
       WHERE t.user_id = ?
       ORDER BY
         CASE t.status WHEN 'COMPLETED' THEN 1 ELSE 0 END ASC,
         t.sort_order ASC,
         t.due_date ASC,
         t.created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const formatted = rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    categoryId: r.category_id,
    categoryName: r.category_name ?? null,
    categoryColor: r.category_color ?? null,
    jeeTopicId: r.jee_topic_id ?? null,
    jeeTopicName: r.jee_topic_name ?? null,
    jeeChapterName: r.jee_chapter_name ?? null,
    jeeSubjectName: r.jee_subject_name ?? null,
    subjectLabel: r.subject_label,
    topicLabel: r.topic_label,
    priority: r.priority,
    sortOrder: r.sort_order,
    startDate: r.start_date,
    dueDate: r.due_date,
    recurrence: r.recurrence,
    estimatedMinutes: r.estimated_minutes,
    actualMinutes: r.actual_minutes,
    checklist: JSON.parse(String(r.checklist_json || '[]')) as Array<{ text: string; done: boolean }>,
    progressPct: r.progress_pct,
    status: r.status,
    notes: r.notes,
    rewardGranted: Boolean(r.reward_granted),
    completedAt: r.completed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const todayCount = formatted.filter((t) => t.status !== 'COMPLETED' && t.dueDate === today).length;
  const overdueCount = formatted.filter((t) => t.status !== 'COMPLETED' && String(t.dueDate) < today).length;
  const upcomingCount = formatted.filter((t) => t.status !== 'COMPLETED' && String(t.dueDate) > today).length;
  const completedCount = formatted.filter((t) => t.status === 'COMPLETED').length;

  const weekTasks = formatted.filter(
    (t) => String(t.dueDate) >= today && String(t.dueDate) <= weekEnd,
  );
  const weekCompleted = weekTasks.filter((t) => t.status === 'COMPLETED').length;

  const categoryMap = new Map<string, { name: string; color: string; total: number; completed: number }>();
  for (const t of formatted) {
    const key = String(t.categoryName || t.subjectLabel || 'General');
    const entry = categoryMap.get(key) ?? {
      name: key,
      color: String(t.categoryColor || '#A995E8'),
      total: 0,
      completed: 0,
    };
    entry.total += 1;
    if (t.status === 'COMPLETED') entry.completed += 1;
    categoryMap.set(key, entry);
  }

  res.json({
    tasks: formatted,
    summary: {
      total: formatted.length,
      todayCount,
      overdueCount,
      upcomingCount,
      completedCount,
      weeklyCompletionRate:
        weekTasks.length > 0 ? Math.round((weekCompleted / weekTasks.length) * 100) : 0,
      categoryProgress: Array.from(categoryMap.values()),
    },
  });
});

tasksRouter.post('/', (req: AuthenticatedRequest, res) => {
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task data' });
    return;
  }

  const db = getDb();
  if (!req.isPremium) {
    const activeCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM tasks WHERE user_id = ? AND status != 'COMPLETED'`)
        .get(req.userId!) as { cnt: number }
    ).cnt;
    if (activeCount >= 5) {
      res.status(403).json({
        error: 'Free plan allows up to 5 active tasks. Unlock JEEmetry Premium (₹399) for unlimited tasks.',
        code: 'PREMIUM_REQUIRED',
      });
      return;
    }
  }
  const d = parsed.data;
  if (d.jeeTopicId && !req.isPremium) {
    res.status(403).json({
      error: 'Linking tasks to specific JEE Syllabus topics requires JEEmetry Premium (₹399).',
      code: 'PREMIUM_REQUIRED',
    });
    return;
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  const startDate = d.startDate ?? d.dueDate;
  const doneCount = d.checklist.filter((c) => c.done).length;
  const progressPct =
    d.checklist.length > 0 ? Math.round((doneCount / d.checklist.length) * 100) : 0;

  db.prepare(
    `INSERT INTO tasks (
       id, user_id, title, description, category_id, jee_topic_id, subject_label, topic_label,
       priority, sort_order, start_date, due_date, recurrence, estimated_minutes,
       actual_minutes, checklist_json, progress_pct, status, notes, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0, ?, ?, 'TODO', ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    d.title.trim(),
    d.description.trim(),
    d.categoryId ?? null,
    d.jeeTopicId ?? null,
    d.subjectLabel.trim() || 'General',
    d.topicLabel.trim(),
    d.priority,
    startDate,
    d.dueDate,
    d.recurrence,
    d.estimatedMinutes,
    JSON.stringify(d.checklist),
    progressPct,
    d.notes,
    now,
    now,
  );

  res.status(201).json({ id });
});

tasksRouter.patch('/:id', (req: AuthenticatedRequest, res) => {
  const parsed = taskUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task update' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const taskId = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const d = parsed.data;
  const nextChecklist =
    d.checklist ?? (JSON.parse(String(existing.checklist_json || '[]')) as Array<{ text: string; done: boolean }>);

  let nextProgress = d.progressPct ?? Number(existing.progress_pct);
  if (d.checklist && d.progressPct === undefined && nextChecklist.length > 0) {
    const done = nextChecklist.filter((c) => c.done).length;
    nextProgress = Math.round((done / nextChecklist.length) * 100);
  }

  const nextStatus = d.status ?? String(existing.status);
  if (nextStatus === 'COMPLETED' && d.progressPct === undefined) {
    nextProgress = 100;
  }

  const wasCompleted = existing.status === 'COMPLETED';
  const nowCompleted = nextStatus === 'COMPLETED';
  const alreadyRewarded = Boolean(existing.reward_granted);
  const now = new Date().toISOString();
  const nextPriority = d.priority ?? String(existing.priority);
  const nextTitle = d.title?.trim() ?? String(existing.title);
  const nextRecurrence = d.recurrence ?? String(existing.recurrence);
  const nextDueDate = d.dueDate ?? String(existing.due_date);

  db.prepare(
    `UPDATE tasks SET
       title = ?,
       description = ?,
       category_id = ?,
       subject_label = ?,
       topic_label = ?,
       priority = ?,
       start_date = ?,
       due_date = ?,
       recurrence = ?,
       estimated_minutes = ?,
       actual_minutes = ?,
       checklist_json = ?,
       progress_pct = ?,
       status = ?,
       notes = ?,
       reward_granted = CASE WHEN ? = 1 THEN 1 ELSE reward_granted END,
       completed_at = CASE WHEN ? = 1 AND completed_at IS NULL THEN ? ELSE completed_at END,
       updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    nextTitle,
    d.description ?? String(existing.description),
    d.categoryId !== undefined ? d.categoryId : (existing.category_id as string | null),
    d.subjectLabel ?? String(existing.subject_label),
    d.topicLabel ?? String(existing.topic_label),
    nextPriority,
    d.startDate ?? String(existing.start_date),
    nextDueDate,
    nextRecurrence,
    d.estimatedMinutes ?? Number(existing.estimated_minutes),
    d.actualMinutes ?? Number(existing.actual_minutes),
    JSON.stringify(nextChecklist),
    nextProgress,
    nextStatus,
    d.notes ?? String(existing.notes),
    nowCompleted && !alreadyRewarded ? 1 : 0,
    nowCompleted ? 1 : 0,
    now,
    now,
    taskId,
    userId,
  );

  let reward = null;
  let spawnedNextTaskId: string | null = null;

  if (!wasCompleted && nowCompleted) {
    touchStudyStreak(userId);

    if (existing.jee_topic_id) {
      db.prepare(
        `INSERT INTO user_topic_progress (user_id, topic_id, status, completion_pct, last_studied_at, updated_at)
         VALUES (?, ?, 'LEARNING', 15, ?, ?)
         ON CONFLICT(user_id, topic_id) DO UPDATE SET
           last_studied_at = excluded.last_studied_at,
           updated_at = excluded.updated_at`,
      ).run(userId, String(existing.jee_topic_id), now, now);
    }

    // Grant reward only once per task instance to prevent duplicate farming
    if (!alreadyRewarded) {
      const r = PRIORITY_REWARD[nextPriority] ?? PRIORITY_REWARD.MEDIUM;
      reward = grantReward({
        userId,
        eventType: 'TASK_COMPLETED',
        title: `Task Completed: ${nextTitle}`,
        description: `Completed ${nextPriority.toLowerCase()} priority task.`,
        xpDelta: r.xp,
        coinsDelta: r.coins,
        metadata: { taskId, priority: nextPriority },
      });
    }

    // Spawn next recurrence instance if recurring
    if (nextRecurrence !== 'NONE') {
      spawnedNextTaskId = randomUUID();
      const nextDue = nextRecurrenceDate(nextDueDate, nextRecurrence);
      const resetChecklist = nextChecklist.map((c) => ({ ...c, done: false }));
      db.prepare(
        `INSERT INTO tasks (
           id, user_id, title, description, category_id, subject_label, topic_label,
           priority, sort_order, start_date, due_date, recurrence, estimated_minutes,
           actual_minutes, checklist_json, progress_pct, status, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0, ?, 0, 'TODO', ?, ?, ?)`,
      ).run(
        spawnedNextTaskId,
        userId,
        nextTitle,
        d.description ?? String(existing.description),
        d.categoryId !== undefined ? d.categoryId : (existing.category_id as string | null),
        d.subjectLabel ?? String(existing.subject_label),
        d.topicLabel ?? String(existing.topic_label),
        nextPriority,
        nextDue,
        nextDue,
        nextRecurrence,
        d.estimatedMinutes ?? Number(existing.estimated_minutes),
        JSON.stringify(resetChecklist),
        d.notes ?? String(existing.notes),
        now,
        now,
      );
    }
  }

  res.json({ id: taskId, status: nextStatus, progressPct: nextProgress, reward, spawnedNextTaskId });
});

tasksRouter.post('/reorder', (req: AuthenticatedRequest, res) => {
  const schema = z.object({ orderedIds: z.array(z.string()).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'orderedIds array required' });
    return;
  }

  const db = getDb();
  const stmt = db.prepare('UPDATE tasks SET sort_order = ? WHERE id = ? AND user_id = ?');
  db.exec('BEGIN');
  try {
    parsed.data.orderedIds.forEach((id, idx) => {
      stmt.run(idx, id, req.userId!);
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  res.json({ reordered: true });
});

tasksRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.userId!);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  res.json({ deleted: true });
});
