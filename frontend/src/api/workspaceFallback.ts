import syllabusData from '../../../data/syllabus/jee-syllabus.json';

interface WorkspaceStore {
  journal: Array<Record<string, unknown>>;
  doubts: Array<Record<string, unknown>>;
  materials: Array<Record<string, unknown>>;
  notes: Array<Record<string, unknown>>;
  tests: Array<Record<string, unknown>>;
  testQuestions: Array<Record<string, unknown>>;
  events: Array<Record<string, unknown>>;
  reminders: Array<Record<string, unknown>>;
  mistakes?: Array<Record<string, unknown>>;
}

const CHAPTER_PREREQS: Record<string, string[]> = {
  'ch-phy-laws': ['ch-phy-kinematics'],
  'ch-phy-work': ['ch-phy-laws'],
  'ch-phy-rotational': ['ch-phy-work'],
  'ch-phy-electrostatics': ['ch-phy-laws'],
  'ch-phy-current': ['ch-phy-electrostatics'],
  'ch-phy-magnetism': ['ch-phy-current'],
  'ch-chem-bonding': ['ch-chem-atomic'],
  'ch-chem-thermo': ['ch-chem-atomic'],
  'ch-chem-eq': ['ch-chem-thermo'],
  'ch-chem-goc': ['ch-chem-bonding'],
  'ch-chem-hydrocarbons': ['ch-chem-goc'],
  'ch-math-quad': ['ch-math-sets'],
  'ch-math-seq': ['ch-math-sets'],
  'ch-math-limits': ['ch-math-sets'],
  'ch-math-diff': ['ch-math-limits'],
  'ch-math-int': ['ch-math-diff'],
  'ch-math-conic': ['ch-math-quad'],
};

function loadStore(userId: string): WorkspaceStore {
  try {
    const raw = localStorage.getItem(`jee_workspace_v1_${userId}`);
    if (raw) return JSON.parse(raw) as WorkspaceStore;
  } catch {
    // ignore
  }
  return {
    journal: [],
    doubts: [],
    materials: [],
    notes: [],
    tests: [],
    testQuestions: [],
    events: [],
    reminders: [],
  };
}

function saveStore(userId: string, store: WorkspaceStore): void {
  localStorage.setItem(`jee_workspace_v1_${userId}`, JSON.stringify(store));
}

