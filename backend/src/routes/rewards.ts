import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateAchievements } from '../services/rewards.js';

export const rewardsRouter = Router();
rewardsRouter.use(requireAuth);

const THEME_REQUIREMENTS: Record<string, { label: string; minXp: number }> = {
  VIOLET: { label: 'Obsidian Violet (Default)', minXp: 0 },
  MINT: { label: 'Emerald Clay', minXp: 150 },
  GOLD: { label: 'Gilded Onyx', minXp: 400 },
  AURORA: { label: 'Royal Slate', minXp: 800 },
};

rewardsRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  evaluateAchievements(userId);

  const profile = db
    .prepare(
      'SELECT xp, coins, streak_days, longest_streak, profile_theme, last_study_date FROM profiles WHERE user_id = ?',
    )
    .get(userId) as
    | {
        xp: number;
        coins: number;
        streak_days: number;
        longest_streak: number;
        profile_theme: string;
        last_study_date: string | null;
      }
    | undefined;

  const history = db
    .prepare(
      `SELECT id, event_type, title, description, xp_delta, coins_delta, metadata_json, created_at
       FROM reward_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(userId);

  const achievements = db
    .prepare(
      `SELECT a.*, ua.unlocked_at
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       ORDER BY ua.unlocked_at IS NULL, a.xp_reward ASC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const tasksCompleted = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM tasks WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const challengesCompleted = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM challenges WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const focusSeconds = (
    db
      .prepare(`SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions WHERE user_id = ?`)
      .get(userId) as { total: number }
  ).total;

  const cutoff30 = new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
  const activeDays30 = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT day) as cnt FROM (
           SELECT substr(COALESCE(completed_at, updated_at), 1, 10) as day FROM tasks WHERE user_id = ? AND status = 'COMPLETED'
           UNION
           SELECT substr(started_at, 1, 10) as day FROM study_sessions WHERE user_id = ?
           UNION
           SELECT substr(created_at, 1, 10) as day FROM question_attempts WHERE user_id = ?
         ) WHERE day >= ?`,
      )
      .get(userId, userId, userId, cutoff30) as { cnt: number }
  ).cnt;

  const xp = profile?.xp ?? 0;
  const themes = Object.entries(THEME_REQUIREMENTS).map(([id, cfg]) => ({
    id,
    label: cfg.label,
    minXp: cfg.minXp,
    unlocked: xp >= cfg.minXp,
  }));

  res.json({
    xp,
    coins: profile?.coins ?? 0,
    streakDays: profile?.streak_days ?? 0,
    longestStreak: profile?.longest_streak ?? 0,
    profileTheme: profile?.profile_theme ?? 'VIOLET',
    themes,
    lastStudyDate: profile?.last_study_date ?? null,
    profileStats: {
      tasksCompleted,
      challengesCompleted,
      totalFocusHours: Number((focusSeconds / 3600).toFixed(1)),
      badgesEarned: achievements.filter((a) => Boolean(a.unlocked_at)).length,
      totalBadges: achievements.length,
      monthlyConsistencyPct: Math.round((activeDays30 / 30) * 100),
    },
    history,
    achievements: achievements.map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      description: a.description,
      category: a.category,
      icon: a.icon,
      rarity: a.rarity ?? 'COMMON',
      unlockCondition: a.unlock_condition ?? a.description,
      xpReward: a.xp_reward,
      coinsReward: a.coins_reward,
      unlockedAt: a.unlocked_at ?? null,
    })),
  });
});

rewardsRouter.patch('/theme', requirePremium, (req: AuthenticatedRequest, res) => {
  const schema = z.object({ theme: z.enum(['VIOLET', 'MINT', 'GOLD', 'AURORA']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid theme' });
    return;
  }

  const db = getDb();
  const profile = db
    .prepare('SELECT xp FROM profiles WHERE user_id = ?')
    .get(req.userId!) as { xp: number } | undefined;

  const reqXp = THEME_REQUIREMENTS[parsed.data.theme].minXp;
  if ((profile?.xp ?? 0) < reqXp) {
    res.status(403).json({ error: `Requires ${reqXp} XP to unlock this profile theme.` });
    return;
  }

  db.prepare('UPDATE profiles SET profile_theme = ?, updated_at = ? WHERE user_id = ?').run(
    parsed.data.theme,
    new Date().toISOString(),
    req.userId!,
  );

  res.json({ profileTheme: parsed.data.theme });
});

rewardsRouter.get('/notifications', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, title, body, kind, is_read, created_at
       FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`,
    )
    .all(req.userId!);
  res.json({ notifications: rows });
});

rewardsRouter.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.userId!);
  res.json({ success: true });
});
