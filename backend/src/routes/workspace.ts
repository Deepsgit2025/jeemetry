import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';

export const workspaceRouter = Router();
workspaceRouter.use(requireAuth);
workspaceRouter.use('/notes', requirePremium);
workspaceRouter.use('/dependencies', requirePremium);
workspaceRouter.use('/tests', requirePremium);
workspaceRouter.use('/mistakes', requirePremium);

/* 1. PERSONAL STUDY JOURNAL */
const journalSchema = z.object({
  id: z.string().optional(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  studied: z.string().max(4000).optional().default(''),
  understood: z.string().max(4000).optional().default(''),
  difficulties: z.string().max(4000).optional().default(''),
  learnings: z.string().max(4000).optional().default(''),
  nextDayNotes: z.string().max(4000).optional().default(''),
  promptQuestion: z.string().max(200).optional().default('What did you improve today?'),
});

workspaceRouter.get('/journal', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, entry_date, studied, understood, difficulties, learnings, next_day_notes, prompt_question, created_at, updated_at
       FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC, created_at DESC`,
    )
    .all(req.userId!);
  res.json({ entries: rows });
});

workspaceRouter.post('/journal', (req: AuthenticatedRequest, res) => {
  const parsed = journalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid journal entry' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO journal_entries
      (id, user_id, entry_date, studied, understood, difficulties, learnings, next_day_notes, prompt_question, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.entryDate,
    parsed.data.studied,
    parsed.data.understood,
    parsed.data.difficulties,
    parsed.data.learnings,
    parsed.data.nextDayNotes,
    parsed.data.promptQuestion,
    now,
    now,
  );
  const entry = db.prepare('SELECT * FROM journal_entries WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.status(201).json({ entry });
});

workspaceRouter.patch('/journal/:id', (req: AuthenticatedRequest, res) => {
  const parsed = journalSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update' });
    return;
  }
  const db = getDb();
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM journal_entries WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Journal entry not found' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE journal_entries
     SET entry_date = ?, studied = ?, understood = ?, difficulties = ?, learnings = ?, next_day_notes = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    d.entryDate ?? existing.entry_date,
    d.studied ?? existing.studied,
    d.understood ?? existing.understood,
    d.difficulties ?? existing.difficulties,
    d.learnings ?? existing.learnings,
    d.nextDayNotes ?? existing.next_day_notes,
    now,
    id,
    req.userId!,
  );
  const updated = db.prepare('SELECT * FROM journal_entries WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.json({ entry: updated });
});

workspaceRouter.delete('/journal/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM journal_entries WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Journal entry not found' });
    return;
  }
  res.json({ deleted: true });
});

/* 2. DOUBT TRACKER */
const doubtSchema = z.object({
  id: z.string().optional(),
  subjectLabel: z.string().min(1).max(60),
  chapterLabel: z.string().max(120).optional().default(''),
  topicLabel: z.string().max(120).optional().default(''),
  description: z.string().min(3).max(3000),
  attachmentData: z.string().max(700000).optional().default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional().default('MEDIUM'),
  status: z.enum(['UNRESOLVED', 'WORKING_ON_IT', 'RESOLVED']).optional().default('UNRESOLVED'),
  resolutionNotes: z.string().max(3000).optional().default(''),
});

workspaceRouter.get('/doubts', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM doubts WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId!);
  res.json({ doubts: rows });
});

workspaceRouter.post('/doubts', (req: AuthenticatedRequest, res) => {
  const parsed = doubtSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid doubt payload' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  const resolvedAt = parsed.data.status === 'RESOLVED' ? now : null;
  db.prepare(
    `INSERT OR IGNORE INTO doubts
      (id, user_id, subject_label, chapter_label, topic_label, description, attachment_data, priority, status, resolution_notes, resolved_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.subjectLabel,
    parsed.data.chapterLabel,
    parsed.data.topicLabel,
    parsed.data.description,
    parsed.data.attachmentData,
    parsed.data.priority,
    parsed.data.status,
    parsed.data.resolutionNotes,
    resolvedAt,
    now,
    now,
  );
  const doubt = db.prepare('SELECT * FROM doubts WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.status(201).json({ doubt });
});

workspaceRouter.patch('/doubts/:id', (req: AuthenticatedRequest, res) => {
  const parsed = doubtSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid doubt update' });
    return;
  }
  const db = getDb();
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM doubts WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as Record<string, string | null> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Doubt not found' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  const nextStatus = d.status ?? (existing.status as string);
  const resolvedAt = nextStatus === 'RESOLVED' ? existing.resolved_at ?? now : null;
  db.prepare(
    `UPDATE doubts
     SET subject_label = ?, chapter_label = ?, topic_label = ?, description = ?, attachment_data = ?,
         priority = ?, status = ?, resolution_notes = ?, resolved_at = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    d.subjectLabel ?? existing.subject_label,
    d.chapterLabel ?? existing.chapter_label,
    d.topicLabel ?? existing.topic_label,
    d.description ?? existing.description,
    d.attachmentData ?? existing.attachment_data,
    d.priority ?? existing.priority,
    nextStatus,
    d.resolutionNotes ?? existing.resolution_notes,
    resolvedAt,
    now,
    id,
    req.userId!,
  );
  const updated = db.prepare('SELECT * FROM doubts WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.json({ doubt: updated });
});

workspaceRouter.delete('/doubts/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM doubts WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Doubt not found' });
    return;
  }
  res.json({ deleted: true });
});

/* 3. STUDY MATERIAL LIBRARY */
const materialSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(160),
  subjectLabel: z.string().min(1).max(60),
  chapterLabel: z.string().max(120).optional().default(''),
  topicLabel: z.string().max(120).optional().default(''),
  resourceType: z.enum(['PDF', 'NOTE', 'LINK', 'VIDEO', 'DOCUMENT']).optional().default('LINK'),
  urlOrRef: z.string().max(1000).optional().default(''),
  fileName: z.string().max(200).optional().default(''),
  fileMime: z.string().max(120).optional().default(''),
  fileSize: z.number().int().min(0).max(524288).optional().default(0),
  fileData: z.string().max(750000).optional().default(''),
  description: z.string().max(1000).optional().default(''),
});

workspaceRouter.get('/materials', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM study_materials WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId!);
  res.json({ materials: rows });
});

workspaceRouter.post('/materials', (req: AuthenticatedRequest, res) => {
  const parsed = materialSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid material payload (max 512KB file)' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO study_materials
      (id, user_id, title, subject_label, chapter_label, topic_label, resource_type, url_or_ref, file_name, file_mime, file_size, file_data, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.title,
    parsed.data.subjectLabel,
    parsed.data.chapterLabel,
    parsed.data.topicLabel,
    parsed.data.resourceType,
    parsed.data.urlOrRef,
    parsed.data.fileName,
    parsed.data.fileMime,
    parsed.data.fileSize,
    parsed.data.fileData,
    parsed.data.description,
    now,
  );
  const material = db.prepare('SELECT * FROM study_materials WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.status(201).json({ material });
});

workspaceRouter.delete('/materials/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM study_materials WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Resource not found' });
    return;
  }
  res.json({ deleted: true });
});

/* 4. TOPIC-WISE PERSONAL NOTES */
const topicNoteSchema = z.object({
  subjectLabel: z.string().max(80).optional().default(''),
  topicLabel: z.string().max(160).optional().default(''),
  title: z.string().max(200).optional().default(''),
  contentMarkdown: z.string().max(15000).optional().default(''),
  formulas: z.string().max(6000).optional().default(''),
  examples: z.string().max(6000).optional().default(''),
  observations: z.string().max(4000).optional().default(''),
});

workspaceRouter.get('/notes', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM topic_notes WHERE user_id = ? ORDER BY updated_at DESC')
    .all(req.userId!);
  res.json({ notes: rows });
});

workspaceRouter.get('/notes/topic/:topicId', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const note = db
    .prepare('SELECT * FROM topic_notes WHERE user_id = ? AND topic_id = ?')
    .get(req.userId!, String(req.params.topicId));
  res.json({ note: note ?? null });
});

workspaceRouter.put('/notes/topic/:topicId', (req: AuthenticatedRequest, res) => {
  const parsed = topicNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note content' });
    return;
  }
  const db = getDb();
  const topicId = String(req.params.topicId);
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM topic_notes WHERE user_id = ? AND topic_id = ?')
    .get(req.userId!, topicId) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE topic_notes
       SET subject_label = ?, topic_label = ?, title = ?, content_markdown = ?, formulas = ?, examples = ?, observations = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(
      parsed.data.subjectLabel,
      parsed.data.topicLabel,
      parsed.data.title,
      parsed.data.contentMarkdown,
      parsed.data.formulas,
      parsed.data.examples,
      parsed.data.observations,
      now,
      existing.id,
      req.userId!,
    );
  } else {
    db.prepare(
      `INSERT INTO topic_notes
        (id, user_id, topic_id, subject_label, topic_label, title, content_markdown, formulas, examples, observations, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      req.userId!,
      topicId,
      parsed.data.subjectLabel,
      parsed.data.topicLabel,
      parsed.data.title,
      parsed.data.contentMarkdown,
      parsed.data.formulas,
      parsed.data.examples,
      parsed.data.observations,
      now,
      now,
    );
  }
  const note = db
    .prepare('SELECT * FROM topic_notes WHERE user_id = ? AND topic_id = ?')
    .get(req.userId!, topicId);
  res.json({ note });
});

