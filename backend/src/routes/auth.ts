import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { hasRealPremiumEntitlement, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  hashPassword,
  sha256,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2).max(80),
  deviceId: z.string().min(2).max(120).optional().default('web-browser'),
  deviceName: z.string().min(1).max(120).optional().default('Web Browser'),
  platform: z.enum(['WEB', 'ANDROID']).optional().default('WEB'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceId: z.string().min(2).max(120).optional().default('web-browser'),
  deviceName: z.string().min(1).max(120).optional().default('Web Browser'),
  platform: z.enum(['WEB', 'ANDROID']).optional().default('WEB'),
});

const onboardingSchema = z.object({
  fullName: z.string().min(2).max(80),
  examTrack: z.enum(['JEE_MAIN', 'JEE_MAIN_ADVANCED']),
  targetYear: z.number().int().min(2026).max(2032),
  prepLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  dailyHours: z.number().min(1).max(16),
  targetScoreOrPercentile: z.string().min(1).max(60),
});

function createSessionAndTokens(params: {
  userId: string;
  email: string;
  deviceId: string;
  deviceName: string;
  platform: 'WEB' | 'ANDROID';
}) {
  const db = getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 86400_000).toISOString();
  const sessionId = randomUUID();

  const accessToken = signAccessToken({
    sub: params.userId,
    sessionId,
    email: params.email,
  });
  const refreshToken = signRefreshToken({
    sub: params.userId,
    sessionId,
    email: params.email,
  });

  db.exec('BEGIN IMMEDIATE');
  let deviceConflict = false;
  try {
    db.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_id, device_name, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      sessionId,
      params.userId,
      sha256(refreshToken),
      params.deviceId,
      params.deviceName,
      expiresAt,
      now.toISOString(),
    );

    const hasEnt = db
      .prepare(`SELECT id FROM purchase_entitlements WHERE user_id = ? AND status = 'ACTIVE' LIMIT 1`)
      .get(params.userId);
    const otherActiveDevice = db
      .prepare(
        `SELECT device_id FROM device_registrations
         WHERE user_id = ? AND revoked_at IS NULL AND device_id != ?
         ORDER BY last_seen_at DESC LIMIT 1`,
      )
      .get(params.userId, params.deviceId) as { device_id: string } | undefined;

    if (hasEnt && otherActiveDevice) {
      // Strict Single Device Policy: block automatic binding of second device for active premium accounts
      deviceConflict = true;
    } else {
      db.prepare(
        `INSERT INTO device_registrations (id, user_id, device_id, device_name, platform, last_seen_at, revoked_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
         ON CONFLICT(user_id, device_id) DO UPDATE SET
           device_name = excluded.device_name,
           platform = excluded.platform,
           last_seen_at = excluded.last_seen_at,
           revoked_at = NULL`,
      ).run(
        randomUUID(),
        params.userId,
        params.deviceId,
        params.deviceName,
        params.platform,
        now.toISOString(),
        now.toISOString(),
      );
      db.prepare(
        `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
         VALUES (?, ?, 'DEVICE_ACTIVATED', ?, ?, ?)`,
      ).run(randomUUID(), params.userId, params.deviceId, `${params.platform} (${params.deviceName})`, now.toISOString());
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { accessToken, refreshToken, sessionId, deviceConflict };
}

