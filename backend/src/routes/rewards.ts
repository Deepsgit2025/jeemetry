import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requirePremium, type AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateAchievements } from '../services/rewards.js';

export const rewardsRouter = Router();
rewardsRouter.use(requireAuth);

const THEME_REQUIREMENTS: Record<string, { label: string; minXp: number }> = {
  VIOLET: { label: 'Obsidian Violet (Default)', minXp: 0 },
  MINT: { label: 'Emerald Clay', minXp: 150 },
  GOLD: { label: 'Gilded Onyx', minXp: 400 },
  AURORA: { label: 'Royal Slate', minXp: 800 },
};

rewardsRouter.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.userId!;

  evaluateAchievements(userId);

  const profile = db
    .prepare(
      'SELECT xp, coins, streak_days, longest_streak, profile_theme, last_study_date FROM profiles WHERE user_id = ?',
    )
    .get(userId) as
    | {
        xp: number;
        coins: number;
        streak_days: number;
        longest_streak: number;
        profile_theme: string;
        last_study_date: string | null;
      }
    | undefined;

  const history = db
    .prepare(
      `SELECT id, event_type, title, description, xp_delta, coins_delta, metadata_json, created_at
       FROM reward_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(userId);

  const achievements = db
    .prepare(
      `SELECT a.*, ua.unlocked_at
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       ORDER BY ua.unlocked_at IS NULL, a.xp_reward ASC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const tasksCompleted = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM tasks WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const challengesCompleted = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM challenges WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;

  const focusSeconds = (
    db
      .prepare(`SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions WHERE user_id = ?`)
      .get(userId) as { total: number }
  ).total;

  const cutoff30 = new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
  const activeDays30 = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT day) as cnt FROM (
           SELECT substr(COALESCE(completed_at, updated_at), 1, 10) as day FROM tasks WHERE user_id = ? AND status = 'COMPLETED'
           UNION
           SELECT substr(started_at, 1, 10) as day FROM study_sessions WHERE user_id = ?
           UNION
           SELECT substr(created_at, 1, 10) as day FROM question_attempts WHERE user_id = ?
         ) WHERE day >= ?`,
      )
      .get(userId, userId, userId, cutoff30) as { cnt: number }
  ).cnt;

  const xp = profile?.xp ?? 0;
  const themes = Object.entries(THEME_REQUIREMENTS).map(([id, cfg]) => ({
    id,
    label: cfg.label,
    minXp: cfg.minXp,
    unlocked: xp >= cfg.minXp,
  }));

  res.json({
    xp,
    coins: profile?.coins ?? 0,
    streakDays: profile?.streak_days ?? 0,
    longestStreak: profile?.longest_streak ?? 0,
    profileTheme: profile?.profile_theme ?? 'VIOLET',
    themes,
    lastStudyDate: profile?.last_study_date ?? null,
    profileStats: {
      tasksCompleted,
      challengesCompleted,
      totalFocusHours: Number((focusSeconds / 3600).toFixed(1)),
      badgesEarned: achievements.filter((a) => Boolean(a.unlocked_at)).length,
      totalBadges: achievements.length,
      monthlyConsistencyPct: Math.round((activeDays30 / 30) * 100),
    },
    history,
    achievements: achievements.map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      description: a.description,
      category: a.category,
      icon: a.icon,
      rarity: a.rarity ?? 'COMMON',
      unlockCondition: a.unlock_condition ?? a.description,
      xpReward: a.xp_reward,
      coinsReward: a.coins_reward,
      unlockedAt: a.unlocked_at ?? null,
    })),
  });
});

rewardsRouter.patch('/theme', requirePremium, (req: AuthenticatedRequest, res) => {
  const schema = z.object({ theme: z.enum(['VIOLET', 'MINT', 'GOLD', 'AURORA']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid theme' });
    return;
  }

  const db = getDb();
  const profile = db
    .prepare('SELECT xp FROM profiles WHERE user_id = ?')
    .get(req.userId!) as { xp: number } | undefined;

  const reqXp = THEME_REQUIREMENTS[parsed.data.theme].minXp;
  if ((profile?.xp ?? 0) < reqXp) {
    res.status(403).json({ error: `Requires ${reqXp} XP to unlock this profile theme.` });
    return;
  }

  db.prepare('UPDATE profiles SET profile_theme = ?, updated_at = ? WHERE user_id = ?').run(
    parsed.data.theme,
    new Date().toISOString(),
    req.userId!,
  );

  res.json({ profileTheme: parsed.data.theme });
});

rewardsRouter.get('/notifications', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, title, body, kind, is_read, created_at
       FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`,
    )
    .all(req.userId!);
  res.json({ notifications: rows });
});

