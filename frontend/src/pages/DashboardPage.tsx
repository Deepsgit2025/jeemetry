import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, Circle, LogOut, Play, Settings, User } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';
import { ProgressRing } from '../components/ui/ProgressRing';
import { SponsoredAdCard } from '../components/ui/SponsoredAdCard';
import { useAuth } from '../context/AuthContext';
import type { AnalyticsOverview, CustomTask, RewardGrant, Subject } from '../types';

interface EvaluationLite {
  weakChapters: Array<{ chapterId: string; chapterName: string; subjectName: string; reason: string }>;
}

export function DashboardPage() {
  const { user, profile, logout, showReward } = useAuth();
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationLite | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<CustomTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="clay-card" style={{ height: 46, opacity: 0.5 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
          <div className="clay-card" style={{ height: 64, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 64, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 64, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 64, opacity: 0.5 }} />
        </div>
        <div className="clay-card" style={{ height: 130, opacity: 0.5 }} />
      </div>
    );
  }

  const studentName = profile?.fullName?.trim() || 'Student';
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.dueDate === todayIso || t.status !== 'COMPLETED').slice(0, 4);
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

  const weakChapters = evaluation?.weakChapters?.slice(0, 3) ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Clean Header: Student Name + Start Button + Profile Icon */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <Link to="/pyq" style={{ textDecoration: 'none' }}>
            <ClayButton style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}>
              <Play size={13} /> Start
            </ClayButton>
          </Link>
          <button
            type="button"
            aria-label="Open Profile"
            onClick={() => setProfileOpen(true)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              background: '#1A1A1A',
              border: '1px solid #303030',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 3px 10px rgba(0, 0, 0, 0.4)',
            }}
          >
            <User size={17} />
          </button>
        </div>
      </div>

      {/* Four Compact Dashboard Info Squares */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 8,
        }}
        className="dashboard-kpi-grid"
      >
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Syllabus</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {overallPct}%
          </div>
        </ClayCard>
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Accuracy</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {pyqAcc}%
          </div>
        </ClayCard>
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Focus Hours</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {focusHours}h
          </div>
        </ClayCard>
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Streak</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
            {streakDays}d
          </div>
        </ClayCard>
      </div>

      {/* THREE Circular Progress Graphs Side by Side */}
      <ClayCard style={{ padding: '12px 8px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 6,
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
                gap: 5,
                width: '100%',
              }}
            >
              <ProgressRing
                value={s.pct}
                size={82}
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
      <ClayCard style={{ padding: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Today&apos;s Study Progress</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {completedToday} done
          </span>
        </div>

        {todayTasks.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span>No tasks today.</span>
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
                    minHeight: 40,
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: 10,
                    background: 'var(--bg-inset)',
                    border: '1px solid #2A2A2A',
                    color: done ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: done ? 'line-through' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: 13,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.3)',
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
      <ClayCard style={{ padding: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} color="#D8AE70" /> Weak Chapters
          </span>
          <Link to="/chapters" style={{ color: 'var(--text-secondary)', fontSize: 12, textDecoration: 'none' }}>
            All →
          </Link>
        </div>

        {weakChapters.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Solve PYQs to surface weak chapters automatically.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {weakChapters.map((ch) => (
              <Link
                key={ch.chapterId}
                to={`/syllabus/chapter/${ch.chapterId}`}
                style={{
                  minHeight: 38,
                  padding: '7px 10px',
                  borderRadius: 10,
                  background: 'var(--bg-inset)',
                  border: '1px solid #2A2A2A',
                  textDecoration: 'none',
                  color: '#FFFFFF',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.3)',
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

      {/* Sponsor Advertisement */}
      <SponsoredAdCard placement="DASHBOARD_CARD" />

      {/* Profile Popup Modal */}
      <ResponsiveModal open={profileOpen} onClose={() => setProfileOpen(false)} title="Profile" maxWidth={380}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="clay-inset" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF' }}>{studentName}</div>
            <div style={{ fontSize: 12, color: '#B3B3B3' }}>{user?.email || ''}</div>
            <div style={{ fontSize: 12, color: '#888888', marginTop: 4 }}>
              Target: {profile?.examTrack === 'JEE_MAIN' ? 'JEE Main' : 'JEE Main + Advanced'} · {profile?.targetYear ?? 2027} · {profile?.dailyHours ?? 6}h/day
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <Link to="/progress" onClick={() => setProfileOpen(false)} style={{ textDecoration: 'none' }}>
              <ClayButton fullWidth variant="secondary" style={{ minHeight: 42, fontSize: 13 }}>
                My Progress
              </ClayButton>
            </Link>
            <Link to="/settings" onClick={() => setProfileOpen(false)} style={{ textDecoration: 'none' }}>
              <ClayButton fullWidth variant="secondary" style={{ minHeight: 42, fontSize: 13 }}>
                <Settings size={14} /> Settings
              </ClayButton>
            </Link>
          </div>

          <ClayButton
            fullWidth
            variant="ghost"
            onClick={() => {
              setProfileOpen(false);
              void logout();
            }}
            style={{ minHeight: 42, color: '#D77B7B' }}
          >
            <LogOut size={14} /> Sign Out
          </ClayButton>
        </div>
      </ResponsiveModal>
    </div>
  );
}
