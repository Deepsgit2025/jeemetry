import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const adminLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'admin-auth',
});

const safeHttpUrl = z
  .string()
  .url()
  .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
    message: 'Destination URL must start with https:// or http://',
  });

const adSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().min(4).max(300),
  ctaText: z.string().min(2).max(40).default('Explore'),
  destinationUrl: safeHttpUrl,
  imageUrl: z.string().max(500).optional().default(''),
  placement: z.enum(['DASHBOARD_CARD', 'SECONDARY_BANNER']).default('DASHBOARD_CARD'),
  isActive: z.boolean().default(true),
  startDate: z.string().nullable().optional().default(null),
  endDate: z.string().nullable().optional().default(null),
});

export const adminRouter = Router();

function isValidAdminKey(provided: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(env.adminSecretKey);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function verifyAdminPassword(password: string): boolean {
  const stored = env.adminPasswordHash;
  if (!stored || !stored.includes(':')) {
    return isValidAdminKey(password);
  }
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

function verifyAdminToken(token: string): boolean {
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { role?: string; sub?: string };
    return payload.role === 'ADMIN' && payload.sub === env.adminUsername;
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = String(req.headers.authorization ?? '');
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token && verifyAdminToken(token)) {
      next();
      return;
    }
  }
  const key = String(req.headers['x-admin-key'] ?? '');
  if (key && isValidAdminKey(key)) {
    next();
    return;
  }
  res.status(401).json({ error: 'Admin authentication required' });
}

adminRouter.post('/login', adminLoginLimiter, (req, res) => {
  const schema = z.object({
    username: z.string().min(1).max(100),
    password: z.string().min(1).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Admin ID and password are required' });
    return;
  }
  const uBuf = Buffer.from(parsed.data.username.trim());
  const eBuf = Buffer.from(env.adminUsername);
  const userOk = uBuf.length === eBuf.length && timingSafeEqual(uBuf, eBuf);
  const passOk = verifyAdminPassword(parsed.data.password);

  if (!userOk || !passOk) {
    res.status(401).json({ error: 'Invalid admin ID or password' });
    return;
  }

  const token = jwt.sign(
    { sub: env.adminUsername, role: 'ADMIN' },
    env.jwtSecret,
    { expiresIn: '6h' },
  );
  res.json({ token, username: env.adminUsername });
});

adminRouter.post('/verify-key', adminLoginLimiter, (req, res) => {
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
  const verifiedPayments = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM purchase_entitlements WHERE status = 'ACTIVE'`)
      .get() as { cnt: number }
  ).cnt;
  const failedPayments = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM purchase_entitlements WHERE status IN ('FAILED', 'REJECTED')`)
      .get() as { cnt: number }
  ).cnt;
  const refundedPayments = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM purchase_entitlements WHERE status = 'REFUNDED'`)
      .get() as { cnt: number }
  ).cnt;
  const deviceTransfers = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM security_audit_logs WHERE action = 'DEVICE_TRANSFER'`)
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
    freeUsers: Math.max(0, totalUsers - activePro),
    activePro,
    pendingPayments,
    verifiedPayments,
    failedPayments,
    refundedPayments,
    deviceTransfers,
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
  const bankRefConfirmed = req.body?.bankRefConfirmed === true;
  if (!bankRefConfirmed) {
    res.status(400).json({ error: 'Confirm matching bank statement entry (bankRefConfirmed: true) before approving.' });
    return;
  }
  const note = typeof req.body?.note === 'string' && req.body.note.trim()
    ? req.body.note.trim()
    : 'Reconciled against receiving bank statement';
  const now = new Date().toISOString();

  const row = db
    .prepare('SELECT id, user_id, order_id, utr_number, status FROM purchase_entitlements WHERE id = ?')
    .get(id) as { id: string; user_id: string; order_id: string; utr_number: string | null; status: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Payment record not found' });
    return;
  }

  if (row.status === 'ACTIVE') {
    res.json({ approved: true, alreadyApproved: true, id });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE purchase_entitlements
       SET status = 'ACTIVE', verified_at = ?, activated_at = ?, admin_note = ?
       WHERE id = ?`,
    ).run(now, now, note, id);

    db.prepare(
      `UPDATE payment_orders
       SET status = 'PAID', reconciliation_status = 'RECONCILED', updated_at = ?
       WHERE order_id = ? AND user_id = ?`,
    ).run(now, row.order_id, row.user_id);

    db.prepare(
      `INSERT INTO admin_audit_logs (id, admin_action, target_payment_id, user_id, bank_ref_confirmed, note, created_at)
       VALUES (?, 'APPROVE_RECONCILED', ?, ?, 1, ?, ?)`,
    ).run(randomUUID(), id, row.user_id, note, now);

    db.prepare(
      `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
       VALUES (?, ?, 'ADMIN_PAYMENT_APPROVED', NULL, ?, ?)`,
    ).run(randomUUID(), row.user_id, `Order ${row.order_id} reconciled (UTR: ${row.utr_number ?? 'N/A'})`, now);

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, body, kind, is_read, created_at)
       VALUES (?, ?, 'Premium License Activated', ?, 'LICENSE', 0, ?)`,
    ).run(
      randomUUID(),
      row.user_id,
      `Your ₹${env.brand.priceInr} payment${row.utr_number ? ` (UTR ${row.utr_number})` : ''} has been reconciled. JEEmetry Premium is now unlocked!`,
      now,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ approved: true, id });
});