rewardsRouter.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.userId!);
  res.json({ success: true });
});

function buildJourneyPayload(userId: string) {
  const db = getDb();
  evaluateAchievements(userId);

  const profile = db
    .prepare(
      `SELECT full_name, exam_track, target_year, daily_hours, target_score_or_percentile,
              target_exam_date, target_college, target_pyq_count, target_mock_count,
              xp, coins, streak_days, longest_streak
       FROM profiles WHERE user_id = ?`,
    )
    .get(userId) as
    | {
        full_name: string;
        exam_track: 'JEE_MAIN' | 'JEE_MAIN_ADVANCED';
        target_year: number;
        daily_hours: number;
        target_score_or_percentile: string;
        target_exam_date: string | null;
        target_college: string;
        target_pyq_count: number;
        target_mock_count: number;
        xp: number;
        coins: number;
        streak_days: number;
        longest_streak: number;
      }
    | undefined;

  const targetYear = profile?.target_year ?? 2027;
  const targetExamDate = profile?.target_exam_date || `${targetYear}-01-25`;
  const targetPyqCount = Math.max(10, profile?.target_pyq_count ?? 1000);
  const targetMockCount = Math.max(1, profile?.target_mock_count ?? 25);
  const msLeft = Date.parse(targetExamDate) - Date.now();
  const daysRemaining = Number.isFinite(msLeft) ? Math.max(0, Math.ceil(msLeft / 86400_000)) : 0;

  const topicStats = db
    .prepare(
      `SELECT COUNT(*) as total_topics,
              SUM(CASE WHEN utp.status = 'MASTERED' THEN 1 ELSE 0 END) as mastered_topics,
              SUM(CASE WHEN COALESCE(utp.status, 'NOT_STARTED') != 'NOT_STARTED' THEN 1 ELSE 0 END) as started_topics,
              SUM(CASE WHEN utp.status = 'REVISION_REQUIRED' THEN 1 ELSE 0 END) as revision_required_topics
       FROM topics t
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?`,
    )
    .get(userId) as {
    total_topics: number;
    mastered_topics: number | null;
    started_topics: number | null;
    revision_required_topics: number | null;
  };

  const totalTopics = topicStats.total_topics ?? 0;
  const masteredTopics = topicStats.mastered_topics ?? 0;
  const startedTopics = topicStats.started_topics ?? 0;
  const revisionRequiredTopics = topicStats.revision_required_topics ?? 0;

  const attemptStats = db
    .prepare(
      `SELECT COUNT(*) as total, COALESCE(SUM(is_correct), 0) as correct
       FROM question_attempts WHERE user_id = ?`,
    )
    .get(userId) as { total: number; correct: number };

  const pyqsSolved = attemptStats.total ?? 0;
  const overallAccuracyPct =
    pyqsSolved > 0 ? Math.round((attemptStats.correct / pyqsSolved) * 100) : 0;

  const focusSeconds = (
    db
      .prepare(`SELECT COALESCE(SUM(duration_seconds), 0) as total FROM study_sessions WHERE user_id = ?`)
      .get(userId) as { total: number }
  ).total;
  const focusHours = Number((focusSeconds / 3600).toFixed(1));

  const mockStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed,
              COALESCE(SUM(current_value), 0) as total_progress
       FROM goals WHERE user_id = ? AND metric_type = 'MOCK_TESTS'`,
    )
    .get(userId) as { total: number; completed: number | null; total_progress: number };

  const mockTestsCompleted = mockStats.completed ?? 0;

  const revisionGoals = db
    .prepare(
      `SELECT SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) as active_cnt,
              SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_cnt
       FROM goals WHERE user_id = ? AND metric_type = 'CHAPTERS'`,
    )
    .get(userId) as { active_cnt: number | null; completed_cnt: number | null };

  const activeRevisionGoals = revisionGoals.active_cnt ?? 0;
  const revisionGoalsCompleted = revisionGoals.completed_cnt ?? 0;

  const subjectRows = db
    .prepare(
      `SELECT s.id, s.code, s.name,
              COUNT(t.id) as total_topics,
              SUM(CASE WHEN utp.status = 'MASTERED' THEN 1 ELSE 0 END) as mastered_topics,
              SUM(CASE WHEN utp.status = 'REVISION_REQUIRED' THEN 1 ELSE 0 END) as revision_required,
              COALESCE(SUM(utp.questions_attempted), 0) as attempted,
              COALESCE(SUM(utp.correct_answers), 0) as correct
       FROM subjects s
       JOIN chapters c ON c.subject_id = s.id
       JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       GROUP BY s.id
       ORDER BY s.sort_order`,
    )
    .all(userId) as Array<{
    id: string;
    code: string;
    name: string;
    total_topics: number;
    mastered_topics: number | null;
    revision_required: number | null;
    attempted: number;
    correct: number;
  }>;

  const subjectJourneys = subjectRows.map((s) => {
    const mastered = s.mastered_topics ?? 0;
    const revReq = s.revision_required ?? 0;
    const acc = s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0;
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      totalTopics: s.total_topics,
      topicsMastered: mastered,
      topicsRemaining: Math.max(0, s.total_topics - mastered),
      pyqsSolved: s.attempted,
      accuracyPct: acc,
      revisionRequiredCount: revReq,
      revisionStatus:
        mastered === 0 && s.attempted === 0
          ? 'Not started'
          : revReq > 0
            ? `${revReq} topic${revReq > 1 ? 's' : ''} due`
            : 'Up to date',
    };
  });

  const chapterRows = db
    .prepare(
      `SELECT c.id, c.name, s.code as subject_code,
              COUNT(t.id) as total_topics,
              COALESCE(AVG(COALESCE(utp.completion_pct, 0)), 0) as completion_pct,
              COALESCE(SUM(utp.questions_attempted), 0) as attempted,
              COALESCE(SUM(utp.correct_answers), 0) as correct
       FROM chapters c
       JOIN subjects s ON s.id = c.subject_id
       JOIN topics t ON t.chapter_id = c.id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       GROUP BY c.id`,
    )
    .all(userId) as Array<{
    id: string;
    name: string;
    subject_code: string;
    total_topics: number;
    completion_pct: number;
    attempted: number;
    correct: number;
  }>;

  const weakChapters = chapterRows
    .filter((c) => c.attempted >= 3 && (c.correct / c.attempted) * 100 < 60)
    .map((c) => ({
      id: c.id,
      name: c.name,
      subjectCode: c.subject_code,
      accuracyPct: Math.round((c.correct / c.attempted) * 100),
      attempted: c.attempted,
    }));

  const chaptersNeedingImprovement = chapterRows.filter(
    (c) => c.completion_pct < 50 || (c.attempted >= 3 && (c.correct / c.attempted) * 100 < 60),
  ).length;

  // Transparent Overall Preparation Progress
  const syllabusMasteryPct =
    totalTopics > 0 ? Math.round((masteredTopics / totalTopics) * 100) : 0;
  const pyqPracticePct = Math.min(100, Math.round((pyqsSolved / targetPyqCount) * 100));
  const revisionCompletionPct =
    startedTopics === 0
      ? 0
      : Math.max(0, Math.round(((startedTopics - revisionRequiredTopics) / startedTopics) * 100));
  const mockPrepPct = Math.min(100, Math.round((mockTestsCompleted / targetMockCount) * 100));

  const overallPct = Math.round(
    syllabusMasteryPct * 0.4 +
      pyqPracticePct * 0.25 +
      revisionCompletionPct * 0.2 +
      mockPrepPct * 0.15,
  );

  // 7-Stage Journey Map with persistent completion dates
  const foundationTargetTopics = Math.max(3, Math.ceil(totalTopics * 0.15));
  const syllabusTargetTopics = Math.max(1, Math.ceil(totalTopics * 0.8));
  const revisionTargetMastered = Math.max(1, Math.ceil(totalTopics * 0.5));

  const rawStages = [
    {
      key: 'FOUNDATION_BUILDING',
      step: 1,
      title: 'Foundation Building',
      requiredConditions: `Start ${foundationTargetTopics} topics, log 5 study hours, or solve 25 PYQs`,
      progressPct: Math.min(
        100,
        Math.max(
          Math.round((startedTopics / foundationTargetTopics) * 100),
          Math.round((focusHours / 5) * 100),
          Math.round((pyqsSolved / 25) * 100),
        ),
      ),
      isComplete: startedTopics >= foundationTargetTopics || focusHours >= 5 || pyqsSolved >= 25,
      remainingText:
        startedTopics >= foundationTargetTopics || focusHours >= 5 || pyqsSolved >= 25
          ? 'Completed'
          : `Start ${Math.max(0, foundationTargetTopics - startedTopics)} more topics or solve ${Math.max(0, 25 - pyqsSolved)} more PYQs`,
    },
    {
      key: 'SYLLABUS_COMPLETION',
      step: 2,
      title: 'Syllabus Completion',
      requiredConditions: `Master at least ${syllabusTargetTopics} of ${totalTopics} syllabus topics (80%)`,
      progressPct: Math.min(100, Math.round((masteredTopics / syllabusTargetTopics) * 100)),
      isComplete: totalTopics > 0 && masteredTopics >= syllabusTargetTopics,
      remainingText:
        masteredTopics >= syllabusTargetTopics
          ? 'Completed'
          : `${Math.max(0, syllabusTargetTopics - masteredTopics)} more topics to master`,
    },
    {
      key: 'PYQ_MASTERY',
      step: 3,
      title: 'PYQ Mastery',
      requiredConditions: `Solve ${targetPyqCount} PYQs with at least 65% accuracy`,
      progressPct: Math.min(100, Math.round((pyqsSolved / targetPyqCount) * 100)),
      isComplete: pyqsSolved >= targetPyqCount && overallAccuracyPct >= 65,
      remainingText:
        pyqsSolved >= targetPyqCount && overallAccuracyPct >= 65
          ? 'Completed'
          : pyqsSolved < targetPyqCount
            ? `${targetPyqCount - pyqsSolved} more PYQs to reach target`
            : `Raise accuracy from ${overallAccuracyPct}% to 65%`,
    },
    {
      key: 'MOCK_PREPARATION',
      step: 4,
      title: 'Mock Test Preparation',
      requiredConditions: `Complete ${targetMockCount} mock test goals`,
      progressPct: mockPrepPct,
      isComplete: mockTestsCompleted >= targetMockCount,
      remainingText:
        mockTestsCompleted >= targetMockCount
          ? 'Completed'
          : `${Math.max(0, targetMockCount - mockTestsCompleted)} mock tests remaining`,
    },
    {
      key: 'REVISION_COMPLETION',
      step: 5,
      title: 'Revision Completion',
      requiredConditions: `Master ${revisionTargetMastered}+ topics, clear all revision flags, and finish 1+ revision goal`,
      progressPct:
        masteredTopics === 0
          ? 0
          : Math.min(
              100,
              Math.round(
                (Math.min(1, masteredTopics / revisionTargetMastered) * 0.5 +
                  (revisionRequiredTopics === 0 ? 0.3 : 0) +
                  (revisionGoalsCompleted >= 1 ? 0.2 : 0)) *
                  100,
              ),
            ),
      isComplete:
        masteredTopics >= revisionTargetMastered &&
        revisionRequiredTopics === 0 &&
        revisionGoalsCompleted >= 1,
      remainingText:
        masteredTopics >= revisionTargetMastered &&
        revisionRequiredTopics === 0 &&
        revisionGoalsCompleted >= 1
          ? 'Completed'
          : revisionRequiredTopics > 0
            ? `Revise ${revisionRequiredTopics} flagged topic${revisionRequiredTopics > 1 ? 's' : ''}`
            : `Complete ${Math.max(0, revisionTargetMastered - masteredTopics)} topics & 1 revision goal`,
    },
    {
      key: 'FINAL_PREPARATION',
      step: 6,
      title: 'Final Preparation',
      requiredConditions: 'Reach 85%+ overall weighted preparation progress',
      progressPct: Math.min(100, Math.round((overallPct / 85) * 100)),
      isComplete: overallPct >= 85,
      remainingText:
        overallPct >= 85
          ? 'Completed'
          : `${Math.max(0, 85 - overallPct)}% more overall preparation needed`,
    },
    {
      key: 'JEE_EXAMINATION',
      step: 7,
      title: 'JEE Examination',
      requiredConditions: `Target exam date: ${targetExamDate}`,
      progressPct: daysRemaining === 0 ? 100 : overallPct,
      isComplete: daysRemaining === 0 && overallPct >= 85,
      remainingText:
        daysRemaining === 0 ? 'Exam day reached' : `${daysRemaining} days remaining`,
    },
  ];

  const savedDatesRows = db
    .prepare('SELECT milestone_key, completed_at FROM journey_milestone_dates WHERE user_id = ?')
    .all(userId) as Array<{ milestone_key: string; completed_at: string }>;
  const savedDateMap = new Map(savedDatesRows.map((r) => [r.milestone_key, r.completed_at]));
  const nowIso = new Date().toISOString();

  let foundCurrent = false;
  const milestones = rawStages.map((stage, idx) => {
    let completedAt = savedDateMap.get(stage.key) ?? null;
    if (stage.isComplete && !completedAt) {
      db.prepare(
        'INSERT OR IGNORE INTO journey_milestone_dates (user_id, milestone_key, completed_at) VALUES (?, ?, ?)',
      ).run(userId, stage.key, nowIso);
      completedAt = nowIso;
    }
    let status: 'COMPLETED' | 'CURRENT' | 'UPCOMING' = 'UPCOMING';
    if (stage.isComplete) {
      status = 'COMPLETED';
    } else if (!foundCurrent) {
      status = 'CURRENT';
      foundCurrent = true;
    }
    const nextStage = rawStages[idx + 1];
    return {
      ...stage,
      status,
      completedAt,
      nextMilestoneTitle: nextStage ? nextStage.title : null,
    };
  });

  const currentStage = milestones.find((m) => m.status === 'CURRENT') ?? milestones[milestones.length - 1];

  const achievements = db
    .prepare(
      `SELECT a.id, a.code, a.title, a.description, a.category, a.rarity, a.unlock_condition, ua.unlocked_at
       FROM achievements a
       LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
       ORDER BY ua.unlocked_at IS NULL, a.xp_reward ASC`,
    )
    .all(userId) as Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    category: string;
    rarity: string;
    unlock_condition: string;
    unlocked_at: string | null;
  }>;

  const recentTimeline = db
    .prepare(
      `SELECT id, event_type, title, description, created_at
       FROM reward_events
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 25`,
    )
    .all(userId) as Array<{
    id: string;
    event_type: string;
    title: string;
    description: string;
    created_at: string;
  }>;

  // Next Step Recommendation
  const revisionTopic = db
    .prepare(
      `SELECT t.id, t.name, c.name as chapter_name
       FROM user_topic_progress utp
       JOIN topics t ON t.id = utp.topic_id
       JOIN chapters c ON c.id = t.chapter_id
       WHERE utp.user_id = ? AND utp.status = 'REVISION_REQUIRED'
       ORDER BY utp.updated_at ASC LIMIT 1`,
    )
    .get(userId) as { id: string; name: string; chapter_name: string } | undefined;

  let nextStep: {
    title: string;
    reason: string;
    actionLabel: string;
    actionPath: string;
  };

  if (revisionTopic) {
    nextStep = {
      title: `Revise ${revisionTopic.name}`,
      reason: `${revisionTopic.name} (${revisionTopic.chapter_name}) is currently marked as Revision Required.`,
      actionLabel: 'Open Topic',
      actionPath: `/syllabus/topic/${revisionTopic.id}`,
    };
  } else if (weakChapters.length > 0) {
    const weakest = weakChapters[0];
    nextStep = {
      title: `Strengthen ${weakest.name}`,
      reason: `Your accuracy in ${weakest.name} (${weakest.subjectCode}) is ${weakest.accuracyPct}% across ${weakest.attempted} questions.`,
      actionLabel: 'Review Chapter',
      actionPath: `/syllabus/chapter/${weakest.id}`,
    };
  } else if (pyqsSolved > 0 && overallAccuracyPct < 65) {
    nextStep = {
      title: 'Practice Targeted PYQs',
      reason: `Your overall PYQ accuracy is ${overallAccuracyPct}%. Solve focused PYQs to build confidence above 65%.`,
      actionLabel: 'Open PYQ Practice',
      actionPath: '/pyq',
    };
  } else if (masteredTopics < totalTopics) {
    nextStep = {
      title: 'Complete Your Next Syllabus Topic',
      reason: `You have mastered ${masteredTopics} of ${totalTopics} topics. Complete a checklist and pass its 2-PYQ check.`,
      actionLabel: 'Open Subjects',
      actionPath: '/syllabus',
    };
  } else {
    nextStep = {
      title: 'Schedule a Full-Length Mock Test',
      reason: 'Your syllabus is on track. Test exam temperament and time management with a mock test goal.',
      actionLabel: 'Open Goals & Plan',
      actionPath: '/goals',
    };
  }

  return {
    destination: {
      studentName: profile?.full_name ?? 'Student',
      examTrack: profile?.exam_track ?? 'JEE_MAIN_ADVANCED',
      targetYear,
      targetExamDate,
      targetCollege: profile?.target_college ?? '',
      targetScoreOrPercentile: profile?.target_score_or_percentile ?? '99+ percentile',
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
      chaptersNeedingImprovement,
      pyqsRemaining: Math.max(0, targetPyqCount - pyqsSolved),
      revisionsPending: revisionRequiredTopics + activeRevisionGoals,
      mockTestsRemaining: Math.max(0, targetMockCount - mockTestsCompleted),
      weakChaptersCount: weakChapters.length,
      weakChapters: weakChapters.slice(0, 5),
      nextMilestoneSummary: `${currentStage.title}: ${currentStage.remainingText}`,
    },
    subjectJourneys,
    personalMilestones: achievements.map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      description: a.description,
      category: a.category,
      rarity: a.rarity,
      unlockCondition: a.unlock_condition || a.description,
      unlockedAt: a.unlocked_at,
    })),
    recentTimeline,
    nextStep,
    stats: {
      streakDays: profile?.streak_days ?? 0,
      longestStreak: profile?.longest_streak ?? 0,
      focusHours,
      pyqsSolved,
      overallAccuracyPct,
    },
  };
}

rewardsRouter.get('/journey', (req: AuthenticatedRequest, res) => {
  res.json(buildJourneyPayload(req.userId!));
});

rewardsRouter.patch('/journey-target', (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    examTrack: z.enum(['JEE_MAIN', 'JEE_MAIN_ADVANCED']).optional(),
    targetYear: z.number().int().min(2025).max(2032).optional(),
    targetExamDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    targetCollege: z.string().max(120).optional(),
    targetScoreOrPercentile: z.string().min(1).max(80).optional(),
    targetPyqCount: z.number().int().min(10).max(20000).optional(),
    targetMockCount: z.number().int().min(1).max(200).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid journey target fields', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const cur = db
    .prepare(
      `SELECT exam_track, target_year, target_exam_date, target_college,
              target_score_or_percentile, target_pyq_count, target_mock_count
       FROM profiles WHERE user_id = ?`,
    )
    .get(req.userId!) as Record<string, unknown> | undefined;

  if (!cur) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  const d = parsed.data;
  db.prepare(
    `UPDATE profiles
     SET exam_track = ?, target_year = ?, target_exam_date = ?, target_college = ?,
         target_score_or_percentile = ?, target_pyq_count = ?, target_mock_count = ?, updated_at = ?
     WHERE user_id = ?`,
  ).run(
    String(d.examTrack ?? cur.exam_track ?? ''),
    Number(d.targetYear ?? cur.target_year ?? 2027),
    d.targetExamDate !== undefined ? d.targetExamDate : cur.target_exam_date ? String(cur.target_exam_date) : null,
    String(d.targetCollege ?? cur.target_college ?? ''),
    String(d.targetScoreOrPercentile ?? cur.target_score_or_percentile ?? ''),
    Number(d.targetPyqCount ?? cur.target_pyq_count ?? 1000),
    Number(d.targetMockCount ?? cur.target_mock_count ?? 25),
    new Date().toISOString(),
    req.userId!,
  );

  res.json(buildJourneyPayload(req.userId!));
});