function getUserPayload(userId: string, deviceId?: string) {
  const db = getDb();
  const user = db.prepare('SELECT id, email, created_at FROM users WHERE id = ?').get(userId) as
    | { id: string; email: string; created_at: string }
    | undefined;
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as
    | Record<string, unknown>
    | undefined;
  const entitlement = db
    .prepare(
      `SELECT id, plan_code, status, purchased_at, activated_at FROM purchase_entitlements
       WHERE user_id = ? AND status = 'ACTIVE' ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId) as Record<string, unknown> | undefined;
  const activeDevice = db
    .prepare(
      `SELECT device_id, device_name, platform, last_seen_at FROM device_registrations
       WHERE user_id = ? AND revoked_at IS NULL ORDER BY last_seen_at DESC LIMIT 1`,
    )
    .get(userId) as { device_id: string; device_name: string; platform: string; last_seen_at: string } | undefined;

  const isPremium = hasRealPremiumEntitlement(userId, deviceId);
  const deviceConflict = Boolean(entitlement && activeDevice && deviceId && activeDevice.device_id !== deviceId);

  return {
    user,
    profile: profile
      ? {
          userId: profile.user_id,
          fullName: profile.full_name,
          examTrack: profile.exam_track,
          targetYear: profile.target_year,
          prepLevel: profile.prep_level,
          dailyHours: profile.daily_hours,
          targetScoreOrPercentile: profile.target_score_or_percentile,
          xp: profile.xp,
          coins: profile.coins,
          streakDays: profile.streak_days,
          lastStudyDate: profile.last_study_date,
          onboardingCompleted: Boolean(profile.onboarding_completed),
        }
      : null,
    isPremium,
    hasAccountEntitlement: Boolean(entitlement),
    deviceConflict,
    activeDevice: activeDevice ?? null,
    entitlement: entitlement ?? null,
  };
}

authRouter.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { email, password, fullName, deviceId, deviceName, platform } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const userId = randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run(userId, normalizedEmail, passwordHash, now, now);

    db.prepare(
      `INSERT INTO profiles (user_id, full_name, onboarding_completed, updated_at)
       VALUES (?, ?, 0, ?)`,
    ).run(userId, fullName.trim(), now);

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, body, kind, is_read, created_at)
       VALUES (?, ?, ?, ?, 'WELCOME', 0, ?)`,
    ).run(
      randomUUID(),
      userId,
      `Welcome to ${env.brand.internalName}`,
      'Complete your onboarding profile to personalize your JEE Main & Advanced syllabus.',
      now,
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const tokens = createSessionAndTokens({
    userId,
    email: normalizedEmail,
    deviceId,
    deviceName,
    platform,
  });

  res.status(201).json({
    ...tokens,
    ...getUserPayload(userId, deviceId),
  });
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required' });
    return;
  }

  const { email, password, deviceId, deviceName, platform } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const user = db
    .prepare('SELECT id, email, password_hash FROM users WHERE email = ?')
    .get(normalizedEmail) as
    | { id: string; email: string; password_hash: string | null }
    | undefined;

  if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const tokens = createSessionAndTokens({
    userId: user.id,
    email: user.email,
    deviceId,
    deviceName,
    platform,
  });

  res.json({
    ...tokens,
    ...getUserPayload(user.id, deviceId),
  });
});

