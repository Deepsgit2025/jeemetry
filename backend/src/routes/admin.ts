import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';

export const adminRouter = Router();

function isValidAdminKey(provided: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(env.adminSecretKey);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const key = String(req.headers['x-admin-key'] ?? '');
  if (!key || !isValidAdminKey(key)) {
    res.status(401).json({ error: 'Invalid admin secret key' });
    return;
  }
  next();
}

adminRouter.post('/verify-key', (req, res) => {
  const key = String(req.body?.key ?? '');
  if (!key || !isValidAdminKey(key)) {
    res.status(401).json({ error: 'Invalid admin secret key' });
    return;
  }
  res.json({ ok: true });
});

adminRouter.use(requireAdmin);

adminRouter.get('/overview', (_req, res) => {
  const db = getDb();
  const totalUsers = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  const activePro = (
    db
      .prepare(`SELECT COUNT(DISTINCT user_id) as cnt FROM purchase_entitlements WHERE status = 'ACTIVE'`)
      .get() as { cnt: number }
  ).cnt;
  const pendingPayments = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM purchase_entitlements WHERE status = 'PENDING'`)
      .get() as { cnt: number }
  ).cnt;
  const totalRevenueInr = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount_inr), 0) as total FROM purchase_entitlements WHERE status = 'ACTIVE'`,
      )
      .get() as { total: number }
  ).total;
  const totalTasks = (db.prepare('SELECT COUNT(*) as cnt FROM tasks').get() as { cnt: number }).cnt;
  const totalAttempts = (
    db.prepare('SELECT COUNT(*) as cnt FROM question_attempts').get() as { cnt: number }
  ).cnt;

  res.json({
    upiId: env.brand.upiId,
    priceInr: env.brand.priceInr,
    totalUsers,
    activePro,
    pendingPayments,
    totalRevenueInr,
    totalTasks,
    totalAttempts,
  });
});

adminRouter.get('/payments', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT pe.*, u.email, p.full_name
       FROM purchase_entitlements pe
       JOIN users u ON u.id = pe.user_id
       LEFT JOIN profiles p ON p.user_id = pe.user_id
       ORDER BY
         CASE pe.status WHEN 'PENDING' THEN 0 WHEN 'ACTIVE' THEN 1 ELSE 2 END,
         pe.purchased_at DESC
       LIMIT 100`,
    )
    .all();
  res.json({ payments: rows });
});

adminRouter.post('/payments/:id/approve', (req, res) => {
  const db = getDb();
  const id = String(req.params.id);
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : 'Verified by admin';
  const now = new Date().toISOString();

  const row = db
    .prepare('SELECT id, user_id, utr_number, status FROM purchase_entitlements WHERE id = ?')
    .get(id) as { id: string; user_id: string; utr_number: string | null; status: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Payment record not found' });
    return;
  }

  db.prepare(
    `UPDATE purchase_entitlements
     SET status = 'ACTIVE', verified_at = ?, admin_note = ?
     WHERE id = ?`,
  ).run(now, note, id);

  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, kind, is_read, created_at)
     VALUES (?, ?, 'Pro License Activated', ?, 'LICENSE', 0, ?)`,
  ).run(
    randomUUID(),
    row.user_id,
    `Your ₹${env.brand.priceInr} payment${row.utr_number ? ` (UTR ${row.utr_number})` : ''} has been verified. All Pro features are now unlocked!`,
    now,
  );

  res.json({ approved: true, id });
});

adminRouter.post('/payments/:id/reject', (req, res) => {
  const db = getDb();
  const id = String(req.params.id);
  const note =
    typeof req.body?.note === 'string' && req.body.note.trim()
      ? req.body.note.trim()
      : 'UTR could not be matched with UPI statement';
  const now = new Date().toISOString();

  const row = db
    .prepare('SELECT id, user_id, utr_number FROM purchase_entitlements WHERE id = ?')
    .get(id) as { id: string; user_id: string; utr_number: string | null } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Payment record not found' });
    return;
  }

  db.prepare(
    `UPDATE purchase_entitlements SET status = 'REVOKED', admin_note = ? WHERE id = ?`,
  ).run(note, id);

  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, kind, is_read, created_at)
     VALUES (?, ?, 'Payment Verification Failed', ?, 'LICENSE', 0, ?)`,
  ).run(
    randomUUID(),
    row.user_id,
    `Your payment submission${row.utr_number ? ` (UTR ${row.utr_number})` : ''} was rejected: ${note}`,
    now,
  );

  res.json({ rejected: true, id });
});

adminRouter.get('/users', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.created_at, p.full_name, p.xp, p.coins, p.streak_days,
              EXISTS(SELECT 1 FROM purchase_entitlements pe WHERE pe.user_id = u.id AND pe.status = 'ACTIVE') as is_premium,
              (SELECT COUNT(*) FROM device_registrations dr WHERE dr.user_id = u.id AND dr.revoked_at IS NULL) as active_devices
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       ORDER BY u.created_at DESC
       LIMIT 100`,
    )
    .all();
  res.json({ users: rows });
});

adminRouter.post('/users/:userId/grant-pro', (req, res) => {
  const db = getDb();
  const userId = String(req.params.userId);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO purchase_entitlements (
       id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, admin_note
     ) VALUES (?, ?, 'PRO_LIFETIME', 'ADMIN_GRANT', ?, ?, ?, 'ACTIVE', ?, ?, 'Granted via Admin Panel')`,
  ).run(randomUUID(), userId, `ADM-${Date.now()}`, 'ADMIN', env.brand.priceInr, now, now);
  res.json({ granted: true });
});

adminRouter.post('/users/:userId/revoke-pro', (req, res) => {
  const db = getDb();
  db.prepare(`UPDATE purchase_entitlements SET status = 'REVOKED' WHERE user_id = ? AND status = 'ACTIVE'`).run(
    String(req.params.userId),
  );
  res.json({ revoked: true });
});
