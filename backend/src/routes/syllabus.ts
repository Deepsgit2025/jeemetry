import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { grantReward, touchStudyStreak } from '../services/rewards.js';

export const syllabusRouter = Router();
syllabusRouter.use(requireAuth);
syllabusRouter.use(requirePremium);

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

syllabusRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const subjects = db
    .prepare('SELECT id, code, name, exam_scope, sort_order FROM subjects ORDER BY sort_order')
    .all() as Array<{ id: string; code: string; name: string; exam_scope: string; sort_order: number }>;

  const chapters = db
    .prepare(
      'SELECT id, subject_id, name, exam_scope, class_level, difficulty, weightage_tag, sort_order FROM chapters ORDER BY sort_order',
    )
    .all() as Array<{
    id: string;
    subject_id: string;
    name: string;
    exam_scope: string;
    class_level: string;
    difficulty: string;
    weightage_tag: string;
    sort_order: number;
  }>;

  const topics = db
    .prepare(
      'SELECT id, chapter_id, name, exam_scope, learning_objective, subtopics_json, checklist_json, sort_order FROM topics ORDER BY sort_order',
    )
    .all() as Array<{
    id: string;
    chapter_id: string;
    name: string;
    exam_scope: string;
    learning_objective: string;
    subtopics_json: string;
    checklist_json: string;
    sort_order: number;
  }>;

  const progressRows = db
    .prepare('SELECT * FROM user_topic_progress WHERE user_id = ?')
    .all(userId) as Array<Record<string, unknown>>;

  const progressMap = new Map<string, Record<string, unknown>>();
  for (const row of progressRows) {
    progressMap.set(String(row.topic_id), row);
  }

  const topicsByChapter = new Map<string, Array<Record<string, unknown>>>();
  for (const t of topics) {
    const p = progressMap.get(t.id);
    const attempted = Number(p?.questions_attempted ?? 0);
    const correct = Number(p?.correct_answers ?? 0);
    const accuracyPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    const item = {
      id: t.id,
      chapterId: t.chapter_id,
      name: t.name,
      examScope: t.exam_scope,
      learningObjective: t.learning_objective || '',
      subtopics: JSON.parse(t.subtopics_json) as string[],
      checklist: JSON.parse(t.checklist_json) as string[],
      progress: {
        status: String(p?.status ?? 'NOT_STARTED'),
        completionPct: Number(p?.completion_pct ?? 0),
        checklistDone: p?.checklist_done_json ? (JSON.parse(String(p.checklist_done_json)) as number[]) : [],
        questionsAttempted: attempted,
        correctAnswers: correct,
        accuracyPct,
        timeSpentSeconds: Number(p?.time_spent_seconds ?? 0),
        lastStudiedAt: (p?.last_studied_at as string | null) ?? null,
        challengeUnlockedAt: (p?.challenge_unlocked_at as string | null) ?? null,
      },
    };
    const arr = topicsByChapter.get(t.chapter_id) ?? [];
    arr.push(item);
    topicsByChapter.set(t.chapter_id, arr);
  }

  const chaptersBySubject = new Map<string, Array<Record<string, unknown>>>();
  for (const ch of chapters) {
    const chTopics = topicsByChapter.get(ch.id) ?? [];
    const avgPct =
      chTopics.length > 0
        ? Math.round(
            chTopics.reduce(
              (acc, t) => acc + Number((t.progress as { completionPct: number }).completionPct),
              0,
            ) / chTopics.length,
          )
        : 0;
    const masteredCount = chTopics.filter(
      (t) => (t.progress as { status: string }).status === 'MASTERED',
    ).length;

    const item = {
      id: ch.id,
      subjectId: ch.subject_id,
      name: ch.name,
      examScope: ch.exam_scope,
      classLevel: ch.class_level || 'Class 11',
      difficulty: ch.difficulty || 'MEDIUM',
      weightageTag: ch.weightage_tag,
      isLocked: false,
      completionPct: avgPct,
      masteredTopics: masteredCount,
      totalTopics: chTopics.length,
      topics: chTopics,
    };
    const arr = chaptersBySubject.get(ch.subject_id) ?? [];
    arr.push(item);
    chaptersBySubject.set(ch.subject_id, arr);
  }

  const result = subjects.map((s) => {
    const sChapters = chaptersBySubject.get(s.id) ?? [];
    const allTopics = sChapters.flatMap((c) => c.topics as Array<{ progress: { completionPct: number; status: string } }>);
    const completionPct =
      allTopics.length > 0
        ? Math.round(allTopics.reduce((acc, t) => acc + t.progress.completionPct, 0) / allTopics.length)
        : 0;
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      examScope: s.exam_scope,
      completionPct,
      masteredTopics: allTopics.filter((t) => t.progress.status === 'MASTERED').length,
      totalTopics: allTopics.length,
      chapters: sChapters,
    };
  });

  res.json({ subjects: result });
});

