import { createHmac, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const licensingRouter = Router();
licensingRouter.use(requireAuth);

licensingRouter.get('/status', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  const entitlement = db
    .prepare(
      `SELECT id, plan_code, provider, order_id, payment_id, utr_number, amount_inr, status, purchased_at, verified_at
       FROM purchase_entitlements WHERE user_id = ? AND status = 'ACTIVE'
       ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId) as Record<string, unknown> | undefined;

  const pendingRequest = db
    .prepare(
      `SELECT id, utr_number, payer_upi, amount_inr, status, purchased_at, admin_note
       FROM purchase_entitlements WHERE user_id = ? AND status = 'PENDING'
       ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId) as Record<string, unknown> | undefined;

  const devices = db
    .prepare(
      `SELECT id, device_id, device_name, platform, last_seen_at, created_at
       FROM device_registrations WHERE user_id = ? AND revoked_at IS NULL
       ORDER BY last_seen_at DESC`,
    )
    .all(userId);

  const upiId = env.brand.upiId;
  const note = `JEEPro-${userId.slice(0, 8)}`;
  const upiPayUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    env.brand.internalName,
  )}&am=${env.brand.priceInr}&cu=INR&tn=${encodeURIComponent(note)}`;

  res.json({
    isPremium: Boolean(entitlement),
    entitlement: entitlement ?? null,
    pendingRequest: pendingRequest ?? null,
    priceInr: env.brand.priceInr,
    currency: env.brand.currency,
    upiId,
    upiPayUri,
    maxDevices: env.brand.maxDevicesPerAccount,
    activeDeviceCount: devices.length,
    devices,
    paymentGatewayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
  });
});

licensingRouter.post('/upi-submit', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    utrNumber: z
      .string()
      .trim()
      .min(8, 'Enter a valid 8 to 30 character UPI UTR / Transaction ID')
      .max(30),
    payerUpi: z.string().trim().max(80).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid UTR number' });
    return;
  }

  const db = getDb();
  const userId = req.userId!;
  const utr = parsed.data.utrNumber.toUpperCase();

  const alreadyActive = db
    .prepare(`SELECT id FROM purchase_entitlements WHERE user_id = ? AND status = 'ACTIVE'`)
    .get(userId);
  if (alreadyActive) {
    res.status(409).json({ error: 'Your account already has an active Pro license.' });
    return;
  }

  const duplicateUtr = db
    .prepare(`SELECT id FROM purchase_entitlements WHERE utr_number = ? AND status IN ('PENDING', 'ACTIVE')`)
    .get(utr);
  if (duplicateUtr) {
    res.status(409).json({ error: 'This UTR / Transaction ID has already been submitted.' });
    return;
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO purchase_entitlements (
       id, user_id, plan_code, provider, order_id, payment_id, utr_number, payer_upi,
       amount_inr, status, purchased_at
     ) VALUES (?, ?, 'PRO_LIFETIME', 'UPI_DIRECT', ?, ?, ?, ?, ?, 'PENDING', ?)`,
  ).run(
    id,
    userId,
    `UPI-${Date.now()}`,
    utr,
    utr,
    parsed.data.payerUpi,
    env.brand.priceInr,
    now,
  );

  res.status(201).json({
    id,
    status: 'PENDING',
    utrNumber: utr,
    message:
      'UPI payment reference submitted. Your Pro license will activate as soon as the admin verifies the ₹99 transfer.',
  });
});

licensingRouter.post('/create-order', async (req: AuthenticatedRequest, res) => {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    res.status(501).json({
      error:
        'Payment gateway is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env to process real INR 99 purchases.',
      configured: false,
    });
    return;
  }

  try {
    const authHeader = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString(
      'base64',
    );
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: env.brand.priceInr * 100,
        currency: 'INR',
        receipt: `jee_${req.userId!.slice(0, 8)}_${Date.now()}`,
      }),
    });

    if (!response.ok) {
      res.status(502).json({ error: 'Failed to create payment order with Razorpay' });
      return;
    }

    const order = (await response.json()) as { id: string; amount: number; currency: string };
    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: env.razorpayKeyId,
    });
  } catch {
    res.status(500).json({ error: 'Unable to reach payment gateway' });
  }
});

licensingRouter.post('/verify-purchase', (req: AuthenticatedRequest, res) => {
  if (!env.razorpayKeySecret) {
    res.status(501).json({
      error: 'RAZORPAY_KEY_SECRET is required for server-side purchase verification.',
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

  if (expected !== razorpaySignature) {
    res.status(400).json({ error: 'Invalid payment signature' });
    return;
  }

  const db = getDb();
  const now = new Date().toISOString();
  const id = randomUUID();

  db.prepare(
    `INSERT INTO purchase_entitlements (
       id, user_id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at
     ) VALUES (?, ?, 'PRO_LIFETIME', 'RAZORPAY', ?, ?, ?, 'ACTIVE', ?, ?)`,
  ).run(id, req.userId!, razorpayOrderId, razorpayPaymentId, env.brand.priceInr, now, now);

  res.json({ verified: true, entitlementId: id });
});

licensingRouter.post('/restore', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : 'web-browser';

  const entitlement = db
    .prepare(
      `SELECT id, plan_code, purchased_at FROM purchase_entitlements
       WHERE user_id = ? AND status = 'ACTIVE' ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId) as { id: string; plan_code: string; purchased_at: string } | undefined;

  if (!entitlement) {
    res.status(404).json({ error: 'No active purchase entitlement found for this account.' });
    return;
  }

  const activeDevices = db
    .prepare(
      `SELECT device_id FROM device_registrations WHERE user_id = ? AND revoked_at IS NULL`,
    )
    .all(userId) as Array<{ device_id: string }>;

  const alreadyRegistered = activeDevices.some((d) => d.device_id === deviceId);
  if (!alreadyRegistered && activeDevices.length >= env.brand.maxDevicesPerAccount) {
    res.status(403).json({
      error: `Device limit reached (${env.brand.maxDevicesPerAccount} devices). Revoke an older device in Settings to restore on this device.`,
    });
    return;
  }

  res.json({ restored: true, entitlement });
});

licensingRouter.delete('/devices/:deviceId', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;
  const deviceId = String(req.params.deviceId);
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE device_registrations SET revoked_at = ? WHERE user_id = ? AND device_id = ?',
  ).run(now, userId, deviceId);
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND device_id = ?').run(
    now,
    userId,
    deviceId,
  );

  res.json({ revoked: true });
});
