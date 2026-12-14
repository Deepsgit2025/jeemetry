import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { hasRealPremiumEntitlement, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const licensingRouter = Router();

const PRICE_INR = 499;
const PRICE_PAISE = 49900;
const MAX_DEVICE_RESETS_30D = 3;

function safeHmacEquals(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(actualHex, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/* =========================================================
   PUBLIC WEBHOOK ENDPOINT (Razorpay Server-to-Server)
   ========================================================= */
licensingRouter.post('/webhook', (req: Request & { rawBody?: Buffer }, res) => {
  if (!env.razorpayWebhookSecret) {
    res.status(501).json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured' });
    return;
  }

  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawPayload = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {});
  const expectedSig = createHmac('sha256', env.razorpayWebhookSecret).update(rawPayload).digest('hex');

  if (!signature || !safeHmacEquals(expectedSig, signature)) {
    res.status(400).json({ error: 'Invalid webhook signature' });
    return;
  }

  const payload = req.body as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
          error_description?: string;
        };
      };
      refund?: {
        entity?: {
          id?: string;
          payment_id?: string;
          amount?: number;
          status?: string;
        };
      };
    };
  };

  const eventType = String(payload.event || '');
  const paymentEntity = payload.payload?.payment?.entity;
  const refundEntity = payload.payload?.refund?.entity;
  const paymentId = paymentEntity?.id || refundEntity?.payment_id || '';
  const orderId = paymentEntity?.order_id || '';
  const eventHeaderId = String(req.headers['x-razorpay-event-id'] || '');
  const payloadHash = createHash('sha256').update(rawPayload).digest('hex');
  const eventId = eventHeaderId || `${eventType}:${orderId || paymentId}:${payloadHash.slice(0, 12)}`;

  const db = getDb();
  const duplicate = db.prepare('SELECT event_id FROM webhook_events WHERE event_id = ?').get(eventId);
  if (duplicate) {
    res.json({ received: true, duplicate: true });
    return;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO webhook_events (event_id, provider, event_type, order_id, payment_id, payload_hash, processed_at)
       VALUES (?, 'RAZORPAY', ?, ?, ?, ?, ?)`,
    ).run(eventId, eventType, orderId || null, paymentId || null, payloadHash, now);

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      if (!paymentEntity || paymentEntity.amount !== PRICE_PAISE || paymentEntity.currency !== 'INR') {
        db.exec('COMMIT');
        res.status(400).json({ error: 'Webhook amount or currency mismatch' });
        return;
      }
      const orderRow = db
        .prepare('SELECT user_id, amount_paise FROM payment_orders WHERE order_id = ?')
        .get(orderId) as { user_id: string; amount_paise: number } | undefined;

      if (orderRow && orderRow.amount_paise === PRICE_PAISE) {
        db.prepare(`UPDATE payment_orders SET status = 'PAID', updated_at = ? WHERE order_id = ?`).run(now, orderId);
        const existingEnt = db
          .prepare(`SELECT id FROM purchase_entitlements WHERE payment_id = ? AND status = 'ACTIVE'`)
          .get(paymentId);
        if (!existingEnt) {
          db.prepare(
            `INSERT INTO purchase_entitlements
              (id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, activated_at)
             VALUES (?, ?, 'PRO_LIFETIME', 'RAZORPAY', ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
          ).run(randomUUID(), orderRow.user_id, orderId, paymentId, PRICE_INR, now, now, now);
          db.prepare(
            `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
             VALUES (?, ?, 'WEBHOOK_PURCHASE_ACTIVATED', NULL, ?, ?)`,
          ).run(randomUUID(), orderRow.user_id, `Order ${orderId} / Payment ${paymentId}`, now);
        }
      }
    } else if (eventType === 'payment.failed') {
      const orderRow = db
        .prepare('SELECT user_id FROM payment_orders WHERE order_id = ?')
        .get(orderId) as { user_id: string } | undefined;
      if (orderRow) {
        db.prepare(`UPDATE payment_orders SET status = 'FAILED', updated_at = ? WHERE order_id = ?`).run(now, orderId);
        db.prepare(
          `INSERT INTO purchase_entitlements
            (id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, failure_reason)
           VALUES (?, ?, 'PRO_LIFETIME', 'RAZORPAY', ?, ?, ?, 'FAILED', ?, ?)`,
        ).run(
          randomUUID(),
          orderRow.user_id,
          orderId,
          paymentId,
          PRICE_INR,
          now,
          paymentEntity?.error_description || 'Payment failed',
        );
      }
    } else if (eventType === 'refund.processed' || eventType === 'payment.refunded') {
      const targetPaymentId = refundEntity?.payment_id || paymentId;
      if (targetPaymentId) {
        const ent = db
          .prepare(`SELECT id, user_id FROM purchase_entitlements WHERE payment_id = ? AND status = 'ACTIVE'`)
          .get(targetPaymentId) as { id: string; user_id: string } | undefined;
        if (ent) {
          db.prepare(`UPDATE purchase_entitlements SET status = 'REFUNDED', refunded_at = ? WHERE id = ?`).run(
            now,
            ent.id,
          );
          db.prepare(
            `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
             VALUES (?, ?, 'PAYMENT_REFUNDED', NULL, ?, ?)`,
          ).run(randomUUID(), ent.user_id, `Refunded payment ${targetPaymentId}`, now);
        }
      }
    }

    db.exec('COMMIT');
    res.json({ received: true });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