workspaceRouter.delete('/notes/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM topic_notes WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  res.json({ deleted: true });
});

/* 5. CHAPTER DEPENDENCY MAP (derived from verified JEE syllabus) */
const CHAPTER_PREREQS: Record<string, string[]> = {
  'ch-phy-laws': ['ch-phy-kinematics'],
  'ch-phy-work': ['ch-phy-laws'],
  'ch-phy-rotational': ['ch-phy-work'],
  'ch-phy-electrostatics': ['ch-phy-laws'],
  'ch-phy-current': ['ch-phy-electrostatics'],
  'ch-phy-magnetism': ['ch-phy-current'],
  'ch-chem-bonding': ['ch-chem-atomic'],
  'ch-chem-thermo': ['ch-chem-atomic'],
  'ch-chem-eq': ['ch-chem-thermo'],
  'ch-chem-goc': ['ch-chem-bonding'],
  'ch-chem-hydrocarbons': ['ch-chem-goc'],
  'ch-math-quad': ['ch-math-sets'],
  'ch-math-seq': ['ch-math-sets'],
  'ch-math-limits': ['ch-math-sets'],
  'ch-math-diff': ['ch-math-limits'],
  'ch-math-int': ['ch-math-diff'],
  'ch-math-conic': ['ch-math-quad'],
};

