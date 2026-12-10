import { Router } from 'express';
import { getDb } from '../db/client.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.get('/overview', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const profile = db
    .prepare('SELECT xp, coins, streak_days, daily_hours FROM profiles WHERE user_id = ?')
    .get(userId) as
    | { xp: number; coins: number; streak_days: number; daily_hours: number }
    | undefined;

  const subjectRows = db
    .prepare(
      `SELECT s.id, s.code, s.name,
              COUNT(t.id) as total_topics,
              COALESCE(AVG(COALESCE(utp.completion_pct, 0)), 0) as avg_completion,
              SUM(CASE WHEN utp.status = 'MASTERED' THEN 1 ELSE 0 END) as mastered_topics,
              COALESCE(SUM(utp.questions_attempted), 0) as attempted,
              COALESCE(SUM(utp.correct_answers), 0) as correct,
              COALESCE(SUM(utp.time_spent_seconds), 0) as time_spent_seconds
       FROM subjects s
       JOIN chapters c ON c.subject_id = s.id
       JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       GROUP BY s.id
       ORDER BY s.sort_order`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const chapterRows = db
    .prepare(
      `SELECT c.id, c.name, s.id as subject_id, s.code as subject_code, s.name as subject_name,
              COUNT(t.id) as total_topics,
              COALESCE(AVG(COALESCE(utp.completion_pct, 0)), 0) as completion_pct,
              COALESCE(SUM(utp.questions_attempted), 0) as attempted,
              COALESCE(SUM(utp.correct_answers), 0) as correct,
              COALESCE(SUM(utp.time_spent_seconds), 0) as time_spent_seconds
       FROM chapters c
       JOIN subjects s ON s.id = c.subject_id
       JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       GROUP BY c.id
       ORDER BY s.sort_order, c.sort_order`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const topicRows = db
    .prepare(
      `SELECT t.id, t.name, c.name as chapter_name, s.code as subject_code,
              COALESCE(utp.status, 'NOT_STARTED') as status,
              COALESCE(utp.completion_pct, 0) as completion_pct,
              COALESCE(utp.questions_attempted, 0) as attempted,
              COALESCE(utp.correct_answers, 0) as correct,
              COALESCE(utp.time_spent_seconds, 0) as time_spent_seconds,
              utp.last_studied_at
       FROM topics t
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const attemptStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              COALESCE(SUM(is_correct), 0) as correct,
              COALESCE(AVG(time_taken_seconds), 0) as avg_time_seconds
       FROM question_attempts WHERE user_id = ?`,
    )
    .get(userId) as { total: number; correct: number; avg_time_seconds: number };

  const goalStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed
       FROM goals WHERE user_id = ?`,
    )
    .get(userId) as { total: number; completed: number | null };

  const focusTotal = (
    db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions WHERE user_id = ?')
      .get(userId) as { total: number }
  ).total;

  // Last 7 days consistency trend
  const dailyTrend: Array<{ date: string; focusMinutes: number; attempts: number; accuracyPct: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    const focusSec = (
      db
        .prepare(
          `SELECT COALESCE(SUM(duration_seconds), 0) as s
           FROM study_sessions WHERE user_id = ? AND substr(started_at, 1, 10) = ?`,
        )
        .get(userId, day) as { s: number }
    ).s;
    const dayAtt = db
      .prepare(
        `SELECT COUNT(*) as total, COALESCE(SUM(is_correct), 0) as correct
         FROM question_attempts WHERE user_id = ? AND substr(created_at, 1, 10) = ?`,
      )
      .get(userId, day) as { total: number; correct: number };

    dailyTrend.push({
      date: day,
      focusMinutes: Math.round(focusSec / 60),
      attempts: dayAtt.total,
      accuracyPct: dayAtt.total > 0 ? Math.round((dayAtt.correct / dayAtt.total) * 100) : 0,
    });
  }

  // Transparent Preparation Health Score (0-100):
  // 40% Syllabus Completion + 30% Question Accuracy + 15% Goal Completion + 15% Study Consistency
  const overallSyllabusPct =
    subjectRows.length > 0
      ? Math.round(
          subjectRows.reduce((acc, s) => acc + Number(s.avg_completion), 0) / subjectRows.length,
        )
      : 0;
  const overallAccuracyPct =
    attemptStats.total > 0 ? Math.round((attemptStats.correct / attemptStats.total) * 100) : 0;
  const goalCompletionPct =
    goalStats.total > 0 ? Math.round((Number(goalStats.completed ?? 0) / goalStats.total) * 100) : 0;
  const activeDaysLast7 = dailyTrend.filter((d) => d.focusMinutes > 0 || d.attempts > 0).length;
  const consistencyPct = Math.round((activeDaysLast7 / 7) * 100);

  const healthScore = Math.round(
    overallSyllabusPct * 0.4 +
      overallAccuracyPct * 0.3 +
      goalCompletionPct * 0.15 +
      consistencyPct * 0.15,
  );

  const chaptersFormatted = chapterRows.map((c) => {
    const att = Number(c.attempted);
    const cor = Number(c.correct);
    return {
      id: c.id,
      name: c.name,
      subjectId: c.subject_id,
      subjectCode: c.subject_code,
      subjectName: c.subject_name,
      completionPct: Math.round(Number(c.completion_pct)),
      attempted: att,
      correct: cor,
      accuracyPct: att > 0 ? Math.round((cor / att) * 100) : null,
      timeSpentSeconds: Number(c.time_spent_seconds),
    };
  });

  const attemptedChapters = chaptersFormatted.filter((c) => c.attempted > 0);
  const strongestChapters = [...attemptedChapters]
    .sort((a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0) || b.attempted - a.attempted)
    .slice(0, 4);
  const weakestChapters = [...attemptedChapters]
    .sort((a, b) => (a.accuracyPct ?? 0) - (b.accuracyPct ?? 0) || b.attempted - a.attempted)
    .slice(0, 4);

  const topicsRequiringRevision = topicRows
    .filter((t) => {
      const att = Number(t.attempted);
      const cor = Number(t.correct);
      const acc = att > 0 ? (cor / att) * 100 : 100;
      return t.status === 'REVISION_REQUIRED' || (att >= 2 && acc < 60);
    })
    .map((t) => ({
      id: t.id,
      name: t.name,
      chapterName: t.chapter_name,
      subjectCode: t.subject_code,
      status: t.status,
      attempted: Number(t.attempted),
      correct: Number(t.correct),
      accuracyPct:
        Number(t.attempted) > 0 ? Math.round((Number(t.correct) / Number(t.attempted)) * 100) : 0,
    }));

  // Real performance-driven recommendations
  const recommendations: string[] = [];
  for (const ch of weakestChapters.slice(0, 2)) {
    if ((ch.accuracyPct ?? 100) < 65) {
      recommendations.push(
        `You have attempted ${ch.attempted} questions in ${ch.name} with ${ch.accuracyPct}% accuracy. Consider revising the fundamentals before attempting more difficult questions.`,
      );
    }
  }
  if (topicsRequiringRevision.length > 0) {
    recommendations.push(
      `${topicsRequiringRevision.length} topic(s) need revision, starting with ${topicsRequiringRevision[0].name} (${topicsRequiringRevision[0].accuracyPct}% accuracy).`,
    );
  }
  if (activeDaysLast7 < 4) {
    recommendations.push(
      `You logged study activity on ${activeDaysLast7} of the last 7 days. Aim for at least 5 consistent days per week to stabilize retention.`,
    );
  }
  if (recommendations.length === 0 && attemptStats.total === 0) {
    recommendations.push(
      'Start by selecting a high-weightage chapter in Syllabus and completing its checklist + 2-question verification challenge.',
    );
  }

  res.json({
    healthScore: {
      score: healthScore,
      formula:
        '40% Syllabus Completion + 30% Question Accuracy + 15% Goal Completion + 15% 7-Day Study Consistency',
      breakdown: {
        syllabusPct: overallSyllabusPct,
        accuracyPct: overallAccuracyPct,
        goalCompletionPct,
        consistencyPct,
      },
    },
    totals: {
      questionsAttempted: attemptStats.total,
      correctAnswers: attemptStats.correct,
      incorrectAnswers: attemptStats.total - attemptStats.correct,
      accuracyPct: overallAccuracyPct,
      avgTimePerQuestionSeconds: Math.round(attemptStats.avg_time_seconds),
      totalFocusSeconds: focusTotal,
      streakDays: profile?.streak_days ?? 0,
      xp: profile?.xp ?? 0,
      coins: profile?.coins ?? 0,
      goalCompletionPct,
    },
    subjects: subjectRows.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      completionPct: Math.round(Number(s.avg_completion)),
      masteredTopics: Number(s.mastered_topics),
      totalTopics: Number(s.total_topics),
      attempted: Number(s.attempted),
      correct: Number(s.correct),
      accuracyPct:
        Number(s.attempted) > 0
          ? Math.round((Number(s.correct) / Number(s.attempted)) * 100)
          : 0,
      timeSpentSeconds: Number(s.time_spent_seconds),
    })),
    chapters: chaptersFormatted,
    strongestChapters,
    weakestChapters,
    topicsRequiringRevision,
    dailyTrend,
    recommendations,
  });
});
