import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/client.js';
import { verifyAccessToken } from '../utils/crypto.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionId?: string;
  userEmail?: string;
  isPremium?: boolean;
}

export function isUserPremium(_userId: string): boolean {
  // All features temporarily unlocked; account licensing & UPI/Admin endpoints remain intact for future gating
  return true;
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
      .prepare('SELECT id, revoked_at, expires_at FROM sessions WHERE id = ? AND user_id = ?')
      .get(payload.sessionId, payload.sub) as
      | { id: string; revoked_at: string | null; expires_at: string }
      | undefined;

    if (!session || session.revoked_at || new Date(session.expires_at).getTime() < Date.now()) {
      res.status(401).json({ error: 'Session expired or revoked' });
      return;
    }

    req.userId = payload.sub;
    req.sessionId = payload.sessionId;
    req.userEmail = payload.email;
    req.isPremium = isUserPremium(payload.sub);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requirePremium(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.userId || !isUserPremium(req.userId)) {
    res.status(403).json({
      error: 'This feature requires a ₹99 Pro license. Upgrade in Settings & License.',
      code: 'PREMIUM_REQUIRED',
    });
    return;
  }
  next();
}