workspaceRouter.get('/dependencies', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const chapters = db
    .prepare(
      `SELECT c.id, c.name, c.sort_order, s.code as subject_code, s.name as subject_name,
              COUNT(t.id) as total_topics,
              SUM(CASE WHEN utp.status IN ('PRACTICING', 'MASTERED') THEN 1 ELSE 0 END) as completed_topics
       FROM chapters c
       JOIN subjects s ON s.id = c.subject_id
       LEFT JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       GROUP BY c.id
       ORDER BY s.sort_order ASC, c.sort_order ASC`,
    )
    .all(req.userId!) as Array<{
    id: string;
    name: string;
    sort_order: number;
    subject_code: string;
    subject_name: string;
    total_topics: number;
    completed_topics: number;
  }>;

  const nodes = chapters.map((c) => {
    const pct = c.total_topics > 0 ? Math.round((c.completed_topics / c.total_topics) * 100) : 0;
    return {
      id: c.id,
      name: c.name,
      subjectCode: c.subject_code,
      subjectName: c.subject_name,
      totalTopics: c.total_topics,
      completedTopics: c.completed_topics,
      completionPct: pct,
      isCompleted: c.total_topics > 0 && c.completed_topics >= c.total_topics,
      prerequisites: CHAPTER_PREREQS[c.id] ?? [],
    };
  });
  res.json({ nodes });
});

/* 6. TEST REVIEW WORKSPACE */
const testReviewSchema = z.object({
  id: z.string().optional(),
  testName: z.string().min(1).max(160),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalQuestions: z.number().int().min(1).max(300),
  correctCount: z.number().int().min(0).max(300),
  incorrectCount: z.number().int().min(0).max(300),
  unattemptedCount: z.number().int().min(0).max(300),
  timeTakenMinutes: z.number().int().min(1).max(600),
  physicsMarks: z.number().min(-100).max(120).optional().default(0),
  chemistryMarks: z.number().min(-100).max(120).optional().default(0),
  mathMarks: z.number().min(-100).max(120).optional().default(0),
  totalScore: z.number().min(-300).max(360).optional().default(0),
  maxScore: z.number().min(1).max(360).optional().default(300),
  subjectBreakdown: z.record(z.any()).optional().default({}),
  chapterBreakdown: z.record(z.any()).optional().default({}),
});