syllabusRouter.get('/topics/:topicId', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const rawParam = String(req.params.topicId ?? '');
  let decodedId = rawParam.trim();
  try {
    decodedId = decodeURIComponent(rawParam).trim();
  } catch {
    // keep raw trimmed param
  }

  let topic = db
    .prepare(
      `SELECT t.*, c.name as chapter_name, c.subject_id, s.name as subject_name, s.code as subject_code
       FROM topics t
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       WHERE LOWER(t.id) = LOWER(?)`,
    )
    .get(decodedId) as Record<string, unknown> | undefined;

  if (!topic) {
    const slug = decodedId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const allTopics = db
      .prepare(
        `SELECT t.*, c.name as chapter_name, c.subject_id, s.name as subject_name, s.code as subject_code
         FROM topics t
         JOIN chapters c ON c.id = t.chapter_id
         JOIN subjects s ON s.id = c.subject_id`,
      )
      .all() as Array<Record<string, unknown>>;
    topic = allTopics.find(
      (t) =>
        String(t.name).toLowerCase() === decodedId.toLowerCase() ||
        String(t.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') === slug,
    );
  }

  if (!topic) {
    res.status(404).json({ error: 'Topic not found' });
    return;
  }

  const canonicalId = String(topic.id);

  const progress = db
    .prepare('SELECT * FROM user_topic_progress WHERE user_id = ? AND topic_id = ?')
    .get(userId, canonicalId) as Record<string, unknown> | undefined;

  const attempts = db
    .prepare(
      `SELECT qa.*, q.prompt, q.difficulty, q.question_type, q.source_label, q.exam_year
       FROM question_attempts qa
       JOIN questions q ON q.id = qa.question_id
       WHERE qa.user_id = ? AND qa.topic_id = ?
       ORDER BY qa.created_at DESC LIMIT 20`,
    )
    .all(userId, canonicalId);

  const attempted = Number(progress?.questions_attempted ?? 0);
  const correct = Number(progress?.correct_answers ?? 0);

  res.json({
    topic: {
      id: topic.id,
      chapterId: topic.chapter_id,
      chapterName: topic.chapter_name,
      subjectId: topic.subject_id,
      subjectName: topic.subject_name,
      subjectCode: topic.subject_code,
      name: topic.name,
      examScope: topic.exam_scope,
      subtopics: JSON.parse(String(topic.subtopics_json)) as string[],
      checklist: JSON.parse(String(topic.checklist_json)) as string[],
      progress: {
        status: String(progress?.status ?? 'NOT_STARTED'),
        completionPct: Number(progress?.completion_pct ?? 0),
        checklistDone: progress?.checklist_done_json
          ? (JSON.parse(String(progress.checklist_done_json)) as number[])
          : [],
        questionsAttempted: attempted,
        correctAnswers: correct,
        accuracyPct: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
        timeSpentSeconds: Number(progress?.time_spent_seconds ?? 0),
        lastStudiedAt: (progress?.last_studied_at as string | null) ?? null,
        challengeUnlockedAt: (progress?.challenge_unlocked_at as string | null) ?? null,
      },
    },
    attempts,
  });
});

const updateProgressSchema = z.object({
  status: z.enum(['NOT_STARTED', 'LEARNING', 'PRACTICING', 'REVISION_REQUIRED', 'MASTERED']).optional(),
  completionPct: z.number().int().min(0).max(100).optional(),
  checklistDone: z.array(z.number().int().min(0)).optional(),
});

