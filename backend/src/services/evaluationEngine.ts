import { getDb } from '../db/client.js';

export interface EvaluationCategory {
  key: string;
  title: string;
  result: string;
  status: 'GOOD' | 'NEEDS_WORK' | 'INSUFFICIENT_DATA';
  evidenceUsed: string;
  whyAssigned: string;
  improvementNeeded: string;
  recommendedAction: string;
}

export interface SubjectComparison {
  subjectId: string;
  code: string;
  name: string;
  syllabusPct: number;
  verifiedMasteredTopics: number;
  totalTopics: number;
  pyqAttempted: number;
  pyqCorrect: number;
  pyqIncorrect: number;
  pyqAccuracyPct: number | null;
  selfConfidenceAvg: number | null;
  revisionCompletedChapters: number;
  totalChapters: number;
  weakTopics: string[];
  strongTopics: string[];
  conclusion: string;
  discrepancyNote: string | null;
}

export interface RuleRecommendation {
  key: string;
  title: string;
  subject: string;
  chapterId?: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  why: string;
  actionLabel: string;
  targetRoute: string;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function computeStudentEvaluation(userId: string) {
  const db = getDb();

  const profile = db
    .prepare('SELECT * FROM profiles WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  const diag = db
    .prepare('SELECT * FROM student_diagnostics WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  const mockJson = safeJson<Record<string, unknown>>(diag?.mock_json, {});
  const subjectAssess = safeJson<Record<string, Record<string, number>>>(
    diag?.subject_assessment_json,
    {},
  );
  const habitsJson = safeJson<Record<string, unknown>>(diag?.habits_json, {});

  // Verified topic progress + syllabus structure
  const topicRows = db
    .prepare(
      `SELECT t.id as topic_id, t.name as topic_name, c.id as chapter_id, c.name as chapter_name,
              c.weightage_tag, s.id as subject_id, s.code as subject_code, s.name as subject_name,
              COALESCE(utp.status, 'NOT_STARTED') as status,
              COALESCE(utp.completion_pct, 0) as completion_pct,
              COALESCE(utp.questions_attempted, 0) as attempted,
              COALESCE(utp.correct_answers, 0) as correct
       FROM topics t
       JOIN chapters c ON c.id = t.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       LEFT JOIN user_topic_progress utp ON utp.topic_id = t.id AND utp.user_id = ?
       ORDER BY s.sort_order, c.sort_order, t.sort_order`,
    )
    .all(userId) as Array<{
    topic_id: string;
    topic_name: string;
    chapter_id: string;
    chapter_name: string;
    weightage_tag: string;
    subject_id: string;
    subject_code: string;
    subject_name: string;
    status: string;
    completion_pct: number;
    attempted: number;
    correct: number;
  }>;

  const chapterAssessRows = db
    .prepare('SELECT * FROM chapter_self_assessments WHERE user_id = ?')
    .all(userId) as Array<{
    chapter_id: string;
    status: string;
    confidence: number;
    approx_pyq_accuracy: number | null;
    questions_practised: number | null;
    last_revision_date: string | null;
    struggle_type: string;
  }>;
  const chapterAssessMap = new Map(chapterAssessRows.map((r) => [r.chapter_id, r]));

  const attemptStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              COALESCE(SUM(is_correct), 0) as correct,
              COALESCE(AVG(time_taken_seconds), 0) as avg_sec
       FROM question_attempts WHERE user_id = ?`,
    )
    .get(userId) as { total: number; correct: number; avg_sec: number };

  const activeDays14 = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT substr(started_at, 1, 10)) as days
         FROM study_sessions
         WHERE user_id = ? AND started_at >= date('now', '-14 days')`,
      )
      .get(userId) as { days: number }
  ).days;

  const testReviews = db
    .prepare('SELECT * FROM test_reviews WHERE user_id = ? ORDER BY test_date DESC LIMIT 5')
    .all(userId) as Array<Record<string, unknown>>;

  const revisionRows = db
    .prepare('SELECT completed_at, due_date FROM revision_schedule WHERE user_id = ?')
    .all(userId) as Array<{ completed_at: string | null; due_date: string }>;

  const dismissedOrDone = db
    .prepare('SELECT rec_key, status FROM recommendation_actions WHERE user_id = ?')
    .all(userId) as Array<{ rec_key: string; status: string }>;
  const actionMap = new Map(dismissedOrDone.map((r) => [r.rec_key, r.status]));

  // Overall objective metrics
  const totalTopics = topicRows.length;
  const verifiedMastered = topicRows.filter((t) => t.status === 'MASTERED').length;
  const verifiedSyllabusPct = totalTopics > 0 ? Math.round((verifiedMastered / totalTopics) * 100) : 0;
  const totalAttempted = attemptStats.total;
  const totalCorrect = attemptStats.correct;
  const overallAccuracyPct = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : null;
  const avgSec = Math.round(attemptStats.avg_sec || 0);

  const todayIso = new Date().toISOString().slice(0, 10);
  const completedRevs = revisionRows.filter((r) => Boolean(r.completed_at)).length;
  const overdueRevs = revisionRows.filter((r) => !r.completed_at && r.due_date < todayIso).length;

  // Subject comparisons
  const subjectsMap = new Map<string, typeof topicRows>();
  for (const r of topicRows) {
    const arr = subjectsMap.get(r.subject_id) ?? [];
    arr.push(r);
    subjectsMap.set(r.subject_id, arr);
  }

  const subjectComparisons: SubjectComparison[] = [];
  for (const [subId, rows] of subjectsMap.entries()) {
    const code = rows[0].subject_code;
    const name = rows[0].subject_name;
    const mastered = rows.filter((r) => r.status === 'MASTERED').length;
    const subPct = rows.length > 0 ? Math.round((mastered / rows.length) * 100) : 0;
    const att = rows.reduce((a, b) => a + b.attempted, 0);
    const cor = rows.reduce((a, b) => a + b.correct, 0);
    const inc = Math.max(0, att - cor);
    const acc = att > 0 ? Math.round((cor / att) * 100) : null;

    // Self-reported confidence from Step E or Profile
    const areaScores = Object.values(subjectAssess[code.toLowerCase()] || {});
    const profileConfKey =
      code === 'PHY' ? 'physics_confidence' : code === 'CHEM' ? 'chemistry_confidence' : 'math_confidence';
    const fallbackConf = profile?.[profileConfKey] ? Number(profile[profileConfKey]) : null;
    const selfConfidenceAvg =
      areaScores.length > 0
        ? Number((areaScores.reduce((a, b) => a + b, 0) / areaScores.length).toFixed(1))
        : fallbackConf;

    const chapterIds = Array.from(new Set(rows.map((r) => r.chapter_id)));
    const revChapters = chapterIds.filter((cid) => {
      const ca = chapterAssessMap.get(cid);
      return ca && (ca.status === 'REVISION_COMPLETED' || ca.status === 'FULLY_MASTERED');
    }).length;

    const weakTopics = rows
      .filter((r) => r.attempted >= 2 && r.correct / r.attempted < 0.5)
      .slice(0, 4)
      .map((r) => r.topic_name);

    const strongTopics = rows
      .filter((r) => r.status === 'MASTERED' && (r.attempted === 0 || r.correct / r.attempted >= 0.75))
      .slice(0, 4)
      .map((r) => r.topic_name);

    let discrepancyNote: string | null = null;
    if (selfConfidenceAvg !== null && selfConfidenceAvg >= 4 && acc !== null && acc < 60 && att >= 4) {
      discrepancyNote = `Your confidence in ${name} is high (${selfConfidenceAvg}/5), but your current PYQ accuracy (${acc}%) suggests that more practice is needed.`;
    }

    let conclusion = `${name}: Insufficient PYQ data yet (${att} attempted).`;
    if (att >= 4 && acc !== null) {
      if (acc >= 75 && subPct >= 40) conclusion = `${name}: Strong accuracy (${acc}%) with steady syllabus progress.`;
      else if (acc < 55) conclusion = `${name}: Accuracy is low (${acc}%) — focus on concept clarity and targeted PYQs.`;
      else conclusion = `${name}: Moderate accuracy (${acc}%) across ${att} PYQ attempts.`;
    }

    subjectComparisons.push({
      subjectId: subId,
      code,
      name,
      syllabusPct: subPct,
      verifiedMasteredTopics: mastered,
      totalTopics: rows.length,
      pyqAttempted: att,
      pyqCorrect: cor,
      pyqIncorrect: inc,
      pyqAccuracyPct: acc,
      selfConfidenceAvg,
      revisionCompletedChapters: revChapters,
      totalChapters: chapterIds.length,
      weakTopics,
      strongTopics,
      conclusion,
      discrepancyNote,
    });
  }

  // Weak chapters identification (combining low PYQ accuracy + self-reported struggle)
  const chapterGroups = new Map<string, typeof topicRows>();
  for (const r of topicRows) {
    const arr = chapterGroups.get(r.chapter_id) ?? [];
    arr.push(r);
    chapterGroups.set(r.chapter_id, arr);
  }

  const weakChapters: Array<{ chapterId: string; chapterName: string; subjectName: string; reason: string }> = [];
  for (const [cid, rows] of chapterGroups.entries()) {
    const att = rows.reduce((a, b) => a + b.attempted, 0);
    const cor = rows.reduce((a, b) => a + b.correct, 0);
    const ca = chapterAssessMap.get(cid);
    if (att >= 2 && cor / att < 0.5) {
      weakChapters.push({
        chapterId: cid,
        chapterName: rows[0].chapter_name,
        subjectName: rows[0].subject_name,
        reason: `Low PYQ accuracy (${Math.round((cor / att) * 100)}% over ${att} attempts)`,
      });
    } else if (ca && ca.confidence <= 2 && ca.status !== 'NOT_STARTED') {
      weakChapters.push({
        chapterId: cid,
        chapterName: rows[0].chapter_name,
        subjectName: rows[0].subject_name,
        reason: `Low confidence (${ca.confidence}/5) with ${ca.struggle_type.toLowerCase()} difficulty`,
      });
    }
  }

  // Classification (Exam-ready strictly requires objective evidence)
  let classification: 'Beginner' | 'Developing' | 'Intermediate' | 'Advanced' | 'Exam-ready' = 'Beginner';
  const hasSufficientData = totalAttempted >= 5 || testReviews.length > 0 || Boolean(mockJson.hasTakenMock);

  if (
    totalAttempted >= 40 &&
    (overallAccuracyPct ?? 0) >= 70 &&
    verifiedSyllabusPct >= 60 &&
    (testReviews.length >= 2 || Boolean(mockJson.hasTakenMock))
  ) {
    classification = 'Exam-ready';
  } else if (verifiedSyllabusPct >= 40 && (overallAccuracyPct ?? 0) >= 60 && totalAttempted >= 20) {
    classification = 'Advanced';
  } else if (verifiedSyllabusPct >= 15 || totalAttempted >= 10) {
    classification = 'Intermediate';
  } else if (totalAttempted >= 3 || chapterAssessRows.length >= 3) {
    classification = 'Developing';
  }

  const latestMockScore =
    testReviews.length > 0
      ? Number(testReviews[0].total_score ?? 0)
      : mockJson.hasTakenMock
        ? Number(mockJson.latestScore ?? 0)
        : null;
  const latestMockMax =
    testReviews.length > 0
      ? Number(testReviews[0].max_score ?? 300)
      : mockJson.hasTakenMock
        ? Number(mockJson.maxMarks ?? 300)
        : 300;

  // 10 Transparent Evaluation Categories
  const discrepancies = subjectComparisons
    .map((s) => s.discrepancyNote)
    .filter((n): n is string => Boolean(n));

  const categories: EvaluationCategory[] = [
    {
      key: 'conceptual_understanding',
      title: '1. Conceptual Understanding',
      result:
        totalAttempted < 5
          ? 'Insufficient data for reliable evaluation'
          : (overallAccuracyPct ?? 0) >= 70
            ? 'Solid conceptual base'
            : 'Needs conceptual reinforcement',
      status: totalAttempted < 5 ? 'INSUFFICIENT_DATA' : (overallAccuracyPct ?? 0) >= 70 ? 'GOOD' : 'NEEDS_WORK',
      evidenceUsed: `${totalAttempted} PYQ attempts (${totalCorrect} correct)`,
      whyAssigned:
        totalAttempted < 5
          ? 'Fewer than 5 verified PYQ attempts recorded.'
          : `Verified accuracy is ${overallAccuracyPct}% across attempted questions.`,
      improvementNeeded:
        discrepancies[0] ?? 'Solve topic-level PYQs before marking chapters complete.',
      recommendedAction: 'Attempt at least 2 PYQs per topic in active chapters.',
    },
    {
      key: 'subject_wise_preparation',
      title: '2. Subject-wise Preparation',
      result:
        discrepancies.length > 0
          ? 'Confidence vs. accuracy mismatch detected'
          : subjectComparisons.map((s) => `${s.code}: ${s.syllabusPct}%`).join(' • '),
      status: discrepancies.length > 0 ? 'NEEDS_WORK' : verifiedSyllabusPct >= 25 ? 'GOOD' : 'INSUFFICIENT_DATA',
      evidenceUsed: 'Verified topic mastery + Step E confidence ratings',
      whyAssigned:
        discrepancies[0] || 'Compared verified topic completion and accuracy across Physics, Chemistry, and Math.',
      improvementNeeded: 'Balance weekly study hours toward your lowest-accuracy subject.',
      recommendedAction: 'Open Progress -> Subject Comparison to review weak topics.',
    },
    {
      key: 'syllabus_completion',
      title: '3. Syllabus Completion',
      result: `${verifiedSyllabusPct}% objectively verified (${verifiedMastered}/${totalTopics} topics)`,
      status: verifiedSyllabusPct >= 40 ? 'GOOD' : 'NEEDS_WORK',
      evidenceUsed: 'Topics meeting the 2-correct-PYQ mastery rule',
      whyAssigned: 'Self-declared chapter completion is kept separate from verified topic mastery.',
      improvementNeeded: `${totalTopics - verifiedMastered} topics still require 2+ correct PYQs.`,
      recommendedAction: 'Complete pending 2-PYQ topic challenges in Subjects.',
    },
    {
      key: 'pyq_accuracy',
      title: '4. PYQ Accuracy',
      result: overallAccuracyPct === null ? 'Insufficient data for reliable evaluation' : `${overallAccuracyPct}% accuracy`,
      status: overallAccuracyPct === null ? 'INSUFFICIENT_DATA' : overallAccuracyPct >= 65 ? 'GOOD' : 'NEEDS_WORK',
      evidenceUsed: `${totalAttempted} recorded PYQ attempts`,
      whyAssigned:
        overallAccuracyPct === null
          ? 'No PYQ attempts recorded yet.'
          : `${totalCorrect} correct out of ${totalAttempted} attempts.`,
      improvementNeeded: 'Review incorrect solutions and log recurring errors in Mistakes.',
      recommendedAction: 'Practise 10 targeted PYQs in weak chapters.',
    },
    {
      key: 'practice_consistency',
      title: '5. Practice Consistency',
      result: `${activeDays14} active days in the last 14 days`,
      status: activeDays14 >= 7 ? 'GOOD' : activeDays14 === 0 ? 'INSUFFICIENT_DATA' : 'NEEDS_WORK',
      evidenceUsed: `Focus sessions & streak (${Number(profile?.streak_days ?? 0)} days)`,
      whyAssigned: 'Measured from verified study sessions rather than planned hours.',
      improvementNeeded: 'Aim for at least 5 study days per week.',
      recommendedAction: 'Log one focused 45-minute study session today.',
    },
    {
      key: 'revision_quality',
      title: '6. Revision Quality',
      result:
        revisionRows.length === 0
          ? 'Insufficient data for reliable evaluation'
          : overdueRevs > 0
            ? `${overdueRevs} overdue revisions`
            : `${completedRevs} revisions completed on time`,
      status: revisionRows.length === 0 ? 'INSUFFICIENT_DATA' : overdueRevs > 0 ? 'NEEDS_WORK' : 'GOOD',
      evidenceUsed: `${completedRevs} completed, ${overdueRevs} overdue spaced revisions`,
      whyAssigned: 'Tracks whether studied chapters are revisited after 1, 7, and 21 days.',
      improvementNeeded: overdueRevs > 0 ? 'Clear overdue revision items before adding new chapters.' : 'Keep up scheduled revisions.',
      recommendedAction: 'Review due topics in your Study Plan.',
    },
    {
      key: 'mock_test_performance',
      title: '7. Mock Test Performance',
      result:
        latestMockScore === null
          ? 'Mock test data unavailable'
          : `${latestMockScore} / ${latestMockMax} (latest test)`,
      status: latestMockScore === null ? 'INSUFFICIENT_DATA' : latestMockScore >= latestMockMax * 0.55 ? 'GOOD' : 'NEEDS_WORK',
      evidenceUsed: testReviews.length > 0 ? `${testReviews.length} logged test reviews` : mockJson.hasTakenMock ? 'Onboarding mock entry' : 'No mock tests recorded',
      whyAssigned: latestMockScore === null ? 'No mock test scores have been entered yet.' : 'Evaluated from your most recent mock test score.',
      improvementNeeded: 'Log mock tests regularly to track exam stamina and negative marking.',
      recommendedAction: 'Take or log a timed mock test in Test Reviews.',
    },
    {
      key: 'time_management',
      title: '8. Time Management',
      result: totalAttempted < 5 ? 'Insufficient data for reliable evaluation' : `${avgSec}s avg per PYQ`,
      status: totalAttempted < 5 ? 'INSUFFICIENT_DATA' : avgSec <= 120 ? 'GOOD' : 'NEEDS_WORK',
      evidenceUsed: `Average solving time across ${totalAttempted} PYQs; ${Number(habitsJson.dailyStudyHours ?? profile?.daily_hours ?? 6)}h/day available`,
      whyAssigned: totalAttempted < 5 ? 'Need at least 5 timed PYQ attempts.' : `Average time per question is ${avgSec} seconds.`,
      improvementNeeded: avgSec > 120 ? 'Practice timed sets to bring average solving time under 120s.' : 'Maintain steady pacing.',
      recommendedAction: 'Use the Focus Timer during PYQ blocks.',
    },
    {
      key: 'weak_chapter_identification',
      title: '9. Weak Chapter Identification',
      result: weakChapters.length === 0 ? 'No critical weak chapters flagged yet' : `${weakChapters.length} chapter(s) need attention`,
      status: weakChapters.length > 0 ? 'NEEDS_WORK' : totalAttempted < 5 ? 'INSUFFICIENT_DATA' : 'GOOD',
      evidenceUsed: 'Chapters with <50% PYQ accuracy or low self-confidence',
      whyAssigned: weakChapters.length > 0 ? weakChapters.map((w) => w.chapterName).slice(0, 3).join(', ') : 'Based on current PYQ and chapter assessment data.',
      improvementNeeded: 'Revisit core formulas and solved examples in flagged chapters.',
      recommendedAction: weakChapters[0] ? `Open ${weakChapters[0].chapterName}` : 'Attempt PYQs across active chapters.',
    },
    {
      key: 'preparation_readiness',
      title: '10. Preparation Readiness',
      result: hasSufficientData ? `${classification} (${verifiedSyllabusPct}% verified)` : 'Insufficient data for reliable evaluation',
      status: !hasSufficientData ? 'INSUFFICIENT_DATA' : classification === 'Advanced' || classification === 'Exam-ready' ? 'GOOD' : 'NEEDS_WORK',
      evidenceUsed: 'Combined verified syllabus %, PYQ accuracy, consistency, and mock tests',
      whyAssigned:
        classification === 'Exam-ready'
          ? 'Met strict objective thresholds across PYQs, verified mastery, and mocks.'
          : 'Exam-ready requires >=40 PYQs, >=70% accuracy, >=60% verified mastery, and mock evidence.',
      improvementNeeded: 'Build verified topic completions and timed mock history.',
      recommendedAction: 'Follow "Your next best action" on the Dashboard.',
    },
  ];

  // Rule-Based Recommendations + Next Best Action
  const recommendations: RuleRecommendation[] = [];

  for (const wc of weakChapters.slice(0, 3)) {
    const key = `weak-${wc.chapterId}`;
    if (actionMap.get(key) === 'DISMISSED') continue;
    recommendations.push({
      key,
      title: `Strengthen ${wc.chapterName}`,
      subject: wc.subjectName,
      chapterId: wc.chapterId,
      priority: 'HIGH',
      why: `${wc.reason}. Solving targeted PYQs here will raise your verified accuracy.`,
      actionLabel: 'Practise Chapter',
      targetRoute: `/syllabus/chapter/${wc.chapterId}`,
    });
  }

  // High-weightage unstarted chapters
  const unstartedHigh = Array.from(chapterGroups.values())
    .filter((rows) => rows.every((r) => r.status === 'NOT_STARTED') && rows[0].weightage_tag === 'HIGH_WEIGHTAGE')
    .slice(0, 2);
  for (const rows of unstartedHigh) {
    const ch = rows[0];
    const key = `start-${ch.chapter_id}`;
    if (actionMap.get(key) === 'DISMISSED') continue;
    recommendations.push({
      key,
      title: `Start high-weightage chapter: ${ch.chapter_name}`,
      subject: ch.subject_name,
      chapterId: ch.chapter_id,
      priority: 'MEDIUM',
      why: `This chapter has high JEE examination relevance and is currently not started.`,
      actionLabel: 'View Chapter',
      targetRoute: `/syllabus/chapter/${ch.chapter_id}`,
    });
  }

  // Topic with 1 correct PYQ (close to 2-PYQ mastery!)
  const almostMastered = topicRows.find((t) => t.status !== 'MASTERED' && t.correct === 1);
  if (almostMastered) {
    const key = `finish-topic-${almostMastered.topic_id}`;
    if (actionMap.get(key) !== 'DISMISSED') {
      recommendations.push({
        key,
        title: `Complete 1 more PYQ in ${almostMastered.topic_name}`,
        subject: almostMastered.subject_name,
        chapterId: almostMastered.chapter_id,
        priority: 'HIGH',
        why: `You already have 1 correct PYQ in this topic. Answer 1 more correctly to satisfy the 2-PYQ mastery rule.`,
        actionLabel: 'Complete Topic',
        targetRoute: `/syllabus/topic/${almostMastered.topic_id}`,
      });
    }
  }

  if (recommendations.length === 0) {
    const firstTopic = topicRows.find((t) => t.status !== 'MASTERED') ?? topicRows[0];
    if (firstTopic) {
      recommendations.push({
        key: `starter-${firstTopic.topic_id}`,
        title: `Begin ${firstTopic.topic_name} (${firstTopic.chapter_name})`,
        subject: firstTopic.subject_name,
        chapterId: firstTopic.chapter_id,
        priority: 'MEDIUM',
        why: 'Consistent topic-by-topic PYQ practice builds reliable baseline data for your evaluation.',
        actionLabel: 'Start Topic',
        targetRoute: `/syllabus/topic/${firstTopic.topic_id}`,
      });
    }
  }

  return {
    classification,
    hasSufficientData,
    verifiedSyllabusPct,
    verifiedMastered,
    totalTopics,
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
    actionStatuses: Object.fromEntries(actionMap.entries()),
  };
}
