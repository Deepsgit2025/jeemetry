import { createHmac, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function base64UrlEncode(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const base64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function signJwt(payload, secret, expiresInSeconds = 6 * 60 * 60) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const data = `${header}.${body}`;
  const sig = base64UrlEncode(createHmac('sha256', secret).update(data).digest());
  return `${data}.${sig}`;
}

function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expectedSig = base64UrlEncode(createHmac('sha256', secret).update(data).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(body));
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function verifyAdminPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

async function checkAdminRateLimit(db, ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 15;
  const row = await db
    .prepare('SELECT count, reset_at FROM admin_rate_limits WHERE ip = ?')
    .bind(ip)
    .first();

  if (!row || row.reset_at < now) {
    await db
      .prepare('INSERT OR REPLACE INTO admin_rate_limits (ip, count, reset_at) VALUES (?, ?, ?)')
      .bind(ip, 1, now + windowMs)
      .run();
    return true;
  }

  if (row.count >= maxAttempts) {
    return false;
  }

  await db
    .prepare('UPDATE admin_rate_limits SET count = count + 1 WHERE ip = ?')
    .bind(ip)
    .run();
  return true;
}

async function clearAdminRateLimit(db, ip) {
  await db.prepare('DELETE FROM admin_rate_limits WHERE ip = ?').bind(ip).run();
}

function requireAdmin(request, env) {
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice('Bearer '.length).trim();
  const payload = verifyJwt(token, env.JWT_SECRET);
  return Boolean(payload && payload.role === 'ADMIN' && payload.sub === env.ADMIN_USERNAME);
}

async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (!idToken || typeof idToken !== 'string') return null;
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || !data.sub || !data.email) return null;
  if (expectedClientId && data.aud !== expectedClientId) return null;
  if (String(data.email_verified) !== 'true') return null;
  return {
    sub: String(data.sub),
    email: String(data.email).toLowerCase(),
    name: data.name ? String(data.name) : null,
  };
}

