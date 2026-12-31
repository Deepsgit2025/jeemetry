import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { hasRealPremiumEntitlement, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import {
  hashPassword,
  sha256,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto.js';
import { generateTotpSecret, verifyTotp } from '../utils/totp.js';

export const authRouter = Router();

const authLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 30, keyPrefix: 'auth' });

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
  totpCode: z.string().optional(),
  deviceId: z.string().min(2).max(120).optional().default('web-browser'),
  deviceName: z.string().min(1).max(120).optional().default('Web Browser'),
  platform: z.enum(['WEB', 'ANDROID']).optional().default('WEB'),
});

const onboardingSchema = z.object({
  fullName: z.string().min(2).max(80),
  educationStage: z.enum(['CLASS_11', 'CLASS_12', 'DROPPER']).optional().default('CLASS_12'),
  examTrack: z.enum(['JEE_MAIN', 'JEE_ADVANCED', 'JEE_MAIN_ADVANCED']),
  targetYear: z.number().int().min(2026).max(2032),
  prepLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  dailyHours: z.number().min(1).max(16),
  targetScoreOrPercentile: z.string().min(1).max(60),
  desiredRank: z.number().int().min(1).max(1500000).nullable().optional(),
  currentMockScore: z.number().int().min(0).max(360).nullable().optional(),
  coachingMode: z.enum(['COACHING', 'SELF_STUDY', 'BOTH']).optional().default('SELF_STUDY'),
  physicsConfidence: z.number().int().min(1).max(5).optional().default(3),
  chemistryConfidence: z.number().int().min(1).max(5).optional().default(3),
  mathConfidence: z.number().int().min(1).max(5).optional().default(3),
  chapterStatuses: z
    .record(z.string(), z.enum(['NOT_STARTED', 'STUDYING', 'COMPLETED']))
    .optional(),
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
  const userRow = db
    .prepare('SELECT id, email, email_verified, totp_enabled, role, created_at FROM users WHERE id = ?')
    .get(userId) as
    | {
        id: string;
        email: string;
        email_verified: number;
        totp_enabled: number;
        role: string;
        created_at: string;
      }
    | undefined;
  const user = userRow
    ? {
        id: userRow.id,
        email: userRow.email,
        emailVerified: Boolean(userRow.email_verified),
        totpEnabled: Boolean(userRow.totp_enabled),
        role: userRow.role || 'STUDENT',
        created_at: userRow.created_at,
      }
    : undefined;
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as
    | Record<string, unknown>
    | undefined;

  const isPremium = hasRealPremiumEntitlement(userId, deviceId);

  return {
    user,
    profile: profile
      ? {
          userId: profile.user_id,
          fullName: profile.full_name,
          educationStage: profile.education_stage ?? 'CLASS_12',
          examTrack: profile.exam_track,
          targetYear: profile.target_year,
          prepLevel: profile.prep_level,
          dailyHours: profile.daily_hours,
          targetScoreOrPercentile: profile.target_score_or_percentile,
          desiredRank: profile.desired_rank ?? null,
          currentMockScore: profile.current_mock_score ?? null,
          coachingMode: profile.coaching_mode ?? 'SELF_STUDY',
          physicsConfidence: Number(profile.physics_confidence ?? 3),
          chemistryConfidence: Number(profile.chemistry_confidence ?? 3),
          mathConfidence: Number(profile.math_confidence ?? 3),
          onboardingStep: Number(profile.onboarding_step ?? 1),
          xp: profile.xp,
          coins: profile.coins,
          streakDays: profile.streak_days,
          lastStudyDate: profile.last_study_date,
          onboardingCompleted: Boolean(profile.onboarding_completed),
        }
      : null,
    isPremium,
    hasAccountEntitlement: true,
    deviceConflict: false,
    activeDevice: null,
    entitlement: null,
  };
}

authRouter.post('/register', authLimiter, (req, res) => {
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
  const verifyCode = randomBytes(4).toString('hex').toUpperCase();
  const verifyExpires = new Date(Date.now() + 24 * 3600_000).toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, email_verified, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)',
    ).run(userId, normalizedEmail, passwordHash, now, now);

    db.prepare(
      `INSERT INTO profiles (user_id, full_name, onboarding_completed, onboarding_step, updated_at)
       VALUES (?, ?, 0, 1, ?)`,
    ).run(userId, fullName.trim(), now);

    db.prepare(
      `INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(randomUUID(), userId, sha256(verifyCode), verifyExpires, now);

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
    ...(env.nodeEnv !== 'production' ? { devVerificationCode: verifyCode } : {}),
  });
});

authRouter.post('/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required' });
    return;
  }

  const { email, password, totpCode, deviceId, deviceName, platform } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const user = db
    .prepare(
      'SELECT id, email, password_hash, totp_enabled, totp_secret, failed_login_attempts, locked_until FROM users WHERE email = ?',
    )
    .get(normalizedEmail) as
    | {
        id: string;
        email: string;
        password_hash: string | null;
        totp_enabled: number;
        totp_secret: string | null;
        failed_login_attempts: number;
        locked_until: string | null;
      }
    | undefined;

  if (user?.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    const mins = Math.max(1, Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60_000));
    res.status(429).json({ error: `Account temporarily locked due to failed attempts. Try again in ${mins} minute(s).` });
    return;
  }

  if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
    if (user) {
      const nextAttempts = (user.failed_login_attempts ?? 0) + 1;
      const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 10 * 60_000).toISOString() : null;
      db.prepare('UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?').run(
        nextAttempts,
        lockedUntil,
        user.id,
      );
    }
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (user.totp_enabled && user.totp_secret) {
    if (!totpCode || !verifyTotp(user.totp_secret, totpCode)) {
      res.status(401).json({ error: 'Two-factor authentication code required or invalid', code: 'TOTP_REQUIRED' });
      return;
    }
  }

  if ((user.failed_login_attempts ?? 0) > 0 || user.locked_until) {
    db.prepare('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?').run(user.id);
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

    // Enforce single active session / single device per Google account:
    // signing in on a new device revokes all previous sessions for this user.
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
      now,
      user.id,
    );
    db.prepare(
      'UPDATE device_registrations SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
    ).run(now, user.id);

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

authRouter.patch('/onboarding/progress', requireAuth, (req: AuthenticatedRequest, res) => {
  const partialSchema = onboardingSchema.partial().extend({
    onboardingStep: z.number().int().min(1).max(9).optional(),
  });
  const parsed = partialSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid onboarding progress' });
    return;
  }
  const db = getDb();
  const now = new Date().toISOString();
  const d = parsed.data;
  const existing = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.userId!) as Record<string, unknown>;

  db.prepare(
    `UPDATE profiles SET
      full_name = ?, education_stage = ?, exam_track = ?, target_year = ?, prep_level = ?,
      daily_hours = ?, target_score_or_percentile = ?, desired_rank = ?, current_mock_score = ?,
      coaching_mode = ?, physics_confidence = ?, chemistry_confidence = ?, math_confidence = ?,
      onboarding_step = ?, updated_at = ?
     WHERE user_id = ?`,
  ).run(
    String(d.fullName ? d.fullName.trim() : existing.full_name),
    String(d.educationStage ?? existing.education_stage ?? 'CLASS_12'),
    String(d.examTrack ?? existing.exam_track),
    Number(d.targetYear ?? existing.target_year),
    String(d.prepLevel ?? existing.prep_level),
    Number(d.dailyHours ?? existing.daily_hours),
    String(d.targetScoreOrPercentile ? d.targetScoreOrPercentile.trim() : existing.target_score_or_percentile),
    d.desiredRank !== undefined ? d.desiredRank : (existing.desired_rank as number | null),
    d.currentMockScore !== undefined ? d.currentMockScore : (existing.current_mock_score as number | null),
    String(d.coachingMode ?? existing.coaching_mode ?? 'SELF_STUDY'),
    Number(d.physicsConfidence ?? existing.physics_confidence ?? 3),
    Number(d.chemistryConfidence ?? existing.chemistry_confidence ?? 3),
    Number(d.mathConfidence ?? existing.math_confidence ?? 3),
    Number(d.onboardingStep ?? existing.onboarding_step ?? 1),
    now,
    req.userId!,
  );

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

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE profiles
       SET full_name = ?, education_stage = ?, exam_track = ?, target_year = ?, prep_level = ?,
           daily_hours = ?, target_score_or_percentile = ?, desired_rank = ?, current_mock_score = ?,
           coaching_mode = ?, physics_confidence = ?, chemistry_confidence = ?, math_confidence = ?,
           onboarding_step = 9, onboarding_completed = 1, updated_at = ?
       WHERE user_id = ?`,
    ).run(
      d.fullName.trim(),
      d.educationStage,
      d.examTrack,
      d.targetYear,
      d.prepLevel,
      d.dailyHours,
      d.targetScoreOrPercentile.trim(),
      d.desiredRank ?? null,
      d.currentMockScore ?? null,
      d.coachingMode,
      d.physicsConfidence,
      d.chemistryConfidence,
      d.mathConfidence,
      now,
      req.userId!,
    );

    if (d.chapterStatuses) {
      const topicsStmt = db.prepare('SELECT id FROM topics WHERE chapter_id = ?');
      const upsertProgress = db.prepare(
        `INSERT INTO user_topic_progress (user_id, topic_id, status, completion_pct, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, topic_id) DO UPDATE SET
           status = excluded.status,
           completion_pct = excluded.completion_pct,
           updated_at = excluded.updated_at`,
      );
      for (const [chapterId, chStatus] of Object.entries(d.chapterStatuses)) {
        const topics = topicsStmt.all(chapterId) as Array<{ id: string }>;
        const mappedStatus = chStatus === 'COMPLETED' ? 'PRACTICING' : chStatus === 'STUDYING' ? 'LEARNING' : 'NOT_STARTED';
        const pct = chStatus === 'COMPLETED' ? 60 : chStatus === 'STUDYING' ? 25 : 0;
        for (const t of topics) {
          upsertProgress.run(req.userId!, t.id, mappedStatus, pct, now);
        }
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json(getUserPayload(req.userId!, req.deviceId));
});

authRouter.post('/verify-email', authLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code) {
    res.status(400).json({ error: 'Verification code is required' });
    return;
  }
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, expires_at, verified_at FROM email_verifications
       WHERE user_id = ? AND token_hash = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(req.userId!, sha256(code)) as
    | { id: string; expires_at: string; verified_at: string | null }
    | undefined;

  if (!row || row.verified_at || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Verification code is invalid or expired' });
    return;
  }
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(now, req.userId!);
    db.prepare('UPDATE email_verifications SET verified_at = ? WHERE id = ?').run(now, row.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  res.json({ verified: true, ...getUserPayload(req.userId!, req.deviceId) });
});

