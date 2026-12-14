import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/client.js';
import { verifyAccessToken } from '../utils/crypto.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionId?: string;
  deviceId?: string;
  userEmail?: string;
  isPremium?: boolean;
}

export function hasRealPremiumEntitlement(userId: string, deviceId?: string): boolean {
  const db = getDb();
  const entitlement = db
    .prepare(
      `SELECT id FROM purchase_entitlements
       WHERE user_id = ? AND status = 'ACTIVE'
       ORDER BY purchased_at DESC LIMIT 1`,
    )
    .get(userId);
  if (!entitlement) return false;

  if (!deviceId) return true;
  const activeDevice = db
    .prepare(
      `SELECT id FROM device_registrations
       WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL
       LIMIT 1`,
    )
    .get(userId, deviceId);
  return Boolean(activeDevice);
}

export function isUserPremium(userId: string, deviceId?: string): boolean {
  return hasRealPremiumEntitlement(userId, deviceId);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verifyAccessToken(token);
    const db = getDb();
    const session = db
      .prepare('SELECT id, device_id, revoked_at, expires_at FROM sessions WHERE id = ? AND user_id = ?')
      .get(payload.sessionId, payload.sub) as
      | { id: string; device_id: string | null; revoked_at: string | null; expires_at: string }
      | undefined;

    if (!session || session.revoked_at || new Date(session.expires_at).getTime() < Date.now()) {
      res.status(401).json({ error: 'Session expired or revoked' });
      return;
    }

    req.userId = payload.sub;
    req.sessionId = payload.sessionId;
    req.deviceId = session.device_id ?? undefined;
    req.userEmail = payload.email;
    req.isPremium = hasRealPremiumEntitlement(payload.sub, session.device_id ?? undefined);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requirePremium(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.userId || !req.isPremium) {
    res.status(403).json({
      error: 'JEEmetry Premium (₹399 one-time) is required for this feature.',
      code: 'PREMIUM_REQUIRED',
    });
    return;
  }
  next();
}