export function handleWorkspaceFallback(
  cleanPath: string,
  method: string,
  body: Record<string, unknown>,
  userId: string,
  userTopicProgress: Record<string, { status?: string }>,
): unknown {
  const store = loadStore(userId);
  const now = new Date().toISOString();

  /* 1. JOURNAL */
  if (cleanPath === '/workspace/journal') {
    if (method === 'GET') return { entries: store.journal };
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      const entry = {
        id,
        entry_date: body.entryDate || now.slice(0, 10),
        studied: body.studied || '',
        understood: body.understood || '',
        difficulties: body.difficulties || '',
        learnings: body.learnings || '',
        next_day_notes: body.nextDayNotes || '',
        prompt_question: body.promptQuestion || 'What did you improve today?',
        created_at: now,
        updated_at: now,
      };
      if (!store.journal.some((e) => e.id === id)) store.journal.unshift(entry);
      saveStore(userId, store);
      return { entry };
    }
  }
  const jMatch = cleanPath.match(/^\/workspace\/journal\/([^/]+)$/);
  if (jMatch) {
    if (method === 'DELETE') {
      store.journal = store.journal.filter((e) => e.id !== jMatch[1]);
      saveStore(userId, store);
      return { deleted: true };
    }
    if (method === 'PATCH') {
      const item = store.journal.find((e) => e.id === jMatch[1]);
      if (item) {
        if (body.entryDate !== undefined) item.entry_date = body.entryDate;
        if (body.studied !== undefined) item.studied = body.studied;
        if (body.understood !== undefined) item.understood = body.understood;
        if (body.difficulties !== undefined) item.difficulties = body.difficulties;
        if (body.learnings !== undefined) item.learnings = body.learnings;
        if (body.nextDayNotes !== undefined) item.next_day_notes = body.nextDayNotes;
        item.updated_at = now;
        saveStore(userId, store);
      }
      return { entry: item };
    }
  }

  /* 2. DOUBTS */
  if (cleanPath === '/workspace/doubts') {
    if (method === 'GET') return { doubts: store.doubts };
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      const status = String(body.status || 'UNRESOLVED');
      const doubt = {
        id,
        subject_label: body.subjectLabel || 'Physics',
        chapter_label: body.chapterLabel || '',
        topic_label: body.topicLabel || '',
        description: body.description || '',
        attachment_data: body.attachmentData || '',
        priority: body.priority || 'MEDIUM',
        status,
        resolution_notes: body.resolutionNotes || '',
        resolved_at: status === 'RESOLVED' ? now : null,
        created_at: now,
        updated_at: now,
      };
      if (!store.doubts.some((d) => d.id === id)) store.doubts.unshift(doubt);
      saveStore(userId, store);
      return { doubt };
    }
  }
  const dMatch = cleanPath.match(/^\/workspace\/doubts\/([^/]+)$/);
  if (dMatch) {
    if (method === 'DELETE') {
      store.doubts = store.doubts.filter((d) => d.id !== dMatch[1]);
      saveStore(userId, store);
      return { deleted: true };
    }
    if (method === 'PATCH') {
      const item = store.doubts.find((d) => d.id === dMatch[1]);
      if (item) {
        if (body.subjectLabel !== undefined) item.subject_label = body.subjectLabel;
        if (body.chapterLabel !== undefined) item.chapter_label = body.chapterLabel;
        if (body.topicLabel !== undefined) item.topic_label = body.topicLabel;
        if (body.description !== undefined) item.description = body.description;
        if (body.priority !== undefined) item.priority = body.priority;
        if (body.status !== undefined) {
          item.status = body.status;
          item.resolved_at = body.status === 'RESOLVED' ? item.resolved_at || now : null;
        }
        if (body.resolutionNotes !== undefined) item.resolution_notes = body.resolutionNotes;
        item.updated_at = now;
        saveStore(userId, store);
      }
      return { doubt: item };
    }
  }

  /* 3. MATERIALS */
  if (cleanPath === '/workspace/materials') {
    if (method === 'GET') return { materials: store.materials };
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      const material = {
        id,
        title: body.title || 'Untitled',
        subject_label: body.subjectLabel || 'General',
        chapter_label: body.chapterLabel || '',
        topic_label: body.topicLabel || '',
        resource_type: body.resourceType || 'LINK',
        url_or_ref: body.urlOrRef || '',
        file_name: body.fileName || '',
        file_mime: body.fileMime || '',
        file_size: Number(body.fileSize || 0),
        file_data: body.fileData || '',
        description: body.description || '',
        created_at: now,
      };
      if (!store.materials.some((m) => m.id === id)) store.materials.unshift(material);
      saveStore(userId, store);
      return { material };
    }
  }
  const mMatch = cleanPath.match(/^\/workspace\/materials\/([^/]+)$/);
  if (mMatch && method === 'DELETE') {
    store.materials = store.materials.filter((m) => m.id !== mMatch[1]);
    saveStore(userId, store);
    return { deleted: true };
  }

  /* 4. TOPIC NOTES */
  if (cleanPath === '/workspace/notes' && method === 'GET') {
    return { notes: store.notes };
  }
  const nTopicMatch = cleanPath.match(/^\/workspace\/notes\/topic\/([^/]+)$/);
  if (nTopicMatch) {
    const topicId = nTopicMatch[1];
    if (method === 'GET') {
      return { note: store.notes.find((n) => n.topic_id === topicId) ?? null };
    }
    if (method === 'PUT') {
      let note = store.notes.find((n) => n.topic_id === topicId);
      if (note) {
        Object.assign(note, {
          subject_label: body.subjectLabel ?? note.subject_label,
          topic_label: body.topicLabel ?? note.topic_label,
          title: body.title ?? note.title,
          content_markdown: body.contentMarkdown ?? note.content_markdown,
          formulas: body.formulas ?? note.formulas,
          examples: body.examples ?? note.examples,
          observations: body.observations ?? note.observations,
          updated_at: now,
        });
      } else {
        note = {
          id: crypto.randomUUID(),
          topic_id: topicId,
          subject_label: body.subjectLabel || '',
          topic_label: body.topicLabel || '',
          title: body.title || '',
          content_markdown: body.contentMarkdown || '',
          formulas: body.formulas || '',
          examples: body.examples || '',
          observations: body.observations || '',
          created_at: now,
          updated_at: now,
        };
        store.notes.unshift(note);
      }
      saveStore(userId, store);
      return { note };
    }
  }
  const nDelMatch = cleanPath.match(/^\/workspace\/notes\/([^/]+)$/);
  if (nDelMatch && method === 'DELETE') {
    store.notes = store.notes.filter((n) => n.id !== nDelMatch[1]);
    saveStore(userId, store);
    return { deleted: true };
  }

  /* 5. CHAPTER DEPENDENCIES */
  if (cleanPath === '/workspace/dependencies') {
    const nodes = syllabusData.subjects.flatMap((s) =>
      s.chapters.map((c) => {
        const total = c.topics.length;
        const done = c.topics.filter((t) => {
          const st = userTopicProgress[t.id]?.status;
          return st === 'PRACTICING' || st === 'MASTERED';
        }).length;
        return {
          id: c.id,
          name: c.name,
          subjectCode: s.code,
          subjectName: s.name,
          totalTopics: total,
          completedTopics: done,
          completionPct: total > 0 ? Math.round((done / total) * 100) : 0,
          isCompleted: total > 0 && done >= total,
          prerequisites: CHAPTER_PREREQS[c.id] ?? [],
        };
      }),
    );
    return { nodes };
  }

  /* 6. TEST REVIEWS */
  if (cleanPath === '/workspace/tests') {
    if (method === 'GET') {
      return {
        reviews: store.tests.map((t) => ({
          ...t,
          questions: store.testQuestions.filter((q) => q.test_review_id === t.id),
        })),
      };
    }
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      if (!store.tests.some((t) => t.id === id)) {
        store.tests.unshift({
          id,
          test_name: body.testName,
          test_date: body.testDate,
          total_questions: Number(body.totalQuestions || 0),
          correct_count: Number(body.correctCount || 0),
          incorrect_count: Number(body.incorrectCount || 0),
          unattempted_count: Number(body.unattemptedCount || 0),
          time_taken_minutes: Number(body.timeTakenMinutes || 0),
          physics_marks: Number(body.physicsMarks || 0),
          chemistry_marks: Number(body.chemistryMarks || 0),
          math_marks: Number(body.mathMarks || 0),
          total_score: Number(body.totalScore || 0),
          max_score: Number(body.maxScore || 300),
          subjectBreakdown: body.subjectBreakdown || {},
          chapterBreakdown: body.chapterBreakdown || {},
          created_at: now,
        });
      }
      saveStore(userId, store);
      return { id };
    }
  }
  const tDelMatch = cleanPath.match(/^\/workspace\/tests\/([^/]+)$/);
  if (tDelMatch && method === 'DELETE') {
    store.tests = store.tests.filter((t) => t.id !== tDelMatch[1]);
    store.testQuestions = store.testQuestions.filter((q) => q.test_review_id !== tDelMatch[1]);
    saveStore(userId, store);
    return { deleted: true };
  }
  const tQAddMatch = cleanPath.match(/^\/workspace\/tests\/([^/]+)\/questions$/);
  if (tQAddMatch && method === 'POST') {
    const id = String(body.id || crypto.randomUUID());
    store.testQuestions.unshift({
      id,
      test_review_id: tQAddMatch[1],
      question_ref: body.questionRef,
      subject_label: body.subjectLabel || 'Physics',
      chapter_label: body.chapterLabel || '',
      is_correct: body.isCorrect ? 1 : 0,
      unattempted: body.unattempted ? 1 : 0,
      time_spent_sec: Number(body.timeSpentSec || 60),
      difficulty: body.difficulty || 'MEDIUM',
      mistake_reason: body.mistakeReason || '',
      next_time_plan: body.nextTimePlan || '',
      to_revise: body.toRevise ? 1 : 0,
      created_at: now,
    });
    saveStore(userId, store);
    return { id };
  }
  const tQPatchMatch = cleanPath.match(/^\/workspace\/tests\/questions\/([^/]+)$/);
  if (tQPatchMatch) {
    if (method === 'PATCH') {
      const q = store.testQuestions.find((x) => x.id === tQPatchMatch[1]);
      if (q && typeof body.toRevise === 'boolean') {
        q.to_revise = body.toRevise ? 1 : 0;
        saveStore(userId, store);
      }
      return { updated: true };
    }
    if (method === 'DELETE') {
      store.testQuestions = store.testQuestions.filter((x) => x.id !== tQPatchMatch[1]);
      saveStore(userId, store);
      return { deleted: true };
    }
  }

  /* 7. EXAM CALENDAR */
  if (cleanPath === '/workspace/calendar') {
    if (method === 'GET') return { events: store.events };
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      const event = {
        id,
        title: body.title,
        event_type: body.eventType || 'DEADLINE',
        event_date: body.eventDate,
        is_verified: body.isVerified ? 1 : 0,
        notes: body.notes || '',
        created_at: now,
        updated_at: now,
      };
      if (!store.events.some((e) => e.id === id)) store.events.push(event);
      saveStore(userId, store);
      return { event };
    }
  }
  const cMatch = cleanPath.match(/^\/workspace\/calendar\/([^/]+)$/);
  if (cMatch) {
    if (method === 'DELETE') {
      store.events = store.events.filter((e) => e.id !== cMatch[1]);
      saveStore(userId, store);
      return { deleted: true };
    }
    if (method === 'PATCH') {
      const ev = store.events.find((e) => e.id === cMatch[1]);
      if (ev) {
        if (body.title !== undefined) ev.title = body.title;
        if (body.eventType !== undefined) ev.event_type = body.eventType;
        if (body.eventDate !== undefined) ev.event_date = body.eventDate;
        if (body.isVerified !== undefined) ev.is_verified = body.isVerified ? 1 : 0;
        if (body.notes !== undefined) ev.notes = body.notes;
        ev.updated_at = now;
        saveStore(userId, store);
      }
      return { event: ev };
    }
  }

  /* 8. REMINDERS */
  if (cleanPath === '/workspace/reminders') {
    if (method === 'GET') return { reminders: store.reminders };
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      const reminder = {
        id,
        title: body.title,
        category: body.category || 'REVISION',
        remind_at: body.remindAt,
        repeat_rule: body.repeatRule || 'NONE',
        status: body.status || 'PENDING',
        snoozed_until: body.snoozedUntil ?? null,
        notes: body.notes || '',
        created_at: now,
        updated_at: now,
      };
      if (!store.reminders.some((r) => r.id === id)) store.reminders.push(reminder);
      saveStore(userId, store);
      return { reminder };
    }
  }
  const rMatch = cleanPath.match(/^\/workspace\/reminders\/([^/]+)$/);
  if (rMatch) {
    if (method === 'DELETE') {
      store.reminders = store.reminders.filter((r) => r.id !== rMatch[1]);
      saveStore(userId, store);
      return { deleted: true };
    }
    if (method === 'PATCH') {
      const rem = store.reminders.find((r) => r.id === rMatch[1]);
      if (rem) {
        if (body.title !== undefined) rem.title = body.title;
        if (body.status !== undefined) rem.status = body.status;
        if (body.remindAt !== undefined) rem.remind_at = body.remindAt;
        if (body.snoozedUntil !== undefined) rem.snoozed_until = body.snoozedUntil;
        rem.updated_at = now;
        saveStore(userId, store);
      }
      return { reminder: rem };
    }
  }

  /* 10. EXPORT & IMPORT */
  if (cleanPath === '/workspace/export') {
    return {
      exportedAt: now,
      version: '1.0',
      journalEntries: store.journal,
      doubts: store.doubts,
      topicNotes: store.notes,
      testReviews: store.tests,
      examEvents: store.events,
      reminders: store.reminders,
    };
  }
  if (cleanPath === '/workspace/import' && method === 'POST') {
    let importedCount = 0;
    const addUnique = (arr: Array<Record<string, unknown>>, incoming: unknown[]) => {
      for (const item of incoming) {
        const rec = item as Record<string, unknown>;
        const id = String(rec.id || crypto.randomUUID());
        if (!arr.some((x) => x.id === id)) {
          arr.push({ ...rec, id });
          importedCount++;
        }
      }
    };
    if (Array.isArray(body.journalEntries)) addUnique(store.journal, body.journalEntries);
    if (Array.isArray(body.doubts)) addUnique(store.doubts, body.doubts);
    if (Array.isArray(body.examEvents)) addUnique(store.events, body.examEvents);
    saveStore(userId, store);
    return { importedCount, message: `Safely restored ${importedCount} new records.` };
  }

  /* 11. MISTAKE NOTEBOOK */
  if (!store.mistakes) store.mistakes = [];
  if (cleanPath === '/workspace/mistakes') {
    if (method === 'GET') {
      const categories = ['CONCEPTUAL', 'CALCULATION', 'SILLY', 'TIME_MANAGEMENT'].map((cat) => ({
        category: cat,
        count: store.mistakes!.filter((m) => m.category === cat).length,
        unresolvedCount: store.mistakes!.filter((m) => m.category === cat && !m.is_resolved).length,
      }));
      return { mistakes: store.mistakes, categoryBreakdown: categories };
    }
    if (method === 'POST') {
      const id = String(body.id || crypto.randomUUID());
      const mistake = {
        id,
        question_id: body.questionId ?? null,
        question_ref: body.questionRef || 'Question',
        subject_label: body.subjectLabel || 'Physics',
        chapter_label: body.chapterLabel || '',
        topic_label: body.topicLabel || '',
        category: body.category || 'CONCEPTUAL',
        reason: body.reason || '',
        personal_notes: body.personalNotes || '',
        is_resolved: body.isResolved ? 1 : 0,
        reattempt_count: 0,
        last_reattempted_at: null,
        created_at: now,
        updated_at: now,
      };
      store.mistakes.unshift(mistake);
      saveStore(userId, store);
      return { mistake };
    }
  }
  const mReMatch = cleanPath.match(/^\/workspace\/mistakes\/([^/]+)\/reattempt$/);
  if (mReMatch && method === 'POST') {
    const item = store.mistakes.find((m) => m.id === mReMatch[1]);
    if (item) {
      item.reattempt_count = Number(item.reattempt_count || 0) + 1;
      item.last_reattempted_at = now;
      item.updated_at = now;
      saveStore(userId, store);
    }
    return { mistake: item };
  }
  const misMatch = cleanPath.match(/^\/workspace\/mistakes\/([^/]+)$/);
  if (misMatch) {
    if (method === 'DELETE') {
      store.mistakes = store.mistakes.filter((m) => m.id !== misMatch[1]);
      saveStore(userId, store);
      return { deleted: true };
    }
    if (method === 'PATCH') {
      const item = store.mistakes.find((m) => m.id === misMatch[1]);
      if (item) {
        if (body.category !== undefined) item.category = body.category;
        if (body.reason !== undefined) item.reason = body.reason;
        if (body.personalNotes !== undefined) item.personal_notes = body.personalNotes;
        if (body.isResolved !== undefined) item.is_resolved = body.isResolved ? 1 : 0;
        item.updated_at = now;
        saveStore(userId, store);
      }
      return { mistake: item };
    }
  }

  return {};
}