const testQuestionSchema = z.object({
  id: z.string().optional(),
  questionRef: z.string().min(1).max(80),
  subjectLabel: z.string().min(1).max(60),
  chapterLabel: z.string().max(120).optional().default(''),
  isCorrect: z.boolean(),
  unattempted: z.boolean().optional().default(false),
  timeSpentSec: z.number().int().min(0).max(3600).optional().default(60),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional().default('MEDIUM'),
  mistakeReason: z.string().max(1000).optional().default(''),
  nextTimePlan: z.string().max(1000).optional().default(''),
  toRevise: z.boolean().optional().default(false),
});

workspaceRouter.get('/tests', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const reviews = db
    .prepare('SELECT * FROM test_reviews WHERE user_id = ? ORDER BY test_date DESC, created_at DESC')
    .all(req.userId!) as Array<Record<string, unknown>>;
  const questions = db
    .prepare('SELECT * FROM test_review_questions WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId!) as Array<Record<string, unknown>>;

  res.json({
    reviews: reviews.map((r) => ({
      ...r,
      subjectBreakdown: JSON.parse(String(r.subject_breakdown_json || '{}')),
      chapterBreakdown: JSON.parse(String(r.chapter_breakdown_json || '{}')),
      questions: questions.filter((q) => q.test_review_id === r.id),
    })),
  });
});

workspaceRouter.post('/tests', (req: AuthenticatedRequest, res) => {
  const parsed = testReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test review' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO test_reviews
      (id, user_id, test_name, test_date, total_questions, correct_count, incorrect_count, unattempted_count, time_taken_minutes, physics_marks, chemistry_marks, math_marks, total_score, max_score, subject_breakdown_json, chapter_breakdown_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.testName,
    parsed.data.testDate,
    parsed.data.totalQuestions,
    parsed.data.correctCount,
    parsed.data.incorrectCount,
    parsed.data.unattemptedCount,
    parsed.data.timeTakenMinutes,
    parsed.data.physicsMarks,
    parsed.data.chemistryMarks,
    parsed.data.mathMarks,
    parsed.data.totalScore,
    parsed.data.maxScore,
    JSON.stringify(parsed.data.subjectBreakdown),
    JSON.stringify(parsed.data.chapterBreakdown),
    now,
  );
  res.status(201).json({ id });
});

workspaceRouter.delete('/tests/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM test_reviews WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Test review not found' });
    return;
  }
  res.json({ deleted: true });
});

workspaceRouter.post('/tests/:id/questions', (req: AuthenticatedRequest, res) => {
  const parsed = testQuestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question log' });
    return;
  }
  const db = getDb();
  const reviewId = String(req.params.id);
  const parent = db.prepare('SELECT id FROM test_reviews WHERE id = ? AND user_id = ?').get(reviewId, req.userId!);
  if (!parent) {
    res.status(404).json({ error: 'Test review not found' });
    return;
  }
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO test_review_questions
      (id, test_review_id, user_id, question_ref, subject_label, chapter_label, is_correct, unattempted, time_spent_sec, difficulty, mistake_reason, next_time_plan, to_revise, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    reviewId,
    req.userId!,
    parsed.data.questionRef,
    parsed.data.subjectLabel,
    parsed.data.chapterLabel,
    parsed.data.isCorrect ? 1 : 0,
    parsed.data.unattempted ? 1 : 0,
    parsed.data.timeSpentSec,
    parsed.data.difficulty,
    parsed.data.mistakeReason,
    parsed.data.nextTimePlan,
    parsed.data.toRevise ? 1 : 0,
    now,
  );
  res.status(201).json({ id });
});

workspaceRouter.patch('/tests/questions/:qid', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const qid = String(req.params.qid);
  const existing = db
    .prepare('SELECT * FROM test_review_questions WHERE id = ? AND user_id = ?')
    .get(qid, req.userId!) as Record<string, number> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Question log not found' });
    return;
  }
  const toRevise = typeof req.body.toRevise === 'boolean' ? (req.body.toRevise ? 1 : 0) : existing.to_revise;
  db.prepare('UPDATE test_review_questions SET to_revise = ? WHERE id = ? AND user_id = ?').run(
    toRevise,
    qid,
    req.userId!,
  );
  res.json({ updated: true });
});

workspaceRouter.delete('/tests/questions/:qid', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM test_review_questions WHERE id = ? AND user_id = ?').run(String(req.params.qid), req.userId!);
  res.json({ deleted: true });
});

