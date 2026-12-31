import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, Circle, Clock, Play } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ProgressRing } from '../components/ui/ProgressRing';
import { useAuth } from '../context/AuthContext';
import { useSimpleFocus } from '../context/FocusTimerContext';
import type { AnalyticsOverview, CustomTask, RewardGrant, Subject } from '../types';

interface EvaluationLite {
  weakChapters: Array<{ chapterId: string; chapterName: string; subjectName: string; reason: string }>;
}

export function DashboardPage() {
  const { profile, showReward } = useAuth();
  const { openModal } = useSimpleFocus();
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationLite | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<CustomTask[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [aRes, eRes, sRes, tRes] = await Promise.all([
        apiFetch<AnalyticsOverview>('/analytics/overview'),
        apiFetch<EvaluationLite>('/intelligence/evaluation').catch(() => null),
        apiFetch<{ subjects: Subject[] }>('/syllabus'),
        apiFetch<{ tasks: CustomTask[] }>('/tasks'),
      ]);
      setAnalytics(aRes);
      setEvaluation(eRes);
      setSubjects(sRes.subjects ?? []);
      setTasks(tRes.tasks ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleTask = async (task: CustomTask) => {
    const nextStatus = task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    const res = await apiFetch<{ reward: RewardGrant | null }>(`/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.reward) showReward(res.reward);
    await load();
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="clay-card" style={{ height: 48, opacity: 0.5 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          <div className="clay-card" style={{ height: 68, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 68, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 68, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 68, opacity: 0.5 }} />
        </div>
        <div className="clay-card" style={{ height: 140, opacity: 0.5 }} />
      </div>
    );
  }

  const studentName = profile?.fullName?.trim() || 'Student';
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.dueDate === todayIso || t.status !== 'COMPLETED').slice(0, 5);
  const completedToday = tasks.filter((t) => t.status === 'COMPLETED' && t.dueDate === todayIso).length;

  const totalTopics = subjects.reduce((a, s) => a + s.totalTopics, 0);
  const masteredTopics = subjects.reduce((a, s) => a + s.masteredTopics, 0);
  const overallPct = totalTopics > 0 ? Math.round((masteredTopics / totalTopics) * 100) : 0;

  const focusHours = Number(((analytics?.totals.totalFocusSeconds ?? 0) / 3600).toFixed(1));
  const streakDays = profile?.streakDays ?? 0;
  const pyqAcc = analytics?.totals.accuracyPct ?? 0;

  const subjectByCode = (code: string) => subjects.find((s) => s.code === code);
  const ringSubjects = [
    { key: 'PHY', label: 'Physics', pct: subjectByCode('PHY')?.completionPct ?? 0, id: subjectByCode('PHY')?.id ?? 'phy' },
    { key: 'CHE', label: 'Chemistry', pct: subjectByCode('CHE')?.completionPct ?? 0, id: subjectByCode('CHE')?.id ?? 'che' },
    { key: 'MAT', label: 'Maths', pct: subjectByCode('MAT')?.completionPct ?? 0, id: subjectByCode('MAT')?.id ?? 'mat' },
  ];

  const weakChapters = evaluation?.weakChapters?.slice(0, 4) ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Minimal Header: Student Name Only + Single-line Start Button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          paddingTop: 0,
        }}
      >
        <div
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: '#FFFFFF',
            letterSpacing: '-0.02em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            minWidth: 0,
          }}
        >
          {studentName}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <ClayButton
            variant="ghost"
            onClick={openModal}
            aria-label="Open Focus timer"
            style={{ minHeight: 40, padding: '0 10px', fontSize: 12 }}
          >
            <Clock size={14} /> Focus
          </ClayButton>
          <Link to="/pyq" style={{ textDecoration: 'none' }}>
            <ClayButton style={{ minHeight: 40, padding: '0 14px', fontSize: 13 }}>
              <Play size={13} /> Start
            </ClayButton>
          </Link>
        </div>
      </div>

      {/* Four Compact Dashboard Info Squares (Moved Up) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 8,
        }}
        className="dashboard-kpi-grid"
      >
        <ClayCard style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Syllabus</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {overallPct}%
          </div>
        </ClayCard>
        <ClayCard style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Accuracy</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {pyqAcc}%
          </div>
        </ClayCard>
        <ClayCard style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Focus Hours</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {focusHours}h
          </div>
        </ClayCard>
        <ClayCard style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Streak</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {streakDays}d
          </div>
        </ClayCard>
      </div>

      {/* THREE Circular Progress Graphs Side by Side */}
      <ClayCard style={{ padding: '14px 10px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 8,
            alignItems: 'center',
            justifyItems: 'center',
          }}
        >
          {ringSubjects.map((s) => (
            <Link
              key={s.key}
              to={`/syllabus?subject=${s.id}`}
              style={{
                textDecoration: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                width: '100%',
              }}
            >
              <ProgressRing
                value={s.pct}
                size={84}
                strokeWidth={7}
                color={s.key === 'PHY' ? '#8B9FC4' : s.key === 'CHE' ? '#77B69A' : '#D8AE70'}
                label={`${s.pct}%`}
              />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', textAlign: 'center' }}>
                {s.label}
              </span>
            </Link>
          ))}
        </div>
      </ClayCard>

      {/* Today's Study Progress */}
      <ClayCard style={{ padding: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Today&apos;s Study Progress</span>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {completedToday} done
          </span>
        </div>

        {todayTasks.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span>No tasks scheduled today.</span>
            <Link to="/study-plan" style={{ color: '#FFFFFF', fontWeight: 600, fontSize: 12, textDecoration: 'none' }}>
              Plan →
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {todayTasks.map((t) => {
              const done = t.status === 'COMPLETED';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void toggleTask(t)}
                  style={{
                    minHeight: 42,
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-subtle)',
                    color: done ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: done ? 'line-through' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: 13,
                  }}
                >
                  {done ? (
                    <Check size={15} color="#77B69A" style={{ flexShrink: 0 }} />
                  ) : (
                    <Circle size={15} color="#7A7A7A" style={{ flexShrink: 0 }} />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                    {t.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </ClayCard>

      {/* Weak Chapters */}
      <ClayCard style={{ padding: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} color="#D8AE70" /> Weak Chapters
          </span>
          <Link to="/chapters" style={{ color: 'var(--text-secondary)', fontSize: 12, textDecoration: 'none' }}>
            All →
          </Link>
        </div>

        {weakChapters.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Solve PYQs to identify weak chapters automatically.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {weakChapters.map((ch) => (
              <Link
                key={ch.chapterId}
                to={`/syllabus/chapter/${ch.chapterId}`}
                style={{
                  minHeight: 40,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                  textDecoration: 'none',
                  color: '#FFFFFF',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {ch.chapterName}
                </span>
                <span style={{ fontSize: 11, color: '#D8AE70', flexShrink: 0 }}>{ch.subjectName}</span>
              </Link>
            ))}
          </div>
        )}
      </ClayCard>
    </div>
  );
}