adminRouter.post('/payments/:id/reject', (req, res) => {
  const db = getDb();
  const id = String(req.params.id);
  const note =
    typeof req.body?.note === 'string' && req.body.note.trim()
      ? req.body.note.trim()
      : 'UTR could not be matched with receiving bank statement';
  const now = new Date().toISOString();

  const row = db
    .prepare('SELECT id, user_id, order_id, utr_number FROM purchase_entitlements WHERE id = ?')
    .get(id) as { id: string; user_id: string; order_id: string; utr_number: string | null } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Payment record not found' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE purchase_entitlements SET status = 'REJECTED', failure_reason = ?, admin_note = ? WHERE id = ?`,
    ).run(note, note, id);

    db.prepare(
      `UPDATE payment_orders SET status = 'FAILED', reconciliation_status = 'REJECTED', updated_at = ?
       WHERE order_id = ? AND user_id = ?`,
    ).run(now, row.order_id, row.user_id);

    db.prepare(
      `INSERT INTO admin_audit_logs (id, admin_action, target_payment_id, user_id, bank_ref_confirmed, note, created_at)
       VALUES (?, 'REJECT_PAYMENT', ?, ?, 0, ?, ?)`,
    ).run(randomUUID(), id, row.user_id, note, now);

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, body, kind, is_read, created_at)
       VALUES (?, ?, 'Payment Verification Failed', ?, 'LICENSE', 0, ?)`,
    ).run(
      randomUUID(),
      row.user_id,
      `Your payment submission${row.utr_number ? ` (UTR ${row.utr_number})` : ''} was rejected: ${note}`,
      now,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ rejected: true, id });
});

adminRouter.get('/audit-logs', (_req, res) => {
  const db = getDb();
  const logs = db
    .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100')
    .all();
  res.json({ logs });
});

adminRouter.get('/stats', (_req, res) => {
  const db = getDb();
  const totalUsers = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  const googleUsers = (db.prepare('SELECT COUNT(*) as cnt FROM users WHERE google_sub IS NOT NULL').get() as { cnt: number }).cnt;
  const activeSessions = (db.prepare('SELECT COUNT(*) as cnt FROM sessions WHERE revoked_at IS NULL AND expires_at > ?').get(new Date().toISOString()) as { cnt: number }).cnt;
  const totalLogins = (db.prepare('SELECT COUNT(*) as cnt FROM sessions').get() as { cnt: number }).cnt;
  const totalPyqAttempts = (db.prepare('SELECT COUNT(*) as cnt FROM question_attempts').get() as { cnt: number }).cnt;
  const totalTasks = (db.prepare('SELECT COUNT(*) as cnt FROM tasks').get() as { cnt: number }).cnt;
  const focusSeconds = (db.prepare('SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions').get() as { total: number }).total;
  res.json({
    totalUsers,
    googleUsers,
    activeSessions,
    totalLogins,
    totalPyqAttempts,
    totalTasks,
    totalFocusHours: Number((focusSeconds / 3600).toFixed(1)),
  });
});

adminRouter.get('/sessions', (_req, res) => {
  const db = getDb();
  const sessions = db
    .prepare(
      `SELECT s.id, s.user_id, u.email, p.full_name, s.device_id, s.device_name,
              s.created_at, s.expires_at, s.revoked_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN profiles p ON p.user_id = s.user_id
       ORDER BY s.created_at DESC
       LIMIT 150`,
    )
    .all();
  res.json({ sessions });
});

adminRouter.post('/sessions/:sessionId/revoke', (req, res) => {
  const db = getDb();
  const sessionId = String(req.params.sessionId);
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?').run(new Date().toISOString(), sessionId);
  res.json({ revoked: true, sessionId });
});

adminRouter.get('/users', (_req, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.google_sub, u.created_at,
              p.full_name, p.exam_track, p.target_year, p.daily_hours, p.xp, p.coins, p.streak_days,
              EXISTS(SELECT 1 FROM purchase_entitlements pe WHERE pe.user_id = u.id AND pe.status = 'ACTIVE') as is_premium,
              (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > ?) as active_sessions,
              (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id) as last_login_at,
              (SELECT s.device_name FROM sessions s WHERE s.user_id = u.id ORDER BY s.created_at DESC LIMIT 1) as last_device_name,
              (SELECT COUNT(*) FROM question_attempts qa WHERE qa.user_id = u.id) as questions_attempted,
              (SELECT COUNT(*) FROM tasks t WHERE t.user_id = u.id AND t.status = 'COMPLETED') as tasks_completed,
              (SELECT COALESCE(ROUND(SUM(ss.duration_seconds) / 60.0), 0) FROM study_sessions ss WHERE ss.user_id = u.id) as focus_minutes
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       ORDER BY COALESCE(last_login_at, u.created_at) DESC
       LIMIT 200`,
    )
    .all(now);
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

