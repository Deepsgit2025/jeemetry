import syllabusData from '../../../data/syllabus/jee-syllabus.json';
import questionsData from '../../../data/questions/starter-questions.json';
import { handleWorkspaceFallback } from './workspaceFallback';
import { handleIntelligenceFallback } from './intelligenceFallback';
import { handlePlannerFallback } from './plannerFallback';

const STORE_KEY = 'jeemetry_local_db_v1';

interface LocalUser {
  id: string;
  email: string;
  password: string;
  created_at: string;
}

interface LocalProfile {
  userId: string;
  fullName: string;
  examTrack: 'JEE_MAIN' | 'JEE_MAIN_ADVANCED';
  targetYear: number;
  prepLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  dailyHours: number;
  targetScoreOrPercentile: string;
  xp: number;
  coins: number;
  streakDays: number;
  longestStreak: number;
  profileTheme: string;
  lastStudyDate: string | null;
  onboardingCompleted: boolean;
}

interface LocalDb {
  users: LocalUser[];
  profiles: Record<string, LocalProfile>;
  entitlements: Array<{
    id: string;
    user_id: string;
    plan_code: string;
    provider: string;
    utr_number: string | null;
    payer_upi: string | null;
    amount_inr: number;
    status: 'PENDING' | 'ACTIVE' | 'REVOKED';
    purchased_at: string;
    verified_at: string | null;
    admin_note: string | null;
  }>;
  tasks: Array<Record<string, unknown>>;
  categories: Array<{ id: string; user_id: string; name: string; color: string; created_at: string }>;
  sessions: Array<Record<string, unknown>>;
  goals: Array<Record<string, unknown>>;
  challenges: Array<Record<string, unknown>>;
  topicProgress: Record<string, Record<string, Record<string, unknown>>>;
  attempts: Array<Record<string, unknown>>;
  bookmarks: Record<string, string[]>;
  importedQuestions: Array<Record<string, unknown>>;
  rewardEvents: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
}

function loadDb(): LocalDb {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as LocalDb;
  } catch {
    // ignore corrupted storage
  }
  return {
    users: [],
    profiles: {},
    entitlements: [],
    tasks: [],
    categories: [],
    sessions: [],
    goals: [],
    challenges: [],
    topicProgress: {},
    attempts: [],
    bookmarks: {},
    importedQuestions: [],
    rewardEvents: [],
    notifications: [],
  };
}

function saveDb(db: LocalDb) {
  localStorage.setItem(STORE_KEY, JSON.stringify(db));
}

function isPremiumUser(_db: LocalDb, _userId: string): boolean {
  return true;
}

function getAllQuestions(db: LocalDb) {
  const base = questionsData.questions.map((q) => ({
    ...q,
    isVerifiedPyq: q.isVerifiedPyq,
  }));
  return [...base, ...(db.importedQuestions as typeof base)];
}

function touchStreak(db: LocalDb, userId: string) {
  const p = db.profiles[userId];
  if (!p) return;
  const today = new Date().toISOString().slice(0, 10);
  if (p.lastStudyDate === today) return;
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  p.streakDays = p.lastStudyDate === yesterday ? p.streakDays + 1 : 1;
  p.longestStreak = Math.max(p.longestStreak, p.streakDays);
  p.lastStudyDate = today;
}

function grantLocalReward(
  db: LocalDb,
  userId: string,
  eventType: string,
  title: string,
  description: string,
  xpDelta: number,
  coinsDelta: number,
) {
  const p = db.profiles[userId];
  if (p) {
    p.xp += xpDelta;
    p.coins += coinsDelta;
  }
  db.rewardEvents.unshift({
    id: crypto.randomUUID(),
    user_id: userId,
    event_type: eventType,
    title,
    description,
    xp_delta: xpDelta,
    coins_delta: coinsDelta,
    created_at: new Date().toISOString(),
  });
  return { xpDelta, coinsDelta, unlockedAchievements: [] };
}

function err(status: number, message: string, code?: string): never {
  const error = new Error(message) as Error & { status?: number; code?: string };
  error.status = status;
  if (code) error.code = code;
  throw error;
}