/* 7. EXAM CALENDAR & COUNTDOWN */
const eventSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(160),
  eventType: z.enum(['JEE_MAIN', 'JEE_ADVANCED', 'MOCK_TEST', 'REVISION', 'DEADLINE', 'MILESTONE']).default('DEADLINE'),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isVerified: z.boolean().optional().default(false),
  notes: z.string().max(1000).optional().default(''),
});

workspaceRouter.get('/calendar', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const events = db
    .prepare('SELECT * FROM exam_events WHERE user_id = ? ORDER BY event_date ASC')
    .all(req.userId!);
  res.json({ events });
});

workspaceRouter.post('/calendar', (req: AuthenticatedRequest, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid event' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO exam_events (id, user_id, title, event_type, event_date, is_verified, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.title,
    parsed.data.eventType,
    parsed.data.eventDate,
    parsed.data.isVerified ? 1 : 0,
    parsed.data.notes,
    now,
    now,
  );
  const event = db.prepare('SELECT * FROM exam_events WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.status(201).json({ event });
});

workspaceRouter.patch('/calendar/:id', (req: AuthenticatedRequest, res) => {
  const parsed = eventSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event update' });
    return;
  }
  const db = getDb();
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM exam_events WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as Record<string, string | number> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE exam_events SET title = ?, event_type = ?, event_date = ?, is_verified = ?, notes = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    d.title ?? String(existing.title),
    d.eventType ?? String(existing.event_type),
    d.eventDate ?? String(existing.event_date),
    typeof d.isVerified === 'boolean' ? (d.isVerified ? 1 : 0) : Number(existing.is_verified),
    d.notes ?? String(existing.notes),
    now,
    id,
    req.userId!,
  );
  const event = db.prepare('SELECT * FROM exam_events WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.json({ event });
});

workspaceRouter.delete('/calendar/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM exam_events WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }
  res.json({ deleted: true });
});

/* 8. SMART REMINDER CENTRE */
const reminderSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(160),
  category: z.enum(['DOUBT', 'REVISION', 'TASK', 'MOCK_TEST', 'DEADLINE', 'GOAL']).default('REVISION'),
  remindAt: z.string().min(10),
  repeatRule: z.enum(['NONE', 'DAILY', 'WEEKLY']).optional().default('NONE'),
  status: z.enum(['PENDING', 'COMPLETED', 'SNOOZED']).optional().default('PENDING'),
  snoozedUntil: z.string().nullable().optional().default(null),
  notes: z.string().max(1000).optional().default(''),
});

workspaceRouter.get('/reminders', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const reminders = db
    .prepare('SELECT * FROM reminders WHERE user_id = ? ORDER BY remind_at ASC')
    .all(req.userId!);
  res.json({ reminders });
});

workspaceRouter.post('/reminders', (req: AuthenticatedRequest, res) => {
  const parsed = reminderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reminder' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO reminders (id, user_id, title, category, remind_at, repeat_rule, status, snoozed_until, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.title,
    parsed.data.category,
    parsed.data.remindAt,
    parsed.data.repeatRule,
    parsed.data.status,
    parsed.data.snoozedUntil,
    parsed.data.notes,
    now,
    now,
  );
  const reminder = db.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.status(201).json({ reminder });
});

workspaceRouter.patch('/reminders/:id', (req: AuthenticatedRequest, res) => {
  const parsed = reminderSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reminder update' });
    return;
  }
  const db = getDb();
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as Record<string, string | null> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Reminder not found' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE reminders
     SET title = ?, category = ?, remind_at = ?, repeat_rule = ?, status = ?, snoozed_until = ?, notes = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    d.title ?? String(existing.title),
    d.category ?? String(existing.category),
    d.remindAt ?? String(existing.remind_at),
    d.repeatRule ?? String(existing.repeat_rule),
    d.status ?? String(existing.status),
    d.snoozedUntil !== undefined ? d.snoozedUntil : existing.snoozed_until,
    d.notes ?? String(existing.notes),
    now,
    id,
    req.userId!,
  );
  const reminder = db.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.json({ reminder });
});

workspaceRouter.delete('/reminders/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Reminder not found' });
    return;
  }
  res.json({ deleted: true });
});

