import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Play,
  Plus,
} from 'lucide-react';
import syllabusData from '../../../data/syllabus/jee-syllabus.json';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';

interface PlanTask {
  id: string;
  subject_code: string;
  chapter_id: string | null;
  topic_id: string | null;
  task_type: string;
  title: string;
  estimated_minutes: number;
  actual_minutes: number;
  priority: string;
  difficulty: string;
  status: string;
}

interface PlanDay {
  id: string;
  day_number: number;
  plan_date: string;
  is_buffer_day: number;
  is_mock_day: number;
  checkin_status: string | null;
  tasks: PlanTask[];
}

interface CurrentPlanResponse {
  plan: {
    id: string;
    duration_months: number;
    total_days: number;
    start_date: string;
    exam_date: string;
    daily_hours: number;
  } | null;
  days: PlanDay[];
}

type ChapterChoice = 'COMPLETED' | 'PENDING' | 'NEEDS_REVISION';

export function StudyPlanPage() {
  const { profile } = useAuth();
  const [data, setData] = useState<CurrentPlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'CALENDAR' | 'CREATE' | 'CHAPTERS'>('CALENDAR');

  // Single duration selector + optional exam date
  const [durationDays, setDurationDays] = useState<number>(90);
  const [examDate, setExamDate] = useState<string>('');
  const [dailyHours, setDailyHours] = useState<number>(profile?.dailyHours ?? 6);
  const [generating, setGenerating] = useState(false);

  // Tap Chapters Completed (radio status per chapter, NO confidence scores)
  const [activeSubCode, setActiveSubCode] = useState<'PHY' | 'CHE' | 'MAT'>('PHY');
  const [chapterStatus, setChapterStatus] = useState<Record<string, ChapterChoice>>({});

  // Calendar state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [calMonth, setCalMonth] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const load = useCallback(async () => {
    try {
      const [planRes, diagRes] = await Promise.all([
        apiFetch<CurrentPlanResponse>('/planner/current'),
        apiFetch<{ chapterAssessments?: Array<{ chapter_id?: string; chapterId?: string; status: string }> }>(
          '/intelligence/diagnostics',
        ).catch(() => ({ chapterAssessments: [] })),
      ]);
      setData(planRes);
      if (!planRes.plan) setView('CREATE');

      const map: Record<string, ChapterChoice> = {};
      for (const c of diagRes.chapterAssessments ?? []) {
        const cid = String(c.chapter_id || c.chapterId || '');
        if (!cid) continue;
        if (c.status === 'FULLY_MASTERED' || c.status === 'REVISION_COMPLETED') {
          map[cid] = 'COMPLETED';
        } else if (c.status === 'REVISION_REQUIRED' || c.status === 'NEEDS_REVISION') {
          map[cid] = 'NEEDS_REVISION';
        } else {
          map[cid] = 'PENDING';
        }
      }
      setChapterStatus((prev) => (Object.keys(prev).length > 0 ? prev : map));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const computeEffectiveDays = (): number => {
    if (examDate) {
      const diff = Math.ceil((Date.parse(examDate) - Date.now()) / 86400_000);
      if (Number.isFinite(diff) && diff >= 1) return Math.min(365, diff);
    }
    return Math.max(7, Math.min(365, Math.round(durationDays)));
  };

  const generatePlan = async (statusOverride?: Record<string, ChapterChoice>) => {
    setGenerating(true);
    const chosen = statusOverride ?? chapterStatus;
    const completedIds = Object.entries(chosen).filter(([, s]) => s === 'COMPLETED').map(([id]) => id);
    const revisionIds = Object.entries(chosen).filter(([, s]) => s === 'NEEDS_REVISION').map(([id]) => id);
    const totalDays = computeEffectiveDays();
    const durationMonths = Math.max(1, Math.min(12, Math.round(totalDays / 30)));

    try {
      await apiFetch('/planner/generate', {
        method: 'POST',
        body: JSON.stringify({
          durationMonths,
          totalDays,
          dailyHours: Math.max(1, Math.min(16, dailyHours)),
          examDate: examDate || undefined,
          completedChapterIds: completedIds,
          studyingChapterIds: [],
          weakChapterIds: [],
          revisionChapterIds: revisionIds,
        }),
      });
      await load();
      setView('CALENDAR');
    } finally {
      setGenerating(false);
    }
  };

  const toggleTaskComplete = async (day: PlanDay, task: PlanTask) => {
    const nextStatus = task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    await apiFetch('/planner/checkin', {
      method: 'POST',
      body: JSON.stringify({
        planDate: day.plan_date,
        overallStatus: 'PARTIAL',
        tasks: [{ taskId: task.id, status: nextStatus, confidenceRating: 3 }],
      }),
    }).catch(() => {});
    await load();
  };

  const dayMap = useMemo(() => {
    const m = new Map<string, PlanDay>();
    for (const d of data?.days ?? []) m.set(d.plan_date, d);
    return m;
  }, [data]);

  const selectedDay = dayMap.get(selectedDate) ?? data?.days?.[0] ?? null;

  const calendarCells = useMemo(() => {
    const y = calMonth.getFullYear();
    const m = calMonth.getMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr: ds, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  const activeSubject =
    syllabusData.subjects.find((s) => s.code === activeSubCode) ?? syllabusData.subjects[0];

  if (loading) {
    return <div className="clay-card" style={{ height: 140, opacity: 0.5 }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Compact Header — single line */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h1 style={{ fontSize: 18, fontWeight: 800, margin: 0, whiteSpace: 'nowrap' }}>
          Study Plan
        </h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ClayButton
            variant={view === 'CHAPTERS' ? 'primary' : 'ghost'}
            onClick={() => setView('CHAPTERS')}
            style={{ minHeight: 38, padding: '0 10px', fontSize: 12, whiteSpace: 'nowrap' }}
          >
            <ListChecks size={14} /> Tap Chapters
          </ClayButton>
          <ClayButton
            variant={view === 'CREATE' ? 'primary' : 'secondary'}
            onClick={() => setView(view === 'CREATE' ? 'CALENDAR' : 'CREATE')}
            style={{ minHeight: 38, padding: '0 12px', fontSize: 12, whiteSpace: 'nowrap' }}
          >
            <Plus size={14} /> Plan
          </ClayButton>
        </div>
      </div>

      {/* PANEL: CREATE STUDY PLAN (Single duration input + optional exam date) */}
      {view === 'CREATE' && (
        <ClayCard style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              Duration (days)
              <input
                type="number"
                min={7}
                max={365}
                className="clay-input mono"
                placeholder="e.g. 90"
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
              />
            </label>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              JEE Exam Date (optional)
              <input
                type="date"
                className="clay-input"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </label>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              Daily Hours
              <input
                type="number"
                min={1}
                max={16}
                step={0.5}
                className="clay-input mono"
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value))}
              />
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {examDate ? `Auto: ${computeEffectiveDays()} days until exam` : `Using ${computeEffectiveDays()} days`}
            </span>
            <ClayButton
              disabled={generating}
              onClick={() => void generatePlan()}
              style={{ minHeight: 42, padding: '0 16px', fontSize: 13 }}
            >
              <Plus size={14} /> {generating ? 'Generating...' : 'Save Plan'}
            </ClayButton>
          </div>
        </ClayCard>
      )}

      {/* PANEL: TAP CHAPTERS COMPLETED (Radio buttons: Completed / Pending / Needs Revision) */}
      {view === 'CHAPTERS' && (
        <ClayCard style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['PHY', 'CHE', 'MAT'] as const).map((code) => (
              <ClayButton
                key={code}
                variant={activeSubCode === code ? 'primary' : 'ghost'}
                onClick={() => setActiveSubCode(code)}
                style={{ flex: 1, minHeight: 38, fontSize: 12 }}
              >
                {code === 'PHY' ? 'Physics' : code === 'CHE' ? 'Chemistry' : 'Maths'}
              </ClayButton>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '55vh', overflowY: 'auto' }}>
            {activeSubject.chapters.map((ch) => {
              const cur: ChapterChoice = chapterStatus[ch.id] ?? 'PENDING';
              return (
                <div
                  key={ch.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF' }}>{ch.name}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 5 }}>
                    {([
                      ['COMPLETED', 'Completed'],
                      ['PENDING', 'Pending'],
                      ['NEEDS_REVISION', 'Revision'],
                    ] as const).map(([val, label]) => {
                      const active = cur === val;
                      return (
                        <label
                          key={val}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 4,
                            minHeight: 34,
                            padding: '2px 4px',
                            borderRadius: 7,
                            fontSize: 11,
                            fontWeight: active ? 700 : 500,
                            cursor: 'pointer',
                            border: active ? '1px solid #FFFFFF' : '1px solid #262626',
                            background: active ? '#1F1F1F' : 'transparent',
                            color: active ? '#FFFFFF' : '#999999',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <input
                            type="radio"
                            name={`ch-${ch.id}`}
                            checked={active}
                            onChange={() => setChapterStatus((prev) => ({ ...prev, [ch.id]: val }))}
                            style={{ margin: 0, accentColor: '#FFFFFF' }}
                          />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ position: 'sticky', bottom: 0, paddingTop: 6, background: 'var(--bg-card)' }}>
            <ClayButton
              fullWidth
              disabled={generating}
              onClick={() => void generatePlan(chapterStatus)}
              style={{ minHeight: 44 }}
            >
              {generating ? 'Updating Plan...' : 'Save & Update Study Plan'}
            </ClayButton>
          </div>
        </ClayCard>
      )}

      {/* DAILY STUDY CALENDAR */}
      {view === 'CALENDAR' && (
        <>
          <ClayCard style={{ padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                style={{ minWidth: 36, minHeight: 36, background: '#1A1A1A', border: '1px solid #262626', borderRadius: 8, color: '#FFFFFF', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <ChevronLeft size={16} />
              </button>
              <span style={{ fontSize: 13, fontWeight: 700 }}>
                {calMonth.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                style={{ minWidth: 36, minHeight: 36, background: '#1A1A1A', border: '1px solid #262626', borderRadius: 8, color: '#FFFFFF', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', fontSize: 10, color: '#7A7A7A', marginBottom: 4 }}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i}>{d}</div>)}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
              {calendarCells.map((cell, i) => {
                if (!cell) return <div key={`empty-${i}`} />;
                const planDay = dayMap.get(cell.dateStr);
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayIso;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr)}
                    style={{
                      minHeight: 34,
                      borderRadius: 8,
                      border: isSelected ? '1px solid #FFFFFF' : isToday ? '1px solid #77B69A' : '1px solid #1E1E1E',
                      background: isSelected ? '#FFFFFF' : planDay ? '#1A1A1A' : 'transparent',
                      color: isSelected ? '#000000' : planDay ? '#FFFFFF' : '#666666',
                      fontSize: 12,
                      fontWeight: isSelected || isToday ? 700 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    {cell.dayNum}
                  </button>
                );
              })}
            </div>
          </ClayCard>

          {/* Compact Selected Day Tasks */}
          <ClayCard style={{ padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>
                {selectedDay ? `Day ${selectedDay.day_number} · ${selectedDay.plan_date}` : selectedDate}
              </span>
              {data?.plan && (
                <span className="mono" style={{ fontSize: 11, color: '#888888' }}>
                  {data.plan.daily_hours}h/day
                </span>
              )}
            </div>

            {!selectedDay || selectedDay.tasks.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                No scheduled tasks for this date. Tap <strong>+ Plan</strong> to generate a schedule.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {selectedDay.tasks.map((t) => {
                  const done = t.status === 'COMPLETED';
                  return (
                    <div
                      key={t.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'var(--bg-inset)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => void toggleTaskComplete(selectedDay, t)}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          textAlign: 'left',
                          color: done ? '#7A7A7A' : '#FFFFFF',
                          textDecoration: done ? 'line-through' : 'none',
                          fontSize: 13,
                        }}
                      >
                        <CheckCircle2 size={15} color={done ? '#77B69A' : '#525252'} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {t.subject_code}: {t.title}
                        </span>
                      </button>
                      <Link
                        to={t.topic_id ? `/syllabus/topic/${t.topic_id}` : '/pyq'}
                        aria-label="Start task"
                        style={{
                          minWidth: 34,
                          minHeight: 34,
                          borderRadius: 8,
                          background: '#1A1A1A',
                          border: '1px solid #262626',
                          color: '#FFFFFF',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Play size={13} />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </ClayCard>
        </>
      )}
    </div>
  );
}
