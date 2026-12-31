import syllabusData from '../../../data/syllabus/jee-syllabus.json';

interface PlannerTask {
  id: string;
  plan_day_id: string;
  plan_id: string;
  user_id: string;
  subject_code: string;
  chapter_id: string | null;
  topic_id: string | null;
  task_type: 'CONCEPT' | 'PYQ' | 'REVISION' | 'MOCK_TEST';
  title: string;
  estimated_minutes: number;
  actual_minutes: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  difficulty: string;
  status: string;
  confidence_rating: number | null;
  sort_order: number;
  completed_at: string | null;
}

interface PlannerDay {
  id: string;
  plan_id: string;
  day_number: number;
  plan_date: string;
  is_buffer_day: number;
  is_mock_day: number;
  checkin_status: string | null;
  checkin_note: string;
  tasks: PlannerTask[];
}

interface PlannerStore {
  plan: {
    id: string;
    duration_months: number;
    total_days: number;
    start_date: string;
    exam_date: string;
    daily_hours: number;
    coverageSummary: Record<string, unknown>;
  } | null;
  days: PlannerDay[];
}

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function loadStore(userId: string): PlannerStore {
  try {
    const raw = localStorage.getItem(`jeemetry_planner_v1_${userId}`);
    if (raw) return JSON.parse(raw) as PlannerStore;
  } catch {
    // ignore
  }
  return { plan: null, days: [] };
}

function saveStore(userId: string, store: PlannerStore) {
  localStorage.setItem(`jeemetry_planner_v1_${userId}`, JSON.stringify(store));
}

