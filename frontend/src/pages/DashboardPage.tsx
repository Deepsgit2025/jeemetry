import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Flame,
  ListTodo,
  Target,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge, type BadgeTone } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { SponsoredAdCard } from '../components/ui/SponsoredAdCard';
import { useAuth } from '../context/AuthContext';
import { useSimpleFocus } from '../context/FocusTimerContext';
import type { AnalyticsOverview, CustomTask, Goal, RewardGrant, Subject } from '../types';

interface EvaluationSummary {
  classification: string;
  hasSufficientData: boolean;
  verifiedSyllabusPct: number;
  verifiedMastered: number;
  totalTopics: number;
  totalAttempted: number;
  overallAccuracyPct: number | null;
  activeDays14: number;
  latestMockScore: number | null;
  latestMockMax: number;
  discrepancies: string[];
  weakChapters: Array<{ chapterId: string; chapterName: string; subjectName: string; reason: string }>;
  recommendations: Array<{
    key: string;
    title: string;
    subject: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    why: string;
    actionLabel: string;
    targetRoute: string;
  }>;
  nextBestAction: {
    key: string;
    title: string;
    subject: string;
    why: string;
    actionLabel: string;
    targetRoute: string;
  } | null;
}

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatExamTrack(track?: string): string {
  if (track === 'JEE_MAIN') return 'JEE Main';
  if (track === 'JEE_ADVANCED') return 'JEE Advanced';
  return 'JEE Main & Advanced';
}

function getClassificationTone(level?: string): BadgeTone {
  if (level === 'Exam-ready') return 'mint';
  if (level === 'Advanced') return 'advanced';
  if (level === 'Intermediate') return 'intermediate';
  return 'beginner';
}

