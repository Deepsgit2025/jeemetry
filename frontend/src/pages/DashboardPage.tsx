import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bell,
  CheckCircle2,
  Clock,
  Flame,
  Settings,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ProgressRing } from '../components/ui/ProgressRing';
import { useAuth } from '../context/AuthContext';
import type { AnalyticsOverview, Goal, Subject } from '../types';

export function DashboardPage() {
  const { isPremium, profile } = useAuth();
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalSummary, setGoalSummary] = useState({ weeklyCompletionRate: 0 });
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [todayFocusSec, setTodayFocusSec] = useState(0);
  const [totalFocusSec, setTotalFocusSec] = useState(0);
  const [freeTasksCount, setFreeTasksCount] = useState({ todayCount: 0, completedCount: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const fRes = await apiFetch<{ todaySeconds: number; totalSeconds: number }>('/focus/summary');
        if (!active) return;
        setTodayFocusSec(fRes.todaySeconds);
        setTotalFocusSec(fRes.totalSeconds);

        if (isPremium) {
          const [aRes, gRes, sRes] = await Promise.all([
            apiFetch<AnalyticsOverview>('/analytics/overview'),
            apiFetch<{ goals: Goal[]; summary: { weeklyCompletionRate: number } }>('/goals'),
            apiFetch<{ subjects: Subject[] }>('/syllabus'),
          ]);
          if (!active) return;
          setAnalytics(aRes);
          setGoals(gRes.goals);
          setGoalSummary(gRes.summary);
          setSubjects(sRes.subjects);
        } else {
          const tRes = await apiFetch<{ summary: { todayCount: number; completedCount: number } }>('/tasks');
          if (!active) return;
          setFreeTasksCount(tRes.summary);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [isPremium]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayGoals = goals.filter((g) => g.status === 'ACTIVE' && (g.period === 'DAILY' || g.dueDate === todayStr));
  const upcomingGoals = goals.filter((g) => g.status === 'ACTIVE').slice(0, 4);

  const allTopics = subjects.flatMap((s) =>
    s.chapters.flatMap((c) => c.topics.map((t) => ({ ...t, chapterName: c.name, subjectCode: s.code }))),
  );
  const recentlyCompleted = allTopics
    .filter((t) => t.progress.status === 'MASTERED')
    .sort((a, b) => (b.progress.lastStudiedAt ?? '').localeCompare(a.progress.lastStudiedAt ?? ''))
    .slice(0, 4);

  const weakestTopics = allTopics
    .filter((t) => t.progress.questionsAttempted > 0)
    .sort((a, b) => a.progress.accuracyPct - b.progress.accuracyPct)
    .slice(0, 4);

  const nextRecommendedTopic =
    allTopics.find((t) => t.progress.status === 'LEARNING' || t.progress.status === 'PRACTICING') ??
    allTopics.find((t) => t.progress.status === 'NOT_STARTED');

  const totalFocusHours = (
    (isPremium ? analytics?.totals.totalFocusSeconds ?? 0 : totalFocusSec) / 3600
  ).toFixed(1);
  const todayFocusMins = Math.round(todayFocusSec / 60);

  if (loading) {
    return (
      <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>
        Loading your preparation workspace...
      </div>
    );
  }

  if (!isPremium) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800 }}>
              Welcome, {profile?.fullName?.split(' ')[0] ?? 'Aspirant'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
              Free Starter Plan &middot; Focus Timer &amp; Basic Tasks enabled
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link to="/focus" style={{ textDecoration: 'none' }}>
              <ClayButton variant="primary">
                <Clock size={16} /> Start Focus
              </ClayButton>
            </Link>
            <Link to="/settings" style={{ textDecoration: 'none' }}>
              <ClayButton variant="gold">Unlock Pro (₹99)</ClayButton>
            </Link>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <ClayCard>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Focus Hours</div>
            <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>{totalFocusHours}h</div>
            <div style={{ fontSize: 12, color: 'var(--accent-mint)', marginTop: 4 }}>{todayFocusMins}m logged today</div>
          </ClayCard>
          <ClayCard>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Study Streak</div>
            <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>{profile?.streakDays ?? 0} days</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>XP: {profile?.xp ?? 0}</div>
          </ClayCard>
          <ClayCard>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Basic Tasks</div>
            <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>{freeTasksCount.completedCount} done</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
              {freeTasksCount.todayCount} due today &middot; <Link to="/tasks" style={{ color: 'var(--accent-violet)' }}>Open Tasks</Link>
            </div>
          </ClayCard>
        </div>

        <ClayCard style={{ border: '1px solid rgba(230, 199, 123, 0.32)' }}>
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Unlock Full JEE Tracker Pro for ₹99</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6 }}>
            Pay ₹99 via UPI (<span className="mono">9644570828@fam</span>) to unlock the complete JEE Main &amp; Advanced Syllabus, 2-Question Verification Challenges, PYQ Engine, Unlimited Tasks linked to specific JEE Topics, Challenges, and 365-Day Visual Analytics.
          </p>
          <div style={{ marginTop: 14 }}>
            <Link to="/settings" style={{ textDecoration: 'none' }}>
              <ClayButton variant="gold">
                Pay ₹99 via UPI &rarr;
              </ClayButton>
            </Link>
          </div>
        </ClayCard>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800 }}>
            Welcome back, {profile?.fullName?.split(' ')[0] ?? 'Aspirant'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Target: {profile?.targetScoreOrPercentile} &middot; {profile?.dailyHours}h/day plan
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/notifications" style={{ textDecoration: 'none' }}>
            <ClayButton variant="ghost" aria-label="Notifications">
              <Bell size={16} />
            </ClayButton>
          </Link>
          <Link to="/settings" style={{ textDecoration: 'none' }}>
            <ClayButton variant="ghost" aria-label="Settings">
              <Settings size={16} />
            </ClayButton>
          </Link>
          <Link to="/focus" style={{ textDecoration: 'none' }}>
            <ClayButton variant="primary">
              <Clock size={16} /> Start Focus
            </ClayButton>
          </Link>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <ClayCard style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <ProgressRing
            value={analytics?.healthScore.score ?? 0}
            size={94}
            color="var(--accent-violet)"
            sublabel="Health"
          />
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Preparation Score
            </div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 2 }}>
              {analytics?.healthScore.score ?? 0}/100
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              Syllabus, accuracy & consistency
            </div>
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Focus Hours</span>
            <Clock size={18} color="var(--accent-mint)" />
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 10 }}>
            {totalFocusHours}h
          </div>
          <div style={{ fontSize: 12, color: 'var(--accent-mint)', marginTop: 6 }}>
            {todayFocusMins} min logged today
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Study Streak</span>
            <Flame size={18} color="var(--accent-gold)" />
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 10 }}>
            {profile?.streakDays ?? 0} days
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
            Weekly goal rate: {goalSummary.weeklyCompletionRate}%
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>XP & Coins</span>
            <Award size={18} color="var(--accent-gold)" />
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 10, color: 'var(--accent-gold)' }}>
            {profile?.xp ?? 0} <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>XP</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
            {profile?.coins ?? 0} Coins &middot; <Link to="/rewards" style={{ color: 'var(--accent-violet)' }}>View rewards</Link>
          </div>
        </ClayCard>
      </div>

      {/* Subject Progress & 7-Day Preparation Chart */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Subject Mastery</h2>
            <Link to="/syllabus" style={{ fontSize: 13, color: 'var(--accent-violet)', textDecoration: 'none' }}>
              Open Syllabus &rarr;
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(analytics?.subjects ?? []).map((sub) => {
              const color =
                sub.code === 'PHY'
                  ? 'var(--accent-violet)'
                  : sub.code === 'CHE'
                    ? 'var(--accent-mint)'
                    : 'var(--accent-gold)';
              return (
                <div key={sub.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span style={{ fontWeight: 600 }}>{sub.name}</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {sub.completionPct}% ({sub.masteredTopics}/{sub.totalTopics} topics)
                    </span>
                  </div>
                  <div className="clay-progress-track">
                    <div
                      className="clay-progress-fill"
                      style={{ width: `${sub.completionPct}%`, background: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>7-Day Preparation Overview</h2>
            <ClayBadge tone="violet">
              <TrendingUp size={13} /> Focus (min)
            </ClayBadge>
          </div>
          <div
            className="clay-inset"
            style={{
              padding: '18px 14px 12px',
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 8,
              alignItems: 'end',
              height: 175,
            }}
          >
            {(analytics?.dailyTrend ?? []).map((d) => {
              const maxMins = Math.max(
                60,
                ...(analytics?.dailyTrend ?? []).map((x) => x.focusMinutes),
              );
              const pct = Math.max(6, Math.round((d.focusMinutes / maxMins) * 100));
              const label = d.date.slice(5);
              return (
                <div
                  key={d.date}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}
                >
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {d.focusMinutes}m
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 26,
                      height: `${pct}%`,
                      borderRadius: 8,
                      background: d.focusMinutes > 0 ? 'var(--accent-violet)' : 'rgba(255,255,255,0.06)',
                      transition: 'height 300ms ease',
                    }}
                  />
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </ClayCard>
      </div>

      {/* Recommended Activity + Today's Targets + Upcoming Goals */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Target size={18} color="var(--accent-gold)" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Recommended Next Activity</h2>
          </div>
          {nextRecommendedTopic ? (
            <div className="clay-inset" style={{ padding: 14 }}>
              <ClayBadge tone="gold">{nextRecommendedTopic.subjectCode}</ClayBadge>
              <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8 }}>{nextRecommendedTopic.name}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                {nextRecommendedTopic.chapterName} &middot; {nextRecommendedTopic.progress.completionPct}% complete
              </div>
              <Link to={`/syllabus/topic/${nextRecommendedTopic.id}`} style={{ textDecoration: 'none', display: 'inline-block', marginTop: 12 }}>
                <ClayButton variant="gold">
                  Continue Topic <ArrowRight size={15} />
                </ClayButton>
              </Link>
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              All seeded topics are mastered! Import more PYQs or revise weak chapters.
            </p>
          )}
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Today's Targets & Goals</h2>
            <Link to="/goals" style={{ fontSize: 13, color: 'var(--accent-violet)', textDecoration: 'none' }}>
              Manage &rarr;
            </Link>
          </div>
          {todayGoals.length === 0 && upcomingGoals.length === 0 ? (
            <div className="clay-inset" style={{ padding: 14, color: 'var(--text-secondary)', fontSize: 13 }}>
              No active goals yet. Create a daily or weekly study goal to stay on track.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(todayGoals.length > 0 ? todayGoals : upcomingGoals).slice(0, 3).map((g) => {
                const pct = Math.min(100, Math.round((g.currentValue / g.targetValue) * 100));
                return (
                  <div key={g.id} className="clay-inset" style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ fontWeight: 600 }}>{g.title}</span>
                      <span className="mono" style={{ color: 'var(--accent-mint)' }}>
                        {g.currentValue}/{g.targetValue}
                      </span>
                    </div>
                    <div className="clay-progress-track" style={{ height: 6, marginTop: 8 }}>
                      <div className="clay-progress-fill" style={{ width: `${pct}%`, background: 'var(--accent-mint)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ClayCard>

        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Recently Completed & Weakest</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {recentlyCompleted.length > 0 ? (
              recentlyCompleted.slice(0, 2).map((t) => (
                <Link key={t.id} to={`/syllabus/topic/${t.id}`} style={{ textDecoration: 'none' }}>
                  <div className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                      <CheckCircle2 size={14} color="var(--accent-mint)" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      {t.name}
                    </span>
                    <ClayBadge tone="mint">Mastered</ClayBadge>
                  </div>
                </Link>
              ))
            ) : (
              <div className="clay-inset" style={{ padding: '10px 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                Pass a topic's 2-question challenge to earn your first Mastered badge.
              </div>
            )}

            {weakestTopics.slice(0, 2).map((t) => (
              <Link key={t.id} to={`/syllabus/topic/${t.id}`} style={{ textDecoration: 'none' }}>
                <div className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: 'var(--text-primary)' }}>{t.name}</span>
                  <ClayBadge tone="coral">{t.progress.accuracyPct}% acc</ClayBadge>
                </div>
              </Link>
            ))}
          </div>
        </ClayCard>
      </div>
    </div>
  );
}