export function handlePlannerFallback(
  cleanPath: string,
  method: string,
  body: Record<string, unknown>,
  userId: string,
  db: { attempts: Array<Record<string, unknown>>; profiles?: Record<string, { streakDays?: number }> },
): unknown {
  const store = loadStore(userId);
  const todayIso = new Date().toISOString().slice(0, 10);

  if (cleanPath === '/planner/current') {
    return store;
  }

  if (cleanPath === '/planner/generate' && method === 'POST') {
    const durationMonths = Number(body.durationMonths || 3);
    const totalDays = Math.max(7, Math.min(365, Number(body.totalDays || Math.round(durationMonths * 30))));
    const dailyHours = Math.max(1, Math.min(16, Number(body.dailyHours || 6)));
    const dailyMinutes = Math.round(dailyHours * 60);
    const examDate = typeof body.examDate === 'string' && body.examDate > todayIso ? body.examDate : addDays(todayIso, totalDays);

    const completedSet = new Set((body.completedChapterIds as string[]) || []);
    const studyingSet = new Set((body.studyingChapterIds as string[]) || []);
    const weakSet = new Set((body.weakChapterIds as string[]) || []);
    const revisionSet = new Set((body.revisionChapterIds as string[]) || []);

    const allChapters = syllabusData.subjects.flatMap((s) =>
      s.chapters.map((c) => ({ ...c, subjectCode: s.code, subjectName: s.name })),
    );
    const activeChapters = allChapters.filter((c) => !completedSet.has(c.id));
    const score = (c: (typeof allChapters)[0]) =>
      (weakSet.has(c.id) ? 100 : 0) +
      (studyingSet.has(c.id) ? 60 : 0) +
      (revisionSet.has(c.id) ? 50 : 0) +
      (c.weightageTag === 'HIGH_WEIGHTAGE' ? 30 : 0);

    const sorted = [...activeChapters].sort((a, b) => score(b) - score(a));
    const queues: Record<string, Array<{ chapterId: string; chapterName: string; topicId: string; topicName: string; taskType: 'CONCEPT' | 'PYQ' | 'REVISION'; priority: 'HIGH' | 'MEDIUM'; minutes: number }>> = {
      PHY: [],
      CHE: [],
      MAT: [],
    };
    for (const ch of sorted) {
      const pr: 'HIGH' | 'MEDIUM' = weakSet.has(ch.id) || ch.weightageTag === 'HIGH_WEIGHTAGE' ? 'HIGH' : 'MEDIUM';
      for (const tp of ch.topics) {
        queues[ch.subjectCode]?.push({
          chapterId: ch.id,
          chapterName: ch.name,
          topicId: tp.id,
          topicName: tp.name,
          taskType: revisionSet.has(ch.id) ? 'REVISION' : 'CONCEPT',
          priority: pr,
          minutes: Math.min(60, Math.max(35, Math.round(dailyMinutes * 0.28))),
        });
        queues[ch.subjectCode]?.push({
          chapterId: ch.id,
          chapterName: ch.name,
          topicId: tp.id,
          topicName: tp.name,
          taskType: 'PYQ',
          priority: pr,
          minutes: Math.min(50, Math.max(30, Math.round(dailyMinutes * 0.22))),
        });
      }
    }

    const planId = `plan-${crypto.randomUUID()}`;
    // Preserve past completed days
    const pastDays = store.days.filter((d) => d.plan_date < todayIso || Boolean(d.checkin_status));
    const pastDates = new Set(pastDays.map((d) => d.plan_date));
    const newDays: PlannerDay[] = [...pastDays];
    const plannedChapterIds = new Set<string>();
    const idx = { PHY: 0, CHE: 0, MAT: 0 };

    for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
      const planDate = addDays(todayIso, dayNum - 1);
      if (pastDates.has(planDate)) continue;
      const isMock = dayNum % 14 === 0;
      const isBuffer = !isMock && dayNum % 7 === 0;
      const dayId = `day-${crypto.randomUUID()}`;
      const tasks: PlannerTask[] = [];

      if (isMock) {
        tasks.push({
          id: `pt-${crypto.randomUUID()}`,
          plan_day_id: dayId,
          plan_id: planId,
          user_id: userId,
          subject_code: 'ALL',
          chapter_id: null,
          topic_id: null,
          task_type: 'MOCK_TEST',
          title: 'Full Syllabus / Cumulative Mock Test + Analysis',
          estimated_minutes: Math.min(210, dailyMinutes),
          actual_minutes: 0,
          priority: 'HIGH',
          difficulty: 'HARD',
          status: 'PENDING',
          confidence_rating: null,
          sort_order: 1,
          completed_at: null,
        });
      } else if (!isBuffer) {
        let used = 0;
        let order = 1;
        for (const code of ['PHY', 'CHE', 'MAT'] as const) {
          const item = queues[code][idx[code]];
          if (!item) continue;
          if (used + item.minutes > dailyMinutes && order > 1) continue;
          idx[code] += 1;
          used += item.minutes;
          plannedChapterIds.add(item.chapterId);
          tasks.push({
            id: `pt-${crypto.randomUUID()}`,
            plan_day_id: dayId,
            plan_id: planId,
            user_id: userId,
            subject_code: code,
            chapter_id: item.chapterId,
            topic_id: item.topicId,
            task_type: item.taskType,
            title:
              item.taskType === 'PYQ'
                ? `${item.chapterName}: ${item.topicName} — PYQ Practice`
                : `${item.chapterName}: ${item.topicName} — Concept Study`,
            estimated_minutes: item.minutes,
            actual_minutes: 0,
            priority: item.priority,
            difficulty: 'MEDIUM',
            status: 'PENDING',
            confidence_rating: null,
            sort_order: order++,
            completed_at: null,
          });
        }
      }

      newDays.push({
        id: dayId,
        plan_id: planId,
        day_number: dayNum,
        plan_date: planDate,
        is_buffer_day: isBuffer ? 1 : 0,
        is_mock_day: isMock ? 1 : 0,
        checkin_status: null,
        checkin_note: '',
        tasks,
      });
    }

    const remainingUncovered = activeChapters
      .filter((c) => !plannedChapterIds.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, subject: c.subjectName }));
    const coverageSummary = {
      totalSyllabusChapters: allChapters.length,
      alreadyCompletedCount: completedSet.size,
      plannedChaptersCount: plannedChapterIds.size,
      remainingUncoveredCount: remainingUncovered.length,
      remainingUncoveredChapters: remainingUncovered.slice(0, 15),
      estimatedWorkloadHours: Math.round(activeChapters.length * 4),
      availableStudyHours: Math.round(totalDays * dailyHours * 0.8),
      coverageNote:
        remainingUncovered.length > 0
          ? `At ${dailyHours} hrs/day over ${totalDays} days, ${plannedChapterIds.size} of ${activeChapters.length} remaining chapters fit cleanly. ${remainingUncovered.length} chapter(s) remain outside this window.`
          : `All ${activeChapters.length} remaining chapters fit within your ${totalDays}-day schedule at ${dailyHours} hrs/day.`,
    };

    const nextStore: PlannerStore = {
      plan: {
        id: planId,
        duration_months: durationMonths,
        total_days: totalDays,
        start_date: todayIso,
        exam_date: examDate,
        daily_hours: dailyHours,
        coverageSummary,
      },
      days: newDays.sort((a, b) => a.plan_date.localeCompare(b.plan_date)),
    };
    saveStore(userId, nextStore);
    return { planId, durationMonths, totalDays, startDate: todayIso, examDate, dailyHours, coverageSummary };
  }

  if (cleanPath === '/planner/current' && method === 'DELETE') {
    saveStore(userId, { plan: null, days: [] });
    return { deleted: true };
  }

  const dayMatch = cleanPath.match(/^\/planner\/day\/([^/]+)$/);
  if (dayMatch) {
    const day = store.days.find((d) => d.plan_date === dayMatch[1].slice(0, 10)) ?? null;
    return { day, tasks: day?.tasks ?? [] };
  }

  const taskMatch = cleanPath.match(/^\/planner\/tasks\/([^/]+)$/);
  if (taskMatch && method === 'PATCH') {
    let updated: PlannerTask | null = null;
    for (const d of store.days) {
      const t = d.tasks.find((x) => x.id === taskMatch[1]);
      if (t) {
        t.status = String(body.status || 'COMPLETED');
        if (body.actualMinutes !== undefined) t.actual_minutes = Number(body.actualMinutes);
        if (t.status === 'COMPLETED') t.completed_at = new Date().toISOString();
        updated = t;
      }
    }
    saveStore(userId, store);
    return { task: updated };
  }

  if (cleanPath === '/planner/checkin' && method === 'POST') {
    const planDate = String(body.planDate || todayIso);
    const day = store.days.find((d) => d.plan_date === planDate);
    if (!day) return { updated: false, rescheduledCount: 0, spacedRevisionsAdded: 0 };
    day.checkin_status = String(body.overallStatus || 'COMPLETED');
    day.checkin_note = String(body.note || '');
    const nextDays = store.days.filter((d) => d.plan_date > planDate && !d.is_mock_day);
    let rescheduledCount = 0;
    let spacedRevisionsAdded = 0;
    const feedback = (body.taskFeedback as Array<{ taskId: string; status: string; confidence?: number; actualMinutes?: number }>) || [];
    for (const fb of feedback) {
      const t = day.tasks.find((x) => x.id === fb.taskId);
      if (!t) continue;
      t.status = fb.status;
      t.confidence_rating = fb.confidence ?? null;
      if (fb.actualMinutes !== undefined) t.actual_minutes = fb.actualMinutes;
      if (fb.status === 'COMPLETED') t.completed_at = new Date().toISOString();
      if ((fb.status === 'NOT_COMPLETED' || fb.status === 'PARTIAL') && nextDays[0]) {
        rescheduledCount += 1;
        nextDays[0].tasks.push({ ...t, id: `pt-${crypto.randomUUID()}`, plan_day_id: nextDays[0].id, status: 'PENDING', title: `${t.title} (Rescheduled)`, completed_at: null });
      } else if ((fb.status === 'NEEDS_REVISION' || (fb.confidence ?? 4) <= 2) && nextDays[0]) {
        spacedRevisionsAdded += 1;
        nextDays[0].tasks.push({ ...t, id: `pt-${crypto.randomUUID()}`, plan_day_id: nextDays[0].id, task_type: 'REVISION', status: 'PENDING', title: `${t.title} — Confidence Revision`, estimated_minutes: 35, completed_at: null });
      } else if (fb.status === 'COMPLETED') {
        for (const off of [0, 2, 6, 13, 29]) {
          if (!nextDays[off]) continue;
          spacedRevisionsAdded += 1;
          nextDays[off].tasks.push({ ...t, id: `pt-${crypto.randomUUID()}`, plan_day_id: nextDays[off].id, task_type: 'REVISION', status: 'PENDING', title: `${t.title} — Spaced Review (+${off + 1}d)`, estimated_minutes: 25, completed_at: null });
        }
      }
    }
    saveStore(userId, store);
    return { updated: true, rescheduledCount, spacedRevisionsAdded };
  }

  if (cleanPath === '/planner/motivation') {
    const allTasks = store.days.flatMap((d) => d.tasks);
    const completedTasks = allTasks.filter((t) => t.status === 'COMPLETED').length;
    const revisedChapters = new Set(allTasks.filter((t) => t.task_type === 'REVISION' && t.status === 'COMPLETED' && t.chapter_id).map((t) => t.chapter_id)).size;
    const attempts = db.attempts.filter((a) => a.user_id === userId);
    const correct = attempts.filter((a) => a.is_correct).length;
    const streakDays = db.profiles?.[userId]?.streakDays ?? 0;
    const milestones: string[] = [];
    if (completedTasks > 0) milestones.push(`You completed ${completedTasks} planned study task(s).`);
    if (revisedChapters > 0) milestones.push(`You revised ${revisedChapters} chapter(s) through scheduled reviews.`);
    if (attempts.length > 0) milestones.push(`Your verified PYQ accuracy is ${Math.round((correct / attempts.length) * 100)}% across ${attempts.length} attempt(s).`);
    if (streakDays > 0) milestones.push(`You maintained a ${streakDays}-day study consistency streak.`);
    if (milestones.length === 0) milestones.push('Complete your first daily study task or PYQ set to start tracking real milestones.');
    return {
      completedTasks,
      revisedChapters,
      pyqAttempted: attempts.length,
      pyqAccuracyPct: attempts.length > 0 ? Math.round((correct / attempts.length) * 100) : null,
      streakDays,
      milestones,
    };
  }

  return {};
}