export async function handleLocalApi<T>(
  path: string,
  options: RequestInit = {},
  token: string | null,
  _adminKey?: string,
): Promise<T> {
  const db = loadDb();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
  const [cleanPath, queryStr] = path.split('?');
  const query = new URLSearchParams(queryStr || '');

  // Admin routes require a live backend server (never verify admin keys in client JS)
  if (cleanPath.startsWith('/admin')) {
    err(503, 'Admin management requires a live backend API server.');
  }

  if (cleanPath === '/ads/active') {
    const placement = query.get('placement');
    const defaultAd = {
      id: 'ad-mybooksx',
      title: 'Build something bigger with MyBooksX.',
      description: 'Discover custom software, websites and digital solutions built for your ideas.',
      cta_text: 'Explore MyBooksX',
      destination_url: 'https://mybooksx.pages.dev/',
      image_url: '',
      placement: 'DASHBOARD_CARD',
    };
    return {
      ads: !placement || placement === 'DASHBOARD_CARD' ? [defaultAd] : [],
    } as T;
  }

  // Auth routes
  if (cleanPath === '/auth/register' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = String(body.fullName || 'Aspirant').trim();
    if (!email || password.length < 8) err(400, 'Valid email and 8+ char password required');
    if (db.users.some((u) => u.email === email)) err(409, 'An account with this email already exists');

    const user: LocalUser = {
      id: crypto.randomUUID(),
      email,
      password,
      created_at: new Date().toISOString(),
    };
    const profile: LocalProfile = {
      userId: user.id,
      fullName,
      examTrack: 'JEE_MAIN_ADVANCED',
      targetYear: 2027,
      prepLevel: 'INTERMEDIATE',
      dailyHours: 6,
      targetScoreOrPercentile: '99+ percentile',
      xp: 0,
      coins: 0,
      streakDays: 0,
      longestStreak: 0,
      profileTheme: 'VIOLET',
      lastStudyDate: null,
      onboardingCompleted: false,
    };
    db.users.push(user);
    db.profiles[user.id] = profile;
    saveDb(db);
    return {
      accessToken: `local:${user.id}`,
      refreshToken: `local:${user.id}`,
      sessionId: 'local-session',
      user: { id: user.id, email: user.email, created_at: user.created_at },
      profile,
      isPremium: false,
    } as T;
  }

  if (cleanPath === '/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.email === email && u.password === password);
    if (!user) err(401, 'Invalid email or password');
    const profile = db.profiles[user.id];
    return {
      accessToken: `local:${user.id}`,
      refreshToken: `local:${user.id}`,
      sessionId: 'local-session',
      user: { id: user.id, email: user.email, created_at: user.created_at },
      profile,
      isPremium: isPremiumUser(db, user.id),
    } as T;
  }

  if (cleanPath === '/auth/google' && method === 'POST') {
    const idToken = String(body.idToken || '').trim();
    if (!idToken) err(400, 'Missing Google idToken');
    let payload: { aud?: string; email?: string; name?: string; sub?: string } = {};
    try {
      const part = idToken.split('.')[1];
      if (!part) throw new Error('Invalid JWT');
      const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
      payload = JSON.parse(atob(b64)) as typeof payload;
    } catch {
      err(401, 'Invalid Google credential');
    }
    const email = String(payload.email || '').trim().toLowerCase();
    const fullName = String(payload.name || email.split('@')[0] || 'Student').trim();
    if (!email) err(401, 'Google account email missing');
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        email,
        password: `google:${payload.sub || crypto.randomUUID()}`,
        created_at: new Date().toISOString(),
      };
      db.users.push(user);
      db.profiles[user.id] = {
        userId: user.id,
        fullName,
        examTrack: 'JEE_MAIN_ADVANCED',
        targetYear: 2027,
        prepLevel: 'INTERMEDIATE',
        dailyHours: 6,
        targetScoreOrPercentile: '99+ percentile',
        xp: 0,
        coins: 0,
        streakDays: 0,
        longestStreak: 0,
        profileTheme: 'VIOLET',
        lastStudyDate: null,
        onboardingCompleted: false,
      };
      saveDb(db);
    }
    const profile = db.profiles[user.id];
    return {
      accessToken: `local:${user.id}`,
      refreshToken: `local:${user.id}`,
      sessionId: 'local-session',
      user: { id: user.id, email: user.email, created_at: user.created_at },
      profile,
      isPremium: true,
    } as T;
  }

  if (cleanPath === '/auth/clerk-sync' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.fullName || email.split('@')[0] || 'Aspirant').trim();
    if (!email) err(400, 'Clerk email required');
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        email,
        password: `clerk:${crypto.randomUUID()}`,
        created_at: new Date().toISOString(),
      };
      db.users.push(user);
      db.profiles[user.id] = {
        userId: user.id,
        fullName,
        examTrack: 'JEE_MAIN_ADVANCED',
        targetYear: 2027,
        prepLevel: 'INTERMEDIATE',
        dailyHours: 6,
        targetScoreOrPercentile: '99+ percentile',
        xp: 0,
        coins: 0,
        streakDays: 0,
        longestStreak: 0,
        profileTheme: 'VIOLET',
        lastStudyDate: null,
        onboardingCompleted: false,
      };
      saveDb(db);
    }
    const profile = db.profiles[user.id];
    return {
      accessToken: `local:${user.id}`,
      refreshToken: `local:${user.id}`,
      sessionId: 'local-session',
      user: { id: user.id, email: user.email, created_at: user.created_at },
      profile,
      isPremium: isPremiumUser(db, user.id),
    } as T;
  }

  if (cleanPath === '/auth/logout' && method === 'POST') {
    return { success: true } as T;
  }

  // Authenticated routes
  const userId = token?.startsWith('local:') ? token.slice('local:'.length) : '';
  const user = db.users.find((u) => u.id === userId);
  if (!user) err(401, 'Authentication required');
  const profile = db.profiles[user.id];
  const premium = isPremiumUser(db, user.id);

  if (cleanPath === '/auth/me') {
    return {
      user: { id: user.id, email: user.email, created_at: user.created_at },
      profile,
      isPremium: premium,
    } as T;
  }

  if (cleanPath === '/auth/onboarding/progress' && method === 'PATCH') {
    Object.assign(profile, {
      fullName: body.fullName ?? profile.fullName,
      educationStage: body.educationStage ?? (profile as unknown as Record<string, unknown>).educationStage ?? 'CLASS_12',
      examTrack: body.examTrack ?? profile.examTrack,
      targetYear: Number(body.targetYear ?? profile.targetYear),
      prepLevel: body.prepLevel ?? profile.prepLevel,
      dailyHours: Number(body.dailyHours ?? profile.dailyHours),
      targetScoreOrPercentile: body.targetScoreOrPercentile ?? profile.targetScoreOrPercentile,
      desiredRank: body.desiredRank !== undefined ? body.desiredRank : (profile as unknown as Record<string, unknown>).desiredRank,
      currentMockScore: body.currentMockScore !== undefined ? body.currentMockScore : (profile as unknown as Record<string, unknown>).currentMockScore,
      coachingMode: body.coachingMode ?? (profile as unknown as Record<string, unknown>).coachingMode ?? 'SELF_STUDY',
      physicsConfidence: body.physicsConfidence ?? (profile as unknown as Record<string, unknown>).physicsConfidence ?? 3,
      chemistryConfidence: body.chemistryConfidence ?? (profile as unknown as Record<string, unknown>).chemistryConfidence ?? 3,
      mathConfidence: body.mathConfidence ?? (profile as unknown as Record<string, unknown>).mathConfidence ?? 3,
      onboardingStep: body.onboardingStep ?? (profile as unknown as Record<string, unknown>).onboardingStep ?? 1,
    });
    saveDb(db);
    return { user: { id: user.id, email: user.email, created_at: user.created_at }, profile, isPremium: premium } as T;
  }

  if (cleanPath === '/auth/onboarding' && method === 'PATCH') {
    Object.assign(profile, {
      fullName: body.fullName ?? profile.fullName,
      educationStage: body.educationStage ?? 'CLASS_12',
      examTrack: body.examTrack ?? profile.examTrack,
      targetYear: Number(body.targetYear ?? profile.targetYear),
      prepLevel: body.prepLevel ?? profile.prepLevel,
      dailyHours: Number(body.dailyHours ?? profile.dailyHours),
      targetScoreOrPercentile: body.targetScoreOrPercentile ?? profile.targetScoreOrPercentile,
      desiredRank: body.desiredRank ?? null,
      currentMockScore: body.currentMockScore ?? null,
      coachingMode: body.coachingMode ?? 'SELF_STUDY',
      physicsConfidence: Number(body.physicsConfidence ?? 3),
      chemistryConfidence: Number(body.chemistryConfidence ?? 3),
      mathConfidence: Number(body.mathConfidence ?? 3),
      onboardingStep: 9,
      onboardingCompleted: true,
    });
    const chapterStatuses = body.chapterStatuses as Record<string, string> | undefined;
    if (chapterStatuses) {
      db.topicProgress[user.id] = db.topicProgress[user.id] || {};
      const now = new Date().toISOString();
      for (const sub of syllabusData.subjects) {
        for (const ch of sub.chapters) {
          const st = chapterStatuses[ch.id];
          if (!st) continue;
          const mappedStatus = st === 'COMPLETED' ? 'PRACTICING' : st === 'STUDYING' ? 'LEARNING' : 'NOT_STARTED';
          const pct = st === 'COMPLETED' ? 60 : st === 'STUDYING' ? 25 : 0;
          for (const t of ch.topics) {
            db.topicProgress[user.id][t.id] = {
              ...(db.topicProgress[user.id][t.id] || {}),
              status: mappedStatus,
              completionPct: pct,
              updatedAt: now,
            };
          }
        }
      }
    }
    saveDb(db);
    return { user: { id: user.id, email: user.email, created_at: user.created_at }, profile, isPremium: premium } as T;
  }

  if (cleanPath === '/auth/profile' && method === 'PATCH') {
    Object.assign(profile, {
      fullName: body.fullName ?? profile.fullName,
      educationStage: body.educationStage ?? (profile as unknown as Record<string, unknown>).educationStage,
      examTrack: body.examTrack ?? profile.examTrack,
      targetYear: Number(body.targetYear ?? profile.targetYear),
      dailyHours: Number(body.dailyHours ?? profile.dailyHours),
      targetScoreOrPercentile: body.targetScoreOrPercentile ?? profile.targetScoreOrPercentile,
      coachingMode: body.coachingMode ?? (profile as unknown as Record<string, unknown>).coachingMode,
      physicsConfidence: body.physicsConfidence ?? (profile as unknown as Record<string, unknown>).physicsConfidence,
      chemistryConfidence: body.chemistryConfidence ?? (profile as unknown as Record<string, unknown>).chemistryConfidence,
      mathConfidence: body.mathConfidence ?? (profile as unknown as Record<string, unknown>).mathConfidence,
    });
    saveDb(db);
    return { user: { id: user.id, email: user.email, created_at: user.created_at }, profile, isPremium: premium } as T;
  }

  if (cleanPath === '/auth/change-password' && method === 'POST') {
    if (user.password !== String(body.currentPassword || '')) {
      err(401, 'Current password is incorrect');
    }
    const newPw = String(body.newPassword || '');
    if (newPw.length < 8) err(400, 'New password must be at least 8 characters');
    user.password = newPw;
    saveDb(db);
    return { message: 'Password changed successfully.' } as T;
  }

  if (cleanPath === '/auth/sessions') {
    return {
      sessions: [
        {
          id: 'local-session',
          device_name: 'This Browser',
          platform: 'WEB',
          created_at: user.created_at,
          expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
        },
      ],
      currentSessionId: 'local-session',
    } as T;
  }

  if (cleanPath === '/auth/account' && method === 'DELETE') {
    if (user.password !== String(body.password || '')) {
      err(401, 'Password confirmation failed');
    }
    db.users = db.users.filter((u) => u.id !== user.id);
    delete db.profiles[user.id];
    delete db.topicProgress[user.id];
    saveDb(db);
    return { deleted: true } as T;
  }

  // Licensing & YouPI-PG (₹399 — never auto-unlocks premium until admin reconciliation)
  const youpiOrderKey = `jee_youpi_order_${user.id}`;
  const loadYoupiOrder = () => {
    try {
      const raw = localStorage.getItem(youpiOrderKey);
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  if (cleanPath === '/licensing/status') {
    const ent = db.entitlements.find((e) => e.user_id === user.id && e.status === 'ACTIVE') ?? null;
    const pending = db.entitlements.find((e) => e.user_id === user.id && e.status === 'PENDING') ?? null;
    const rejected = db.entitlements.find((e) => e.user_id === user.id && (String(e.status) === 'REJECTED' || e.status === 'REVOKED')) ?? null;
    const upiId = '9644570828@fam';
    const curOrder = loadYoupiOrder();
    const activeYoupiOrder =
      curOrder &&
      curOrder.reconciliation_status === 'CREATED' &&
      String(curOrder.expires_at || '') > new Date().toISOString()
        ? curOrder
        : null;
    return {
      isPremium: Boolean(ent),
      hasAccountEntitlement: Boolean(ent),
      deviceConflict: false,
      currentDeviceId: 'browser',
      activeDevice: null,
      entitlement: ent,
      activeYoupiOrder,
      pendingVerification: pending,
      rejectedPayment: rejected,
      transactions: db.entitlements.filter((e) => e.user_id === user.id).map((e) => ({ ...e, order_id: e.utr_number || e.id.slice(0, 8) })),
      auditLogs: [],
      priceInr: 399,
      currency: 'INR',
      upiId,
      maxDevices: 1,
      activeDeviceCount: 1,
      devices: [{ id: 'local-dev', device_id: 'browser', device_name: 'This Browser', platform: 'WEB', last_seen_at: new Date().toISOString() }],
      youpiConfigured: true,
      paymentGatewayConfigured: false,
      merchantConfigNotice: null,
    } as T;
  }

  if (cleanPath === '/licensing/youpi/create-order' && method === 'POST') {
    if (premium) err(409, 'JEEmetry Premium is already active on this account.');
    const now = new Date();
    const nowIso = now.toISOString();
    const existing = loadYoupiOrder();
    if (existing && existing.reconciliation_status === 'CREATED' && String(existing.expires_at || '') > nowIso) {
      return { ...existing, reused: true } as T;
    }
    const orderId = `YPI-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
    const upiUri = `upi://pay?pa=${encodeURIComponent('9644570828@fam')}&pn=${encodeURIComponent('JEEmetry')}&am=399&cu=INR&tn=${encodeURIComponent(orderId)}`;
    const order = {
      order_id: orderId,
      amount_paise: 39900,
      currency: 'INR',
      checkout_url: null,
      upi_uri: upiUri,
      expires_at: expiresAt,
      reconciliation_status: 'CREATED',
      reused: false,
    };
    localStorage.setItem(youpiOrderKey, JSON.stringify(order));
    return order as T;
  }

  if (cleanPath === '/licensing/youpi/submit-utr' && method === 'POST') {
    const utr = String(body.utrNumber || '').trim().toUpperCase();
    if (!/^[A-Za-z0-9]{10,24}$/.test(utr)) {
      err(400, 'Enter a valid 10 to 24 character alphanumeric UPI UTR / Reference ID');
    }
    if (db.entitlements.some((e) => e.utr_number === utr && (e.status === 'PENDING' || e.status === 'ACTIVE'))) {
      err(409, 'This UTR has already been submitted.');
    }
    const id = crypto.randomUUID();
    db.entitlements.push({
      id,
      user_id: user.id,
      plan_code: 'PRO_LIFETIME',
      provider: 'YOUPI_PG',
      utr_number: utr,
      payer_upi: String(body.payerUpi || ''),
      amount_inr: 399,
      status: 'PENDING',
      purchased_at: new Date().toISOString(),
      verified_at: null,
      admin_note: null,
    });
    saveDb(db);
    localStorage.removeItem(youpiOrderKey);
    return {
      id,
      orderId: String(body.orderId || ''),
      status: 'PENDING_VERIFICATION',
      message: 'UTR submitted. Your payment is pending manual reconciliation against receiving bank records.',
    } as T;
  }

  if (cleanPath === '/licensing/youpi/cancel' && method === 'POST') {
    localStorage.removeItem(youpiOrderKey);
    return { cancelled: true } as T;
  }

  if (cleanPath === '/licensing/restore' && method === 'POST') {
    const ent = db.entitlements.find((e) => e.user_id === user.id && e.status === 'ACTIVE');
    if (!ent) err(404, 'No active ₹399 JEEmetry Premium entitlement found yet.');
    return { restored: true, entitlement: ent } as T;
  }

  // Focus Tracker (Free + Pro)
  if (cleanPath === '/focus/summary') {
    const mine = db.sessions.filter((s) => s.user_id === user.id);
    const today = new Date().toISOString().slice(0, 10);
    const totalSeconds = mine.reduce((a, s) => a + Number(s.duration_seconds), 0);
    const todaySeconds = mine
      .filter((s) => String(s.started_at).startsWith(today))
      .reduce((a, s) => a + Number(s.duration_seconds), 0);
    const bySubject = syllabusData.subjects.map((sub) => ({
      subjectId: sub.id,
      code: sub.code,
      name: sub.name,
      durationSeconds: mine
        .filter((s) => s.subject_id === sub.id)
        .reduce((a, s) => a + Number(s.duration_seconds), 0),
    }));
    return {
      totalSeconds,
      todaySeconds,
      weekSeconds: totalSeconds,
      bySubject,
      sessions: mine.slice(0, 30),
    } as T;
  }

  if (cleanPath === '/focus/sessions' && method === 'POST') {
    const sec = Number(body.durationSeconds || 0);
    const sub = syllabusData.subjects.find((s) => s.id === body.subjectId) ?? syllabusData.subjects[0];
    const id = crypto.randomUUID();
    db.sessions.unshift({
      id,
      user_id: user.id,
      subject_id: sub.id,
      subject_name: sub.name,
      started_at: body.startedAt,
      ended_at: body.endedAt,
      duration_seconds: sec,
    });
    touchStreak(db, user.id);
    let reward = null;
    if (sec >= 25 * 60) {
      reward = grantLocalReward(db, user.id, 'FOCUS_SESSION', 'Deep Focus', 'Completed focus session', 25, 6);
    }
    saveDb(db);
    return { id, durationSeconds: sec, reward } as T;
  }

  // Tasks (Free: 3 basic tasks; Pro: unlimited + JEE Topic linking)
  if (cleanPath === '/tasks/categories') {
    if (method === 'GET') {
      return { categories: db.categories.filter((c) => c.user_id === user.id) } as T;
    }
    if (method === 'POST') {
      const cat = {
        id: crypto.randomUUID(),
        user_id: user.id,
        name: String(body.name || 'General').trim(),
        color: String(body.color || '#A995E8'),
        created_at: new Date().toISOString(),
      };
      db.categories.push(cat);
      saveDb(db);
      return cat as T;
    }
  }

  if (cleanPath === '/tasks') {
    if (method === 'GET') {
      const mine = db.tasks.filter((t) => t.user_id === user.id);
      const today = new Date().toISOString().slice(0, 10);
      return {
        tasks: mine,
        summary: {
          total: mine.length,
          todayCount: mine.filter((t) => t.status !== 'COMPLETED' && t.dueDate === today).length,
          overdueCount: mine.filter((t) => t.status !== 'COMPLETED' && String(t.dueDate) < today).length,
          upcomingCount: mine.filter((t) => t.status !== 'COMPLETED' && String(t.dueDate) > today).length,
          completedCount: mine.filter((t) => t.status === 'COMPLETED').length,
          weeklyCompletionRate: mine.length > 0 ? Math.round((mine.filter((t) => t.status === 'COMPLETED').length / mine.length) * 100) : 0,
          categoryProgress: [],
        },
      } as T;
    }
    if (method === 'POST') {
      const mine = db.tasks.filter((t) => t.user_id === user.id);
      if (!premium && mine.filter((t) => t.status !== 'COMPLETED').length >= 5) {
        err(403, 'Free plan allows up to 5 active tasks. Unlock JEEmetry Premium (₹399).', 'PREMIUM_REQUIRED');
      }
      if (body.jeeTopicId && !premium) {
        err(403, 'Linking tasks to JEE Syllabus topics requires JEEmetry Premium (₹399).', 'PREMIUM_REQUIRED');
      }
      const id = crypto.randomUUID();
      let jeeTopicName = null;
      let jeeSubjectName = null;
      if (body.jeeTopicId) {
        for (const s of syllabusData.subjects) {
          for (const c of s.chapters) {
            const t = c.topics.find((x) => x.id === body.jeeTopicId);
            if (t) {
              jeeTopicName = t.name;
              jeeSubjectName = s.name;
            }
          }
        }
      }
      db.tasks.unshift({
        id,
        user_id: user.id,
        title: String(body.title || '').trim(),
        description: String(body.description || ''),
        categoryId: body.categoryId ?? null,
        jeeTopicId: body.jeeTopicId ?? null,
        jeeTopicName,
        jeeSubjectName,
        subjectLabel: String(body.subjectLabel || 'General'),
        topicLabel: String(body.topicLabel || ''),
        priority: body.priority || 'MEDIUM',
        sortOrder: 0,
        startDate: body.startDate || body.dueDate,
        dueDate: body.dueDate,
        recurrence: body.recurrence || 'NONE',
        estimatedMinutes: Number(body.estimatedMinutes || 30),
        actualMinutes: 0,
        checklist: body.checklist || [],
        progressPct: 0,
        status: 'TODO',
        notes: String(body.notes || ''),
        rewardGranted: false,
        completedAt: null,
      });
      saveDb(db);
      return { id } as T;
    }
  }

  const taskPatchMatch = cleanPath.match(/^\/tasks\/([^/]+)$/);
  if (taskPatchMatch) {
    const task = db.tasks.find((t) => t.id === taskPatchMatch[1] && t.user_id === user.id);
    if (!task) err(404, 'Task not found');
    if (method === 'DELETE') {
      db.tasks = db.tasks.filter((t) => t.id !== task.id);
      saveDb(db);
      return { deleted: true } as T;
    }
    if (method === 'PATCH') {
      const wasDone = task.status === 'COMPLETED';
      Object.assign(task, body);
      const nowDone = task.status === 'COMPLETED';
      let reward = null;
      if (!wasDone && nowDone && !task.rewardGranted) {
        task.rewardGranted = true;
        task.progressPct = 100;
        task.completedAt = new Date().toISOString();
        touchStreak(db, user.id);
        reward = grantLocalReward(db, user.id, 'TASK_COMPLETED', `Task: ${task.title}`, 'Completed task', 25, 8);
      }
      saveDb(db);
      return { id: task.id, status: task.status, progressPct: task.progressPct, reward, spawnedNextTaskId: null } as T;
    }
  }

  if (cleanPath === '/rewards') {
    return {
      xp: profile.xp,
      coins: profile.coins,
      streakDays: profile.streakDays,
      longestStreak: profile.longestStreak,
      profileTheme: profile.profileTheme,
      themes: [
        { id: 'VIOLET', label: 'Obsidian Violet (Default)', minXp: 0, unlocked: true },
        { id: 'MINT', label: 'Emerald Clay', minXp: 150, unlocked: profile.xp >= 150 },
        { id: 'GOLD', label: 'Gilded Onyx', minXp: 400, unlocked: profile.xp >= 400 },
      ],
      profileStats: {
        tasksCompleted: db.tasks.filter((t) => t.user_id === user.id && t.status === 'COMPLETED').length,
        challengesCompleted: db.challenges.filter((c) => c.user_id === user.id && c.status === 'COMPLETED').length,
        totalFocusHours: Number((db.sessions.filter((s) => s.user_id === user.id).reduce((a, b) => a + Number(b.duration_seconds), 0) / 3600).toFixed(1)),
        badgesEarned: 0,
        totalBadges: 14,
        monthlyConsistencyPct: profile.streakDays > 0 ? Math.min(100, profile.streakDays * 10) : 0,
      },
      history: db.rewardEvents.filter((r) => r.user_id === user.id),
      achievements: [],
    } as T;
  }

  if (cleanPath === '/rewards/notifications') {
    return { notifications: db.notifications.filter((n) => n.user_id === user.id) } as T;
  }

  if (cleanPath === '/rewards/journey' || cleanPath === '/rewards/journey-target') {
    const extProfile = profile as LocalProfile & {
      targetExamDate?: string;
      targetCollege?: string;
      targetPyqCount?: number;
      targetMockCount?: number;
    };
    if (cleanPath === '/rewards/journey-target' && method === 'PATCH') {
      const b = body as Record<string, unknown>;
      if (b.examTrack === 'JEE_MAIN' || b.examTrack === 'JEE_MAIN_ADVANCED') profile.examTrack = b.examTrack;
      if (typeof b.targetYear === 'number') profile.targetYear = b.targetYear;
      if (typeof b.targetExamDate === 'string') extProfile.targetExamDate = b.targetExamDate;
      if (typeof b.targetCollege === 'string') extProfile.targetCollege = b.targetCollege;
      if (typeof b.targetScoreOrPercentile === 'string') profile.targetScoreOrPercentile = b.targetScoreOrPercentile;
      if (typeof b.targetPyqCount === 'number') extProfile.targetPyqCount = b.targetPyqCount;
      if (typeof b.targetMockCount === 'number') extProfile.targetMockCount = b.targetMockCount;
      saveDb(db);
    }

    const userProg = db.topicProgress[user.id] || {};
    const targetExamDate = extProfile.targetExamDate || `${profile.targetYear}-01-25`;
    const targetPyqCount = Math.max(10, extProfile.targetPyqCount ?? 1000);
    const targetMockCount = Math.max(1, extProfile.targetMockCount ?? 25);
    const daysRemaining = Math.max(0, Math.ceil((Date.parse(targetExamDate) - Date.now()) / 86400_000));

    let totalTopics = 0;
    let masteredTopics = 0;
    let startedTopics = 0;
    let revisionRequiredTopics = 0;

    const subjectJourneys = syllabusData.subjects.map((s) => {
      let sTotal = 0;
      let sMastered = 0;
      let sRev = 0;
      let sAtt = 0;
      let sCor = 0;
      for (const c of s.chapters) {
        for (const t of c.topics) {
          sTotal += 1;
          totalTopics += 1;
          const p = userProg[t.id] as Record<string, unknown> | undefined;
          const st = String(p?.status || 'NOT_STARTED');
          if (st !== 'NOT_STARTED') startedTopics += 1;
          if (st === 'MASTERED') {
            sMastered += 1;
            masteredTopics += 1;
          }
          if (st === 'REVISION_REQUIRED') {
            sRev += 1;
            revisionRequiredTopics += 1;
          }
          sAtt += Number(p?.questionsAttempted || 0);
          sCor += Number(p?.correctAnswers || 0);
        }
      }
      return {
        id: s.id,
        code: s.code,
        name: s.name,
        totalTopics: sTotal,
        topicsMastered: sMastered,
        topicsRemaining: Math.max(0, sTotal - sMastered),
        pyqsSolved: sAtt,
        accuracyPct: sAtt > 0 ? Math.round((sCor / sAtt) * 100) : 0,
        revisionRequiredCount: sRev,
        revisionStatus: sMastered === 0 && sAtt === 0 ? 'Not started' : sRev > 0 ? `${sRev} due` : 'Up to date',
      };
    });

    const myAttempts = db.attempts.filter((a) => a.user_id === user.id);
    const pyqsSolved = myAttempts.length;
    const pyqsCorrect = myAttempts.filter((a) => Boolean(a.is_correct)).length;
    const overallAccuracyPct = pyqsSolved > 0 ? Math.round((pyqsCorrect / pyqsSolved) * 100) : 0;
    const focusHours = Number(
      (db.sessions.filter((s) => s.user_id === user.id).reduce((a, b) => a + Number(b.duration_seconds), 0) / 3600).toFixed(1),
    );
    const mockTestsCompleted = db.goals.filter((g) => g.user_id === user.id && g.metric_type === 'MOCK_TESTS' && g.status === 'COMPLETED').length;
    const activeRevisionGoals = db.goals.filter((g) => g.user_id === user.id && g.metric_type === 'CHAPTERS' && g.status === 'ACTIVE').length;
    const revisionGoalsCompleted = db.goals.filter((g) => g.user_id === user.id && g.metric_type === 'CHAPTERS' && g.status === 'COMPLETED').length;

    const syllabusMasteryPct = totalTopics > 0 ? Math.round((masteredTopics / totalTopics) * 100) : 0;
    const pyqPracticePct = Math.min(100, Math.round((pyqsSolved / targetPyqCount) * 100));
    const revisionCompletionPct = startedTopics === 0 ? 0 : Math.max(0, Math.round(((startedTopics - revisionRequiredTopics) / startedTopics) * 100));
    const mockPrepPct = Math.min(100, Math.round((mockTestsCompleted / targetMockCount) * 100));
    const overallPct = Math.round(syllabusMasteryPct * 0.4 + pyqPracticePct * 0.25 + revisionCompletionPct * 0.2 + mockPrepPct * 0.15);

    const foundationTarget = Math.max(3, Math.ceil(totalTopics * 0.15));
    const syllabusTarget = Math.max(1, Math.ceil(totalTopics * 0.8));
    const revTarget = Math.max(1, Math.ceil(totalTopics * 0.5));

    const stages = [
      { key: 'FOUNDATION_BUILDING', step: 1, title: 'Foundation Building', requiredConditions: `Start ${foundationTarget} topics, log 5 study hours, or solve 25 PYQs`, progressPct: Math.min(100, Math.max(Math.round((startedTopics / foundationTarget) * 100), Math.round((focusHours / 5) * 100), Math.round((pyqsSolved / 25) * 100))), isComplete: startedTopics >= foundationTarget || focusHours >= 5 || pyqsSolved >= 25, remainingText: startedTopics >= foundationTarget || focusHours >= 5 || pyqsSolved >= 25 ? 'Completed' : `Start ${Math.max(0, foundationTarget - startedTopics)} more topics` },
      { key: 'SYLLABUS_COMPLETION', step: 2, title: 'Syllabus Completion', requiredConditions: `Master ${syllabusTarget} of ${totalTopics} topics (80%)`, progressPct: Math.min(100, Math.round((masteredTopics / syllabusTarget) * 100)), isComplete: totalTopics > 0 && masteredTopics >= syllabusTarget, remainingText: masteredTopics >= syllabusTarget ? 'Completed' : `${Math.max(0, syllabusTarget - masteredTopics)} more topics to master` },
      { key: 'PYQ_MASTERY', step: 3, title: 'PYQ Mastery', requiredConditions: `Solve ${targetPyqCount} PYQs with 65%+ accuracy`, progressPct: pyqPracticePct, isComplete: pyqsSolved >= targetPyqCount && overallAccuracyPct >= 65, remainingText: pyqsSolved >= targetPyqCount && overallAccuracyPct >= 65 ? 'Completed' : `${Math.max(0, targetPyqCount - pyqsSolved)} more PYQs remaining` },
      { key: 'MOCK_PREPARATION', step: 4, title: 'Mock Test Preparation', requiredConditions: `Complete ${targetMockCount} mock test goals`, progressPct: mockPrepPct, isComplete: mockTestsCompleted >= targetMockCount, remainingText: mockTestsCompleted >= targetMockCount ? 'Completed' : `${Math.max(0, targetMockCount - mockTestsCompleted)} mock tests remaining` },
      { key: 'REVISION_COMPLETION', step: 5, title: 'Revision Completion', requiredConditions: `Master ${revTarget}+ topics, clear revision flags & finish 1+ revision goal`, progressPct: masteredTopics === 0 ? 0 : Math.min(100, Math.round((masteredTopics / revTarget) * 100)), isComplete: masteredTopics >= revTarget && revisionRequiredTopics === 0 && revisionGoalsCompleted >= 1, remainingText: masteredTopics >= revTarget && revisionRequiredTopics === 0 && revisionGoalsCompleted >= 1 ? 'Completed' : `${Math.max(0, revTarget - masteredTopics)} topics & revision goals left` },
      { key: 'FINAL_PREPARATION', step: 6, title: 'Final Preparation', requiredConditions: 'Reach 85%+ overall weighted preparation progress', progressPct: Math.min(100, Math.round((overallPct / 85) * 100)), isComplete: overallPct >= 85, remainingText: overallPct >= 85 ? 'Completed' : `${Math.max(0, 85 - overallPct)}% overall progress left` },
      { key: 'JEE_EXAMINATION', step: 7, title: 'JEE Examination', requiredConditions: `Target exam date: ${targetExamDate}`, progressPct: daysRemaining === 0 ? 100 : overallPct, isComplete: daysRemaining === 0 && overallPct >= 85, remainingText: daysRemaining === 0 ? 'Exam day reached' : `${daysRemaining} days remaining` },
    ];

    let foundCurrent = false;
    const milestones = stages.map((st, idx) => {
      let status: 'COMPLETED' | 'CURRENT' | 'UPCOMING' = 'UPCOMING';
      if (st.isComplete) status = 'COMPLETED';
      else if (!foundCurrent) { status = 'CURRENT'; foundCurrent = true; }
      return { ...st, status, completedAt: st.isComplete ? new Date().toISOString() : null, nextMilestoneTitle: stages[idx + 1]?.title ?? null };
    });
    const curStage = milestones.find((m) => m.status === 'CURRENT') ?? milestones[milestones.length - 1];

    return {
      destination: {
        studentName: profile.fullName,
        examTrack: profile.examTrack,
        targetYear: profile.targetYear,
        targetExamDate,
        targetCollege: extProfile.targetCollege ?? '',
        targetScoreOrPercentile: profile.targetScoreOrPercentile,
        targetPyqCount,
        targetMockCount,
        daysRemaining,
      },
      overallProgress: {
        overallPct,
        breakdown: [
          { label: 'Syllabus Mastery', weightPct: 40, scorePct: syllabusMasteryPct, detail: `${masteredTopics}/${totalTopics} topics` },
          { label: 'PYQ Practice', weightPct: 25, scorePct: pyqPracticePct, detail: `${pyqsSolved}/${targetPyqCount} PYQs` },
          { label: 'Revision Completion', weightPct: 20, scorePct: revisionCompletionPct, detail: `${revisionRequiredTopics} pending` },
          { label: 'Mock Test Prep', weightPct: 15, scorePct: mockPrepPct, detail: `${mockTestsCompleted}/${targetMockCount} mocks` },
        ],
      },
      milestones,
      distanceLeft: {
        topicsRemaining: Math.max(0, totalTopics - masteredTopics),
        chaptersNeedingImprovement: 0,
        pyqsRemaining: Math.max(0, targetPyqCount - pyqsSolved),
        revisionsPending: revisionRequiredTopics + activeRevisionGoals,
        mockTestsRemaining: Math.max(0, targetMockCount - mockTestsCompleted),
        weakChaptersCount: 0,
        weakChapters: [],
        nextMilestoneSummary: `${curStage.title}: ${curStage.remainingText}`,
      },
      subjectJourneys,
      personalMilestones: [
        { id: 'ach-pyq-100', code: 'FIRST_100_PYQS', title: 'First 100 PYQs Solved', description: 'Solve 100 JEE previous-year questions.', category: 'PRACTICE', rarity: 'RARE', unlockCondition: 'Solve 100 PYQs', unlockedAt: pyqsSolved >= 100 ? new Date().toISOString() : null },
        { id: 'ach-chapter-master-10', code: 'CHAPTER_MASTER_10', title: 'First 10 Mastered Topics', description: 'Master 10 syllabus topics.', category: 'MASTERY', rarity: 'EPIC', unlockCondition: 'Master 10 topics', unlockedAt: masteredTopics >= 10 ? new Date().toISOString() : null },
        { id: 'ach-first-mock', code: 'FIRST_MOCK_TEST', title: 'First Full-Length Mock Test', description: 'Complete your first mock test goal.', category: 'MOCK', rarity: 'RARE', unlockCondition: 'Complete 1 mock test goal', unlockedAt: mockTestsCompleted >= 1 ? new Date().toISOString() : null },
        { id: 'ach-focus-100h', code: 'FIRST_100_HOURS', title: 'First 100 Study Hours', description: 'Accumulate 100 hours of deep focus study.', category: 'FOCUS', rarity: 'LEGENDARY', unlockCondition: 'Log 100 study hours', unlockedAt: focusHours >= 100 ? new Date().toISOString() : null },
      ],
      recentTimeline: db.rewardEvents.filter((r) => r.user_id === user.id),
      nextStep: {
        title: masteredTopics < totalTopics ? 'Complete Your Next Syllabus Topic' : 'Practice Targeted PYQs',
        reason: `You have mastered ${masteredTopics} of ${totalTopics} topics and solved ${pyqsSolved} PYQs.`,
        actionLabel: masteredTopics < totalTopics ? 'Open Subjects' : 'Open PYQ Practice',
        actionPath: masteredTopics < totalTopics ? '/syllabus' : '/pyq',
      },
      stats: { streakDays: profile.streakDays, longestStreak: profile.longestStreak, focusHours, pyqsSolved, overallAccuracyPct },
    } as T;
  }

  if (
    cleanPath.startsWith('/workspace') &&
    !cleanPath.startsWith('/workspace/mistakes') &&
    !cleanPath.startsWith('/workspace/notes') &&
    !cleanPath.startsWith('/workspace/dependencies') &&
    !cleanPath.startsWith('/workspace/tests')
  ) {
    return handleWorkspaceFallback(
      cleanPath,
      method,
      body,
      user.id,
      (db.topicProgress[user.id] ?? {}) as Record<string, { status?: string }>,
    ) as T;
  }

  if (cleanPath === '/goals') {
    if (method === 'GET') {
      const mine = db.goals.filter((g) => g.user_id === user.id);
      return {
        goals: mine,
        summary: {
          total: mine.length,
          active: mine.filter((g) => g.status === 'ACTIVE').length,
          completed: mine.filter((g) => g.status === 'COMPLETED').length,
          missed: 0,
          weeklyCompletionRate: 0,
        },
      } as T;
    }
    if (method === 'POST') {
      const mine = db.goals.filter((g) => g.user_id === user.id && g.status === 'ACTIVE');
      if (!premium && mine.length >= 3) {
        err(403, 'Free plan allows up to 3 active study goals. Unlock JEEmetry Premium (₹399).', 'PREMIUM_REQUIRED');
      }
      const id = crypto.randomUUID();
      db.goals.unshift({ id, user_id: user.id, ...body, currentValue: 0, status: 'ACTIVE', createdAt: new Date().toISOString() });
      saveDb(db);
      return { id } as T;
    }
  }

  // Pro-gated endpoints
  if (!premium) {
    err(403, 'JEEmetry Premium (₹399 one-time) is required for this feature.', 'PREMIUM_REQUIRED');
  }

  if (cleanPath === '/syllabus') {
    const userProg = db.topicProgress[user.id] || {};
    const subjects = syllabusData.subjects.map((s) => {
      const chapters = s.chapters.map((c) => {
        const topics = c.topics.map((t) => ({
          ...t,
          chapterId: c.id,
          progress: userProg[t.id] || {
            status: 'NOT_STARTED',
            completionPct: 0,
            checklistDone: [],
            questionsAttempted: 0,
            correctAnswers: 0,
            accuracyPct: 0,
            timeSpentSeconds: 0,
            lastStudiedAt: null,
            challengeUnlockedAt: null,
          },
        }));
        const masteredTopics = topics.filter((t) => t.progress.status === 'MASTERED').length;
        const completionPct =
          topics.length > 0
            ? Math.round(topics.reduce((a, t) => a + Number(t.progress.completionPct || 0), 0) / topics.length)
            : 0;
        return {
          ...c,
          completionPct,
          masteredTopics,
          totalTopics: topics.length,
          topics,
        };
      });
      const allTopics = chapters.flatMap((c) => c.topics);
      const masteredTopics = allTopics.filter((t) => t.progress.status === 'MASTERED').length;
      const completionPct =
        allTopics.length > 0
          ? Math.round(allTopics.reduce((a, t) => a + Number(t.progress.completionPct || 0), 0) / allTopics.length)
          : 0;
      return {
        ...s,
        completionPct,
        masteredTopics,
        totalTopics: allTopics.length,
        chapters,
      };
    });
    return { subjects } as T;
  }

  // Single topic lookup, progress update, and 2-PYQ challenge in localFallback
  const topicMatch = cleanPath.match(/^\/syllabus\/topics\/([^/]+)(\/progress|\/challenge\/start|\/challenge\/submit)?$/);
  if (topicMatch) {
    let decodedId = topicMatch[1];
    try {
      decodedId = decodeURIComponent(topicMatch[1]);
    } catch {
      // keep raw
    }
    const targetLower = decodedId.trim().toLowerCase();
    const targetSlug = targetLower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    let foundSubject: (typeof syllabusData.subjects)[number] | null = null;
    let foundChapter: (typeof syllabusData.subjects)[number]['chapters'][number] | null = null;
    let foundTopic: (typeof syllabusData.subjects)[number]['chapters'][number]['topics'][number] | null = null;

    for (const s of syllabusData.subjects) {
      for (const c of s.chapters) {
        for (const t of c.topics) {
          const tSlug = t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          if (
            t.id.toLowerCase() === targetLower ||
            t.name.toLowerCase() === targetLower ||
            tSlug === targetSlug
          ) {
            foundSubject = s;
            foundChapter = c;
            foundTopic = t;
            break;
          }
        }
        if (foundTopic) break;
      }
      if (foundTopic) break;
    }

    if (!foundTopic || !foundChapter || !foundSubject) {
      err(404, 'Topic not found');
    }

    const userProg = db.topicProgress[user.id] || (db.topicProgress[user.id] = {});
    const curProg = (userProg[foundTopic.id] as Record<string, unknown> | undefined) || {
      status: 'NOT_STARTED',
      completionPct: 0,
      checklistDone: [],
      questionsAttempted: 0,
      correctAnswers: 0,
      accuracyPct: 0,
      timeSpentSeconds: 0,
      lastStudiedAt: null,
      challengeUnlockedAt: null,
    };

    const subRoute = topicMatch[2] || '';
    if (!subRoute && method === 'GET') {
      const attempts = db.attempts.filter((a) => a.user_id === user.id && a.topic_id === foundTopic.id);
      return {
        topic: {
          ...foundTopic,
          chapterId: foundChapter.id,
          chapterName: foundChapter.name,
          subjectId: foundSubject.id,
          subjectName: foundSubject.name,
          subjectCode: foundSubject.code,
          progress: curProg,
        },
        attempts,
      } as T;
    }

    if (subRoute === '/progress' && method === 'PATCH') {
      const b = body as { checklistDone?: number[]; status?: string };
      const checklistDone = Array.isArray(b.checklistDone)
        ? b.checklistDone
        : (curProg.checklistDone as number[]) || [];
      const totalChecklist = Math.max(1, foundTopic.checklist.length);
      const nextStatus =
        b.status ||
        (checklistDone.length > 0 && curProg.status === 'NOT_STARTED'
          ? 'LEARNING'
          : (curProg.status as string));
      const completionPct =
        nextStatus === 'MASTERED'
          ? 100
          : Math.min(90, Math.round((checklistDone.length / totalChecklist) * 80));
      userProg[foundTopic.id] = {
        ...curProg,
        checklistDone,
        status: nextStatus,
        completionPct,
        lastStudiedAt: new Date().toISOString(),
      };
      saveDb(db);
      return { progress: userProg[foundTopic.id] } as T;
    }

    if (subRoute === '/challenge/start' && method === 'POST') {
      const b = body as { excludeQuestionIds?: string[] };
      const excl = new Set(b.excludeQuestionIds ?? []);
      const allQ = getAllQuestions(db);
      let pool = allQ.filter((q) => q.topicId === foundTopic.id && !excl.has(q.id));
      if (pool.length < 2) {
        pool = allQ.filter((q) => q.topicId.startsWith(foundSubject.id) && !excl.has(q.id));
      }
      if (pool.length < 2) pool = allQ.slice(0, 2);
      return { questions: pool.slice(0, 2) } as T;
    }

    if (subRoute === '/challenge/submit' && method === 'POST') {
      const b = body as { answers: Array<{ questionId: string; studentAnswer: string; timeTakenSeconds: number }> };
      const allQ = getAllQuestions(db);
      const results = (b.answers ?? []).map((ans) => {
        const q = allQ.find((x) => x.id === ans.questionId) || allQ[0];
        const isCorrect =
          ans.studentAnswer.trim().toLowerCase() === String(q?.correctAnswer ?? '').trim().toLowerCase();
        db.attempts.push({
          id: crypto.randomUUID(),
          user_id: user.id,
          question_id: ans.questionId,
          topic_id: foundTopic.id,
          student_answer: ans.studentAnswer,
          correct_answer: q?.correctAnswer ?? '',
          is_correct: isCorrect ? 1 : 0,
          time_taken_seconds: ans.timeTakenSeconds,
          attempt_number: 1,
          created_at: new Date().toISOString(),
        });
        return {
          questionId: ans.questionId,
          studentAnswer: ans.studentAnswer,
          correctAnswer: String(q?.correctAnswer ?? ''),
          isCorrect,
          explanation: String(q?.explanation ?? ''),
          attemptNumber: 1,
          timeTakenSeconds: ans.timeTakenSeconds,
        };
      });
      const correctCount = results.filter((r) => r.isCorrect).length;
      const passed = correctCount >= 2;
      const prevAtt = Number(curProg.questionsAttempted || 0);
      const prevCor = Number(curProg.correctAnswers || 0);
      const nextAtt = prevAtt + results.length;
      const nextCor = prevCor + correctCount;
      userProg[foundTopic.id] = {
        ...curProg,
        status: passed ? 'MASTERED' : 'PRACTICING',
        completionPct: passed ? 100 : Math.max(Number(curProg.completionPct || 0), 60),
        questionsAttempted: nextAtt,
        correctAnswers: nextCor,
        accuracyPct: nextAtt > 0 ? Math.round((nextCor / nextAtt) * 100) : 0,
        lastStudiedAt: new Date().toISOString(),
        challengeUnlockedAt: passed ? new Date().toISOString() : curProg.challengeUnlockedAt,
      };
      saveDb(db);
      return { passed, correctCount, results, reward: null } as T;
    }
  }

  if (cleanPath === '/questions') {
    const allQ = getAllQuestions(db);
    const subId = query.get('subjectId');
    const chapId = query.get('chapterId');
    const exType = query.get('examType');
    const exYear = query.get('examYear');
    const diff = query.get('difficulty');
    const search = (query.get('search') || '').trim().toLowerCase();

    const topicToChapter = new Map<string, string>();
    const topicToSubject = new Map<string, string>();
    for (const s of syllabusData.subjects) {
      for (const c of s.chapters) {
        for (const t of c.topics) {
          topicToChapter.set(t.id, c.id);
          topicToSubject.set(t.id, s.id);
        }
      }
    }

    const filtered = allQ.filter((q) => {
      if (subId && topicToSubject.get(q.topicId) !== subId) return false;
      if (chapId && topicToChapter.get(q.topicId) !== chapId) return false;
      if (exType && q.examType !== exType) return false;
      if (exYear && String(q.examYear ?? '') !== exYear) return false;
      if (diff && q.difficulty !== diff) return false;
      if (search && !q.prompt.toLowerCase().includes(search)) return false;
      return true;
    });
    return { questions: filtered.slice(0, 400) } as T;
  }

  const qAttemptMatch = cleanPath.match(/^\/questions\/([^/]+)\/attempt$/);
  if (qAttemptMatch && method === 'POST') {
    const qId = decodeURIComponent(qAttemptMatch[1]);
    const b = body as { studentAnswer?: string; timeTakenSeconds?: number };
    const studentAnswer = String(b.studentAnswer ?? '').trim();
    const allQ = getAllQuestions(db);
    const q = allQ.find((item) => item.id === qId);
    if (!q) err(404, 'Question not found');

    const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
    let isCorrect = norm(studentAnswer) === norm(String(q.correctAnswer));
    if (!isCorrect && q.questionType === 'NUMERICAL') {
      const a = Number(norm(studentAnswer));
      const c = Number(norm(String(q.correctAnswer)));
      if (!Number.isNaN(a) && !Number.isNaN(c)) {
        isCorrect = Math.abs(a - c) <= 0.01;
      }
    }

    const prevCount = db.attempts.filter((a) => a.user_id === user.id && a.question_id === qId).length;
    db.attempts.push({
      id: crypto.randomUUID(),
      user_id: user.id,
      question_id: qId,
      topic_id: q.topicId,
      context: 'PRACTICE',
      student_answer: studentAnswer,
      correct_answer: String(q.correctAnswer),
      is_correct: isCorrect ? 1 : 0,
      time_taken_seconds: Number(b.timeTakenSeconds ?? 45),
      attempt_number: prevCount + 1,
      created_at: new Date().toISOString(),
    });

    const userProg = db.topicProgress[user.id] || (db.topicProgress[user.id] = {});
    const curProg = (userProg[q.topicId] as Record<string, unknown> | undefined) || {
      status: 'PRACTICING',
      completionPct: 20,
      checklistDone: [],
      questionsAttempted: 0,
      correctAnswers: 0,
      accuracyPct: 0,
      timeSpentSeconds: 0,
      lastStudiedAt: null,
      challengeUnlockedAt: null,
    };
    const nextAtt = Number(curProg.questionsAttempted || 0) + 1;
    const nextCor = Number(curProg.correctAnswers || 0) + (isCorrect ? 1 : 0);
    userProg[q.topicId] = {
      ...curProg,
      questionsAttempted: nextAtt,
      correctAnswers: nextCor,
      accuracyPct: Math.round((nextCor / nextAtt) * 100),
      lastStudiedAt: new Date().toISOString(),
    };
    touchStreak(db, user.id);
    saveDb(db);

    return {
      isCorrect,
      correctAnswer: String(q.correctAnswer),
      explanation: String(q.explanation || ''),
      unlockedAchievements: [],
    } as T;
  }

  const qBookmarkMatch = cleanPath.match(/^\/questions\/([^/]+)\/bookmark$/);
  if (qBookmarkMatch && method === 'POST') {
    const qId = decodeURIComponent(qBookmarkMatch[1]);
    const list = db.bookmarks[user.id] || (db.bookmarks[user.id] = []);
    const idx = list.indexOf(qId);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(qId);
    saveDb(db);
    return { bookmarked: idx < 0 } as T;
  }

  if (cleanPath === '/challenges') {
    if (method === 'GET') {
      return { challenges: db.challenges.filter((c) => c.user_id === user.id), templates: [] } as T;
    }
    if (method === 'POST') {
      const id = crypto.randomUUID();
      const today = new Date().toISOString().slice(0, 10);
      db.challenges.unshift({ id, user_id: user.id, ...body, currentValue: 0, startDate: today, endDate: today, status: 'ACTIVE' });
      saveDb(db);
      return { id } as T;
    }
  }

  if (cleanPath === '/analytics/overview') {
    const userProg = db.topicProgress[user.id] || {};
    const allTopics = syllabusData.subjects.flatMap((s) => s.chapters.flatMap((c) => c.topics));
    const masteredCount = allTopics.filter((t) => userProg[t.id]?.status === 'MASTERED').length;
    const syllabusPct = allTopics.length > 0 ? Math.round((masteredCount / allTopics.length) * 100) : 0;
    const uAttempts = db.attempts.filter((a) => a.user_id === user.id);
    const uCorrect = uAttempts.filter((a) => a.is_correct).length;
    const accuracyPct = uAttempts.length > 0 ? Math.round((uCorrect / uAttempts.length) * 100) : 0;
    const uGoals = db.goals.filter((g) => g.user_id === user.id);
    const doneGoals = uGoals.filter((g) => g.status === 'COMPLETED').length;
    const goalCompletionPct = uGoals.length > 0 ? Math.round((doneGoals / uGoals.length) * 100) : 0;
    const consistencyPct = Math.min(100, profile.streakDays * 15);
    const score = Math.round(syllabusPct * 0.4 + accuracyPct * 0.3 + goalCompletionPct * 0.15 + consistencyPct * 0.15);
    return {
      healthScore: {
        score,
        formula: '40% Syllabus Completion + 30% Question Accuracy + 15% Goal Completion + 15% 7-Day Study Consistency',
        breakdown: { syllabusPct, accuracyPct, goalCompletionPct, consistencyPct },
      },
      totals: {
        questionsAttempted: db.attempts.filter((a) => a.user_id === user.id).length,
        correctAnswers: db.attempts.filter((a) => a.user_id === user.id && a.is_correct).length,
        incorrectAnswers: 0,
        accuracyPct: 0,
        avgTimePerQuestionSeconds: 0,
        totalFocusSeconds: db.sessions.filter((s) => s.user_id === user.id).reduce((a, b) => a + Number(b.duration_seconds), 0),
        streakDays: profile.streakDays,
        xp: profile.xp,
        coins: profile.coins,
        goalCompletionPct: 0,
      },
      subjects: syllabusData.subjects.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        completionPct: 0,
        masteredTopics: 0,
        totalTopics: s.chapters.reduce((a, c) => a + c.topics.length, 0),
        attempted: 0,
        correct: 0,
        accuracyPct: 0,
        timeSpentSeconds: 0,
      })),
      chapters: [],
      strongestChapters: [],
      weakestChapters: [],
      topicsRequiringRevision: [],
      dailyTrend: [],
      recommendations: ['Start a focus session or complete a syllabus topic to build your analytics.'],
    } as T;
  }

  if (cleanPath.startsWith('/workspace')) {
    return handleWorkspaceFallback(
      cleanPath,
      method,
      body,
      user.id,
      (db.topicProgress[user.id] ?? {}) as Record<string, { status?: string }>,
    ) as T;
  }

  if (cleanPath.startsWith('/intelligence')) {
    return handleIntelligenceFallback(cleanPath, method, body, user.id, db, () => saveDb(db)) as T;
  }

  if (cleanPath.startsWith('/planner')) {
    return handlePlannerFallback(cleanPath, method, body, user.id, db) as T;
  }

  return {} as T;
}