/* 10. PROGRESS EXPORT & SAFE BACKUP IMPORT */
workspaceRouter.get('/export', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const backup = {
    exportedAt: new Date().toISOString(),
    version: '1.0',
    profile: db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId),
    topicProgress: db.prepare('SELECT * FROM user_topic_progress WHERE user_id = ?').all(userId),
    tasks: db.prepare('SELECT * FROM tasks WHERE user_id = ?').all(userId),
    goals: db.prepare('SELECT * FROM goals WHERE user_id = ?').all(userId),
    studySessions: db.prepare('SELECT * FROM study_sessions WHERE user_id = ?').all(userId),
    attempts: db.prepare('SELECT * FROM question_attempts WHERE user_id = ?').all(userId),
    achievements: db.prepare('SELECT * FROM user_achievements WHERE user_id = ?').all(userId),
    journalEntries: db.prepare('SELECT * FROM journal_entries WHERE user_id = ?').all(userId),
    doubts: db.prepare('SELECT * FROM doubts WHERE user_id = ?').all(userId),
    topicNotes: db.prepare('SELECT * FROM topic_notes WHERE user_id = ?').all(userId),
    testReviews: db.prepare('SELECT * FROM test_reviews WHERE user_id = ?').all(userId),
    examEvents: db.prepare('SELECT * FROM exam_events WHERE user_id = ?').all(userId),
    reminders: db.prepare('SELECT * FROM reminders WHERE user_id = ?').all(userId),
  };
  res.json(backup);
});

const importSchema = z.object({
  version: z.string(),
  journalEntries: z.array(z.record(z.any())).optional().default([]),
  doubts: z.array(z.record(z.any())).optional().default([]),
  topicNotes: z.array(z.record(z.any())).optional().default([]),
  examEvents: z.array(z.record(z.any())).optional().default([]),
  reminders: z.array(z.record(z.any())).optional().default([]),
});

workspaceRouter.post('/import', (req: AuthenticatedRequest, res) => {
  const parsed = importSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid backup file structure' });
    return;
  }
  const db = getDb();
  const userId = req.userId!;
  const now = new Date().toISOString();
  let importedCount = 0;

  for (const j of parsed.data.journalEntries) {
    const rawId = String(j.id || randomUUID());
    const owned = db.prepare('SELECT id FROM journal_entries WHERE id = ? AND user_id = ?').get(rawId, userId);
    if (owned) continue;
    const collision = db.prepare('SELECT id FROM journal_entries WHERE id = ?').get(rawId);
    const id = collision ? randomUUID() : rawId;
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO journal_entries (id, user_id, entry_date, studied, understood, difficulties, learnings, next_day_notes, prompt_question, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        userId,
        String(j.entry_date || now.slice(0, 10)),
        String(j.studied || ''),
        String(j.understood || ''),
        String(j.difficulties || ''),
        String(j.learnings || ''),
        String(j.next_day_notes || ''),
        String(j.prompt_question || 'What did you improve today?'),
        String(j.created_at || now),
        now,
      );
    importedCount += Number(info.changes);
  }

  for (const d of parsed.data.doubts) {
    const rawId = String(d.id || randomUUID());
    const owned = db.prepare('SELECT id FROM doubts WHERE id = ? AND user_id = ?').get(rawId, userId);
    if (owned) continue;
    const collision = db.prepare('SELECT id FROM doubts WHERE id = ?').get(rawId);
    const id = collision ? randomUUID() : rawId;
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO doubts (id, user_id, subject_label, chapter_label, topic_label, description, attachment_data, priority, status, resolution_notes, resolved_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        userId,
        String(d.subject_label || 'General'),
        String(d.chapter_label || ''),
        String(d.topic_label || ''),
        String(d.description || 'Imported doubt'),
        '',
        String(d.priority || 'MEDIUM'),
        String(d.status || 'UNRESOLVED'),
        String(d.resolution_notes || ''),
        d.resolved_at ? String(d.resolved_at) : null,
        String(d.created_at || now),
        now,
      );
    importedCount += Number(info.changes);
  }

  for (const ev of parsed.data.examEvents) {
    const rawId = String(ev.id || randomUUID());
    const owned = db.prepare('SELECT id FROM exam_events WHERE id = ? AND user_id = ?').get(rawId, userId);
    if (owned) continue;
    const collision = db.prepare('SELECT id FROM exam_events WHERE id = ?').get(rawId);
    const id = collision ? randomUUID() : rawId;
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO exam_events (id, user_id, title, event_type, event_date, is_verified, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        userId,
        String(ev.title || 'Imported Event'),
        String(ev.event_type || 'DEADLINE'),
        String(ev.event_date || now.slice(0, 10)),
        ev.is_verified ? 1 : 0,
        String(ev.notes || ''),
        String(ev.created_at || now),
        now,
      );
    importedCount += Number(info.changes);
  }

  res.json({ importedCount, message: `Safely restored ${importedCount} new records without overwriting existing data.` });
});

