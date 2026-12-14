import { randomUUID } from 'node:crypto';
import { getDb } from '../db/client.js';

export interface RewardResult {
  xpDelta: number;
  coinsDelta: number;
  unlockedAchievements: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    xpReward: number;
    coinsReward: number;
  }>;
}

export function grantReward(params: {
  userId: string;
  eventType: string;
  title: string;
  description: string;
  xpDelta: number;
  coinsDelta: number;
  metadata?: Record<string, unknown>;
}): RewardResult {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO reward_events (id, user_id, event_type, title, description, xp_delta, coins_delta, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    params.userId,
    params.eventType,
    params.title,
    params.description,
    params.xpDelta,
    params.coinsDelta,
    JSON.stringify(params.metadata ?? {}),
    now,
  );

  db.prepare(
    `UPDATE profiles SET xp = xp + ?, coins = coins + ?, updated_at = ? WHERE user_id = ?`,
  ).run(params.xpDelta, params.coinsDelta, now, params.userId);

  const unlockedAchievements = evaluateAchievements(params.userId);
  return {
    xpDelta: params.xpDelta,
    coinsDelta: params.coinsDelta,
    unlockedAchievements,
  };
}

export function touchStudyStreak(userId: string): number {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const profile = db
    .prepare('SELECT streak_days, last_study_date FROM profiles WHERE user_id = ?')
    .get(userId) as { streak_days: number; last_study_date: string | null } | undefined;

  if (!profile) return 0;
  if (profile.last_study_date === today) return profile.streak_days;

  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const nextStreak = profile.last_study_date === yesterday ? profile.streak_days + 1 : 1;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE profiles
     SET streak_days = ?, longest_streak = MAX(longest_streak, ?), last_study_date = ?, updated_at = ?
     WHERE user_id = ?`,
  ).run(nextStreak, nextStreak, today, now, userId);

  return nextStreak;
}

export function evaluateAchievements(userId: string): RewardResult['unlockedAchievements'] {
  const db = getDb();
  const now = new Date().toISOString();

  const existingRows = db
    .prepare('SELECT achievement_id FROM user_achievements WHERE user_id = ?')
    .all(userId) as Array<{ achievement_id: string }>;
  const unlockedSet = new Set(existingRows.map((r) => r.achievement_id));

  const profile = db
    .prepare('SELECT streak_days FROM profiles WHERE user_id = ?')
    .get(userId) as { streak_days: number } | undefined;

  const masteredCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM user_topic_progress WHERE user_id = ? AND status = 'MASTERED'`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const focusSeconds = (
    db
      .prepare(`SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions WHERE user_id = ?`)
      .get(userId) as { total: number }
  ).total;

  const attemptCount = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM question_attempts WHERE user_id = ?`)
      .get(userId) as { cnt: number }
  ).cnt;

  const completedGoals = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM goals WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const chapterMastered = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM chapters c
         WHERE NOT EXISTS (
           SELECT 1 FROM topics t
           LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
           WHERE t.chapter_id = c.id AND COALESCE(utp.status, 'NOT_STARTED') != 'MASTERED'
         )`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const completedTasks = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM tasks WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const focusSessionsCount = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM study_sessions WHERE user_id = ?`)
      .get(userId) as { cnt: number }
  ).cnt;

  const weeklyGoalsCompleted = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM goals WHERE user_id = ? AND period = 'WEEKLY' AND status = 'COMPLETED'`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const challengePassCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM reward_events WHERE user_id = ? AND event_type = 'TOPIC_CHALLENGE_PASS'`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const mockGoalsCompleted = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM goals WHERE user_id = ? AND metric_type = 'MOCK_TESTS' AND status = 'COMPLETED'`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const revisionCompleted = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM goals WHERE user_id = ? AND metric_type = 'CHAPTERS' AND status = 'COMPLETED'`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const highAccChapterCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM (
           SELECT c.id,
                  COALESCE(SUM(utp.questions_attempted), 0) as att,
                  COALESCE(SUM(utp.correct_answers), 0) as cor
           FROM chapters c
           JOIN topics t ON t.chapter_id = c.id
           JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
           GROUP BY c.id
           HAVING att >= 10 AND (cor * 1.0 / att) >= 0.9
         )`,
      )
      .get(userId) as { cnt: number }
  ).cnt;

  const totalTopicsCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM topics`).get() as { cnt: number }
  ).cnt;

  const conditions: Record<string, boolean> = {
    FIRST_STEP: completedTasks >= 1,
    FIRST_TOPIC_MASTERED: masteredCount >= 1,
    STREAK_3: (profile?.streak_days ?? 0) >= 3,
    STREAK_7: (profile?.streak_days ?? 0) >= 7,
    FOCUS_5_HOURS: focusSeconds >= 5 * 3600,
    FOCUS_MASTER: focusSessionsCount >= 20,
    PYQ_SOLVER_25: attemptCount >= 25,
    QUESTION_PRO: attemptCount >= 500,
    PERFECTIONIST: challengePassCount >= 1,
    GOALS_5: completedGoals >= 5,
    WEEKLY_CHAMPION: weeklyGoalsCompleted >= 3,
    CHAPTER_MASTER: chapterMastered >= 1,
    CHAPTER_MASTER_10: masteredCount >= 10,
    CUSTOM_LEGEND: completedTasks >= 50,
    FIRST_100_PYQS: attemptCount >= 100,
    FIRST_100_HOURS: focusSeconds >= 100 * 3600,
    FIRST_MOCK_TEST: mockGoalsCompleted >= 1,
    FIRST_COMPLETE_REVISION: revisionCompleted >= 1,
    FIRST_90_ACCURACY_CHAPTER: highAccChapterCount >= 1,
    ALL_SYLLABUS_COMPLETE: totalTopicsCount > 0 && masteredCount >= totalTopicsCount,
  };

  const allAchievements = db
    .prepare('SELECT id, code, title, description, xp_reward, coins_reward FROM achievements')
    .all() as Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    xp_reward: number;
    coins_reward: number;
  }>;

  const newlyUnlocked: RewardResult['unlockedAchievements'] = [];

  for (const ach of allAchievements) {
    if (!unlockedSet.has(ach.id) && conditions[ach.code]) {
      db.prepare(
        'INSERT INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)',
      ).run(userId, ach.id, now);

      db.prepare(
        `INSERT INTO reward_events (id, user_id, event_type, title, description, xp_delta, coins_delta, metadata_json, created_at)
         VALUES (?, ?, 'ACHIEVEMENT', ?, ?, ?, ?, ?, ?)`,
      ).run(
        randomUUID(),
        userId,
        `Achievement: ${ach.title}`,
        ach.description,
        ach.xp_reward,
        ach.coins_reward,
        JSON.stringify({ achievementCode: ach.code }),
        now,
      );

      db.prepare(
        'UPDATE profiles SET xp = xp + ?, coins = coins + ?, updated_at = ? WHERE user_id = ?',
      ).run(ach.xp_reward, ach.coins_reward, now, userId);

      db.prepare(
        `INSERT INTO notifications (id, user_id, title, body, kind, is_read, created_at)
         VALUES (?, ?, ?, ?, 'ACHIEVEMENT', 0, ?)`,
      ).run(
        randomUUID(),
        userId,
        `Badge Unlocked: ${ach.title}`,
        `${ach.description} (+${ach.xp_reward} XP, +${ach.coins_reward} coins)`,
        now,
      );

      newlyUnlocked.push({
        id: ach.id,
        code: ach.code,
        title: ach.title,
        description: ach.description,
        xpReward: ach.xp_reward,
        coinsReward: ach.coins_reward,
      });
    }
  }

  return newlyUnlocked;
}
