import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  ListTodo,
  Plus,
  Target,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { AnimatedNumber } from '../components/ui/MotionPrimitives';
import { ProgressRing } from '../components/ui/ProgressRing';
import { useAuth } from '../context/AuthContext';
import type { AnalyticsOverview, CustomTask, Goal, RewardGrant, Subject } from '../types';

const MOTIVATIONAL_LINES = [
  'Small progress every day adds up.',
  'Your preparation is moving forward.',
  'Calm, steady focus beats last-minute rushing.',
  'Master one concept deeply before moving on.',
];

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { profile, showReward } = useAuth();
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<CustomTask[]>([]);
  const [todayFocusSec, setTodayFocusSec] = useState(0);
  const [pendingDoubtsCount, setPendingDoubtsCount] = useState(0);
  const [nextExam, setNextExam] = useState<{ title: string; event_date: string; is_verified: number } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [aRes, gRes, sRes, fRes, tRes, dRes, cRes] = await Promise.all([
        apiFetch<AnalyticsOverview>('/analytics/overview'),
        apiFetch<{ goals: Goal[] }>('/goals'),
        apiFetch<{ subjects: Subject[] }>('/syllabus'),
        apiFetch<{ todaySeconds: number }>('/focus/summary'),
        apiFetch<{ tasks: CustomTask[] }>('/tasks'),
        apiFetch<{ doubts: Array<{ status: string }> }>('/workspace/doubts').catch(() => ({ doubts: [] })),
        apiFetch<{ events: Array<{ title: string; event_date: string; is_verified: number }> }>('/workspace/calendar').catch(() => ({ events: [] })),
      ]);
      setAnalytics(aRes);
      setGoals(gRes.goals);
      setSubjects(sRes.subjects);
      setTodayFocusSec(fRes.todaySeconds);
      setTasks(tRes.tasks);
      setPendingDoubtsCount((dRes.doubts ?? []).filter((d) => d.status !== 'RESOLVED').length);
      const todayIso = new Date().toISOString().slice(0, 10);
      const upcoming = (cRes.events ?? [])
        .filter((e) => e.event_date >= todayIso)
        .sort((a, b) => a.event_date.localeCompare(b.event_date));
      setNextExam(upcoming[0] ?? null);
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
      <div style={{ padding: '48px 0', color: 'var(--text-secondary)', fontSize: 14 }}>
        Preparing your study notebook...
      </div>
    );
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.dueDate === todayStr || t.status !== 'COMPLETED').slice(0, 5);
  const todayCompletedCount = tasks.filter(
    (t) => t.status === 'COMPLETED' && (t.completedAt?.startsWith(todayStr) || t.dueDate === todayStr),
  ).length;
  const todayTotalCount = Math.max(todayTasks.length, todayCompletedCount);

  const allTopics = subjects.flatMap((s) => s.chapters.flatMap((c) => c.topics));
  const topicsCompleted = allTopics.filter((t) => t.progress.status === 'MASTERED').length;

  const totalFocusHours = ((analytics?.totals.totalFocusSeconds ?? 0) / 3600).toFixed(1);
  const todayFocusMins = Math.round(todayFocusSec / 60);
  const dailyGoalMins = Math.round((profile?.dailyHours ?? 6) * 60);
  const dailyProgressPct = Math.min(100, Math.round((todayFocusMins / Math.max(1, dailyGoalMins)) * 100));

  const weeklyTrend = analytics?.dailyTrend ?? [];
  const avgDailyMins =
    weeklyTrend.length > 0
      ? Math.round(weeklyTrend.reduce((a, b) => a + b.focusMinutes, 0) / weeklyTrend.length)
      : 0;
  const maxWeekMins = Math.max(60, ...weeklyTrend.map((d) => d.focusMinutes));

  const upcomingGoals = goals.filter((g) => g.status === 'ACTIVE').slice(0, 4);
  const quote = MOTIVATIONAL_LINES[new Date().getDate() % MOTIVATIONAL_LINES.length];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Top Greeting */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-sage)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {profile?.examTrack === 'JEE_MAIN' ? 'JEE Main' : 'JEE Main + Advanced'} &middot; Target {profile?.targetYear ?? 2027} &middot; {profile?.prepLevel ?? 'Intermediate'}
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>
            {getTimeGreeting()}, {profile?.fullName?.split(' ')[0] ?? 'Aspirant'}.
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            {quote}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link to="/notifications" style={{ textDecoration: 'none' }}>
            <ClayButton variant="ghost" aria-label="Notifications" style={{ padding: '10px 12px' }}>
              <Bell size={16} strokeWidth={1.75} />
            </ClayButton>
          </Link>
          <Link to="/tasks" style={{ textDecoration: 'none' }}>
            <ClayButton variant="ghost">
              <Plus size={16} strokeWidth={1.8} /> Add Task
            </ClayButton>
          </Link>
          <Link to="/focus" style={{ textDecoration: 'none' }}>
            <ClayButton variant="primary">
              <Clock size={16} strokeWidth={1.8} /> Start Study Session
            </ClayButton>
          </Link>
          <Link
            to="/profile"
            aria-label="Profile"
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'var(--bg-secondary-card)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 14,
              textDecoration: 'none',
            }}
          >
            {(profile?.fullName?.[0] ?? 'A').toUpperCase()}
          </Link>
        </div>
      </div>

      {/* Today's Overview: 4 Compact Statistic Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
        <ClayCard padding="18px">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Completed Tasks</span>
            <ListTodo size={17} color="var(--accent-sage)" strokeWidth={1.75} />
          </div>
          <div className="mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 8, color: 'var(--text-primary)' }}>
            {todayCompletedCount}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            {todayTotalCount > 0 ? `${todayCompletedCount} of ${todayTotalCount} planned` : 'No tasks scheduled yet'}
          </div>
        </ClayCard>

        <ClayCard padding="18px" spotlight interactive>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Total Study Time</span>
            <Clock size={17} color="var(--accent-sage)" strokeWidth={1.75} />
          </div>
          <div className="mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 8, color: 'var(--text-primary)' }}>
            <AnimatedNumber value={Number(totalFocusHours)} decimals={1} suffix="h" />
          </div>
          <div style={{ fontSize: 12, color: 'var(--accent-mint)', marginTop: 4, fontWeight: 500 }}>
            {todayFocusMins} min logged today
          </div>
        </ClayCard>

        <ClayCard padding="18px" spotlight interactive>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Topics Completed</span>
            <BookOpen size={17} color="var(--accent-sage)" strokeWidth={1.75} />
          </div>
          <div className="mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 8, color: 'var(--text-primary)' }}>
            <AnimatedNumber value={topicsCompleted} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            of {allTopics.length} syllabus topics
          </div>
        </ClayCard>

        <ClayCard padding="18px" spotlight interactive>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Study Streak</span>
            <Flame size={17} color="var(--accent-gold)" strokeWidth={1.75} />
          </div>
          <div className="mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 8, color: 'var(--text-primary)' }}>
            <AnimatedNumber value={profile?.streakDays ?? 0} suffix="d" />
          </div>
          <div style={{ fontSize: 12, color: 'var(--accent-gold)', marginTop: 4, fontWeight: 500 }}>
            {profile?.xp ?? 0} XP earned
          </div>
        </ClayCard>
      </div>

      {/* Pending Doubts & Exam Countdown Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <Link to="/doubts" style={{ textDecoration: 'none', color: 'inherit' }}>
          <ClayCard padding="14px 18px" interactive style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Pending Doubts</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700, marginTop: 2 }}>
                {pendingDoubtsCount} unresolved
              </div>
            </div>
            <span style={{ fontSize: 12, color: 'var(--accent-primary)', fontWeight: 600 }}>Open Doubts &rarr;</span>
          </ClayCard>
        </Link>

        <Link to="/calendar" style={{ textDecoration: 'none', color: 'inherit' }}>
          <ClayCard padding="14px 18px" interactive style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Next Exam / Milestone</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                {nextExam
                  ? `${nextExam.title} · ${Math.max(0, Math.ceil((new Date(`${nextExam.event_date}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000))}d left`
                  : 'Set your JEE exam date'}
              </div>
            </div>
            <span style={{ fontSize: 12, color: 'var(--accent-primary)', fontWeight: 600 }}>Calendar &rarr;</span>
          </ClayCard>
        </Link>

        <Link to="/intelligence" style={{ textDecoration: 'none', color: 'inherit' }}>
          <ClayCard padding="14px 18px" interactive style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Preparation Intelligence</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                Readiness, Planner &amp; Revisions
              </div>
            </div>
            <span style={{ fontSize: 12, color: 'var(--accent-primary)', fontWeight: 600 }}>Open &rarr;</span>
          </ClayCard>
        </Link>
      </div>

      {/* Daily Progress + Weekly Study Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16 }}>
        <ClayCard padding="22px">
          <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Daily Progress</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
            <ProgressRing
              value={dailyProgressPct}
              size={112}
              strokeWidth={10}
              color="var(--accent-sage)"
              sublabel="of goal"
            />
            <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Study Time</span>
                <span className="mono" style={{ fontWeight: 600 }}>{todayFocusMins}m / {dailyGoalMins}m</span>
              </div>
              <div className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Tasks Done</span>
                <span className="mono" style={{ fontWeight: 600 }}>{todayCompletedCount} / {todayTotalCount}</span>
              </div>
              <div className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Health Score</span>
                <span className="mono" style={{ fontWeight: 600, color: 'var(--accent-sage)' }}>
                  {analytics?.healthScore.score ?? 0}/100
                </span>
              </div>
            </div>
          </div>
        </ClayCard>

        <ClayCard padding="22px">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>Weekly Study Activity</h2>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Avg {avgDailyMins} min/day over the last 7 days
              </p>
            </div>
            <ClayBadge tone="sage">Minutes</ClayBadge>
          </div>
          <div
            className="clay-inset"
            style={{
              padding: '18px 14px 10px',
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 10,
              alignItems: 'end',
              height: 168,
            }}
          >
            {weeklyTrend.map((d) => {
              const pct = Math.max(6, Math.round((d.focusMinutes / maxWeekMins) * 100));
              const dayName = new Date(`${d.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' });
              const isToday = d.date === todayStr;
              return (
                <div
                  key={d.date}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}
                >
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                    {d.focusMinutes}m
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 28,
                      height: `${pct}%`,
                      borderRadius: 6,
                      background: isToday ? 'var(--accent-gold)' : d.focusMinutes > 0 ? 'var(--accent-sage)' : 'var(--border-soft)',
                      transition: 'height 300ms ease',
                    }}
                  />
                  <span style={{ fontSize: 11, color: isToday ? 'var(--accent-gold)' : 'var(--text-secondary)', fontWeight: isToday ? 700 : 500 }}>
                    {dayName}
                  </span>
                </div>
              );
            })}
          </div>
        </ClayCard>
      </div>

      {/* Today's Tasks + Subject Progress + Upcoming Goals */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
        <ClayCard padding="20px">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ fontSize: 17, fontWeight: 600 }}>Today&apos;s Tasks</h2>
            <Link to="/tasks" style={{ fontSize: 13, color: 'var(--accent-sage)', fontWeight: 600, textDecoration: 'none' }}>
              All tasks &rarr;
            </Link>
          </div>
          {todayTasks.length === 0 ? (
            <div className="clay-inset" style={{ padding: 20, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
              Nothing planned yet. Create your first study task.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {todayTasks.map((t) => (
                <div
                  key={t.id}
                  className="clay-inset"
                  style={{
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    opacity: t.status === 'COMPLETED' ? 0.65 : 1,
                    transition: 'opacity 180ms ease',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void toggleTask(t)}
                    aria-label="Toggle task completion"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                  >
                    {t.status === 'COMPLETED' ? (
                      <CheckCircle2 size={19} color="var(--accent-mint)" />
                    ) : (
                      <Circle size={19} color="var(--text-secondary)" />
                    )}
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 500,
                        textDecoration: t.status === 'COMPLETED' ? 'line-through' : 'none',
                      }}
                    >
                      {t.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {t.jeeTopicName ? `${t.jeeSubjectName} · ${t.jeeTopicName}` : t.subjectLabel} &middot; {t.estimatedMinutes}m
                    </div>
                  </div>
                  <ClayBadge tone={t.priority === 'URGENT' ? 'coral' : t.priority === 'HIGH' ? 'terracotta' : 'neutral'}>
                    {t.priority}
                  </ClayBadge>
                </div>
              ))}
            </div>
          )}
        </ClayCard>

        <ClayCard padding="20px">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ fontSize: 17, fontWeight: 600 }}>Subject Mastery</h2>
            <Link to="/syllabus" style={{ fontSize: 13, color: 'var(--accent-sage)', fontWeight: 600, textDecoration: 'none' }}>
              Subjects &rarr;
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {(analytics?.subjects ?? []).map((sub) => {
              const color =
                sub.code === 'PHY' ? 'var(--accent-sage)' : sub.code === 'CHE' ? 'var(--accent-soft-sage)' : 'var(--accent-gold)';
              return (
                <div key={sub.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span style={{ fontWeight: 600 }}>{sub.name}</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {sub.completionPct}% ({sub.masteredTopics}/{sub.totalTopics})
                    </span>
                  </div>
                  <div className="clay-progress-track">
                    <div className="clay-progress-fill" style={{ width: `${sub.completionPct}%`, background: color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </ClayCard>

        <ClayCard padding="20px">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Target size={17} color="var(--accent-sage)" strokeWidth={1.75} />
              <h2 style={{ fontSize: 17, fontWeight: 600 }}>Upcoming Goals</h2>
            </div>
            <Link to="/goals" style={{ fontSize: 13, color: 'var(--accent-sage)', fontWeight: 600, textDecoration: 'none' }}>
              Plan <ArrowRight size={13} style={{ verticalAlign: 'middle' }} />
            </Link>
          </div>
          {upcomingGoals.length === 0 ? (
            <div className="clay-inset" style={{ padding: 20, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
              No active goals yet. Set a weekly study target to stay organized.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcomingGoals.map((g) => {
                const pct = Math.min(100, Math.round((g.currentValue / g.targetValue) * 100));
                return (
                  <div key={g.id} className="clay-inset" style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ fontWeight: 600 }}>{g.title}</span>
                      <span className="mono" style={{ color: 'var(--accent-sage)' }}>
                        {g.currentValue}/{g.targetValue}
                      </span>
                    </div>
                    <div className="clay-progress-track" style={{ height: 6, marginTop: 8 }}>
                      <div className="clay-progress-fill" style={{ width: `${pct}%`, background: 'var(--accent-sage)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ClayCard>
      </div>
    </div>
  );
}