/* 11. MISTAKE NOTEBOOK */
const mistakeSchema = z.object({
  id: z.string().optional(),
  questionId: z.string().nullable().optional(),
  questionRef: z.string().min(1).max(160),
  subjectLabel: z.string().min(1).max(60),
  chapterLabel: z.string().max(120).optional().default(''),
  topicLabel: z.string().max(120).optional().default(''),
  category: z.enum(['CONCEPTUAL', 'CALCULATION', 'SILLY', 'TIME_MANAGEMENT']).default('CONCEPTUAL'),
  reason: z.string().max(2000).optional().default(''),
  personalNotes: z.string().max(3000).optional().default(''),
  isResolved: z.boolean().optional().default(false),
});

workspaceRouter.get('/mistakes', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const mistakes = db
    .prepare('SELECT * FROM mistake_notebook WHERE user_id = ? ORDER BY is_resolved ASC, created_at DESC')
    .all(req.userId!) as Array<Record<string, unknown>>;

  const categories = ['CONCEPTUAL', 'CALCULATION', 'SILLY', 'TIME_MANAGEMENT'].map((cat) => ({
    category: cat,
    count: mistakes.filter((m) => m.category === cat).length,
    unresolvedCount: mistakes.filter((m) => m.category === cat && !m.is_resolved).length,
  }));

  res.json({ mistakes, categoryBreakdown: categories });
});

workspaceRouter.post('/mistakes', (req: AuthenticatedRequest, res) => {
  const parsed = mistakeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid mistake entry' });
    return;
  }
  const db = getDb();
  const id = parsed.data.id || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO mistake_notebook
      (id, user_id, question_id, question_ref, subject_label, chapter_label, topic_label, category, reason, personal_notes, is_resolved, reattempt_count, last_reattempted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
  ).run(
    id,
    req.userId!,
    parsed.data.questionId ?? null,
    parsed.data.questionRef,
    parsed.data.subjectLabel,
    parsed.data.chapterLabel,
    parsed.data.topicLabel,
    parsed.data.category,
    parsed.data.reason,
    parsed.data.personalNotes,
    parsed.data.isResolved ? 1 : 0,
    now,
    now,
  );
  const mistake = db.prepare('SELECT * FROM mistake_notebook WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.status(201).json({ mistake });
});

workspaceRouter.patch('/mistakes/:id', (req: AuthenticatedRequest, res) => {
  const parsed = mistakeSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid mistake update' });
    return;
  }
  const db = getDb();
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM mistake_notebook WHERE id = ? AND user_id = ?')
    .get(id, req.userId!) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Mistake not found' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE mistake_notebook
     SET question_ref = ?, subject_label = ?, chapter_label = ?, topic_label = ?, category = ?,
         reason = ?, personal_notes = ?, is_resolved = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(
    d.questionRef ?? String(existing.question_ref),
    d.subjectLabel ?? String(existing.subject_label),
    d.chapterLabel ?? String(existing.chapter_label),
    d.topicLabel ?? String(existing.topic_label),
    d.category ?? String(existing.category),
    d.reason ?? String(existing.reason),
    d.personalNotes ?? String(existing.personal_notes),
    typeof d.isResolved === 'boolean' ? (d.isResolved ? 1 : 0) : Number(existing.is_resolved),
    now,
    id,
    req.userId!,
  );
  const mistake = db.prepare('SELECT * FROM mistake_notebook WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.json({ mistake });
});

workspaceRouter.post('/mistakes/:id/reattempt', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const id = String(req.params.id);
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `UPDATE mistake_notebook
       SET reattempt_count = reattempt_count + 1, last_reattempted_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
    .run(now, now, id, req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Mistake not found' });
    return;
  }
  const mistake = db.prepare('SELECT * FROM mistake_notebook WHERE id = ? AND user_id = ?').get(id, req.userId!);
  res.json({ mistake });
});

workspaceRouter.delete('/mistakes/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM mistake_notebook WHERE id = ? AND user_id = ?').run(String(req.params.id), req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Mistake not found' });
    return;
  }
  res.json({ deleted: true });
});
