import syllabusData from '../../../data/syllabus/jee-syllabus.json';
import questionsData from '../../../data/questions/starter-questions.json';

const STORE_KEY = 'jeemetry_local_db_v1';
const ADMIN_KEY_DEFAULT = 'jeetracker-admin-2026';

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

function isPremiumUser(db: LocalDb, userId: string): boolean {
  return db.entitlements.some((e) => e.user_id === userId && e.status === 'ACTIVE');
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
  adminKey?: string,
): Promise<T> {
  const db = loadDb();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
  const [cleanPath, queryStr] = path.split('?');
  const query = new URLSearchParams(queryStr || '');

  // Admin routes
  if (cleanPath.startsWith('/admin')) {
    if (cleanPath === '/admin/verify-key' && method === 'POST') {
      if (body.key !== ADMIN_KEY_DEFAULT) err(401, 'Invalid admin secret key');
      return { ok: true } as T;
    }
    if (adminKey !== ADMIN_KEY_DEFAULT) err(401, 'Invalid admin secret key');

    if (cleanPath === '/admin/overview') {
      return {
        upiId: '9644570828@fam',
        priceInr: 99,
        totalUsers: db.users.length,
        activePro: new Set(db.entitlements.filter((e) => e.status === 'ACTIVE').map((e) => e.user_id)).size,
        pendingPayments: db.entitlements.filter((e) => e.status === 'PENDING').length,
        totalRevenueInr: db.entitlements
          .filter((e) => e.status === 'ACTIVE')
          .reduce((a, b) => a + b.amount_inr, 0),
        totalTasks: db.tasks.length,
        totalAttempts: db.attempts.length,
      } as T;
    }
    if (cleanPath === '/admin/payments') {
      const payments = db.entitlements.map((e) => {
        const u = db.users.find((x) => x.id === e.user_id);
        const p = db.profiles[e.user_id];
        return { ...e, email: u?.email ?? '', full_name: p?.fullName ?? null };
      });
      return { payments } as T;
    }
    const payMatch = cleanPath.match(/^\/admin\/payments\/([^/]+)\/(approve|reject)$/);
    if (payMatch && method === 'POST') {
      const ent = db.entitlements.find((e) => e.id === payMatch[1]);
      if (!ent) err(404, 'Payment not found');
      ent.status = payMatch[2] === 'approve' ? 'ACTIVE' : 'REVOKED';
      ent.verified_at = new Date().toISOString();
      saveDb(db);
      return { ok: true, id: ent.id } as T;
    }
    if (cleanPath === '/admin/users') {
      const users = db.users.map((u) => {
        const p = db.profiles[u.id];
        return {
          id: u.id,
          email: u.email,
          full_name: p?.fullName ?? null,
          xp: p?.xp ?? 0,
          coins: p?.coins ?? 0,
          streak_days: p?.streakDays ?? 0,
          is_premium: isPremiumUser(db, u.id) ? 1 : 0,
          active_devices: 1,
          created_at: u.created_at,
        };
      });
      return { users } as T;
    }
    const usrMatch = cleanPath.match(/^\/admin\/users\/([^/]+)\/(grant-pro|revoke-pro)$/);
    if (usrMatch && method === 'POST') {
      const uid = usrMatch[1];
      if (usrMatch[2] === 'grant-pro') {
        db.entitlements.push({
          id: crypto.randomUUID(),
          user_id: uid,
          plan_code: 'PRO_LIFETIME',
          provider: 'ADMIN_GRANT',
          utr_number: 'ADMIN',
          payer_upi: '',
          amount_inr: 99,
          status: 'ACTIVE',
          purchased_at: new Date().toISOString(),
          verified_at: new Date().toISOString(),
          admin_note: 'Granted via Admin Panel',
        });
      } else {
        db.entitlements.forEach((e) => {
          if (e.user_id === uid && e.status === 'ACTIVE') e.status = 'REVOKED';
        });
      }
      saveDb(db);
      return { ok: true } as T;
    }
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

  if (cleanPath === '/auth/onboarding' && method === 'PATCH') {
    Object.assign(profile, {
      fullName: body.fullName ?? profile.fullName,
      examTrack: body.examTrack ?? profile.examTrack,
      targetYear: Number(body.targetYear ?? profile.targetYear),
      prepLevel: body.prepLevel ?? profile.prepLevel,
      dailyHours: Number(body.dailyHours ?? profile.dailyHours),
      targetScoreOrPercentile: body.targetScoreOrPercentile ?? profile.targetScoreOrPercentile,
      onboardingCompleted: true,
    });
    saveDb(db);
    return { user: { id: user.id, email: user.email, created_at: user.created_at }, profile, isPremium: premium } as T;
  }

  // Licensing & UPI
  if (cleanPath === '/licensing/status') {
    const ent = db.entitlements.find((e) => e.user_id === user.id && e.status === 'ACTIVE') ?? null;
    const pending = db.entitlements.find((e) => e.user_id === user.id && e.status === 'PENDING') ?? null;
    const upiId = '9644570828@fam';
    const upiPayUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent('JEE Tracker')}&am=99&cu=INR&tn=${encodeURIComponent(`JEEPro-${user.id.slice(0, 8)}`)}`;
    return {
      isPremium: Boolean(ent),
      entitlement: ent,
      pendingRequest: pending,
      priceInr: 99,
      currency: 'INR',
      upiId,
      upiPayUri,
      maxDevices: 2,
      activeDeviceCount: 1,
      devices: [{ id: 'local-dev', device_id: 'browser', device_name: 'This Browser', platform: 'WEB', last_seen_at: new Date().toISOString() }],
      paymentGatewayConfigured: false,
    } as T;
  }

  if (cleanPath === '/licensing/upi-submit' && method === 'POST') {
    const utr = String(body.utrNumber || '').trim().toUpperCase();
    if (utr.length < 8) err(400, 'Enter a valid UTR / Transaction ID');
    const id = crypto.randomUUID();
    db.entitlements.push({
      id,
      user_id: user.id,
      plan_code: 'PRO_LIFETIME',
      provider: 'UPI_DIRECT',
      utr_number: utr,
      payer_upi: String(body.payerUpi || ''),
      amount_inr: 99,
      status: 'PENDING',
      purchased_at: new Date().toISOString(),
      verified_at: null,
      admin_note: null,
    });
    saveDb(db);
    return {
      id,
      status: 'PENDING',
      utrNumber: utr,
      message: 'UPI payment submitted. Approve it in /__admin-vault to unlock Pro.',
    } as T;
  }

  if (cleanPath === '/licensing/restore' && method === 'POST') {
    const ent = db.entitlements.find((e) => e.user_id === user.id && e.status === 'ACTIVE');
    if (!ent) err(404, 'No active purchase entitlement found yet.');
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
      if (!premium && mine.filter((t) => t.status !== 'COMPLETED').length >= 3) {
        err(403, 'Free tier allows up to 3 active tasks. Upgrade to Pro (₹99).', 'PREMIUM_REQUIRED');
      }
      if (body.jeeTopicId && !premium) {
        err(403, 'Linking tasks to JEE Syllabus topics requires Pro (₹99).', 'PREMIUM_REQUIRED');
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

  // Pro-gated endpoints
  if (!premium) {
    err(403, 'This feature requires a ₹99 Pro license. Upgrade in Settings & License.', 'PREMIUM_REQUIRED');
  }

  if (cleanPath === '/syllabus') {
    const userProg = db.topicProgress[user.id] || {};
    const subjects = syllabusData.subjects.map((s) => ({
      ...s,
      completionPct: 0,
      masteredTopics: 0,
      totalTopics: s.chapters.reduce((a, c) => a + c.topics.length, 0),
      chapters: s.chapters.map((c) => ({
        ...c,
        completionPct: 0,
        masteredTopics: 0,
        totalTopics: c.topics.length,
        topics: c.topics.map((t) => ({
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
        })),
      })),
    }));
    return { subjects } as T;
  }

  if (cleanPath === '/questions') {
    const allQ = getAllQuestions(db);
    const subId = query.get('subjectId');
    const filtered = subId
      ? allQ.filter((q) => q.topicId.startsWith(subId))
      : allQ;
    return { questions: filtered.slice(0, 60) } as T;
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
      const id = crypto.randomUUID();
      db.goals.unshift({ id, user_id: user.id, ...body, currentValue: 0, status: 'ACTIVE', createdAt: new Date().toISOString() });
      saveDb(db);
      return { id } as T;
    }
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
    return {
      healthScore: {
        score: Math.min(100, profile.streakDays * 10),
        formula: '40% Syllabus Completion + 30% Question Accuracy + 15% Goal Completion + 15% 7-Day Study Consistency',
        breakdown: { syllabusPct: 0, accuracyPct: 0, goalCompletionPct: 0, consistencyPct: Math.min(100, profile.streakDays * 15) },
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

  return {} as T;
}
