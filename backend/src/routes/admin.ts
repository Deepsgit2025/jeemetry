import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';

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