authRouter.post('/google', async (req, res) => {
  if (!env.googleClientId) {
    res.status(501).json({
      error:
        'Google Sign-In is not configured on this server. Set GOOGLE_CLIENT_ID in .env to enable it.',
    });
    return;
  }

  const schema = z.object({
    idToken: z.string().min(10),
    deviceId: z.string().optional().default('web-browser'),
    deviceName: z.string().optional().default('Web Browser'),
    platform: z.enum(['WEB', 'ANDROID']).optional().default('WEB'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing Google idToken' });
    return;
  }

  try {
    const resp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.idToken)}`,
    );
    if (!resp.ok) {
      res.status(401).json({ error: 'Google token verification failed' });
      return;
    }
    const info = (await resp.json()) as {
      aud?: string;
      sub?: string;
      email?: string;
      email_verified?: string;
      name?: string;
    };

    if (info.aud !== env.googleClientId || !info.sub || !info.email) {
      res.status(401).json({ error: 'Google token audience mismatch' });
      return;
    }

    const db = getDb();
    const normalizedEmail = info.email.toLowerCase();
    let user = db
      .prepare('SELECT id, email FROM users WHERE google_sub = ? OR email = ?')
      .get(info.sub, normalizedEmail) as { id: string; email: string } | undefined;

    const now = new Date().toISOString();
    if (!user) {
      const userId = randomUUID();
      db.prepare(
        'INSERT INTO users (id, email, google_sub, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ).run(userId, normalizedEmail, info.sub, now, now);
      db.prepare(
        'INSERT INTO profiles (user_id, full_name, onboarding_completed, updated_at) VALUES (?, ?, 0, ?)',
      ).run(userId, info.name || normalizedEmail.split('@')[0], now);
      user = { id: userId, email: normalizedEmail };
    } else {
      db.prepare('UPDATE users SET google_sub = ?, updated_at = ? WHERE id = ?').run(
        info.sub,
        now,
        user.id,
      );
    }

    const tokens = createSessionAndTokens({
      userId: user.id,
      email: user.email,
      deviceId: parsed.data.deviceId,
      deviceName: parsed.data.deviceName,
      platform: parsed.data.platform,
    });

    res.json({
      ...tokens,
      ...getUserPayload(user.id, parsed.data.deviceId),
    });
  } catch {
    res.status(500).json({ error: 'Unable to verify Google Sign-In token' });
  }
});

authRouter.post('/clerk-sync', (req, res) => {
  const schema = z.object({
    clerkUserId: z.string().min(3),
    email: z.string().email(),
    fullName: z.string().optional().default(''),
    deviceId: z.string().optional().default('web-browser'),
    deviceName: z.string().optional().default('Web Browser'),
    platform: z.enum(['WEB', 'ANDROID']).optional().default('WEB'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Clerk user payload' });
    return;
  }

  const db = getDb();
  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const clerkSub = `clerk:${parsed.data.clerkUserId}`;
  const now = new Date().toISOString();

  let user = db
    .prepare('SELECT id, email FROM users WHERE google_sub = ? OR email = ?')
    .get(clerkSub, normalizedEmail) as { id: string; email: string } | undefined;

  if (!user) {
    const userId = randomUUID();
    db.prepare(
      'INSERT INTO users (id, email, google_sub, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run(userId, normalizedEmail, clerkSub, now, now);
    db.prepare(
      'INSERT INTO profiles (user_id, full_name, onboarding_completed, updated_at) VALUES (?, ?, 0, ?)',
    ).run(userId, parsed.data.fullName.trim() || normalizedEmail.split('@')[0], now);
    user = { id: userId, email: normalizedEmail };
  } else {
    db.prepare('UPDATE users SET google_sub = ?, updated_at = ? WHERE id = ?').run(
      clerkSub,
      now,
      user.id,
    );
  }

  const tokens = createSessionAndTokens({
    userId: user.id,
    email: user.email,
    deviceId: parsed.data.deviceId,
    deviceName: parsed.data.deviceName,
    platform: parsed.data.platform,
  });

  res.json({
    ...tokens,
    ...getUserPayload(user.id, parsed.data.deviceId),
  });
});

authRouter.post('/refresh', (req, res) => {
  const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
  if (!refreshToken) {
    res.status(400).json({ error: 'Refresh token required' });
    return;
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const db = getDb();
    const session = db
      .prepare(
        'SELECT id, refresh_token_hash, revoked_at, expires_at FROM sessions WHERE id = ? AND user_id = ?',
      )
      .get(payload.sessionId, payload.sub) as
      | { id: string; refresh_token_hash: string; revoked_at: string | null; expires_at: string }
      | undefined;

    if (
      !session ||
      session.revoked_at ||
      session.refresh_token_hash !== sha256(refreshToken) ||
      new Date(session.expires_at).getTime() < Date.now()
    ) {
      res.status(401).json({ error: 'Invalid or revoked refresh token' });
      return;
    }

    const accessToken = signAccessToken({
      sub: payload.sub,
      sessionId: payload.sessionId,
      email: payload.email,
    });
    res.json({ accessToken });
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

authRouter.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ?').run(
    now,
    req.sessionId!,
    req.userId!,
  );
  if (req.deviceId) {
    db.prepare('UPDATE device_registrations SET revoked_at = ? WHERE user_id = ? AND device_id = ?').run(
      now,
      req.userId!,
      req.deviceId,
    );
    db.prepare(
      `INSERT INTO security_audit_logs (id, user_id, action, device_id, details, created_at)
       VALUES (?, ?, 'LOGOUT_DEVICE_RELEASED', ?, 'Session revoked and device released on logout', ?)`,
    ).run(randomUUID(), req.userId!, req.deviceId, now);
  }
  res.json({ success: true });
});

authRouter.post('/forgot-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }

  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
    | { id: string }
    | undefined;

  if (!user) {
    res.json({
      message: 'If an account exists for that email, a password reset code has been issued.',
    });
    return;
  }

  const rawToken = randomBytes(4).toString('hex').toUpperCase();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60_000).toISOString();

  db.prepare(
    `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(randomUUID(), user.id, sha256(rawToken), expiresAt, now.toISOString());

  res.json({
    message: 'Password reset code generated. Valid for 30 minutes.',
    ...(env.nodeEnv !== 'production' ? { devResetCode: rawToken } : {}),
  });
});

authRouter.post('/reset-password', (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    resetCode: z.string().min(4),
    newPassword: z.string().min(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reset payload' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(parsed.data.email.trim().toLowerCase()) as { id: string } | undefined;

  if (!user) {
    res.status(400).json({ error: 'Invalid email or reset code' });
    return;
  }

  const codeHash = sha256(parsed.data.resetCode.trim().toUpperCase());
  const resetRow = db
    .prepare(
      `SELECT id, expires_at, used_at FROM password_resets
       WHERE user_id = ? AND token_hash = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(user.id, codeHash) as
    | { id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset code is invalid or expired' });
    return;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      hashPassword(parsed.data.newPassword),
      now,
      user.id,
    );
    db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(now, resetRow.id);
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
      now,
      user.id,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ message: 'Password updated. Please log in with your new password.' });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(getUserPayload(req.userId!, req.deviceId));
});

authRouter.patch('/onboarding', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = onboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid onboarding details' });
    return;
  }

  const db = getDb();
  const now = new Date().toISOString();
  const d = parsed.data;

  db.prepare(
    `UPDATE profiles
     SET full_name = ?, exam_track = ?, target_year = ?, prep_level = ?,
         daily_hours = ?, target_score_or_percentile = ?, onboarding_completed = 1, updated_at = ?
     WHERE user_id = ?`,
  ).run(
    d.fullName.trim(),
    d.examTrack,
    d.targetYear,
    d.prepLevel,
    d.dailyHours,
    d.targetScoreOrPercentile.trim(),
    now,
    req.userId!,
  );

  res.json(getUserPayload(req.userId!, req.deviceId));
});
