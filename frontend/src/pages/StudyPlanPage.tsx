import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import syllabusData from '../../../data/syllabus/jee-syllabus.json';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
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
  confidence_rating: number | null;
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
    coverageSummary: {
      totalSyllabusChapters?: number;
      alreadyCompletedCount?: number;
      plannedChaptersCount?: number;
      remainingUncoveredCount?: number;
      remainingUncoveredChapters?: Array<{ id: string; name: string; subject: string }>;
      estimatedWorkloadHours?: number;
      availableStudyHours?: number;
      coverageNote?: string;
    };
  } | null;
  days: PlanDay[];
}

const DURATIONS = [
  { months: 1, label: '1 Month' },
  { months: 2, label: '2 Months' },
  { months: 3, label: '3 Months' },
  { months: 4, label: '4 Months' },
  { months: 6, label: '6 Months' },
  { months: 9, label: '9 Months' },
  { months: 12, label: '12 Months' },
];

const CONFIDENCE_LABELS = [
  '1. Not understood',
  '2. Need more practice',
  '3. Understand most concepts',
  '4. Confident',
  '5. Independent',
];

export function StudyPlanPage() {
  const { profile } = useAuth();
  const [data, setData] = useState<CurrentPlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'TODAY' | 'CALENDAR' | 'CONFIGURE'>('TODAY');

  // Configurator state (prefilled from onboarding)
  const [durationMonths, setDurationMonths] = useState<number>(3);
  const [customDays, setCustomDays] = useState<number>(90);
  const [useCustomDays, setUseCustomDays] = useState(false);
  const [dailyHours, setDailyHours] = useState<number>(profile?.dailyHours ?? 6);
  const [examDate, setExamDate] = useState<string>('');
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [studyingIds, setStudyingIds] = useState<string[]>([]);
  const [weakIds, setWeakIds] = useState<string[]>([]);
  const [revisionIds, setRevisionIds] = useState<string[]>([]);
  const [activeSubCode, setActiveSubCode] = useState<'PHY' | 'CHE' | 'MAT'>('PHY');
  const [generating, setGenerating] = useState(false);

  // Calendar & Day selection
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [calMonth, setCalMonth] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Daily Check-in state
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [overallCheckin, setOverallCheckin] = useState<'COMPLETED' | 'PARTIAL' | 'NOT_COMPLETED'>('COMPLETED');
  const [taskFeedback, setTaskFeedback] = useState<Record<string, { status: 'COMPLETED' | 'PARTIAL' | 'NOT_COMPLETED' | 'NEEDS_REVISION'; confidence: number }>>({});
  const [checkinResult, setCheckinResult] = useState<string>('');

  const load = useCallback(async () => {
    try {
      const [planRes, diagRes] = await Promise.all([
        apiFetch<CurrentPlanResponse>('/planner/current'),
        apiFetch<{ chapterAssessments?: Array<{ chapter_id?: string; chapterId?: string; status: string; confidence: number }> }>('/intelligence/diagnostics').catch(() => ({ chapterAssessments: [] })),
      ]);
      setData(planRes);
      if (!planRes.plan) {
        setTab('CONFIGURE');
      }
      // Prefill chapter tags from diagnostics if user hasn't picked any yet
      const cas = diagRes.chapterAssessments ?? [];
      if (cas.length > 0 && completedIds.length === 0 && studyingIds.length === 0) {
        const comp: string[] = [];
        const stud: string[] = [];
        const wk: string[] = [];
        const rev: string[] = [];
        for (const c of cas) {
          const cid = String(c.chapter_id || c.chapterId || '');
          if (!cid) continue;
          if (c.status === 'FULLY_MASTERED' || c.status === 'REVISION_COMPLETED') comp.push(cid);
          else if (c.status === 'STUDYING' || c.status === 'THEORY_COMPLETED') stud.push(cid);
          if (Number(c.confidence ?? 3) <= 2) wk.push(cid);
          if (c.status === 'THEORY_COMPLETED' || c.status === 'PYQ_STARTED') rev.push(cid);
        }
        setCompletedIds(comp);
        setStudyingIds(stud);
        setWeakIds(wk);
        setRevisionIds(rev);
      }
    } finally {
      setLoading(false);
    }
  }, [completedIds.length, studyingIds.length]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await apiFetch('/planner/generate', {
        method: 'POST',
        body: JSON.stringify({
          durationMonths: useCustomDays ? Number((customDays / 30).toFixed(2)) : durationMonths,
          totalDays: useCustomDays ? customDays : undefined,
          examDate: examDate || undefined,
          dailyHours,
          completedChapterIds: completedIds,
          studyingChapterIds: studyingIds,
          weakChapterIds: weakIds,
          revisionChapterIds: revisionIds,
        }),
      });
      await load();
      setSelectedDate(todayIso);
      setTab('TODAY');
    } finally {
      setGenerating(false);
    }
  };

  const updateTaskStatus = async (taskId: string, status: string) => {
    await apiFetch(`/planner/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const dayMap = useMemo(() => {
    const m = new Map<string, PlanDay>();
    for (const d of data?.days ?? []) m.set(d.plan_date, d);
    return m;
  }, [data?.days]);

  const selectedDay = dayMap.get(selectedDate) ?? null;

  // Yesterday's date for check-in prompt
  const yesterdayIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const checkinDay = dayMap.get(yesterdayIso) ?? selectedDay;

  const submitCheckin = async () => {
    if (!checkinDay) return;
    const feedback = checkinDay.tasks.map((t) => ({
      taskId: t.id,
      status: taskFeedback[t.id]?.status ?? 'COMPLETED',
      confidence: taskFeedback[t.id]?.confidence ?? 4,
      actualMinutes: t.estimated_minutes,
    }));
    const res = await apiFetch<{ rescheduledCount: number; spacedRevisionsAdded: number }>(
      '/planner/checkin',
      {
        method: 'POST',
        body: JSON.stringify({
          planDate: checkinDay.plan_date,
          overallStatus: overallCheckin,
          taskFeedback: feedback,
        }),
      },
    );
    setCheckinResult(
      `Check-in saved. ${res.rescheduledCount} missed task(s) rescheduled and ${res.spacedRevisionsAdded} spaced revision(s) added.`,
    );
    setCheckinOpen(false);
    await load();
  };

  const toggleId = (list: string[], setter: (v: string[]) => void, id: string) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const subjects = (
    syllabusData as {
      subjects: Array<{ id: string; code: string; name: string; chapters: Array<{ id: string; name: string }> }>;
    }
  ).subjects;
  const activeSubject = subjects.find((s) => s.code === activeSubCode) ?? subjects[0];

  // Calendar grid days
  const calendarCells = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  if (loading) {
    return <div className="clay-card" style={{ height: 160 }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Intelligent Study Plan</h1>
          <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
            {data?.plan
              ? `${data.plan.total_days}-day personalised schedule • ${data.plan.daily_hours} hrs/day • Exam ${data.plan.exam_date}`
              : 'Generate a realistic, day-by-day JEE preparation schedule.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ClayButton variant={tab === 'TODAY' ? 'primary' : 'secondary'} onClick={() => setTab('TODAY')}>
            Daily Study
          </ClayButton>
          <ClayButton variant={tab === 'CALENDAR' ? 'primary' : 'secondary'} onClick={() => setTab('CALENDAR')}>
            <CalendarIcon size={15} /> Calendar
          </ClayButton>
          <ClayButton variant={tab === 'CONFIGURE' ? 'primary' : 'secondary'} onClick={() => setTab('CONFIGURE')}>
            <SlidersHorizontal size={15} /> {data?.plan ? 'Adjust Plan' : 'Create Plan'}
          </ClayButton>
        </div>
      </div>

      {checkinResult && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(119,182,154,0.12)', border: '1px solid rgba(119,182,154,0.35)', color: '#77B69A', fontSize: 13, fontWeight: 600 }}>
          {checkinResult}
        </div>
      )}

      {/* Coverage Warning / Summary */}
      {data?.plan?.coverageSummary?.coverageNote && tab !== 'CONFIGURE' && (
        <ClayCard padding="14px 18px">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 13, color: '#B3B3B3' }}>
              <strong style={{ color: '#FFFFFF' }}>Plan Coverage: </strong>
              {data.plan.coverageSummary.coverageNote}
            </div>
            {(data.plan.coverageSummary.remainingUncoveredCount ?? 0) > 0 && (
              <ClayBadge tone="terracotta">
                <AlertTriangle size={12} /> {data.plan.coverageSummary.remainingUncoveredCount} chapters outside window
              </ClayBadge>
            )}
          </div>
        </ClayCard>
      )}

      {/* TAB 1: DAILY STUDY & CHECK-IN */}
      {tab === 'TODAY' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {checkinDay && checkinDay.tasks.length > 0 && !checkinDay.checkin_status && (
            <ClayCard style={{ borderColor: '#FFFFFF' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#FFFFFF', textTransform: 'uppercase' }}>
                    Daily Check-In ({checkinDay.plan_date})
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                    How did your preparation go for {checkinDay.plan_date}?
                  </div>
                </div>
                <ClayButton onClick={() => setCheckinOpen((v) => !v)}>
                  {checkinOpen ? 'Close Check-in' : 'Quick 1-Tap Check-in'}
                </ClayButton>
              </div>

              {checkinOpen && (
                <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #262626', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'COMPLETED', label: 'Completed' },
                        { id: 'PARTIAL', label: 'Partially completed' },
                        { id: 'NOT_COMPLETED', label: 'Not completed' },
                      ] as const
                    ).map((opt) => (
                      <ClayButton
                        key={opt.id}
                        variant={overallCheckin === opt.id ? 'primary' : 'secondary'}
                        onClick={() => setOverallCheckin(opt.id)}
                      >
                        {opt.label}
                      </ClayButton>
                    ))}
                  </div>

                  {checkinDay.tasks.map((t) => {
                    const cur = taskFeedback[t.id] ?? { status: 'COMPLETED', confidence: 4 };
                    return (
                      <div key={t.id} style={{ background: '#0A0A0A', border: '1px solid #262626', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{t.title}</div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {(
                            [
                              { id: 'COMPLETED', label: 'Completed' },
                              { id: 'PARTIAL', label: 'Partially completed' },
                              { id: 'NOT_COMPLETED', label: 'Not completed' },
                              { id: 'NEEDS_REVISION', label: 'Need more practice' },
                            ] as const
                          ).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setTaskFeedback((p) => ({ ...p, [t.id]: { ...cur, status: st.id } }))}
                              style={{
                                padding: '6px 10px',
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                                border: '1px solid #262626',
                                background: cur.status === st.id ? '#FFFFFF' : '#1A1A1A',
                                color: cur.status === st.id ? '#000000' : '#B3B3B3',
                              }}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ fontSize: 12, color: '#B3B3B3' }}>Confidence:</span>
                          {CONFIDENCE_LABELS.map((lbl, idx) => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => setTaskFeedback((p) => ({ ...p, [t.id]: { ...cur, confidence: idx + 1 } }))}
                              style={{
                                padding: '4px 8px',
                                borderRadius: 6,
                                fontSize: 11,
                                cursor: 'pointer',
                                border: '1px solid #262626',
                                background: cur.confidence === idx + 1 ? '#77B69A' : '#1A1A1A',
                                color: cur.confidence === idx + 1 ? '#000000' : '#B3B3B3',
                                fontWeight: 600,
                              }}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  <ClayButton onClick={() => void submitCheckin()}>
                    Submit Check-In &amp; Auto-Adjust Schedule
                  </ClayButton>
                </div>
              )}
            </ClayCard>
          )}

          {/* Selected Day Schedule */}
          <ClayCard>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
                  {selectedDate === todayIso ? "Today's Plan" : `Schedule for ${selectedDate}`}
                </h2>
                {selectedDay && (
                  <div style={{ fontSize: 12, color: '#B3B3B3', marginTop: 2 }}>
                    Day {selectedDay.day_number} • {selectedDay.is_mock_day ? 'Mock Test Day' : selectedDay.is_buffer_day ? 'Buffer & Catch-up Day' : 'Study Day'}
                  </div>
                )}
              </div>
              <input
                type="date"
                className="clay-input"
                style={{ width: 170 }}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>

            {!selectedDay || selectedDay.tasks.length === 0 ? (
              <div style={{ padding: 20, borderRadius: 10, background: '#0A0A0A', border: '1px solid #262626', textAlign: 'center', color: '#B3B3B3', fontSize: 13 }}>
                {selectedDay?.is_buffer_day
                  ? 'Buffer & Catch-up Day — use this time to clear pending revisions or rest.'
                  : 'No study tasks scheduled for this date. Generate or adjust your plan in Configure.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {selectedDay.tasks.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: '#0A0A0A',
                      border: `1px solid ${t.status === 'COMPLETED' ? '#77B69A' : '#262626'}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div style={{ flex: '1 1 280px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                        <ClayBadge tone="teal">{t.subject_code}</ClayBadge>
                        <ClayBadge tone={t.priority === 'HIGH' ? 'coral' : 'neutral'}>{t.priority}</ClayBadge>
                        <span className="mono" style={{ fontSize: 12, color: '#B3B3B3', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={12} /> {t.estimated_minutes} min
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: t.status === 'COMPLETED' ? '#77B69A' : '#FFFFFF' }}>
                        {t.title}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Link to={t.topic_id ? `/syllabus/topic/${t.topic_id}` : '/focus'} style={{ textDecoration: 'none' }}>
                        <ClayButton variant="secondary" style={{ padding: '7px 12px', fontSize: 12 }}>
                          <Play size={13} /> Start
                        </ClayButton>
                      </Link>
                      <ClayButton
                        variant={t.status === 'COMPLETED' ? 'mint' : 'primary'}
                        style={{ padding: '7px 12px', fontSize: 12 }}
                        onClick={() => void updateTaskStatus(t.id, 'COMPLETED')}
                      >
                        <CheckCircle2 size={13} /> Completed
                      </ClayButton>
                      <ClayButton
                        variant="secondary"
                        style={{ padding: '7px 10px', fontSize: 12 }}
                        onClick={() => void updateTaskStatus(t.id, 'PARTIAL')}
                      >
                        Partial
                      </ClayButton>
                      <ClayButton
                        variant="ghost"
                        style={{ padding: '7px 10px', fontSize: 12 }}
                        onClick={() => void updateTaskStatus(t.id, 'NEEDS_REVISION')}
                      >
                        Need Revision
                      </ClayButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ClayCard>
        </div>
      )}

      {/* TAB 2: CLICKABLE CALENDAR */}
      {tab === 'CALENDAR' && (
        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <ClayButton
              variant="secondary"
              onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
            >
              <ChevronLeft size={16} />
            </ClayButton>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>
              {calMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <ClayButton
              variant="secondary"
              onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
            >
              <ChevronRight size={16} />
            </ClayButton>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 6, textAlign: 'center', fontSize: 12, color: '#7A7A7A', fontWeight: 700 }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {calendarCells.map((cell, i) => {
              if (!cell) return <div key={`empty-${i}`} />;
              const planDay = dayMap.get(cell.dateStr);
              const isSelected = selectedDate === cell.dateStr;
              const isToday = todayIso === cell.dateStr;
              const allDone = planDay && planDay.tasks.length > 0 && planDay.tasks.every((t) => t.status === 'COMPLETED');
              const hasTasks = planDay && planDay.tasks.length > 0;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    setTab('TODAY');
                  }}
                  style={{
                    minHeight: 58,
                    padding: 8,
                    borderRadius: 8,
                    border: `1.5px solid ${isSelected ? '#FFFFFF' : isToday ? '#77B69A' : '#262626'}`,
                    background: isSelected ? '#1A1A1A' : '#0A0A0A',
                    color: '#FFFFFF',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                  }}
                >
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{cell.dayNum}</span>
                  {planDay && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        color: planDay.is_mock_day
                          ? '#D8AE70'
                          : allDone
                            ? '#77B69A'
                            : hasTasks
                              ? '#FFFFFF'
                              : '#7A7A7A',
                      }}
                    >
                      {planDay.is_mock_day
                        ? 'Mock'
                        : planDay.is_buffer_day
                          ? 'Buffer'
                          : allDone
                            ? 'Done'
                            : `${planDay.tasks.length} tasks`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </ClayCard>
      )}

      {/* TAB 3: MINIMUM-KEYBOARD PLAN CONFIGURATOR */}
      {tab === 'CONFIGURE' && (
        <ClayCard>
          <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 0, marginBottom: 14 }}>
            Generate Personalised Study Plan
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>1. Select Preparation Duration</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {DURATIONS.map((d) => (
                  <ClayButton
                    key={d.months}
                    variant={!useCustomDays && durationMonths === d.months ? 'primary' : 'secondary'}
                    onClick={() => {
                      setUseCustomDays(false);
                      setDurationMonths(d.months);
                    }}
                  >
                    {d.label}
                  </ClayButton>
                ))}
                <ClayButton
                  variant={useCustomDays ? 'primary' : 'secondary'}
                  onClick={() => setUseCustomDays(true)}
                >
                  Custom Duration
                </ClayButton>
              </div>
              {useCustomDays && (
                <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input
                    type="range"
                    min={14}
                    max={365}
                    value={customDays}
                    onChange={(e) => setCustomDays(Number(e.target.value))}
                    style={{ flex: 1, accentColor: '#FFFFFF' }}
                  />
                  <span className="mono" style={{ fontSize: 14, fontWeight: 700 }}>{customDays} days</span>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  2. Daily Available Study Hours: <span className="mono" style={{ color: '#FFFFFF' }}>{dailyHours}h</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={14}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#FFFFFF' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  3. Exam Date (Optional)
                </label>
                <input
                  type="date"
                  className="clay-input"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                4. Tap Chapters (Completed / Studying / Weak / Needs Revision)
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                {subjects.map((s) => (
                  <ClayButton
                    key={s.id}
                    variant={activeSubCode === s.code ? 'primary' : 'secondary'}
                    onClick={() => setActiveSubCode(s.code as 'PHY' | 'CHE' | 'MAT')}
                  >
                    {s.name}
                  </ClayButton>
                ))}
              </div>
              <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {activeSubject?.chapters.map((ch) => (
                  <div
                    key={ch.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: '#0A0A0A',
                      border: '1px solid #262626',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{ch.name}</span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {[
                        { label: 'Completed', active: completedIds.includes(ch.id), onClick: () => toggleId(completedIds, setCompletedIds, ch.id) },
                        { label: 'Studying', active: studyingIds.includes(ch.id), onClick: () => toggleId(studyingIds, setStudyingIds, ch.id) },
                        { label: 'Weak', active: weakIds.includes(ch.id), onClick: () => toggleId(weakIds, setWeakIds, ch.id) },
                        { label: 'Revise', active: revisionIds.includes(ch.id), onClick: () => toggleId(revisionIds, setRevisionIds, ch.id) },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={btn.onClick}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: '1px solid #262626',
                            background: btn.active ? '#FFFFFF' : '#1A1A1A',
                            color: btn.active ? '#000000' : '#B3B3B3',
                          }}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <ClayButton disabled={generating} onClick={() => void handleGenerate()}>
              <RefreshCw size={15} /> {generating ? 'Generating Day-by-Day Schedule...' : data?.plan ? 'Regenerate Future Schedule (Keep History)' : 'Generate Day-by-Day Study Plan'}
            </ClayButton>
          </div>
        </ClayCard>
      )}
    </div>
  );
}
