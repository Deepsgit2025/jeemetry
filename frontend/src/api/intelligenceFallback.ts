import syllabusData from '../../../data/syllabus/jee-syllabus.json';
import questionsData from '../../../data/questions/starter-questions.json';

interface IntelStore {
  target: {
    targetPercentile: number;
    targetScore: number;
    targetExamDate: string;
    targetDailyMinutes: number;
    physicsTargetPct: number;
    chemistryTargetPct: number;
    mathTargetPct: number;
  };
  revisions: Array<{
    id: string;
    topic_id: string;
    topic_name: string;
    chapter_name: string;
    subject_name: string;
    stage: 'REV_1' | 'REV_2' | 'REV_3';
    due_date: string;
    completed_at: string | null;
    accuracy_pct: number | null;
    notes: string;
  }>;
  recommendations: Array<{
    id: string;
    plan_date: string;
    topic_id: string | null;
    title: string;
    reason: string;
    priority_score: number;
    estimated_minutes: number;
    status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
    task_id: string | null;
  }>;
}

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function loadIntel(userId: string): IntelStore {
  try {
    const raw = localStorage.getItem(`jee_intel_v1_${userId}`);
    if (raw) return JSON.parse(raw) as IntelStore;
  } catch {
    // ignore
  }
  return {
    target: {
      targetPercentile: 99,
      targetScore: 220,
      targetExamDate: '',
      targetDailyMinutes: 240,
      physicsTargetPct: 85,
      chemistryTargetPct: 85,
      mathTargetPct: 85,
    },
    revisions: [],
    recommendations: [],
  };
}

function saveIntel(userId: string, store: IntelStore): void {
  localStorage.setItem(`jee_intel_v1_${userId}`, JSON.stringify(store));
}