syllabusRouter.patch('/topics/:topicId/progress', (req: AuthenticatedRequest, res) => {
  const parsed = updateProgressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid progress update' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const topicId = String(req.params.topicId);
  const topic = db.prepare('SELECT id, checklist_json FROM topics WHERE id = ?').get(topicId) as
    | { id: string; checklist_json: string }
    | undefined;

  if (!topic) {
    res.status(404).json({ error: 'Topic not found' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM user_topic_progress WHERE user_id = ? AND topic_id = ?')
    .get(userId, topicId) as Record<string, unknown> | undefined;

  const checklist = JSON.parse(topic.checklist_json) as string[];
  const nextChecklistDone =
    parsed.data.checklistDone ??
    (existing?.checklist_done_json ? (JSON.parse(String(existing.checklist_done_json)) as number[]) : []);

  let nextPct = parsed.data.completionPct ?? Number(existing?.completion_pct ?? 0);
  if (parsed.data.checklistDone && parsed.data.completionPct === undefined && checklist.length > 0) {
    const ratio = nextChecklistDone.length / checklist.length;
    nextPct = existing?.challenge_unlocked_at ? Math.round(ratio * 100) : Math.round(ratio * 80);
  }

  let nextStatus = parsed.data.status ?? String(existing?.status ?? 'NOT_STARTED');
  if (!parsed.data.status && nextChecklistDone.length > 0 && nextStatus === 'NOT_STARTED') {
    nextStatus = 'LEARNING';
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_topic_progress (
       user_id, topic_id, status, completion_pct, checklist_done_json, last_studied_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, topic_id) DO UPDATE SET
       status = excluded.status,
       completion_pct = excluded.completion_pct,
       checklist_done_json = excluded.checklist_done_json,
       last_studied_at = excluded.last_studied_at,
       updated_at = excluded.updated_at`,
  ).run(userId, topicId, nextStatus, nextPct, JSON.stringify(nextChecklistDone), now, now);

  touchStudyStreak(userId);
  res.json({
    topicId,
    status: nextStatus,
    completionPct: nextPct,
    checklistDone: nextChecklistDone,
  });
});

syllabusRouter.post('/topics/:topicId/challenge/start', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const topicId = String(req.params.topicId);
  const chapterMeta = db
    .prepare(
      `SELECT c.sort_order FROM topics t JOIN chapters c ON c.id = t.chapter_id WHERE t.id = ?`,
    )
    .get(topicId) as { sort_order: number } | undefined;

  if (!req.isPremium && chapterMeta && chapterMeta.sort_order > 1) {
    res.status(403).json({
      error: 'Unlock Pro (₹99) to access verification challenges for all chapters.',
      code: 'PREMIUM_REQUIRED',
    });
    return;
  }
  const excludeIds = Array.isArray(req.body?.excludeQuestionIds)
    ? (req.body.excludeQuestionIds as string[])
    : [];

  const allQuestions = db
    .prepare(
      `SELECT q.id, q.topic_id, q.exam_type, q.exam_year, q.source_label, q.difficulty,
              q.question_type, q.prompt, q.options_json, q.is_verified_pyq
       FROM questions q
       WHERE q.topic_id = ?`,
    )
    .all(topicId) as Array<Record<string, unknown>>;

  if (allQuestions.length < 2) {
    res.status(400).json({
      error: 'This topic needs at least 2 questions in the question bank to run the challenge.',
    });
    return;
  }

  const recentAttempts = db
    .prepare(
      `SELECT question_id, MAX(created_at) as last_at, MAX(is_correct) as ever_correct
       FROM question_attempts
       WHERE user_id = ? AND topic_id = ?
       GROUP BY question_id`,
    )
    .all(userId, topicId) as Array<{ question_id: string; last_at: string; ever_correct: number }>;

  const attemptMap = new Map(recentAttempts.map((r) => [r.question_id, r]));
  const excludeSet = new Set(excludeIds);

  const scored = allQuestions
    .filter((q) => !excludeSet.has(String(q.id)))
    .map((q) => {
      const a = attemptMap.get(String(q.id));
      let priority = 0;
      if (!a) priority = 0; // Unseen questions first
      else if (!a.ever_correct) priority = 1; // Missed questions next
      else priority = 2; // Previously solved
      return { q, priority, lastAt: a?.last_at ?? '' };
    })
    .sort((x, y) => x.priority - y.priority || x.lastAt.localeCompare(y.lastAt));

  const selected = (scored.length >= 2 ? scored : allQuestions.map((q) => ({ q }))).slice(0, 2);

  res.json({
    topicId,
    questions: selected.map(({ q }) => ({
      id: q.id,
      topicId: q.topic_id,
      examType: q.exam_type,
      examYear: q.exam_year,
      sourceLabel: q.source_label,
      difficulty: q.difficulty,
      questionType: q.question_type,
      prompt: q.prompt,
      options: JSON.parse(String(q.options_json)) as string[],
      isVerifiedPyq: Boolean(q.is_verified_pyq),
    })),
  });
});

const submitChallengeSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string(),
        studentAnswer: z.string().min(1),
        timeTakenSeconds: z.number().int().min(1).max(3600),
      }),
    )
    .length(2),
});

syllabusRouter.post('/topics/:topicId/challenge/submit', (req: AuthenticatedRequest, res) => {
  const parsed = submitChallengeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Exactly 2 answers with timeTakenSeconds are required' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const topicId = String(req.params.topicId);
  const now = new Date().toISOString();

  const topic = db.prepare('SELECT id, name FROM topics WHERE id = ?').get(topicId) as
    | { id: string; name: string }
    | undefined;
  if (!topic) {
    res.status(404).json({ error: 'Topic not found' });
    return;
  }

  const results: Array<{
    questionId: string;
    studentAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanation: string;
    attemptNumber: number;
    timeTakenSeconds: number;
  }> = [];

  let totalTime = 0;
  let correctCount = 0;

  db.exec('BEGIN');
  try {
    for (const ans of parsed.data.answers) {
      const q = db
        .prepare('SELECT id, question_type, correct_answer, explanation FROM questions WHERE id = ? AND topic_id = ?')
        .get(ans.questionId, topicId) as
        | { id: string; question_type: string; correct_answer: string; explanation: string }
        | undefined;

      if (!q) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Question ${ans.questionId} does not belong to this topic` });
        return;
      }

      const prevAttempts = (
        db
          .prepare('SELECT COUNT(*) as cnt FROM question_attempts WHERE user_id = ? AND question_id = ?')
          .get(userId, q.id) as { cnt: number }
      ).cnt;

      const attemptNumber = prevAttempts + 1;
      const correct = isAnswerMatch(ans.studentAnswer, q.correct_answer, q.question_type);
      if (correct) correctCount += 1;
      totalTime += ans.timeTakenSeconds;

      db.prepare(
        `INSERT INTO question_attempts (
           id, user_id, question_id, topic_id, context, student_answer, correct_answer,
           is_correct, time_taken_seconds, attempt_number, created_at
         ) VALUES (?, ?, ?, ?, 'CHALLENGE', ?, ?, ?, ?, ?, ?)`,
      ).run(
        randomUUID(),
        userId,
        q.id,
        topicId,
        ans.studentAnswer.trim(),
        q.correct_answer,
        correct ? 1 : 0,
        ans.timeTakenSeconds,
        attemptNumber,
        now,
      );

      results.push({
        questionId: q.id,
        studentAnswer: ans.studentAnswer.trim(),
        correctAnswer: q.correct_answer,
        isCorrect: correct,
        explanation: q.explanation,
        attemptNumber,
        timeTakenSeconds: ans.timeTakenSeconds,
      });
    }

    const existing = db
      .prepare('SELECT * FROM user_topic_progress WHERE user_id = ? AND topic_id = ?')
      .get(userId, topicId) as Record<string, unknown> | undefined;

    const alreadyUnlocked = Boolean(existing?.challenge_unlocked_at);
    const passed = correctCount === 2;
    const nextStatus = passed ? 'MASTERED' : existing?.status ? String(existing.status) : 'PRACTICING';
    const nextPct = passed ? 100 : Math.max(Number(existing?.completion_pct ?? 0), 60);

    db.prepare(
      `INSERT INTO user_topic_progress (
         user_id, topic_id, status, completion_pct, questions_attempted, correct_answers,
         time_spent_seconds, last_studied_at, challenge_unlocked_at, updated_at
       ) VALUES (?, ?, ?, ?, 2, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, topic_id) DO UPDATE SET
         status = CASE WHEN ? = 1 THEN 'MASTERED' ELSE user_topic_progress.status END,
         completion_pct = CASE WHEN ? = 1 THEN 100 ELSE MAX(user_topic_progress.completion_pct, 60) END,
         questions_attempted = user_topic_progress.questions_attempted + 2,
         correct_answers = user_topic_progress.correct_answers + ?,
         time_spent_seconds = user_topic_progress.time_spent_seconds + ?,
         last_studied_at = excluded.last_studied_at,
         challenge_unlocked_at = COALESCE(user_topic_progress.challenge_unlocked_at, excluded.challenge_unlocked_at),
         updated_at = excluded.updated_at`,
    ).run(
      userId,
      topicId,
      nextStatus,
      nextPct,
      correctCount,
      totalTime,
      now,
      passed ? now : null,
      now,
      passed ? 1 : 0,
      passed ? 1 : 0,
      correctCount,
      totalTime,
    );

    db.exec('COMMIT');

    touchStudyStreak(userId);

    let reward = null;
    if (passed && !alreadyUnlocked) {
      reward = grantReward({
        userId,
        eventType: 'TOPIC_CHALLENGE_PASS',
        title: `Topic Mastered: ${topic.name}`,
        description: 'Completed study checklist and passed the 2-question verification challenge.',
        xpDelta: 60,
        coinsDelta: 20,
        metadata: { topicId },
      });
    } else if (passed && alreadyUnlocked) {
      reward = grantReward({
        userId,
        eventType: 'TOPIC_REVISION_PASS',
        title: `Revision Challenge: ${topic.name}`,
        description: 'Passed a 2-question revision challenge.',
        xpDelta: 20,
        coinsDelta: 5,
        metadata: { topicId },
      });
    }

    res.json({
      passed,
      correctCount,
      results,
      reward,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});
