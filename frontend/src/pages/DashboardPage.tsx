import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, LogOut, Play, Settings, User } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';
import { AnimatedProgressBar, ResponsiveModal } from '../components/ui/MotionPrimitives';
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

  const toggleTaskDone = async (task: CustomTask) => {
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
        <div className="clay-card" style={{ height: 74, opacity: 0.5 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
          <div className="clay-card" style={{ height: 64, opacity: 0.5 }} />
          <div className="clay-card" style={{ height: 64, opacity: 0.5 }} />
        </div>
        <div className="clay-card" style={{ height: 120, opacity: 0.5 }} />
      </div>
    );
  }

  const studentName = profile?.fullName?.trim() || 'Student';
  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length;
  const totalTaskCount = tasks.length;
  const dailyTaskPct = totalTaskCount > 0 ? Math.round((completedCount / totalTaskCount) * 100) : 0;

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

  const orderedTasks = [...tasks].sort((a, b) => {
    const aDone = a.status === 'COMPLETED' ? 1 : 0;
    const bDone = b.status === 'COMPLETED' ? 1 : 0;
    return aDone - bDone;
  });

  const weakChapters = evaluation?.weakChapters?.slice(0, 3) ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 'calc(100svh - 104px)' }}>
      {/* Header: Jeemetry (top-left) + Profile Icon (top-right) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <JeemetryLogo size={26} />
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

      {/* Simple Greeting */}
      <div style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF', letterSpacing: '-0.01em', marginTop: -2 }}>
        Hi, {studentName}
      </div>

      {/* Prominent Daily Study Progress */}
      <ClayCard style={{ padding: '12px 14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Daily Study Progress</span>
          <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: '#77B69A' }}>
            {dailyTaskPct}% ({completedCount}/{totalTaskCount})
          </span>
        </div>
        <AnimatedProgressBar value={dailyTaskPct} color="#77B69A" height={7} />
      </ClayCard>

      {/* Four Compact Dashboard Info Squares */}
      <div
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}
        className="dashboard-kpi-grid"
      >
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Syllabus</div>
          <div className="mono" style={{ fontSize: 19, fontWeight: 800, marginTop: 1 }}>{overallPct}%</div>
        </ClayCard>
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Accuracy</div>
          <div className="mono" style={{ fontSize: 19, fontWeight: 800, marginTop: 1 }}>{pyqAcc}%</div>
        </ClayCard>
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Focus Hours</div>
          <div className="mono" style={{ fontSize: 19, fontWeight: 800, marginTop: 1 }}>{focusHours}h</div>
        </ClayCard>
        <ClayCard style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Streak</div>
          <div className="mono" style={{ fontSize: 19, fontWeight: 800, marginTop: 1 }}>{streakDays}d</div>
        </ClayCard>
      </div>

      {/* THREE Circular Progress Graphs Side by Side */}
      <ClayCard style={{ padding: '12px 8px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, alignItems: 'center', justifyItems: 'center' }}>
          {ringSubjects.map((s) => (
            <Link
              key={s.key}
              to={`/syllabus?subject=${s.id}`}
              style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, width: '100%' }}
            >
              <ProgressRing
                value={s.pct}
                size={80}
                strokeWidth={7}
                color={s.key === 'PHY' ? '#8B9FC4' : s.key === 'CHE' ? '#77B69A' : '#D8AE70'}
                label={`${s.pct}%`}
              />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', textAlign: 'center' }}>{s.label}</span>
            </Link>
          ))}
        </div>
      </ClayCard>

      {/* ALL Created Tasks — Compact cards with prominent START button */}
      <ClayCard style={{ padding: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Tasks</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {totalTaskCount} total
          </span>
        </div>

        {orderedTasks.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            No tasks yet. Tap <strong>+</strong> below to add a task.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {orderedTasks.map((t) => {
              const done = t.status === 'COMPLETED';
              const startTarget = t.jeeTopicId ? `/syllabus/topic/${t.jeeTopicId}` : '/focus';
              return (
                <div
                  key={t.id}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 12,
                    background: 'var(--bg-inset)',
                    border: '1px solid #2A2A2A',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.32)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <button
                    type="button"
                    aria-label={done ? 'Mark task incomplete' : 'Mark task complete'}
                    onClick={() => void toggleTaskDone(t)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      border: done ? '1px solid #77B69A' : '1px solid #525252',
                      background: done ? 'rgba(119,182,154,0.2)' : 'transparent',
                      color: '#77B69A',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {done && <Check size={13} />}
                  </button>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: done ? '#7A7A7A' : '#FFFFFF',
                        textDecoration: done ? 'line-through' : 'none',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t.title}
                    </div>
                  </div>

                  <Link to={startTarget} style={{ textDecoration: 'none', flexShrink: 0 }}>
                    <ClayButton
                      variant={done ? 'ghost' : 'primary'}
                      style={{ minHeight: 34, padding: '0 12px', fontSize: 12, fontWeight: 700 }}
                    >
                      <Play size={11} /> START
                    </ClayButton>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </ClayCard>

      {/* Weak Chapters (only shown when data exists) */}
      {weakChapters.length > 0 && (
        <ClayCard style={{ padding: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={14} color="#D8AE70" /> Weak Chapters
            </span>
            <Link to="/chapters" style={{ color: 'var(--text-secondary)', fontSize: 12, textDecoration: 'none' }}>
              All →
            </Link>
          </div>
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
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ch.chapterName}</span>
                <span style={{ fontSize: 11, color: '#D8AE70', flexShrink: 0 }}>{ch.subjectName}</span>
              </Link>
            ))}
          </div>
        </ClayCard>
      )}

      {/* Sponsor Advertisement */}
      <div style={{ marginTop: 'auto' }}>
        <SponsoredAdCard placement="DASHBOARD_CARD" />
      </div>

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
