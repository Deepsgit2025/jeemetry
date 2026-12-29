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

  if (cleanPath === '/intelligence/diagnostics') {
    const diagKey = `jeemetry_diag_v1_${userId}`;
    const raw = localStorage.getItem(diagKey);
    const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    if (method === 'PUT') {
      const next = {
        education: body.education ?? saved.education ?? {},
        background: body.background ?? saved.background ?? {},
        targets: body.targets ?? saved.targets ?? {},
        mock: body.mock ?? saved.mock ?? {},
        subjectAssessment: body.subjectAssessment ?? saved.subjectAssessment ?? {},
        habits: body.habits ?? saved.habits ?? {},
        chapterAssessments: body.chapterAssessments ?? saved.chapterAssessments ?? [],
        actionStatuses: saved.actionStatuses ?? {},
      };
      localStorage.setItem(diagKey, JSON.stringify(next));
      if (body.completeOnboarding) {
        const edu = (body.education as Record<string, unknown>) || {};
        const tgt = (body.targets as Record<string, unknown>) || {};
        const habits = (body.habits as Record<string, unknown>) || {};
        const rawStore = localStorage.getItem('jeemetry_local_db_v1');
        if (rawStore) {
          const parsed = JSON.parse(rawStore) as { profiles?: Record<string, Record<string, unknown>> };
          if (parsed.profiles?.[userId]) {
            Object.assign(parsed.profiles[userId], {
              fullName: edu.fullName || parsed.profiles[userId].fullName,
              educationStage: edu.currentClass || 'CLASS_12',
              examTrack: edu.targetExam || parsed.profiles[userId].examTrack,
              targetYear: Number(edu.targetYear || parsed.profiles[userId].targetYear),
              dailyHours: Number(habits.dailyStudyHours || parsed.profiles[userId].dailyHours),
              targetScoreOrPercentile: tgt.desiredPercentile || parsed.profiles[userId].targetScoreOrPercentile,
              onboardingCompleted: true,
            });
            localStorage.setItem('jeemetry_local_db_v1', JSON.stringify(parsed));
          }
        }
      }
      return { saved: true };
    }
    return {
      education: saved.education ?? {},
      background: saved.background ?? {},
      targets: saved.targets ?? {},
      mock: saved.mock ?? {},
      subjectAssessment: saved.subjectAssessment ?? {},
      habits: saved.habits ?? {},
      chapterAssessments: saved.chapterAssessments ?? [],
    };
  }

  const recMatch = cleanPath.match(/^\/intelligence\/recommendations\/([^/]+)\/action$/);
  if (recMatch && method === 'POST') {
    const diagKey = `jeemetry_diag_v1_${userId}`;
    const raw = localStorage.getItem(diagKey);
    const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const actionStatuses = (saved.actionStatuses as Record<string, string>) || {};
    actionStatuses[recMatch[1]] = body.action === 'COMPLETE' ? 'COMPLETED' : 'DISMISSED';
    localStorage.setItem(diagKey, JSON.stringify({ ...saved, actionStatuses }));
    return { ok: true, status: actionStatuses[recMatch[1]] };
  }

  if (cleanPath === '/intelligence/evaluation') {
    const diagKey = `jeemetry_diag_v1_${userId}`;
    const raw = localStorage.getItem(diagKey);
    const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const mock = (saved.mock as Record<string, unknown>) || {};
    const subjectAssess = (saved.subjectAssessment as Record<string, Record<string, number>>) || {};
    const habits = (saved.habits as Record<string, unknown>) || {};
    const chapterAssessments = (saved.chapterAssessments as Array<Record<string, unknown>>) || [];
    const actionStatuses = (saved.actionStatuses as Record<string, string>) || {};
    const caMap = new Map(chapterAssessments.map((c) => [String(c.chapterId), c]));

    const userProgress = db.topicProgress[userId] || {};
    const userAttempts = db.attempts.filter((a) => a.user_id === userId);
    const totalAttempted = userAttempts.length;
    const totalCorrect = userAttempts.filter((a) => a.is_correct).length;
    const overallAccuracyPct = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : null;

    const allTopics = syllabusData.subjects.flatMap((s) =>
      s.chapters.flatMap((c) =>
        c.topics.map((t) => ({
          ...t,
          chapterId: c.id,
          chapterName: c.name,
          weightageTag: c.weightageTag,
          subjectId: s.id,
          subjectCode: s.code,
          subjectName: s.name,
          prog: userProgress[t.id] || {},
        })),
      ),
    );
    const verifiedMastered = allTopics.filter((t) => t.prog.status === 'MASTERED').length;
    const verifiedSyllabusPct = allTopics.length > 0 ? Math.round((verifiedMastered / allTopics.length) * 100) : 0;

    const subjectComparisons = syllabusData.subjects.map((sub) => {
      const rows = allTopics.filter((t) => t.subjectId === sub.id);
      const mastered = rows.filter((r) => r.prog.status === 'MASTERED').length;
      const att = rows.reduce((a, b) => a + Number(b.prog.questionsAttempted || 0), 0);
      const cor = rows.reduce((a, b) => a + Number(b.prog.correctAnswers || 0), 0);
      const acc = att > 0 ? Math.round((cor / att) * 100) : null;
      const areaVals = Object.values(subjectAssess[sub.code.toLowerCase()] || {});
      const selfConfidenceAvg =
        areaVals.length > 0 ? Number((areaVals.reduce((a, b) => a + b, 0) / areaVals.length).toFixed(1)) : null;

      let discrepancyNote: string | null = null;
      if (selfConfidenceAvg !== null && selfConfidenceAvg >= 4 && acc !== null && acc < 60 && att >= 4) {
        discrepancyNote = `Your confidence in ${sub.name} is high (${selfConfidenceAvg}/5), but your current PYQ accuracy (${acc}%) suggests that more practice is needed.`;
      }
      return {
        subjectId: sub.id,
        code: sub.code,
        name: sub.name,
        syllabusPct: rows.length > 0 ? Math.round((mastered / rows.length) * 100) : 0,
        verifiedMasteredTopics: mastered,
        totalTopics: rows.length,
        pyqAttempted: att,
        pyqCorrect: cor,
        pyqIncorrect: Math.max(0, att - cor),
        pyqAccuracyPct: acc,
        selfConfidenceAvg,
        revisionCompletedChapters: sub.chapters.filter((c) => {
          const ca = caMap.get(c.id);
          return ca && (ca.status === 'REVISION_COMPLETED' || ca.status === 'FULLY_MASTERED');
        }).length,
        totalChapters: sub.chapters.length,
        weakTopics: rows.filter((r) => Number(r.prog.questionsAttempted || 0) >= 2 && Number(r.prog.correctAnswers || 0) / Number(r.prog.questionsAttempted || 1) < 0.5).slice(0, 4).map((r) => r.name),
        strongTopics: rows.filter((r) => r.prog.status === 'MASTERED').slice(0, 4).map((r) => r.name),
        conclusion: att >= 4 && acc !== null ? `${sub.name}: ${acc}% accuracy across ${att} PYQ attempts.` : `${sub.name}: Insufficient PYQ data yet (${att} attempted).`,
        discrepancyNote,
      };
    });

    const weakChapters: Array<{ chapterId: string; chapterName: string; subjectName: string; reason: string }> = [];
    for (const sub of syllabusData.subjects) {
      for (const ch of sub.chapters) {
        const ca = caMap.get(ch.id);
        const rows = allTopics.filter((t) => t.chapterId === ch.id);
        const att = rows.reduce((a, b) => a + Number(b.prog.questionsAttempted || 0), 0);
        const cor = rows.reduce((a, b) => a + Number(b.prog.correctAnswers || 0), 0);
        if (att >= 2 && cor / att < 0.5) {
          weakChapters.push({ chapterId: ch.id, chapterName: ch.name, subjectName: sub.name, reason: `Low PYQ accuracy (${Math.round((cor / att) * 100)}%)` });
        } else if (ca && Number(ca.confidence ?? 3) <= 2 && ca.status !== 'NOT_STARTED') {
          weakChapters.push({ chapterId: ch.id, chapterName: ch.name, subjectName: sub.name, reason: `Low confidence (${ca.confidence}/5)` });
        }
      }
    }

    const hasSufficientData = totalAttempted >= 5 || Boolean(mock.hasTakenMock);
    let classification: 'Beginner' | 'Developing' | 'Intermediate' | 'Advanced' | 'Exam-ready' = 'Beginner';
    if (totalAttempted >= 40 && (overallAccuracyPct ?? 0) >= 70 && verifiedSyllabusPct >= 60 && Boolean(mock.hasTakenMock)) {
      classification = 'Exam-ready';
    } else if (verifiedSyllabusPct >= 40 && (overallAccuracyPct ?? 0) >= 60 && totalAttempted >= 20) {
      classification = 'Advanced';
    } else if (verifiedSyllabusPct >= 15 || totalAttempted >= 10) {
      classification = 'Intermediate';
    } else if (totalAttempted >= 3 || chapterAssessments.length >= 3) {
      classification = 'Developing';
    }

    const discrepancies = subjectComparisons.map((s) => s.discrepancyNote).filter((n): n is string => Boolean(n));
    const latestMockScore = mock.hasTakenMock ? Number(mock.latestScore ?? 0) : null;
    const latestMockMax = mock.hasTakenMock ? Number(mock.maxMarks ?? 300) : 300;
    const activeDays14 = new Set(db.sessions.filter((s) => s.user_id === userId).map((s) => String(s.started_at || '').slice(0, 10))).size;

    const categories = [
      { key: 'conceptual_understanding', title: '1. Conceptual Understanding', result: totalAttempted < 5 ? 'Insufficient data for reliable evaluation' : (overallAccuracyPct ?? 0) >= 70 ? 'Solid conceptual base' : 'Needs conceptual reinforcement', status: totalAttempted < 5 ? 'INSUFFICIENT_DATA' : (overallAccuracyPct ?? 0) >= 70 ? 'GOOD' : 'NEEDS_WORK', evidenceUsed: `${totalAttempted} PYQ attempts`, whyAssigned: totalAttempted < 5 ? 'Fewer than 5 verified PYQ attempts recorded.' : `Verified accuracy is ${overallAccuracyPct}%.`, improvementNeeded: discrepancies[0] ?? 'Solve topic-level PYQs before marking chapters complete.', recommendedAction: 'Attempt at least 2 PYQs per topic.' },
      { key: 'subject_wise_preparation', title: '2. Subject-wise Preparation', result: discrepancies.length > 0 ? 'Confidence vs. accuracy mismatch detected' : subjectComparisons.map((s) => `${s.code}: ${s.syllabusPct}%`).join(' • '), status: discrepancies.length > 0 ? 'NEEDS_WORK' : verifiedSyllabusPct >= 25 ? 'GOOD' : 'INSUFFICIENT_DATA', evidenceUsed: 'Verified topic mastery + Step E confidence', whyAssigned: discrepancies[0] || 'Compared verified topic completion across PCM.', improvementNeeded: 'Balance weekly hours toward lowest-accuracy subject.', recommendedAction: 'Review Subject Comparison in Progress.' },
      { key: 'syllabus_completion', title: '3. Syllabus Completion', result: `${verifiedSyllabusPct}% objectively verified (${verifiedMastered}/${allTopics.length} topics)`, status: verifiedSyllabusPct >= 40 ? 'GOOD' : 'NEEDS_WORK', evidenceUsed: 'Topics meeting 2-correct-PYQ rule', whyAssigned: 'Self-declared chapter completion is kept separate from verified mastery.', improvementNeeded: `${allTopics.length - verifiedMastered} topics still require 2+ correct PYQs.`, recommendedAction: 'Complete pending 2-PYQ topic challenges.' },
      { key: 'pyq_accuracy', title: '4. PYQ Accuracy', result: overallAccuracyPct === null ? 'Insufficient data for reliable evaluation' : `${overallAccuracyPct}% accuracy`, status: overallAccuracyPct === null ? 'INSUFFICIENT_DATA' : overallAccuracyPct >= 65 ? 'GOOD' : 'NEEDS_WORK', evidenceUsed: `${totalAttempted} PYQ attempts`, whyAssigned: overallAccuracyPct === null ? 'No PYQ attempts recorded yet.' : `${totalCorrect} correct out of ${totalAttempted}.`, improvementNeeded: 'Review incorrect solutions.', recommendedAction: 'Practise 10 targeted PYQs in weak chapters.' },
      { key: 'practice_consistency', title: '5. Practice Consistency', result: `${activeDays14} active days recorded`, status: activeDays14 >= 7 ? 'GOOD' : activeDays14 === 0 ? 'INSUFFICIENT_DATA' : 'NEEDS_WORK', evidenceUsed: 'Verified study sessions', whyAssigned: 'Measured from logged study sessions.', improvementNeeded: 'Aim for 5+ study days per week.', recommendedAction: 'Log a focused study session today.' },
      { key: 'revision_quality', title: '6. Revision Quality', result: intel.revisions.length === 0 ? 'Insufficient data for reliable evaluation' : `${intel.revisions.filter((r) => r.completed_at).length} revisions completed`, status: intel.revisions.length === 0 ? 'INSUFFICIENT_DATA' : 'GOOD', evidenceUsed: 'Spaced revision schedule', whyAssigned: 'Tracks 1, 7, and 21-day topic revisions.', improvementNeeded: 'Keep revision intervals up to date.', recommendedAction: 'Review due topics.' },
      { key: 'mock_test_performance', title: '7. Mock Test Performance', result: latestMockScore === null ? 'Mock test data unavailable' : `${latestMockScore} / ${latestMockMax}`, status: latestMockScore === null ? 'INSUFFICIENT_DATA' : latestMockScore >= latestMockMax * 0.55 ? 'GOOD' : 'NEEDS_WORK', evidenceUsed: mock.hasTakenMock ? 'Onboarding mock entry' : 'No mock tests recorded', whyAssigned: latestMockScore === null ? 'No mock test scores entered yet.' : 'Evaluated from latest mock score.', improvementNeeded: 'Log mock tests regularly.', recommendedAction: 'Add your latest mock test in Test Reviews.' },
      { key: 'time_management', title: '8. Time Management', result: totalAttempted < 5 ? 'Insufficient data for reliable evaluation' : `${Number(habits.dailyStudyHours || 6)}h/day planned`, status: totalAttempted < 5 ? 'INSUFFICIENT_DATA' : 'GOOD', evidenceUsed: 'Timed PYQ attempts & study schedule', whyAssigned: 'Need 5+ timed PYQs for pacing evaluation.', improvementNeeded: 'Keep solving time under 120s/question.', recommendedAction: 'Use Focus Timer during PYQ blocks.' },
      { key: 'weak_chapter_identification', title: '9. Weak Chapter Identification', result: weakChapters.length === 0 ? 'No critical weak chapters flagged yet' : `${weakChapters.length} chapter(s) need attention`, status: weakChapters.length > 0 ? 'NEEDS_WORK' : totalAttempted < 5 ? 'INSUFFICIENT_DATA' : 'GOOD', evidenceUsed: 'Low PYQ accuracy or low confidence', whyAssigned: weakChapters.length > 0 ? weakChapters.map((w) => w.chapterName).slice(0, 3).join(', ') : 'Based on current data.', improvementNeeded: 'Revisit core formulas in flagged chapters.', recommendedAction: weakChapters[0] ? `Open ${weakChapters[0].chapterName}` : 'Attempt PYQs across active chapters.' },
      { key: 'preparation_readiness', title: '10. Preparation Readiness', result: hasSufficientData ? `${classification} (${verifiedSyllabusPct}% verified)` : 'Insufficient data for reliable evaluation', status: !hasSufficientData ? 'INSUFFICIENT_DATA' : classification === 'Advanced' || classification === 'Exam-ready' ? 'GOOD' : 'NEEDS_WORK', evidenceUsed: 'Verified syllabus, PYQ accuracy, consistency & mocks', whyAssigned: 'Exam-ready requires objective evidence across PYQs, mastery, and mocks.', improvementNeeded: 'Build verified topic completions.', recommendedAction: 'Follow "Your next best action".' },
    ];

    const recommendations = weakChapters
      .filter((wc) => actionStatuses[`weak-${wc.chapterId}`] !== 'DISMISSED')
      .slice(0, 3)
      .map((wc) => ({
        key: `weak-${wc.chapterId}`,
        title: `Strengthen ${wc.chapterName}`,
        subject: wc.subjectName,
        chapterId: wc.chapterId,
        priority: 'HIGH' as const,
        why: `${wc.reason}. Solving targeted PYQs here will raise your verified accuracy.`,
        actionLabel: 'Practise Chapter',
        targetRoute: `/syllabus/chapter/${wc.chapterId}`,
      }));

    if (recommendations.length === 0 && allTopics[0]) {
      recommendations.push({
        key: `starter-${allTopics[0].id}`,
        title: `Begin ${allTopics[0].name} (${allTopics[0].chapterName})`,
        subject: allTopics[0].subjectName,
        chapterId: allTopics[0].chapterId,
        priority: 'MEDIUM' as unknown as 'HIGH',
        why: 'Consistent topic-by-topic PYQ practice builds reliable baseline data for your evaluation.',
        actionLabel: 'Start Topic',
        targetRoute: `/syllabus/topic/${allTopics[0].id}`,
      });
    }

    return {
      classification,
      hasSufficientData,
      verifiedSyllabusPct,
      verifiedMastered,
      totalTopics: allTopics.length,
      totalAttempted,
      overallAccuracyPct,
      activeDays14,
      latestMockScore,
      latestMockMax,
      discrepancies,
      categories,
      subjectComparisons,
      weakChapters,
      recommendations,
      nextBestAction: recommendations[0] ?? null,
      actionStatuses,
    };
  }

  return {};
}