authRouter.post('/resend-verification', authLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const verifyCode = randomBytes(4).toString('hex').toUpperCase();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
  db.prepare(
    `INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(randomUUID(), req.userId!, sha256(verifyCode), expiresAt, now);

  res.json({
    message: 'Verification code generated.',
    ...(env.nodeEnv !== 'production' ? { devVerificationCode: verifyCode } : {}),
  });
});

authRouter.patch('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = onboardingSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update' });
    return;
  }
  const db = getDb();
  const now = new Date().toISOString();
  const d = parsed.data;
  const existing = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.userId!) as Record<string, unknown>;

  db.prepare(
    `UPDATE profiles SET
      full_name = ?, education_stage = ?, exam_track = ?, target_year = ?, prep_level = ?,
      daily_hours = ?, target_score_or_percentile = ?, desired_rank = ?, current_mock_score = ?,
      coaching_mode = ?, physics_confidence = ?, chemistry_confidence = ?, math_confidence = ?,
      updated_at = ?
     WHERE user_id = ?`,
  ).run(
    String(d.fullName ? d.fullName.trim() : existing.full_name),
    String(d.educationStage ?? existing.education_stage ?? 'CLASS_12'),
    String(d.examTrack ?? existing.exam_track),
    Number(d.targetYear ?? existing.target_year),
    String(d.prepLevel ?? existing.prep_level),
    Number(d.dailyHours ?? existing.daily_hours),
    String(d.targetScoreOrPercentile ? d.targetScoreOrPercentile.trim() : existing.target_score_or_percentile),
    d.desiredRank !== undefined ? d.desiredRank : (existing.desired_rank as number | null),
    d.currentMockScore !== undefined ? d.currentMockScore : (existing.current_mock_score as number | null),
    String(d.coachingMode ?? existing.coaching_mode ?? 'SELF_STUDY'),
    Number(d.physicsConfidence ?? existing.physics_confidence ?? 3),
    Number(d.chemistryConfidence ?? existing.chemistry_confidence ?? 3),
    Number(d.mathConfidence ?? existing.math_confidence ?? 3),
    now,
    req.userId!,
  );

  res.json(getUserPayload(req.userId!, req.deviceId));
});

authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password input' });
    return;
  }
  const db = getDb();
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.userId!) as
    | { password_hash: string | null }
    | undefined;
  if (!user || !user.password_hash || !verifyPassword(parsed.data.currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(parsed.data.newPassword),
    now,
    req.userId!,
  );
  res.json({ message: 'Password changed successfully.' });
});

authRouter.get('/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const sessions = db
    .prepare(
      `SELECT id, device_name, platform, created_at, expires_at
       FROM (
         SELECT s.id, s.device_name, COALESCE(dr.platform, 'WEB') as platform, s.created_at, s.expires_at
         FROM sessions s
         LEFT JOIN device_registrations dr ON dr.user_id = s.user_id AND dr.device_id = s.device_id
         WHERE s.user_id = ? AND s.revoked_at IS NULL
       )
       ORDER BY created_at DESC LIMIT 10`,
    )
    .all(req.userId!);
  res.json({ sessions, currentSessionId: req.sessionId });
});

authRouter.post('/sessions/:id/revoke', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ?').run(
    now,
    String(req.params.id),
    req.userId!,
  );
  res.json({ revoked: true });
});

authRouter.post('/2fa/setup', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const secret = generateTotpSecret();
  db.prepare('UPDATE users SET totp_secret = ? WHERE id = ?').run(secret, req.userId!);
  const issuer = 'JEEMETRY';
  const otpauthUrl = `otpauth://totp/${issuer}:${encodeURIComponent(req.userEmail || 'student')}?secret=${secret}&issuer=${issuer}`;
  res.json({ secret, otpauthUrl });
});

authRouter.post('/2fa/enable', requireAuth, (req: AuthenticatedRequest, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const db = getDb();
  const user = db.prepare('SELECT totp_secret FROM users WHERE id = ?').get(req.userId!) as
    | { totp_secret: string | null }
    | undefined;
  if (!user?.totp_secret || !verifyTotp(user.totp_secret, code)) {
    res.status(400).json({ error: 'Invalid 6-digit authenticator code' });
    return;
  }
  db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(req.userId!);
  res.json({ totpEnabled: true, ...getUserPayload(req.userId!, req.deviceId) });
});

authRouter.post('/2fa/disable', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?').run(req.userId!);
  res.json({ totpEnabled: false, ...getUserPayload(req.userId!, req.deviceId) });
});

authRouter.delete('/account', requireAuth, (req: AuthenticatedRequest, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const db = getDb();
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.userId!) as
    | { password_hash: string | null }
    | undefined;
  if (user?.password_hash && (!password || !verifyPassword(password, user.password_hash))) {
    res.status(401).json({ error: 'Password confirmation failed' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.userId!);
  res.json({ deleted: true });
});