function isSafeHttpUrl(url) {
  return typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      const db = env.DB;

      // ---- PUBLIC TRACKING ENDPOINTS (Real Google Logins) ----
      if (pathname === '/api/track/login' && method === 'POST') {
        const body = await request.json().catch(() => null);
        if (!body || !body.idToken) {
          return json({ error: 'Missing Google ID token' }, 400);
        }
        const googleUser = await verifyGoogleIdToken(body.idToken, env.GOOGLE_CLIENT_ID);
        if (!googleUser) {
          return json({ error: 'Invalid Google credential' }, 401);
        }

        const now = new Date().toISOString();
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const deviceId = String(body.deviceId || 'unknown').slice(0, 120);
        const deviceName = String(body.deviceName || 'Web Browser').slice(0, 120);

        const existing = await db
          .prepare('SELECT id, full_name FROM users WHERE email = ?')
          .bind(googleUser.email)
          .first();

        const userId = existing ? existing.id : randomUUID();
        if (existing) {
          await db
            .prepare('UPDATE users SET google_sub = ?, full_name = COALESCE(full_name, ?), updated_at = ? WHERE id = ?')
            .bind(googleUser.sub, googleUser.name, now, userId)
            .run();
        } else {
          await db
            .prepare(
              'INSERT INTO users (id, email, google_sub, full_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
            )
            .bind(userId, googleUser.email, googleUser.sub, googleUser.name, now, now)
            .run();
        }

        // Enforce single active device per Google account
        await db
          .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
          .bind(now, userId)
          .run();

        const sessionId = randomUUID();
        await db
          .prepare(
            'INSERT INTO sessions (id, user_id, email, full_name, device_id, device_name, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(
            sessionId,
            userId,
            googleUser.email,
            (existing && existing.full_name) || googleUser.name,
            deviceId,
            deviceName,
            now,
            expiresAt,
          )
          .run();

        return json({ ok: true, sessionId });
      }

      if (pathname === '/api/track/check-session' && method === 'POST') {
        const body = await request.json().catch(() => null);
        if (!body || !body.sessionId) return json({ active: true });
        const row = await db
          .prepare('SELECT revoked_at, expires_at FROM sessions WHERE id = ?')
          .bind(String(body.sessionId))
          .first();
        if (!row) return json({ active: true });
        const active = !row.revoked_at && new Date(row.expires_at).getTime() > Date.now();
        return json({ active, revoked: Boolean(row.revoked_at) });
      }

      if (pathname === '/api/track/sync' && method === 'POST') {
        const body = await request.json().catch(() => null);
        if (!body || !body.sessionId) return json({ ok: false }, 400);
        const sess = await db
          .prepare('SELECT user_id, revoked_at FROM sessions WHERE id = ?')
          .bind(String(body.sessionId))
          .first();
        if (!sess || sess.revoked_at) return json({ ok: false, revoked: true }, 401);

        const now = new Date().toISOString();
        const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : null;
        const examTrack = typeof body.examTrack === 'string' ? body.examTrack.trim().slice(0, 40) : null;
        const targetYear = Number.isFinite(Number(body.targetYear)) ? Number(body.targetYear) : null;
        const dailyHours = Number.isFinite(Number(body.dailyHours)) ? Number(body.dailyHours) : null;
        const streakDays = Number.isFinite(Number(body.streakDays)) ? Math.max(0, Math.floor(Number(body.streakDays))) : null;
        const questionsAttempted = Number.isFinite(Number(body.questionsAttempted))
          ? Math.max(0, Math.floor(Number(body.questionsAttempted)))
          : null;
        const tasksCompleted = Number.isFinite(Number(body.tasksCompleted))
          ? Math.max(0, Math.floor(Number(body.tasksCompleted)))
          : null;
        const focusMinutes = Number.isFinite(Number(body.focusMinutes))
          ? Math.max(0, Math.floor(Number(body.focusMinutes)))
          : null;

        await db
          .prepare(
            `UPDATE users SET
              full_name = COALESCE(?, full_name),
              exam_track = COALESCE(?, exam_track),
              target_year = COALESCE(?, target_year),
              daily_hours = COALESCE(?, daily_hours),
              streak_days = COALESCE(?, streak_days),
              questions_attempted = COALESCE(?, questions_attempted),
              tasks_completed = COALESCE(?, tasks_completed),
              focus_minutes = COALESCE(?, focus_minutes),
              updated_at = ?
            WHERE id = ?`,
          )
          .bind(
            fullName || null,
            examTrack || null,
            targetYear,
            dailyHours,
            streakDays,
            questionsAttempted,
            tasksCompleted,
            focusMinutes,
            now,
            sess.user_id,
          )
          .run();

        if (fullName) {
          await db
            .prepare('UPDATE sessions SET full_name = ? WHERE id = ?')
            .bind(fullName, String(body.sessionId))
            .run();
        }
        return json({ ok: true });
      }

      if (pathname === '/api/track/logout' && method === 'POST') {
        const body = await request.json().catch(() => null);
        if (body && body.sessionId) {
          const now = new Date().toISOString();
          await db
            .prepare('UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')
            .bind(now, String(body.sessionId))
            .run();
        }
        return json({ ok: true });
      }

      // ---- PUBLIC ADS ENDPOINT ----
      if (pathname === '/api/ads/active' && method === 'GET') {
        const placement = url.searchParams.get('placement') || 'DASHBOARD_CARD';
        const { results } = await db
          .prepare(
            'SELECT * FROM advertisements WHERE is_active = 1 AND placement = ? ORDER BY updated_at DESC LIMIT 5',
          )
          .bind(placement)
          .all();
        return json({ ads: results || [] });
      }

      // ---- ADMIN LOGIN ----
      if (pathname === '/api/admin/login' && method === 'POST') {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const allowed = await checkAdminRateLimit(db, ip);
        if (!allowed) {
          return json({ error: 'Too many login attempts. Try again in 15 minutes.' }, 429);
        }

        const body = await request.json().catch(() => null);
        const username = String(body?.username || '').trim();
        const password = String(body?.password || '');
        if (!username || !password) {
          return json({ error: 'Admin ID and password are required' }, 400);
        }

        const userOk = safeEqual(username, env.ADMIN_USERNAME);
        const passOk = verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH);
        if (!userOk || !passOk) {
          return json({ error: 'Invalid admin ID or password' }, 401);
        }

        await clearAdminRateLimit(db, ip);
        const token = signJwt({ sub: env.ADMIN_USERNAME, role: 'ADMIN' }, env.JWT_SECRET, 6 * 60 * 60);
        return json({ token, username: env.ADMIN_USERNAME });
      }

      // ---- PROTECTED ADMIN ROUTES ----
      if (pathname.startsWith('/api/admin/')) {
        if (!requireAdmin(request, env)) {
          return json({ error: 'Admin authentication required' }, 401);
        }

        if (pathname === '/api/admin/stats' && method === 'GET') {
          const nowIso = new Date().toISOString();
          const [usersRow, googleRow, activeSessRow, totalSessRow, aggRow] = await Promise.all([
            db.prepare('SELECT COUNT(*) AS c FROM users').first(),
            db.prepare('SELECT COUNT(*) AS c FROM users WHERE google_sub IS NOT NULL').first(),
            db
              .prepare('SELECT COUNT(*) AS c FROM sessions WHERE revoked_at IS NULL AND expires_at > ?')
              .bind(nowIso)
              .first(),
            db.prepare('SELECT COUNT(*) AS c FROM sessions').first(),
            db
              .prepare(
                'SELECT COALESCE(SUM(questions_attempted), 0) AS q, COALESCE(SUM(tasks_completed), 0) AS t, COALESCE(SUM(focus_minutes), 0) AS f FROM users',
              )
              .first(),
          ]);

          return json({
            totalUsers: Number(usersRow?.c || 0),
            googleUsers: Number(googleRow?.c || 0),
            activeSessions: Number(activeSessRow?.c || 0),
            totalLogins: Number(totalSessRow?.c || 0),
            totalPyqAttempts: Number(aggRow?.q || 0),
            totalTasks: Number(aggRow?.t || 0),
            totalFocusHours: Number(((Number(aggRow?.f || 0)) / 60).toFixed(1)),
          });
        }

        if (pathname === '/api/admin/users' && method === 'GET') {
          const nowIso = new Date().toISOString();
          const { results } = await db
            .prepare(
              `SELECT
                u.id, u.email, u.google_sub, u.full_name, u.exam_track, u.target_year, u.daily_hours,
                u.streak_days, u.questions_attempted, u.tasks_completed, u.focus_minutes, u.created_at,
                (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > ?) AS active_sessions,
                (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id) AS last_login_at,
                (SELECT s.device_name FROM sessions s WHERE s.user_id = u.id ORDER BY s.created_at DESC LIMIT 1) AS last_device_name
              FROM users u
              ORDER BY COALESCE(last_login_at, u.created_at) DESC
              LIMIT 500`,
            )
            .bind(nowIso)
            .all();
          return json({ users: results || [] });
        }

        if (pathname === '/api/admin/sessions' && method === 'GET') {
          const { results } = await db
            .prepare(
              `SELECT id, user_id, email, full_name, device_name, device_id, created_at, expires_at, revoked_at
               FROM sessions
               ORDER BY created_at DESC
               LIMIT 150`,
            )
            .all();
          return json({ sessions: results || [] });
        }

        const revokeMatch = pathname.match(/^\/api\/admin\/sessions\/([^/]+)\/revoke$/);
        if (revokeMatch && method === 'POST') {
          const sessionId = decodeURIComponent(revokeMatch[1]);
          const nowIso = new Date().toISOString();
          await db
            .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
            .bind(nowIso, sessionId)
            .run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/ads' && method === 'GET') {
          const { results } = await db
            .prepare('SELECT * FROM advertisements ORDER BY updated_at DESC')
            .all();
          return json({ ads: results || [] });
        }

        if (pathname === '/api/admin/ads' && method === 'POST') {
          const body = await request.json().catch(() => null);
          if (!body || !body.title || !body.description || !isSafeHttpUrl(body.destinationUrl)) {
            return json({ error: 'Valid title, description, and http(s) destinationUrl are required' }, 400);
          }
          const id = randomUUID();
          const now = new Date().toISOString();
          const placement =
            body.placement === 'SECONDARY_BANNER' ? 'SECONDARY_BANNER' : 'DASHBOARD_CARD';
          await db
            .prepare(
              `INSERT INTO advertisements
                (id, title, description, cta_text, destination_url, image_url, placement, is_active, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              id,
              String(body.title).slice(0, 120),
              String(body.description).slice(0, 300),
              String(body.ctaText || 'Explore').slice(0, 40),
              String(body.destinationUrl).slice(0, 500),
              String(body.imageUrl || '').slice(0, 500),
              placement,
              body.isActive === false ? 0 : 1,
              now,
              now,
            )
            .run();
          return json({ ok: true, id }, 201);
        }

        const adMatch = pathname.match(/^\/api\/admin\/ads\/([^/]+)$/);
        if (adMatch && method === 'PATCH') {
          const id = decodeURIComponent(adMatch[1]);
          const body = await request.json().catch(() => null);
          if (!body || !body.title || !body.description || !isSafeHttpUrl(body.destinationUrl)) {
            return json({ error: 'Valid title, description, and http(s) destinationUrl are required' }, 400);
          }
          const now = new Date().toISOString();
          const placement =
            body.placement === 'SECONDARY_BANNER' ? 'SECONDARY_BANNER' : 'DASHBOARD_CARD';
          await db
            .prepare(
              `UPDATE advertisements SET
                title = ?, description = ?, cta_text = ?, destination_url = ?, image_url = ?,
                placement = ?, is_active = ?, updated_at = ?
               WHERE id = ?`,
            )
            .bind(
              String(body.title).slice(0, 120),
              String(body.description).slice(0, 300),
              String(body.ctaText || 'Explore').slice(0, 40),
              String(body.destinationUrl).slice(0, 500),
              String(body.imageUrl || '').slice(0, 500),
              placement,
              body.isActive === false ? 0 : 1,
              now,
              id,
            )
            .run();
          return json({ ok: true });
        }

        if (adMatch && method === 'DELETE') {
          const id = decodeURIComponent(adMatch[1]);
          await db.prepare('DELETE FROM advertisements WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }

        return json({ error: 'Not found' }, 404);
      }

      // Let all other /api/* routes fall through to SPA HTML so client localFallback.ts handles them seamlessly
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', path: pathname, message: err instanceof Error ? err.message : String(err) }));
      return json({ error: 'Internal server error' }, 500);
    }
  },
};
