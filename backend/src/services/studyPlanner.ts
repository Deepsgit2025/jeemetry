import { randomUUID } from 'node:crypto';
import { getDb } from '../db/client.js';

export interface GeneratePlanInput {
  userId: string;
  durationMonths: number;
  totalDays?: number;
  examDate?: string;
  dailyHours: number;
  completedChapterIds?: string[];
  studyingChapterIds?: string[];
  weakChapterIds?: string[];
  revisionChapterIds?: string[];
}

function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function generateStudyPlan(input: GeneratePlanInput) {
  const db = getDb();
  const todayIso = new Date().toISOString().slice(0, 10);
  const totalDays = Math.max(
    7,
    Math.min(365, input.totalDays ?? Math.round(input.durationMonths * 30)),
  );
  const dailyHours = Math.max(1, Math.min(16, input.dailyHours));
  const dailyMinutes = Math.round(dailyHours * 60);
  const examDate = input.examDate && input.examDate > todayIso ? input.examDate : addDays(todayIso, totalDays);

  // Load syllabus chapters & topics
  const chapters = db
    .prepare(
      `SELECT c.id, c.name, c.weightage_tag, c.sort_order, s.code as subject_code, s.name as subject_name
       FROM chapters c
       JOIN subjects s ON s.id = c.subject_id
       ORDER BY s.sort_order, c.sort_order`,
    )
    .all() as Array<{
    id: string;
    name: string;
    weightage_tag: string;
    sort_order: number;
    subject_code: string;
    subject_name: string;
  }>;

  const topics = db
    .prepare('SELECT id, chapter_id, name, sort_order FROM topics ORDER BY sort_order')
    .all() as Array<{ id: string; chapter_id: string; name: string; sort_order: number }>;

  const topicsByChapter = new Map<string, Array<{ id: string; name: string }>>();
  for (const t of topics) {
    const arr = topicsByChapter.get(t.chapter_id) ?? [];
    arr.push({ id: t.id, name: t.name });
    topicsByChapter.set(t.chapter_id, arr);
  }

  const completedSet = new Set(input.completedChapterIds ?? []);
  const studyingSet = new Set(input.studyingChapterIds ?? []);
  const weakSet = new Set(input.weakChapterIds ?? []);
  const revisionSet = new Set(input.revisionChapterIds ?? []);

  // Build prioritized topic queues per subject (weak & studying first, then high-weightage, then remaining)
  const scoreChapter = (ch: (typeof chapters)[0]) => {
    let s = 0;
    if (weakSet.has(ch.id)) s += 100;
    if (studyingSet.has(ch.id)) s += 60;
    if (revisionSet.has(ch.id)) s += 50;
    if (ch.weightage_tag === 'HIGH_WEIGHTAGE') s += 30;
    return s;
  };

  interface QueueItem {
    subjectCode: string;
    chapterId: string;
    chapterName: string;
    topicId: string | null;
    topicName: string;
    taskType: 'CONCEPT' | 'PYQ' | 'REVISION';
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    minutes: number;
  }

  const queues: Record<string, QueueItem[]> = { PHY: [], CHE: [], MAT: [] };
  const activeChapters = chapters.filter((c) => !completedSet.has(c.id));
  const sortedChapters = [...activeChapters].sort((a, b) => scoreChapter(b) - scoreChapter(a));

  for (const ch of sortedChapters) {
    const chTopics = topicsByChapter.get(ch.id) ?? [{ id: '', name: ch.name }];
    const isWeak = weakSet.has(ch.id);
    const isRev = revisionSet.has(ch.id);
    const priority: 'HIGH' | 'MEDIUM' | 'LOW' =
      isWeak || ch.weightage_tag === 'HIGH_WEIGHTAGE' ? 'HIGH' : 'MEDIUM';

    for (const tp of chTopics) {
      queues[ch.subject_code]?.push({
        subjectCode: ch.subject_code,
        chapterId: ch.id,
        chapterName: ch.name,
        topicId: tp.id || null,
        topicName: tp.name,
        taskType: isRev ? 'REVISION' : 'CONCEPT',
        priority,
        difficulty: isWeak ? 'HARD' : 'MEDIUM',
        minutes: Math.min(60, Math.max(35, Math.round(dailyMinutes * 0.28))),
      });
      queues[ch.subject_code]?.push({
        subjectCode: ch.subject_code,
        chapterId: ch.id,
        chapterName: ch.name,
        topicId: tp.id || null,
        topicName: tp.name,
        taskType: 'PYQ',
        priority,
        difficulty: 'MEDIUM',
        minutes: Math.min(50, Math.max(30, Math.round(dailyMinutes * 0.22))),
      });
    }
  }

  // Revision queue for completed/revision-needed chapters
  const revisionQueue: QueueItem[] = chapters
    .filter((c) => completedSet.has(c.id) || revisionSet.has(c.id))
    .map((ch) => ({
      subjectCode: ch.subject_code,
      chapterId: ch.id,
      chapterName: ch.name,
      topicId: (topicsByChapter.get(ch.id)?.[0]?.id) || null,
      topicName: ch.name,
      taskType: 'REVISION',
      priority: weakSet.has(ch.id) ? 'HIGH' : 'MEDIUM',
      difficulty: 'MEDIUM',
      minutes: 35,
    }));

  const now = new Date().toISOString();
  const planId = `plan-${randomUUID()}`;
  const plannedChapterIds = new Set<string>();

  db.exec('BEGIN');
  try {
    // Archive previous active plans without deleting historical completed days
    db.prepare(`UPDATE study_plans SET status = 'ARCHIVED', updated_at = ? WHERE user_id = ? AND status = 'ACTIVE'`).run(
      now,
      input.userId,
    );
    // Remove only future PENDING/uncompleted days from today onward so historical records are never destroyed
    db.prepare(
      `DELETE FROM study_plan_days WHERE user_id = ? AND plan_date >= ? AND (checkin_status IS NULL OR checkin_status = '')`,
    ).run(input.userId, todayIso);

    db.prepare(
      `INSERT INTO study_plans (id, user_id, duration_months, total_days, start_date, exam_date, daily_hours, status, coverage_summary_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', '{}', ?, ?)`,
    ).run(planId, input.userId, input.durationMonths, totalDays, todayIso, examDate, dailyHours, now, now);

    const insertDay = db.prepare(
      `INSERT OR IGNORE INTO study_plan_days (id, plan_id, user_id, day_number, plan_date, is_buffer_day, is_mock_day, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertTask = db.prepare(
      `INSERT INTO study_plan_tasks
        (id, plan_day_id, plan_id, user_id, subject_code, chapter_id, topic_id, task_type, title, estimated_minutes, priority, difficulty, status, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
    );

    const idx = { PHY: 0, CHE: 0, MAT: 0, REV: 0 };

    for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
      const planDate = addDays(todayIso, dayNum - 1);
      const existingDay = db
        .prepare('SELECT id FROM study_plan_days WHERE user_id = ? AND plan_date = ?')
        .get(input.userId, planDate) as { id: string } | undefined;
      if (existingDay) continue;

      const isMockDay = dayNum % 14 === 0;
      const isBufferDay = !isMockDay && dayNum % 7 === 0;
      const dayId = `day-${randomUUID()}`;

      insertDay.run(dayId, planId, input.userId, dayNum, planDate, isBufferDay ? 1 : 0, isMockDay ? 1 : 0, now);

      if (isMockDay) {
        insertTask.run(
          `pt-${randomUUID()}`,
          dayId,
          planId,
          input.userId,
          'ALL',
          null,
          null,
          'MOCK_TEST',
          'Full Syllabus / Cumulative Mock Test + Error Analysis',
          Math.min(210, dailyMinutes),
          'HIGH',
          'HARD',
          1,
          now,
        );
        continue;
      }

      if (isBufferDay) {
        const revItem = revisionQueue[idx.REV % Math.max(1, revisionQueue.length)];
        if (revItem) {
          idx.REV += 1;
          insertTask.run(
            `pt-${randomUUID()}`,
            dayId,
            planId,
            input.userId,
            revItem.subjectCode,
            revItem.chapterId,
            revItem.topicId,
            'REVISION',
            `${revItem.chapterName} — Weekly Revision & Backlog Catch-up`,
            Math.min(90, dailyMinutes),
            'MEDIUM',
            'MEDIUM',
            1,
            now,
          );
        }
        continue;
      }

      // Regular study day: max 1 task per subject (max 2-3 new/active topics/day) + optional revision within dailyMinutes
      let usedMinutes = 0;
      let order = 1;
      for (const code of ['PHY', 'CHE', 'MAT'] as const) {
        const q = queues[code];
        const item = q[idx[code]];
        if (!item) continue;
        if (usedMinutes + item.minutes > dailyMinutes && order > 1) continue;
        idx[code] += 1;
        usedMinutes += item.minutes;
        plannedChapterIds.add(item.chapterId);
        const label =
          item.taskType === 'PYQ'
            ? `${item.chapterName}: ${item.topicName} — PYQ Practice`
            : item.taskType === 'REVISION'
              ? `${item.chapterName}: ${item.topicName} — Concept Revision`
              : `${item.chapterName}: ${item.topicName} — Concept & Solved Examples`;

        insertTask.run(
          `pt-${randomUUID()}`,
          dayId,
          planId,
          input.userId,
          code,
          item.chapterId,
          item.topicId,
          item.taskType,
          label,
          item.minutes,
          item.priority,
          item.difficulty,
          order++,
          now,
        );
      }

      if (usedMinutes + 30 <= dailyMinutes && revisionQueue.length > 0) {
        const revItem = revisionQueue[idx.REV % revisionQueue.length];
        idx.REV += 1;
        insertTask.run(
          `pt-${randomUUID()}`,
          dayId,
          planId,
          input.userId,
          revItem.subjectCode,
          revItem.chapterId,
          revItem.topicId,
          'REVISION',
          `${revItem.chapterName} — Quick Formula & Mistake Revision`,
          30,
          'MEDIUM',
          'MEDIUM',
          order++,
          now,
        );
      }
    }

    const remainingUncovered = activeChapters
      .filter((c) => !plannedChapterIds.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, subject: c.subject_name }));

    const estimatedWorkloadHours = Math.round(
      activeChapters.reduce((acc, c) => acc + (topicsByChapter.get(c.id)?.length ?? 2) * 1.5, 0),
    );
    const availableStudyHours = Math.round(totalDays * dailyHours * 0.8);

    const coverageSummary = {
      totalSyllabusChapters: chapters.length,
      alreadyCompletedCount: completedSet.size,
      plannedChaptersCount: plannedChapterIds.size,
      remainingUncoveredCount: remainingUncovered.length,
      remainingUncoveredChapters: remainingUncovered.slice(0, 15),
      estimatedWorkloadHours,
      availableStudyHours,
      coverageNote:
        remainingUncovered.length > 0
          ? `At ${dailyHours} hrs/day over ${totalDays} days, ${plannedChapterIds.size} of ${activeChapters.length} remaining chapters fit cleanly. ${remainingUncovered.length} chapter(s) remain outside this window.`
          : `All ${activeChapters.length} remaining chapters fit within your ${totalDays}-day schedule at ${dailyHours} hrs/day.`,
    };

    db.prepare('UPDATE study_plans SET coverage_summary_json = ? WHERE id = ?').run(
      JSON.stringify(coverageSummary),
      planId,
    );

    db.exec('COMMIT');

    return {
      planId,
      durationMonths: input.durationMonths,
      totalDays,
      startDate: todayIso,
      examDate,
      dailyHours,
      coverageSummary,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function applyDailyCheckin(params: {
  userId: string;
  planDate: string;
  overallStatus: 'COMPLETED' | 'PARTIAL' | 'NOT_COMPLETED';
  note?: string;
  taskFeedback: Array<{
    taskId: string;
    status: 'COMPLETED' | 'PARTIAL' | 'NOT_COMPLETED' | 'NEEDS_REVISION';
    confidence?: number;
    actualMinutes?: number;
  }>;
}) {
  const db = getDb();
  const now = new Date().toISOString();
  const day = db
    .prepare('SELECT id, plan_id FROM study_plan_days WHERE user_id = ? AND plan_date = ?')
    .get(params.userId, params.planDate) as { id: string; plan_id: string } | undefined;

  if (!day) {
    return { updated: false, rescheduledCount: 0, spacedRevisionsAdded: 0 };
  }

  let rescheduledCount = 0;
  let spacedRevisionsAdded = 0;

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE study_plan_days SET checkin_status = ?, checkin_note = ? WHERE id = ?').run(
      params.overallStatus,
      params.note ?? '',
      day.id,
    );

    const nextDays = db
      .prepare(
        `SELECT id, plan_date FROM study_plan_days
         WHERE user_id = ? AND plan_date > ? AND is_mock_day = 0
         ORDER BY plan_date ASC LIMIT 35`,
      )
      .all(params.userId, params.planDate) as Array<{ id: string; plan_date: string }>;

    for (const fb of params.taskFeedback) {
      const task = db
        .prepare('SELECT * FROM study_plan_tasks WHERE id = ? AND user_id = ?')
        .get(fb.taskId, params.userId) as Record<string, unknown> | undefined;
      if (!task) continue;

      db.prepare(
        `UPDATE study_plan_tasks
         SET status = ?, confidence_rating = ?, actual_minutes = ?, completed_at = ?
         WHERE id = ?`,
      ).run(
        fb.status,
        fb.confidence ?? null,
        fb.actualMinutes ?? Number(task.estimated_minutes ?? 45),
        fb.status === 'COMPLETED' ? now : null,
        fb.taskId,
      );

      // Automatic Revision & Rescheduling Logic (Part 7)
      if (fb.status === 'NOT_COMPLETED' || fb.status === 'PARTIAL') {
        const targetDay = nextDays[0];
        if (targetDay) {
          rescheduledCount += 1;
          db.prepare(
            `INSERT INTO study_plan_tasks
              (id, plan_day_id, plan_id, user_id, subject_code, chapter_id, topic_id, task_type, title, estimated_minutes, priority, difficulty, status, sort_order, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'HIGH', ?, 'PENDING', 99, ?)`,
          ).run(
            `pt-${randomUUID()}`,
            targetDay.id,
            day.plan_id,
            params.userId,
            String(task.subject_code),
            (task.chapter_id as string | null) ?? null,
            (task.topic_id as string | null) ?? null,
            String(task.task_type),
            `${String(task.title)} (Rescheduled)`,
            Math.min(45, Number(task.estimated_minutes ?? 45)),
            String(task.difficulty ?? 'MEDIUM'),
            now,
          );
        }
      } else if (fb.status === 'NEEDS_REVISION' || (fb.confidence !== undefined && fb.confidence <= 2)) {
        // Low confidence -> add conceptual revision + easy practice in +1d and +3d
        for (const offset of [0, 2]) {
          const targetDay = nextDays[offset];
          if (!targetDay) continue;
          spacedRevisionsAdded += 1;
          db.prepare(
            `INSERT INTO study_plan_tasks
              (id, plan_day_id, plan_id, user_id, subject_code, chapter_id, topic_id, task_type, title, estimated_minutes, priority, difficulty, status, sort_order, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'REVISION', ?, 35, 'HIGH', 'EASY', 'PENDING', 95, ?)`,
          ).run(
            `pt-${randomUUID()}`,
            targetDay.id,
            day.plan_id,
            params.userId,
            String(task.subject_code),
            (task.chapter_id as string | null) ?? null,
            (task.topic_id as string | null) ?? null,
            `${String(task.title).replace(/\s*\(Rescheduled\)/g, '')} — Confidence Revision`,
            now,
          );
        }
      } else if (fb.status === 'COMPLETED' && (fb.confidence ?? 4) >= 3) {
        // Good performance -> spaced revision intervals (+1d, +3d, +7d, +14d, +30d)
        for (const offset of [0, 2, 6, 13, 29]) {
          const targetDay = nextDays[offset];
          if (!targetDay) continue;
          spacedRevisionsAdded += 1;
          db.prepare(
            `INSERT INTO study_plan_tasks
              (id, plan_day_id, plan_id, user_id, subject_code, chapter_id, topic_id, task_type, title, estimated_minutes, priority, difficulty, status, sort_order, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'REVISION', ?, 25, 'MEDIUM', 'MEDIUM', 'PENDING', 98, ?)`,
          ).run(
            `pt-${randomUUID()}`,
            targetDay.id,
            day.plan_id,
            params.userId,
            String(task.subject_code),
            (task.chapter_id as string | null) ?? null,
            (task.topic_id as string | null) ?? null,
            `${String(task.title).replace(/\s*\(Rescheduled\)/g, '')} — Spaced Review (+${offset + 1}d)`,
            now,
          );
        }
      }
    }

    db.exec('COMMIT');
    return { updated: true, rescheduledCount, spacedRevisionsAdded };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getMotivationSummary(userId: string) {
  const db = getDb();
  const completedTasks = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM study_plan_tasks WHERE user_id = ? AND status = 'COMPLETED'`)
      .get(userId) as { cnt: number }
  ).cnt;
  const revisedChapters = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT chapter_id) as cnt FROM study_plan_tasks
         WHERE user_id = ? AND task_type = 'REVISION' AND status = 'COMPLETED'`,
      )
      .get(userId) as { cnt: number }
  ).cnt;
  const attempts = db
    .prepare('SELECT COUNT(*) as total, COALESCE(SUM(is_correct), 0) as correct FROM question_attempts WHERE user_id = ?')
    .get(userId) as { total: number; correct: number };
  const profile = db
    .prepare('SELECT streak_days FROM profiles WHERE user_id = ?')
    .get(userId) as { streak_days: number } | undefined;

  const milestones: string[] = [];
  if (completedTasks > 0) milestones.push(`You completed ${completedTasks} planned study task(s).`);
  if (revisedChapters > 0) milestones.push(`You revised ${revisedChapters} chapter(s) through scheduled reviews.`);
  if (attempts.total > 0) {
    const acc = Math.round((attempts.correct / attempts.total) * 100);
    milestones.push(`Your verified PYQ accuracy is ${acc}% across ${attempts.total} attempt(s).`);
  }
  if ((profile?.streak_days ?? 0) > 0) {
    milestones.push(`You maintained a ${profile!.streak_days}-day study consistency streak.`);
  }
  if (milestones.length === 0) {
    milestones.push('Complete your first daily study task or PYQ set to start tracking real milestones.');
  }

  return {
    completedTasks,
    revisedChapters,
    pyqAttempted: attempts.total,
    pyqAccuracyPct: attempts.total > 0 ? Math.round((attempts.correct / attempts.total) * 100) : null,
    streakDays: profile?.streak_days ?? 0,
    milestones,
  };
}
