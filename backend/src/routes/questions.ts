import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateAchievements, touchStudyStreak } from '../services/rewards.js';

export const questionsRouter = Router();
questionsRouter.use(requireAuth);
questionsRouter.use(requirePremium);

function normalizeAnswer(val: string): string {
  return val.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isAnswerMatch(studentAns: string, correctAns: string, questionType: string): boolean {
  const a = normalizeAnswer(studentAns);
  const b = normalizeAnswer(correctAns);
  if (a === b) return true;
  if (questionType === 'NUMERICAL') {
    const numA = Number(a);
    const numB = Number(b);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      return Math.abs(numA - numB) <= 0.01;
    }
  }
  return false;
}

questionsRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const {
    subjectId,
    chapterId,
    topicId,
    examType,
    examYear,
    difficulty,
    bookmarkedOnly,
    search,
  } = req.query as Record<string, string | undefined>;

  const where: string[] = ['1=1'];
  const params: Array<string | number> = [userId];

  if (subjectId) {
    where.push('c.subject_id = ?');
    params.push(subjectId);
  }
  if (chapterId) {
    where.push('t.chapter_id = ?');
    params.push(chapterId);
  }
  if (topicId) {
    where.push('q.topic_id = ?');
    params.push(topicId);
  }
  if (examType) {
    where.push('q.exam_type = ?');
    params.push(examType);
  }
  if (examYear) {
    where.push('q.exam_year = ?');
    params.push(Number(examYear));
  }
  if (difficulty) {
    where.push('q.difficulty = ?');
    params.push(difficulty);
  }
  if (bookmarkedOnly === 'true') {
    where.push('bq.user_id IS NOT NULL');
  }
  if (search && search.trim()) {
    where.push('(q.prompt LIKE ? OR t.name LIKE ? OR c.name LIKE ?)');
    const q = `%${search.trim()}%`;
    params.push(q, q, q);
  }

  const limit = req.isPremium ? 150 : 10;
  const rows = db
    .prepare(
      `SELECT q.*, t.name as topic_name, c.id as chapter_id, c.name as chapter_name,
              s.id as subject_id, s.name as subject_name, s.code as subject_code,
              CASE WHEN bq.user_id IS NOT NULL THEN 1 ELSE 0 END as is_bookmarked
       FROM questions q
       JOIN topics t ON t.id = q.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       LEFT JOIN bookmarked_questions bq ON bq.question_id = q.id AND bq.user_id = ?
       WHERE ${where.join(' AND ')}
       ORDER BY q.is_verified_pyq DESC, q.exam_year DESC, q.id ASC
       LIMIT ?`,
    )
    .all(...params, limit) as Array<Record<string, unknown>>;

  res.json({
    questions: rows.map((r) => ({
      id: r.id,
      topicId: r.topic_id,
      topicName: r.topic_name,
      chapterId: r.chapter_id,
      chapterName: r.chapter_name,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      subjectCode: r.subject_code,
      examType: r.exam_type,
      examYear: r.exam_year,
      sourceLabel: r.source_label,
      difficulty: r.difficulty,
      questionType: r.question_type,
      prompt: r.prompt,
      options: JSON.parse(String(r.options_json)) as string[],
      correctAnswer: r.correct_answer,
      explanation: r.explanation,
      isVerifiedPyq: Boolean(r.is_verified_pyq),
      isBookmarked: Boolean(r.is_bookmarked),
    })),
  });
});

questionsRouter.post('/:id/attempt', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    studentAnswer: z.string().min(1),
    timeTakenSeconds: z.number().int().min(1).max(3600),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'studentAnswer and timeTakenSeconds are required' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const questionId = String(req.params.id);

  const q = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId) as
    | Record<string, unknown>
    | undefined;
  if (!q) {
    res.status(404).json({ error: 'Question not found' });
    return;
  }

  const prevCount = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM question_attempts WHERE user_id = ? AND question_id = ?')
      .get(userId, questionId) as { cnt: number }
  ).cnt;

  const isCorrect = isAnswerMatch(
    parsed.data.studentAnswer,
    String(q.correct_answer),
    String(q.question_type),
  );
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO question_attempts (
       id, user_id, question_id, topic_id, context, student_answer, correct_answer,
       is_correct, time_taken_seconds, attempt_number, created_at
     ) VALUES (?, ?, ?, ?, 'PRACTICE', ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    userId,
    questionId,
    String(q.topic_id),
    parsed.data.studentAnswer.trim(),
    String(q.correct_answer),
    isCorrect ? 1 : 0,
    parsed.data.timeTakenSeconds,
    prevCount + 1,
    now,
  );

  db.prepare(
    `INSERT INTO user_topic_progress (
       user_id, topic_id, status, completion_pct, questions_attempted, correct_answers,
       time_spent_seconds, last_studied_at, updated_at
     ) VALUES (?, ?, 'PRACTICING', 25, 1, ?, ?, ?, ?)
     ON CONFLICT(user_id, topic_id) DO UPDATE SET
       status = CASE WHEN user_topic_progress.status = 'NOT_STARTED' THEN 'PRACTICING' ELSE user_topic_progress.status END,
       questions_attempted = user_topic_progress.questions_attempted + 1,
       correct_answers = user_topic_progress.correct_answers + ?,
       time_spent_seconds = user_topic_progress.time_spent_seconds + ?,
       last_studied_at = excluded.last_studied_at,
       updated_at = excluded.updated_at`,
  ).run(
    userId,
    String(q.topic_id),
    isCorrect ? 1 : 0,
    parsed.data.timeTakenSeconds,
    now,
    now,
    isCorrect ? 1 : 0,
    parsed.data.timeTakenSeconds,
  );

  touchStudyStreak(userId);
  const unlockedAchievements = evaluateAchievements(userId);

  res.json({
    isCorrect,
    correctAnswer: q.correct_answer,
    explanation: q.explanation,
    attemptNumber: prevCount + 1,
    unlockedAchievements,
  });
});