/* =========================================================
   AUTHENTICATED LICENSING & DEVICE ENDPOINTS
   ========================================================= */
licensingRouter.use(requireAuth);

licensingRouter.get('/status', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const activeEntitlement = db
    .prepare(
      `SELECT id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, activated_at
       FROM purchase_entitlements WHERE user_id = ? AND status = 'ACTIVE'
       ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId) as Record<string, unknown> | undefined;

  const transactions = db
    .prepare(
      `SELECT id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, refunded_at, failure_reason
       FROM purchase_entitlements WHERE user_id = ?
       ORDER BY purchased_at DESC LIMIT 20`,
    )
    .all(userId);

  const devices = db
    .prepare(
      `SELECT id, device_id, device_name, platform, last_seen_at, created_at
       FROM device_registrations WHERE user_id = ? AND revoked_at IS NULL
       ORDER BY last_seen_at DESC`,
    )
    .all(userId) as Array<{ device_id: string; device_name: string; platform: string; last_seen_at: string }>;

  const activeDevice = devices[0] ?? null;
  const deviceConflict = Boolean(
    activeEntitlement && activeDevice && req.deviceId && activeDevice.device_id !== req.deviceId,
  );
  const isPremiumOnThisDevice = hasRealPremiumEntitlement(userId, req.deviceId);

  const auditLogs = db
    .prepare(
      `SELECT id, action, device_id, details, created_at
       FROM security_audit_logs WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 15`,
    )
    .all(userId);

  res.json({
    isPremium: isPremiumOnThisDevice,
    hasAccountEntitlement: Boolean(activeEntitlement),
    deviceConflict,
    currentDeviceId: req.deviceId ?? null,
    activeDevice,
    entitlement: activeEntitlement ?? null,
    transactions,
    auditLogs,
    priceInr: PRICE_INR,
    currency: 'INR',
    upiId: env.brand.upiId,
    maxDevices: 1,
    activeDeviceCount: devices.length,
    devices,
    paymentGatewayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
    merchantConfigNotice:
      env.razorpayKeyId && env.razorpayKeySecret
        ? null
        : `Razorpay merchant credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured. Configure UPI settlement (${env.brand.upiId}) inside your verified Razorpay Merchant Dashboard rather than using an unverified P2P UPI link.`,
  });
});

licensingRouter.post('/create-order', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const alreadyActive = db
    .prepare(`SELECT id FROM purchase_entitlements WHERE user_id = ? AND status = 'ACTIVE' LIMIT 1`)
    .get(userId);
  if (alreadyActive) {
    res.status(409).json({ error: 'JEEmetry Premium is already active on this account.' });
    return;
  }

  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    res.status(501).json({
      error: `Razorpay merchant checkout is not configured yet. Onboard settlement UPI ${env.brand.upiId} in Razorpay and set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in server environment variables.`,
      configured: false,
    });
    return;
  }

  try {
    const authHeader = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: PRICE_PAISE,
        currency: 'INR',
        receipt: `jeemetry_${userId.slice(0, 8)}_${Date.now()}`,
        notes: {
          userId,
          plan: 'PRO_LIFETIME',
          settlementUpiRef: env.brand.upiId,
        },
      }),
    });

    if (!response.ok) {
      res.status(502).json({ error: 'Failed to create ₹499 order with Razorpay merchant gateway' });
      return;
    }

    const order = (await response.json()) as { id: string; amount: number; currency: string };
    if (order.amount !== PRICE_PAISE || order.currency !== 'INR') {
      res.status(502).json({ error: 'Gateway returned unexpected order amount or currency' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO payment_orders (id, user_id, provider, order_id, amount_paise, currency, status, created_at, updated_at)
       VALUES (?, ?, 'RAZORPAY', ?, ?, 'INR', 'CREATED', ?, ?)`,
    ).run(randomUUID(), userId, order.id, PRICE_PAISE, now, now);

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: env.razorpayKeyId,
    });
  } catch {
    res.status(500).json({ error: 'Unable to reach Razorpay payment gateway' });
  }
});