export function DashboardPage() {
  const { profile, showReward } = useAuth();
  const { openModal } = useSimpleFocus();
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationSummary | null>(null);
  const [motivation, setMotivation] = useState<{ milestones: string[] } | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<CustomTask[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [aRes, eRes, mRes, gRes, sRes, tRes] = await Promise.all([
        apiFetch<AnalyticsOverview>('/analytics/overview'),
        apiFetch<EvaluationSummary>('/intelligence/evaluation').catch(() => null),
        apiFetch<{ milestones: string[] }>('/planner/motivation').catch(() => null),
        apiFetch<{ goals: Goal[] }>('/goals'),
        apiFetch<{ subjects: Subject[] }>('/syllabus'),
        apiFetch<{ tasks: CustomTask[] }>('/tasks'),
      ]);
      setAnalytics(aRes);
      setEvaluation(eRes);
      setMotivation(mRes);
      setGoals(gRes.goals ?? []);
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

  const handleRecAction = async (key: string, action: 'DISMISS' | 'COMPLETE') => {
    await apiFetch(`/intelligence/recommendations/${key}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    await load();
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="clay-card" style={{ height: 100 }} />
        <div className="clay-card" style={{ height: 160 }} />
      </div>
    );
  }

  const allTopics = subjects.flatMap((s) => s.chapters.flatMap((c) => c.topics));
  const topicsCompleted = allTopics.filter((t) => t.progress.status === 'MASTERED').length;
  const topicsRemaining = Math.max(0, allTopics.length - topicsCompleted);
  const overallSyllabusPct =
    allTopics.length > 0 ? Math.round((topicsCompleted / allTopics.length) * 100) : 0;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.dueDate === todayStr || t.status !== 'COMPLETED').slice(0, 5);
  const activeGoals = goals.filter((g) => g.status === 'ACTIVE').slice(0, 4);
  const firstName = (profile?.fullName || 'Student').split(' ')[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Greeting & Preparation Level */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 24, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                {getTimeGreeting()}, {firstName}
              </h1>
              <ClayBadge tone={getClassificationTone(evaluation?.classification)}>
                {evaluation?.classification ?? 'Beginner'}
              </ClayBadge>
            </div>
            <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 6, marginBottom: 0 }}>
              {formatExamTrack(profile?.examTrack)} • Target {profile?.targetYear ?? 2027} •{' '}
              {profile?.dailyHours ?? 6}h/day available
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <ClayButton variant="secondary" onClick={openModal} style={{ minHeight: 44 }}>
              <Clock size={15} /> Focus
            </ClayButton>
            <Link to="/progress" style={{ textDecoration: 'none' }}>
              <ClayButton variant="secondary" style={{ minHeight: 44 }}>View Full Evaluation</ClayButton>
            </Link>
            <Link to="/pyq" style={{ textDecoration: 'none' }}>
              <ClayButton style={{ minHeight: 44 }}>
                Practise PYQs <ArrowRight size={15} />
              </ClayButton>
            </Link>
          </div>
        </div>
      </ClayCard>

      {/* MOST IMPORTANT: Your Next Best Action */}
      {evaluation?.nextBestAction && (
        <ClayCard style={{ borderColor: '#333333', background: '#111111' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ flex: '1 1 320px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Compass size={16} color="#FFFFFF" />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#FFFFFF' }}>
                  Your Next Best Action
                </span>
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#FFFFFF', margin: 0 }}>
                {evaluation.nextBestAction.title}
              </h2>
              <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 6, marginBottom: 0, lineHeight: 1.5 }}>
                {evaluation.nextBestAction.why}
              </p>
            </div>
            <Link to={evaluation.nextBestAction.targetRoute} style={{ textDecoration: 'none' }}>
              <ClayButton>
                {evaluation.nextBestAction.actionLabel} <ArrowRight size={15} />
              </ClayButton>
            </Link>
          </div>
        </ClayCard>
      )}

      {/* Confidence vs Accuracy Discrepancy Warning */}
      {evaluation?.discrepancies && evaluation.discrepancies.length > 0 && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 10,
            background: 'rgba(216, 174, 112, 0.1)',
            border: '1px solid rgba(216, 174, 112, 0.3)',
            color: '#D8AE70',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>{evaluation.discrepancies[0]}</span>
        </div>
      )}

      {/* Key Indicators */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
        <ClayCard padding="18px">
          <div style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3' }}>Verified Syllabus</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#FFFFFF', marginTop: 6 }}>
            {overallSyllabusPct}%
          </div>
          <div style={{ fontSize: 12, color: '#888888', marginTop: 4 }}>
            {topicsCompleted}/{allTopics.length} topics (2+ PYQs)
          </div>
        </ClayCard>
        <ClayCard padding="18px">
          <div style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3' }}>PYQ Accuracy</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#77B69A', marginTop: 6 }}>
            {evaluation?.overallAccuracyPct === null || evaluation?.overallAccuracyPct === undefined
              ? 'N/A'
              : `${evaluation.overallAccuracyPct}%`}
          </div>
          <div style={{ fontSize: 12, color: '#888888', marginTop: 4 }}>
            {evaluation?.totalAttempted ?? 0} attempts logged
          </div>
        </ClayCard>
        <ClayCard padding="18px">
          <div style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3' }}>Latest Mock Score</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#FFFFFF', marginTop: 6 }}>
            {evaluation?.latestMockScore === null || evaluation?.latestMockScore === undefined
              ? 'Unavailable'
              : `${evaluation.latestMockScore}/${evaluation.latestMockMax}`}
          </div>
          <div style={{ fontSize: 12, color: '#888888', marginTop: 4 }}>
            <Link to="/test-reviews" style={{ color: '#FFFFFF', textDecoration: 'none', fontWeight: 600 }}>Log mock test</Link>
          </div>
        </ClayCard>
        <ClayCard padding="18px">
          <div style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3' }}>Study Consistency</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#D8AE70', marginTop: 6 }}>
            {evaluation?.activeDays14 ?? 0}/14d
          </div>
          <div style={{ fontSize: 12, color: '#888888', marginTop: 4 }}>
            Streak: {profile?.streakDays ?? 0} days
          </div>
        </ClayCard>
      </div>

      {/* Subject-wise Progress */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Subject-wise Progress</h2>
            <p style={{ fontSize: 12, color: '#888888', margin: '2px 0 0' }}>
              {topicsCompleted} mastered • {topicsRemaining} remaining across {subjects.reduce((acc, s) => acc + s.chapters.length, 0)} chapters
            </p>
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <Link to="/chapters" style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF', textDecoration: 'none' }}>
              Chapter Library
            </Link>
            <Link to="/subjects" style={{ fontSize: 13, fontWeight: 600, color: '#B3B3B3', textDecoration: 'none' }}>
              Syllabus
            </Link>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          {subjects.map((sub) => (
            <Link
              key={sub.id}
              to={`/chapters?subject=${sub.id}`}
              style={{
                textDecoration: 'none',
                background: '#0A0A0A',
                border: '1px solid #262626',
                borderRadius: 10,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#FFFFFF' }}>{sub.name}</span>
                  <ClayBadge tone="neutral">{sub.chapters.length} chapters</ClayBadge>
                </div>
                <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF' }}>
                  {sub.completionPct}%
                </span>
              </div>
              <div style={{ height: 6, borderRadius: 999, background: '#1A1A1A', overflow: 'hidden' }}>
                <div style={{ width: `${sub.completionPct}%`, height: '100%', background: '#FFFFFF' }} />
              </div>
              <span style={{ fontSize: 12, color: '#888888' }}>
                {sub.masteredTopics}/{sub.totalTopics} topics verified
              </span>
            </Link>
          ))}
        </div>
      </ClayCard>

      {/* Sponsored Placement: middle on mobile, bottom on desktop */}
      <SponsoredAdCard placement="DASHBOARD_CARD" className="dashboard-ad-slot" />

      {/* Rule-Based Recommendations & Today's Study Priorities */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <BookOpen size={17} color="#FFFFFF" />
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Study Recommendations</h2>
          </div>

          {!evaluation?.recommendations?.length ? (
            <div style={{ fontSize: 13, color: '#B3B3B3' }}>
              Solve a few PYQs or update your chapter assessments to generate targeted recommendations.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {evaluation.recommendations.map((rec) => (
                <div
                  key={rec.key}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: '#0A0A0A',
                    border: '1px solid #262626',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF' }}>{rec.title}</span>
                    <ClayBadge tone={rec.priority === 'HIGH' ? 'coral' : 'neutral'}>{rec.priority}</ClayBadge>
                  </div>
                  <p style={{ fontSize: 12, color: '#B3B3B3', margin: 0, lineHeight: 1.45 }}>{rec.why}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    <Link to={rec.targetRoute} style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', textDecoration: 'none' }}>
                      {rec.actionLabel} →
                    </Link>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        title="Mark complete"
                        onClick={() => void handleRecAction(rec.key, 'COMPLETE')}
                        style={{ background: 'none', border: 'none', color: '#77B69A', cursor: 'pointer', padding: 4 }}
                      >
                        <Check size={15} />
                      </button>
                      <button
                        type="button"
                        title="Dismiss"
                        onClick={() => void handleRecAction(rec.key, 'DISMISS')}
                        style={{ background: 'none', border: 'none', color: '#7A7A7A', cursor: 'pointer', padding: 4 }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ListTodo size={17} color="#FFFFFF" />
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Today&apos;s Study Priorities</h2>
            </div>
            <Link to="/study-plan" style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', textDecoration: 'none' }}>
              Manage Plan
            </Link>
          </div>

          {todayTasks.length === 0 ? (
            <div style={{ fontSize: 13, color: '#B3B3B3' }}>
              No tasks scheduled yet. Add tasks in Study Plan.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {todayTasks.map((t) => {
                const done = t.status === 'COMPLETED';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void toggleTask(t)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid #262626',
                      background: '#0A0A0A',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {done ? <CheckCircle2 size={16} color="#77B69A" /> : <Circle size={16} color="#7A7A7A" />}
                      <span style={{ fontSize: 13, fontWeight: 600, color: done ? '#77B69A' : '#FFFFFF', textDecoration: done ? 'line-through' : 'none' }}>
                        {t.title}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: 12, color: '#7A7A7A' }}>{t.estimatedMinutes}m</span>
                  </button>
                );
              })}
            </div>
          )}
        </ClayCard>
      </div>

      {/* Weak Chapters, Active Goals & Achievements */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={17} color="#D8AE70" />
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Weak Chapters</h2>
            </div>
            <Link to="/chapters" style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', textDecoration: 'none' }}>
              All Chapters
            </Link>
          </div>
          {!evaluation?.weakChapters?.length ? (
            <div style={{ fontSize: 13, color: '#B3B3B3', lineHeight: 1.5 }}>
              No weak chapters flagged yet. Solve PYQs or rate chapter confidence to spot revision priorities.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {evaluation.weakChapters.slice(0, 4).map((w) => (
                <Link
                  key={w.chapterId}
                  to={`/syllabus/chapter/${w.chapterId}`}
                  style={{
                    textDecoration: 'none',
                    padding: 10,
                    borderRadius: 8,
                    background: '#0A0A0A',
                    border: '1px solid #262626',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>{w.chapterName}</span>
                    <ClayBadge tone="terracotta">Needs revision</ClayBadge>
                  </div>
                  <span style={{ fontSize: 12, color: '#B3B3B3' }}>{w.reason}</span>
                </Link>
              ))}
            </div>
          )}
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Target size={17} color="#FFFFFF" />
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Active Goals</h2>
            </div>
            <Link to="/goals" style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', textDecoration: 'none' }}>
              All Goals
            </Link>
          </div>
          {activeGoals.length === 0 ? (
            <div style={{ fontSize: 13, color: '#B3B3B3' }}>No active goals set.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeGoals.map((g) => (
                <div key={g.id} style={{ padding: 10, borderRadius: 8, background: '#0A0A0A', border: '1px solid #262626', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ fontWeight: 600 }}>{g.title}</span>
                  <span style={{ color: '#7A7A7A' }}>Due {g.dueDate}</span>
                </div>
              ))}
            </div>
          )}
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Award size={17} color="#D8AE70" />
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Achievements &amp; Health</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ padding: 12, borderRadius: 8, background: '#0A0A0A', border: '1px solid #262626' }}>
              <div style={{ fontSize: 11, color: '#B3B3B3', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Flame size={13} color="#D8AE70" /> Streak
              </div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{profile?.streakDays ?? 0} days</div>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: '#0A0A0A', border: '1px solid #262626' }}>
              <div style={{ fontSize: 11, color: '#B3B3B3' }}>Health Score</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{analytics?.healthScore.score ?? 0}/100</div>
            </div>
          </div>
          {motivation?.milestones && motivation.milestones.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {motivation.milestones.slice(0, 3).map((m) => (
                <div key={m} style={{ fontSize: 12, color: '#77B69A', background: 'rgba(119,182,154,0.08)', padding: '6px 10px', borderRadius: 6 }}>
                  {m}
                </div>
              ))}
            </div>
          )}
        </ClayCard>
      </div>
    </div>
  );
}