questionsRouter.post('/:id/bookmark', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const questionId = String(req.params.id);

  const existing = db
    .prepare('SELECT 1 FROM bookmarked_questions WHERE user_id = ? AND question_id = ?')
    .get(userId, questionId);

  if (existing) {
    db.prepare('DELETE FROM bookmarked_questions WHERE user_id = ? AND question_id = ?').run(
      userId,
      questionId,
    );
    res.json({ bookmarked: false });
  } else {
    db.prepare(
      'INSERT INTO bookmarked_questions (user_id, question_id, created_at) VALUES (?, ?, ?)',
    ).run(userId, questionId, new Date().toISOString());
    res.json({ bookmarked: true });
  }
});

questionsRouter.get('/attempts', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT qa.*, q.prompt, q.difficulty, q.question_type, q.exam_type, q.exam_year, q.source_label,
              t.name as topic_name, c.name as chapter_name, s.code as subject_code
       FROM question_attempts qa
       JOIN questions q ON q.id = qa.question_id
       JOIN topics t ON t.id = qa.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE qa.user_id = ?
       ORDER BY qa.created_at DESC
       LIMIT 100`,
    )
    .all(req.userId!);

  res.json({ attempts: rows });
});

const importItemSchema = z.object({
  id: z.string().optional(),
  topicId: z.string().min(1),
  examType: z.enum(['JEE_MAIN', 'JEE_ADVANCED']),
  examYear: z.number().int().min(1990).max(2030).nullable().optional(),
  sourceLabel: z.string().min(1).default('Imported PYQ'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  questionType: z.enum(['MCQ', 'NUMERICAL']),
  prompt: z.string().min(5),
  options: z.array(z.string()).optional().default([]),
  correctAnswer: z.string().min(1),
  explanation: z.string().min(1),
  isVerifiedPyq: z.boolean().optional().default(true),
});

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

questionsRouter.post('/import', requirePremium, (req: AuthenticatedRequest, res) => {
  const { format, data } = req.body as { format?: 'JSON' | 'CSV'; data?: unknown };
  if (!format || !data) {
    res.status(400).json({ error: 'format (JSON or CSV) and data are required' });
    return;
  }

  let rawItems: unknown[] = [];
  try {
    if (format === 'JSON') {
      const parsedJson = typeof data === 'string' ? JSON.parse(data) : data;
      rawItems = Array.isArray(parsedJson)
        ? parsedJson
        : Array.isArray((parsedJson as { questions?: unknown[] }).questions)
          ? (parsedJson as { questions: unknown[] }).questions
          : [];
    } else if (format === 'CSV' && typeof data === 'string') {
      const lines = data
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        res.status(400).json({ error: 'CSV must include header row and at least one question row' });
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.trim());
      for (let i = 1; i < lines.length; i++) {
        const vals = parseCsvLine(lines[i]);
        const rowObj: Record<string, unknown> = {};
        headers.forEach((h, idx) => {
          rowObj[h] = vals[idx]?.trim() ?? '';
        });
        rawItems.push({
          id: rowObj.id || undefined,
          topicId: rowObj.topicId,
          examType: rowObj.examType,
          examYear: rowObj.examYear ? Number(rowObj.examYear) : null,
          sourceLabel: rowObj.sourceLabel || 'Imported PYQ',
          difficulty: rowObj.difficulty,
          questionType: rowObj.questionType,
          prompt: rowObj.prompt,
          options: rowObj.options ? String(rowObj.options).split('|').map((s) => s.trim()) : [],
          correctAnswer: rowObj.correctAnswer,
          explanation: rowObj.explanation,
          isVerifiedPyq: rowObj.isVerifiedPyq !== 'false',
        });
      }
    }
  } catch {
    res.status(400).json({ error: 'Failed to parse import payload' });
    return;
  }

  const db = getDb();
  const validTopicIds = new Set(
    (db.prepare('SELECT id FROM topics').all() as Array<{ id: string }>).map((t) => t.id),
  );

  const insertStmt = db.prepare(`
    INSERT INTO questions (
      id, topic_id, exam_type, exam_year, source_label, difficulty,
      question_type, prompt, options_json, correct_answer, explanation,
      is_verified_pyq, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      prompt = excluded.prompt,
      options_json = excluded.options_json,
      correct_answer = excluded.correct_answer,
      explanation = excluded.explanation,
      exam_year = excluded.exam_year,
      source_label = excluded.source_label,
      is_verified_pyq = excluded.is_verified_pyq
  `);

  let imported = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    rawItems.forEach((raw, idx) => {
      const parsed = importItemSchema.safeParse(raw);
      if (!parsed.success) {
        errors.push(`Row ${idx + 1}: ${parsed.error.issues[0]?.message ?? 'Invalid schema'}`);
        return;
      }
      const item = parsed.data;
      if (!validTopicIds.has(item.topicId)) {
        errors.push(`Row ${idx + 1}: Unknown topicId "${item.topicId}"`);
        return;
      }
      insertStmt.run(
        item.id || `imp-${randomUUID()}`,
        item.topicId,
        item.examType,
        item.examYear ?? null,
        item.sourceLabel,
        item.difficulty,
        item.questionType,
        item.prompt,
        JSON.stringify(item.options),
        item.correctAnswer,
        item.explanation,
        item.isVerifiedPyq ? 1 : 0,
        now,
      );
      imported++;
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ imported, skipped: errors.length, errors: errors.slice(0, 10) });
});