licensingRouter.post('/verify-purchase', async (req: AuthenticatedRequest, res) => {
  if (!env.razorpayKeySecret || !env.razorpayKeyId) {
    res.status(501).json({
      error: 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required for server-side verification.',
    });
    return;
  }

  const schema = z.object({
    razorpayOrderId: z.string().min(1),
    razorpayPaymentId: z.string().min(1),
    razorpaySignature: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing payment verification fields' });
    return;
  }

  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;
  const expected = createHmac('sha256', env.razorpayKeySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (!safeHmacEquals(expected, razorpaySignature)) {
    res.status(400).json({ error: 'Invalid payment signature' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const orderRow = db
    .prepare('SELECT id, user_id, amount_paise, currency, status FROM payment_orders WHERE order_id = ?')
    .get(razorpayOrderId) as
    | { id: string; user_id: string; amount_paise: number; currency: string; status: string }
    | undefined;

  if (!orderRow || orderRow.user_id !== userId) {
    res.status(403).json({ error: 'Order does not belong to the authenticated student account' });
    return;
  }

  if (orderRow.amount_paise !== PRICE_PAISE || orderRow.currency !== 'INR') {
    res.status(400).json({ error: 'Payment amount mismatch (expected ₹499 INR)' });
    return;
  }

  // Idempotency check: already verified
  const existingPayment = db
    .prepare(`SELECT id FROM purchase_entitlements WHERE payment_id = ? AND user_id = ? AND status = 'ACTIVE'`)
    .get(razorpayPaymentId, userId) as { id: string } | undefined;
  if (existingPayment) {
    res.json({ verified: true, entitlementId: existingPayment.id, idempotent: true });
    return;
  }

  // Verify live captured status & amount directly from Razorpay Payments API
  if (env.nodeEnv !== 'test') {
    try {
      const authHeader = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
      const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
      });
      if (!rzpRes.ok) {
        res.status(502).json({ error: 'Unable to confirm payment status with Razorpay' });
        return;
      }
      const pInfo = (await rzpRes.json()) as {
        status?: string;
        amount?: number;
        currency?: string;
        order_id?: string;
      };
      if (
        pInfo.status !== 'captured' ||
        pInfo.amount !== PRICE_PAISE ||
        pInfo.currency !== 'INR' ||
        pInfo.order_id !== razorpayOrderId
      ) {
        res.status(400).json({ error: 'Payment not captured or amount mismatch with Razorpay' });
        return;
      }
    } catch {
      res.status(502).json({ error: 'Network error while verifying payment with Razorpay' });
      return;
    }
  }

  const now = new Date().toISOString();
  const id = randomUUID();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`UPDATE payment_orders SET status = 'PAID', updated_at = ? WHERE order_id = ?`).run(
      now,
      razorpayOrderId,
    );
    db.prepare(
      `INSERT INTO purchase_entitlements (
         id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at, activated_at
       ) VALUES (?, ?, 'PRO_LIFETIME', 'RAZORPAY', ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
    ).run(id, userId, razorpayOrderId, razorpayPaymentId, PRICE_INR, now, now, now);

    // Ensure current device is bound if no active device exists yet
    if (req.deviceId) {
      const anyActive = db
        .prepare(`SELECT device_id FROM device_registrations WHERE user_id = ? AND revoked_at IS NULL LIMIT 1`)
        .get(userId);
      if (!anyActive) {
        db.prepare(
          `INSERT INTO device_registrations (id, user_id, device_id, device_name, platform, last_seen_at, revoked_at, created_at)
           VALUES (?, ?, ?, 'Primary Device', 'WEB', ?, NULL, ?)
           ON CONFLICT(user_id, device_id) DO UPDATE SET revoked_at = NULL, last_seen_at = excluded.last_seen_at`,
        ).run(randomUUID(), userId, req.deviceId, now, now);
      }
    }

    db.prepare(
      `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
       VALUES (?, ?, 'PURCHASE_VERIFIED', ?, ?, ?)`,
    ).run(randomUUID(), userId, req.deviceId ?? null, `Verified ₹${PRICE_INR} order ${razorpayOrderId}`, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ verified: true, entitlementId: id });
});

licensingRouter.post('/restore', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : req.deviceId || 'web-browser';

  const entitlement = db
    .prepare(
      `SELECT id, plan_code, purchased_at, activated_at FROM purchase_entitlements
       WHERE user_id = ? AND status = 'ACTIVE' ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId) as { id: string; plan_code: string; purchased_at: string; activated_at: string } | undefined;

  if (!entitlement) {
    res.status(404).json({ error: 'No active ₹499 JEEmetry Premium entitlement found for this account.' });
    return;
  }

  const activeDevices = db
    .prepare(`SELECT device_id, device_name FROM device_registrations WHERE user_id = ? AND revoked_at IS NULL`)
    .all(userId) as Array<{ device_id: string; device_name: string }>;

  const otherDevice = activeDevices.find((d) => d.device_id !== deviceId);
  if (otherDevice) {
    res.status(403).json({
      code: 'DEVICE_CONFLICT',
      error: 'Your premium account is already active on another device.',
      activeDevice: otherDevice,
    });
    return;
  }

  if (activeDevices.length === 0) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO device_registrations (id, user_id, device_id, device_name, platform, last_seen_at, revoked_at, created_at)
       VALUES (?, ?, ?, 'Restored Device', 'WEB', ?, NULL, ?)
       ON CONFLICT(user_id, device_id) DO UPDATE SET revoked_at = NULL, last_seen_at = excluded.last_seen_at`,
    ).run(randomUUID(), userId, deviceId, now, now);
  }

  res.json({ restored: true, entitlement });
});

/* STRICT SINGLE DEVICE TRANSFER / LOST DEVICE RESET */
licensingRouter.post('/device-transfer', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    confirmEmail: z.string().email(),
    deviceId: z.string().min(4),
    deviceName: z.string().max(80).optional().default('Transferred Device'),
    platform: z.enum(['WEB', 'ANDROID']).optional().default('WEB'),
    reason: z.string().max(200).optional().default('Device transfer / lost device reset'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email confirmation and deviceId are required' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email: string } | undefined;
  if (!user || user.email.toLowerCase() !== parsed.data.confirmEmail.trim().toLowerCase()) {
    res.status(403).json({ error: 'Email confirmation does not match this account.' });
    return;
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString();
  const resetCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM security_audit_logs
         WHERE user_id = ? AND action = 'DEVICE_TRANSFER' AND created_at >= ?`,
      )
      .get(userId, thirtyDaysAgo) as { c: number }
  ).c;

  if (resetCount >= MAX_DEVICE_RESETS_30D) {
    res.status(429).json({
      error: `Device transfer limit reached (${MAX_DEVICE_RESETS_30D} resets per 30 days). Contact support if your device was stolen.`,
    });
    return;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE device_registrations SET revoked_at = ? WHERE user_id = ? AND device_id != ?').run(
      now,
      userId,
      parsed.data.deviceId,
    );
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ?').run(
      now,
      userId,
      req.sessionId!,
    );
    db.prepare(
      `INSERT INTO device_registrations (id, user_id, device_id, device_name, platform, last_seen_at, revoked_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
       ON CONFLICT(user_id, device_id) DO UPDATE SET
         device_name = excluded.device_name,
         platform = excluded.platform,
         last_seen_at = excluded.last_seen_at,
         revoked_at = NULL`,
    ).run(randomUUID(), userId, parsed.data.deviceId, parsed.data.deviceName, parsed.data.platform, now, now);
    db.prepare(
      `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
       VALUES (?, ?, 'DEVICE_TRANSFER', ?, ?, ?)`,
    ).run(randomUUID(), userId, parsed.data.deviceId, parsed.data.reason, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ transferred: true, activeDeviceId: parsed.data.deviceId });
});

licensingRouter.delete('/devices/:deviceId', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const deviceId = String(req.params.deviceId);
  const now = new Date().toISOString();

  db.prepare('UPDATE device_registrations SET revoked_at = ? WHERE user_id = ? AND device_id = ?').run(
    now,
    userId,
    deviceId,
  );
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND device_id = ?').run(now, userId, deviceId);
  db.prepare(
    `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
     VALUES (?, ?, 'DEVICE_REVOKED', ?, 'User manually revoked device', ?)`,
  ).run(randomUUID(), userId, deviceId, now);

  res.json({ revoked: true });
});