/* ADVERTISING MANAGEMENT (ADMIN-ONLY) */
adminRouter.get('/ads', (_req, res) => {
  const db = getDb();
  const ads = db
    .prepare('SELECT * FROM advertisements ORDER BY created_at DESC')
    .all();
  res.json({ ads });
});

adminRouter.post('/ads', (req, res) => {
  const parsed = adSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid advertisement payload' });
    return;
  }
  const db = getDb();
  const id = `ad-${randomUUID()}`;
  const now = new Date().toISOString();
  const d = parsed.data;
  db.prepare(
    `INSERT INTO advertisements
      (id, title, description, cta_text, destination_url, image_url, placement, is_active, start_date, end_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    d.title,
    d.description,
    d.ctaText,
    d.destinationUrl,
    d.imageUrl,
    d.placement,
    d.isActive ? 1 : 0,
    d.startDate || null,
    d.endDate || null,
    now,
    now,
  );
  const created = db.prepare('SELECT * FROM advertisements WHERE id = ?').get(id);
  res.status(201).json({ ad: created });
});

adminRouter.patch('/ads/:id', (req, res) => {
  const parsed = adSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid advertisement update' });
    return;
  }
  const db = getDb();
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM advertisements WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Advertisement not found' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE advertisements SET
      title = ?, description = ?, cta_text = ?, destination_url = ?, image_url = ?,
      placement = ?, is_active = ?, start_date = ?, end_date = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    String(d.title ?? existing.title),
    String(d.description ?? existing.description),
    String(d.ctaText ?? existing.cta_text),
    String(d.destinationUrl ?? existing.destination_url),
    String(d.imageUrl ?? existing.image_url ?? ''),
    String(d.placement ?? existing.placement),
    d.isActive === undefined ? Number(existing.is_active) : d.isActive ? 1 : 0,
    d.startDate === undefined ? (existing.start_date as string | null) : d.startDate || null,
    d.endDate === undefined ? (existing.end_date as string | null) : d.endDate || null,
    now,
    id,
  );
  const updated = db.prepare('SELECT * FROM advertisements WHERE id = ?').get(id);
  res.json({ ad: updated });
});

adminRouter.delete('/ads/:id', (req, res) => {
  const db = getDb();
  const id = String(req.params.id);
  db.prepare('DELETE FROM advertisements WHERE id = ?').run(id);
  res.json({ deleted: true });
});