export function handleIntelligenceFallback(
  cleanPath: string,
  method: string,
  body: Record<string, unknown>,
  userId: string,
  db: {
    topicProgress: Record<string, Record<string, { status?: string; completionPct?: number; questionsAttempted?: number; correctAnswers?: number; lastStudiedAt?: string }>>;
    attempts: Array<Record<string, unknown>>;
    sessions: Array<Record<string, unknown>>;
    tasks: Array<Record<string, unknown>>;
  },
  saveDb: () => void,
): unknown {
  const intel = loadIntel(userId);
  const userTopicProg = db.topicProgress[userId] ?? {};
  const today = new Date().toISOString().slice(0, 10);

  // Sync spaced revisions from studied topics
  for (const subj of syllabusData.subjects) {
    for (const ch of subj.chapters) {
      for (const top of ch.topics) {
        const p = userTopicProg[top.id];
        if (p && p.status && p.status !== 'NOT_STARTED') {
          const base = (p.lastStudiedAt || today).slice(0, 10);
          const stages: Array<{ stage: 'REV_1' | 'REV_2' | 'REV_3'; days: number }> = [
            { stage: 'REV_1', days: 1 },
            { stage: 'REV_2', days: 7 },
            { stage: 'REV_3', days: 21 },
          ];
          for (const st of stages) {
            if (!intel.revisions.some((r) => r.topic_id === top.id && r.stage === st.stage)) {
              intel.revisions.push({
                id: crypto.randomUUID(),
                topic_id: top.id,
                topic_name: top.name,
                chapter_name: ch.name,
                subject_name: subj.name,
                stage: st.stage,
                due_date: addDaysIso(base, st.days),
                completed_at: null,
                accuracy_pct: null,
                notes: '',
              });
            }
          }
        }
      }
    }
  }
  saveIntel(userId, intel);

  if (cleanPath === '/intelligence/target') {
    if (method === 'PUT') {
      intel.target = { ...intel.target, ...body } as IntelStore['target'];
      saveIntel(userId, intel);
    }
    return { target: intel.target };
  }

  if (cleanPath === '/intelligence/readiness') {
    const subjects = syllabusData.subjects.map((s) => {
      const topics = s.chapters.flatMap((c) => c.topics);
      const total = topics.length;
      let completed = 0;
      let compSum = 0;
      let att = 0;
      let corr = 0;
      for (const t of topics) {
        const p = userTopicProg[t.id];
        if (p) {
          if (p.status === 'PRACTICING' || p.status === 'MASTERED') completed++;
          compSum += Number(p.completionPct || 0);
          att += Number(p.questionsAttempted || 0);
          corr += Number(p.correctAnswers || 0);
        }
      }
      const completionPct = total > 0 ? Math.round(compSum / total) : 0;
      const pyqAccuracyPct = att > 0 ? Math.round((corr / att) * 100) : 0;
      const strength = Math.round(completionPct * 0.55 + pyqAccuracyPct * 0.45);
      const targetPct =
        s.code === 'PHY'
          ? intel.target.physicsTargetPct
          : s.code === 'CHEM'
            ? intel.target.chemistryTargetPct
            : intel.target.mathTargetPct;
      return {
        id: s.id,
        code: s.code,
        name: s.name,
        totalTopics: total,
        completedTopics: completed,
        completionPct,
        pyqAttempted: att,
        pyqAccuracyPct,
        readinessStrength: strength,
        targetPct,
        gapToTarget: Math.max(0, targetPct - strength),
      };
    });

    const totalTopics = subjects.reduce((a, b) => a + b.totalTopics, 0);
    const completedTopics = subjects.reduce((a, b) => a + b.completedTopics, 0);
    const remainingTopics = Math.max(0, totalTopics - completedTopics);
    const overallSyllabusPct = Math.round(subjects.reduce((a, b) => a + b.completionPct, 0) / Math.max(1, subjects.length));
    const totalAtt = subjects.reduce((a, b) => a + b.pyqAttempted, 0);
    const totalCorr = db.attempts.filter((a) => a.user_id === userId && a.is_correct).length;
    const overallPyqAcc = totalAtt > 0 ? Math.round((totalCorr / totalAtt) * 100) : 0;
    const overallReadiness = Math.round(overallSyllabusPct * 0.45 + overallPyqAcc * 0.35 + 10);
    const avgTargetPct = Math.round(
      (intel.target.physicsTargetPct + intel.target.chemistryTargetPct + intel.target.mathTargetPct) / 3,
    );
    const estHours = Number((remainingTopics * 2.5).toFixed(1));

    return {
      overallReadiness,
      targetReadinessPct: avgTargetPct,
      gapToTarget: Math.max(0, avgTargetPct - overallReadiness),
      explainability: {
        formula: '45% Syllabus Completion + 35% PYQ Accuracy + 20% 14-Day Consistency',
        syllabusPct: overallSyllabusPct,
        pyqAccuracyPct: overallPyqAcc,
        mockAccuracyPct: null,
        mockTestCount: 0,
        consistencyPct: 0,
        activeDaysLast14: 0,
      },
      subjects,
      target: intel.target,
      workloadEstimate: {
        isEstimate: true,
        disclaimer: 'Estimate based on remaining topics (2.5 hrs/topic baseline) and your configured daily goal — not a guaranteed exam outcome.',
        totalTopics,
        completedTopics,
        remainingTopics,
        estimatedHoursRemaining: estHours,
        avgDailyHoursLast14: 0,
        estimatedDaysAtTargetPace: intel.target.targetDailyMinutes > 0 ? Math.ceil((estHours * 60) / intel.target.targetDailyMinutes) : null,
      },
    };
  }

  if (cleanPath === '/intelligence/planner' || cleanPath === '/intelligence/planner/generate') {
    if (method === 'POST' || intel.recommendations.filter((r) => r.plan_date === today).length === 0) {
      intel.recommendations = intel.recommendations.filter((r) => !(r.plan_date === today && r.status === 'PENDING'));
      for (const s of syllabusData.subjects) {
        const firstTopic = s.chapters[0]?.topics[0];
        if (!firstTopic) continue;
        const title = `Study ${firstTopic.name} (${s.name})`;
        if (!intel.recommendations.some((r) => r.plan_date === today && r.title === title)) {
          intel.recommendations.push({
            id: crypto.randomUUID(),
            plan_date: today,
            topic_id: firstTopic.id,
            title,
            reason: 'Foundational syllabus priority',
            priority_score: 75,
            estimated_minutes: 45,
            status: 'PENDING',
            task_id: null,
          });
        }
      }
      saveIntel(userId, intel);
    }
    return { planDate: today, recommendations: intel.recommendations.filter((r) => r.plan_date === today) };
  }

  const planPatch = cleanPath.match(/^\/intelligence\/planner\/([^/]+)$/);
  if (planPatch && method === 'PATCH') {
    const rec = intel.recommendations.find((r) => r.id === planPatch[1]);
    if (rec) {
      rec.status = body.action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
      if (body.title) rec.title = String(body.title);
      if (body.estimatedMinutes) rec.estimated_minutes = Number(body.estimatedMinutes);
      if (body.action === 'ACCEPT' && !rec.task_id) {
        const taskId = crypto.randomUUID();
        rec.task_id = taskId;
        db.tasks.unshift({
          id: taskId,
          user_id: userId,
          title: rec.title,
          description: rec.reason,
          subjectLabel: 'JEE Study',
          topicLabel: '',
          priority: 'HIGH',
          startDate: today,
          dueDate: today,
          recurrence: 'NONE',
          estimatedMinutes: rec.estimated_minutes,
          actualMinutes: 0,
          checklist: [],
          progressPct: 0,
          status: 'TODO',
          notes: 'Created from Intelligent Study Planner',
          rewardGranted: false,
          completedAt: null,
        });
        saveDb();
      }
      saveIntel(userId, intel);
    }
    return { recommendation: rec };
  }

  if (cleanPath === '/intelligence/revisions') {
    const items = intel.revisions.map((r) => {
      const overdueDays = !r.completed_at && r.due_date < today ? 1 : 0;
      return { ...r, overdueDays, isOverdue: overdueDays > 0, forgettingRisk: r.completed_at ? 0 : 40 + overdueDays * 20 };
    });
    return { revisions: items, overdueCount: items.filter((i) => i.isOverdue).length };
  }

  const revComplete = cleanPath.match(/^\/intelligence\/revisions\/([^/]+)\/complete$/);
  if (revComplete && method === 'POST') {
    const item = intel.revisions.find((r) => r.topic_id === revComplete[1] && r.stage === body.stage);
    if (item) {
      item.completed_at = new Date().toISOString();
      item.accuracy_pct = typeof body.accuracyPct === 'number' ? body.accuracyPct : null;
      item.notes = String(body.notes || '');
      saveIntel(userId, intel);
    }
    return { completed: true };
  }

  if (cleanPath === '/intelligence/pyq-analytics') {
    const userAttempts = db.attempts.filter((a) => a.user_id === userId);
    const correct = userAttempts.filter((a) => a.is_correct).length;
    const qMap = new Map(questionsData.questions.map((q) => [q.id, q]));
    const byDiff = ['EASY', 'MEDIUM', 'HARD'].map((diff) => {
      const list = userAttempts.filter((a) => qMap.get(String(a.question_id))?.difficulty === diff);
      const corr = list.filter((a) => a.is_correct).length;
      return {
        difficulty: diff,
        attempted: list.length,
        correct: corr,
        accuracyPct: list.length > 0 ? Math.round((corr / list.length) * 100) : 0,
      };
    });
    return {
      totals: {
        attempted: userAttempts.length,
        correct,
        incorrect: userAttempts.length - correct,
        accuracyPct: userAttempts.length > 0 ? Math.round((correct / userAttempts.length) * 100) : 0,
      },
      byDifficulty: byDiff,
      topicAnalytics: [],
      repeatedMistakes: [],
      topicsNeedingPractice: [],
    };
  }

  if (cleanPath === '/intelligence/performance') {
    return {
      weekly: [],
      monthly: [],
      bestPeriod: null,
      worstPeriod: null,
      consistencyScore: 0,
    };
  }

  if (cleanPath === '/intelligence/weekly-insights') {
    const totalFocusSec = db.sessions
      .filter((s) => s.user_id === userId)
      .reduce((a, b) => a + Number(b.duration_seconds || 0), 0);
    return {
      productiveHoursThisWeek: Number((totalFocusSec / 3600).toFixed(1)),
      productiveHoursLastWeek: 0,
      improved: [],
      weakened: [],
      topicsNeedingAttention: [],
      subjectNeedingAttention: 'Balanced / Insufficient data',
      nextWeekPriorities: ['Log at least 3 focused study sessions and attempt 10 PYQs to build weekly diagnostics.'],
      personalBests: {
        longestStreakDays: 0,
        longestFocusMinutes: 0,
        highestMockScore: 0,
        totalXp: 0,
      },
    };
  }

  return {};
}
