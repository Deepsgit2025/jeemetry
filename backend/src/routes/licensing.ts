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
      `SELECT id, plan_code, provider, order_id, payment_id, amount_inr, status, purchased_at, verified_at
       FROM purchase_entitlements WHERE user_id = ? AND status = 'ACTIVE'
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

  res.json({
    isPremium: Boolean(entitlement),
    entitlement: entitlement ?? null,
    priceInr: env.brand.priceInr,
    currency: env.brand.currency,
    maxDevices: env.brand.maxDevicesPerAccount,
    activeDeviceCount: devices.length,
    devices,
    paymentGatewayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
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
