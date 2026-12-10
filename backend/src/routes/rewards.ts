import { Router } from 'express';
import { getDb } from '../db/client.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const rewardsRouter = Router();
rewardsRouter.use(requireAuth);

rewardsRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const profile = db
    .prepare('SELECT xp, coins, streak_days, last_study_date FROM profiles WHERE user_id = ?')
    .get(userId) as
    | { xp: number; coins: number; streak_days: number; last_study_date: string | null }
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

  res.json({
    xp: profile?.xp ?? 0,
    coins: profile?.coins ?? 0,
    streakDays: profile?.streak_days ?? 0,
    lastStudyDate: profile?.last_study_date ?? null,
    history,
    achievements: achievements.map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      description: a.description,
      category: a.category,
      icon: a.icon,
      xpReward: a.xp_reward,
      coinsReward: a.coins_reward,
      unlockedAt: a.unlocked_at ?? null,
    })),
  });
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
