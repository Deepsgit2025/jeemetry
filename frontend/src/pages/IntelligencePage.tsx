import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  Check,
  Edit3,
  RefreshCw,
  Repeat,
  Settings2,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { AnimatedNumber, AnimatedProgressBar, ResponsiveModal } from '../components/ui/MotionPrimitives';
import { ProgressRing } from '../components/ui/ProgressRing';

interface ReadinessData {
  overallReadiness: number;
  targetReadinessPct: number;
  gapToTarget: number;
  explainability: {
    formula: string;
    syllabusPct: number;
    pyqAccuracyPct: number;
    mockAccuracyPct: number | null;
    mockTestCount: number;
    consistencyPct: number;
    activeDaysLast14: number;
  };
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    totalTopics: number;
    completedTopics: number;
    completionPct: number;
    pyqAttempted: number;
    pyqAccuracyPct: number;
    readinessStrength: number;
    targetPct: number;
    gapToTarget: number;
  }>;
  target: {
    targetPercentile: number;
    targetScore: number;
    targetExamDate: string;
    targetDailyMinutes: number;
    physicsTargetPct: number;
    chemistryTargetPct: number;
    mathTargetPct: number;
  };
  workloadEstimate: {
    isEstimate: boolean;
    disclaimer: string;
    totalTopics: number;
    completedTopics: number;
    remainingTopics: number;
    estimatedHoursRemaining: number;
    avgDailyHoursLast14: number;
    estimatedDaysAtTargetPace: number | null;
  };
}

interface PlanRec {
  id: string;
  plan_date: string;
  topic_id: string | null;
  title: string;
  reason: string;
  priority_score: number;
  estimated_minutes: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
}

interface RevisionItem {
  id: string;
  topic_id: string;
  topic_name: string;
  chapter_name: string;
  subject_name: string;
  stage: 'REV_1' | 'REV_2' | 'REV_3';
  due_date: string;
  completed_at: string | null;
  accuracy_pct: number | null;
  overdueDays: number;
  isOverdue: boolean;
  forgettingRisk: number;
}

interface PyqAnalytics {
  totals: { attempted: number; correct: number; incorrect: number; accuracyPct: number };
  byDifficulty: Array<{ difficulty: string; attempted: number; correct: number; accuracyPct: number }>;
  topicAnalytics: Array<{
    topicId: string;
    topicName: string;
    subjectName: string;
    attempted: number;
    correct: number;
    incorrect: number;
    accuracyPct: number;
    avgSeconds: number;
    improvementDeltaPct: number;
    needsPractice: boolean;
  }>;
  repeatedMistakes: Array<{
    question_id: string;
    prompt: string;
    topic_name: string;
    subject_name: string;
    wrong_count: number;
  }>;
}

interface PerformanceData {
  weekly: Array<{ weekLabel: string; focusHours: number; attempts: number; accuracyPct: number }>;
  monthly: Array<{ month: string; focusHours: number; attempts: number; accuracyPct: number }>;
  bestPeriod: { weekLabel: string; focusHours: number; accuracyPct: number } | null;
  worstPeriod: { weekLabel: string; focusHours: number; accuracyPct: number } | null;
  consistencyScore: number;
}

interface WeeklyInsightsData {
  productiveHoursThisWeek: number;
  productiveHoursLastWeek: number;
  improved: string[];
  weakened: string[];
  topicsNeedingAttention: Array<{ name: string; subjectName: string; accuracyPct: number }>;
  subjectNeedingAttention: string;
  nextWeekPriorities: string[];
  personalBests: {
    longestStreakDays: number;
    longestFocusMinutes: number;
    highestMockScore: number;
    totalXp: number;
  };
}

type IntelTab = 'READINESS' | 'PLANNER' | 'REVISION' | 'PYQ' | 'PERFORMANCE' | 'WEEKLY';

const STAGE_LABEL: Record<string, string> = {
  REV_1: 'First Revision',
  REV_2: 'Second Revision',
  REV_3: 'Final Revision',
};

export function IntelligencePage() {
  const [tab, setTab] = useState<IntelTab>('READINESS');
  const [loading, setLoading] = useState(true);

  const [readiness, setReadiness] = useState<ReadinessData | null>(null);
  const [planner, setPlanner] = useState<PlanRec[]>([]);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [pyqData, setPyqData] = useState<PyqAnalytics | null>(null);
  const [perfData, setPerfData] = useState<PerformanceData | null>(null);
  const [weeklyInsights, setWeeklyInsights] = useState<WeeklyInsightsData | null>(null);
  const [mockReviews, setMockReviews] = useState<
    Array<{
      id: string;
      test_name: string;
      test_date: string;
      total_score?: number;
      max_score?: number;
      physics_marks?: number;
      chemistry_marks?: number;
      math_marks?: number;
    }>
  >([]);

  const [targetModal, setTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState({
    targetPercentile: 99,
    targetScore: 220,
    targetExamDate: '',
    targetDailyMinutes: 240,
    physicsTargetPct: 85,
    chemistryTargetPct: 85,
    mathTargetPct: 85,
  });

  const [editRec, setEditRec] = useState<PlanRec | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editMinutes, setEditMinutes] = useState(45);

  const [completeRev, setCompleteRev] = useState<RevisionItem | null>(null);
  const [revAccuracy, setRevAccuracy] = useState(80);

  const loadAll = useCallback(async () => {
    try {
      const [rRes, pRes, revRes, pyqRes, perfRes, wRes, tRes] = await Promise.all([
        apiFetch<ReadinessData>('/intelligence/readiness'),
        apiFetch<{ recommendations: PlanRec[] }>('/intelligence/planner'),
        apiFetch<{ revisions: RevisionItem[]; overdueCount: number }>('/intelligence/revisions'),
        apiFetch<PyqAnalytics>('/intelligence/pyq-analytics'),
        apiFetch<PerformanceData>('/intelligence/performance'),
        apiFetch<WeeklyInsightsData>('/intelligence/weekly-insights'),
        apiFetch<{
          reviews: Array<{
            id: string;
            test_name: string;
            test_date: string;
            total_score?: number;
            max_score?: number;
            physics_marks?: number;
            chemistry_marks?: number;
            math_marks?: number;
          }>;
        }>('/workspace/tests').catch(() => ({ reviews: [] })),
      ]);
      setReadiness(rRes);
      setTargetForm(rRes.target);
      setPlanner(pRes.recommendations ?? []);
      setRevisions(revRes.revisions ?? []);
      setOverdueCount(revRes.overdueCount ?? 0);
      setPyqData(pyqRes);
      setPerfData(perfRes);
      setWeeklyInsights(wRes);
      setMockReviews(tRes.reviews ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const saveTarget = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/intelligence/target', {
      method: 'PUT',
      body: JSON.stringify(targetForm),
    });
    setTargetModal(false);
    await loadAll();
  };

  const regeneratePlan = async () => {
    const res = await apiFetch<{ recommendations: PlanRec[] }>('/intelligence/planner/generate', {
      method: 'POST',
    });
    setPlanner(res.recommendations ?? []);
  };

  const actOnPlan = async (recId: string, action: 'ACCEPT' | 'REJECT', title?: string, estimatedMinutes?: number) => {
    await apiFetch(`/intelligence/planner/${recId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action, title, estimatedMinutes }),
    });
    setEditRec(null);
    await loadAll();
  };

  const submitRevisionComplete = async (e: FormEvent) => {
    e.preventDefault();
    if (!completeRev) return;
    await apiFetch(`/intelligence/revisions/${completeRev.topic_id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ stage: completeRev.stage, accuracyPct: revAccuracy }),
    });
    setCompleteRev(null);
    await loadAll();
  };

  if (loading || !readiness) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
        <div className="clay-card" style={{ height: 220, opacity: 0.5 }} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Preparation Intelligence</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Explainable readiness diagnostics, daily planner, spaced revision, and target progress.
          </p>
        </div>
        <ClayButton variant="ghost" onClick={() => setTargetModal(true)}>
          <Settings2 size={15} /> Configure JEE Target
        </ClayButton>
      </div>

      {/* Section Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[
          { id: 'READINESS', label: 'Readiness & Target', icon: Brain },
          { id: 'PLANNER', label: 'Daily Planner', icon: Target },
          { id: 'REVISION', label: `Smart Revision${overdueCount > 0 ? ` (${overdueCount})` : ''}`, icon: Repeat },
          { id: 'PYQ', label: 'PYQ Diagnostics', icon: Activity },
          { id: 'PERFORMANCE', label: 'Reports', icon: TrendingUp },
          { id: 'WEEKLY', label: 'Weekly Insights', icon: Brain },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as IntelTab)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                minHeight: 44,
                padding: '8px 14px',
                borderRadius: 10,
                border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: active ? 'var(--bg-sage-soft)' : 'var(--bg-card)',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: 13,
                fontWeight: active ? 600 : 500,
                cursor: 'pointer',
              }}
            >
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: READINESS & TARGET PROGRESS */}
      {tab === 'READINESS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Real-Marks Score Predictor (explicitly labelled as estimate) */}
          <ClayCard>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: 17, fontWeight: 700 }}>Estimated JEE Score Predictor</h2>
                  <ClayBadge tone="gold">Estimate Only</ClayBadge>
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                  Derived strictly from your logged mock test marks (normalized to 300). Not an official NTA score or rank guarantee.
                </p>
              </div>
              {(() => {
                const scored = mockReviews.filter((r) => (r.max_score ?? 0) > 0 && typeof r.total_score === 'number');
                if (scored.length === 0) {
                  return (
                    <div className="clay-inset" style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text-secondary)' }}>
                      No mock test marks logged yet — complete a Custom Paper or log a mock test to calculate an estimate.
                    </div>
                  );
                }
                const recent = scored.slice(0, 5);
                const avgNorm = Math.round(
                  recent.reduce((acc, r) => acc + ((r.total_score ?? 0) / Math.max(1, r.max_score ?? 300)) * 300, 0) /
                    recent.length,
                );
                return (
                  <div style={{ textAlign: 'right' }}>
                    <div className="mono" style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent-gold)' }}>
                      ~{avgNorm} / 300
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Based on last {recent.length} mock test{recent.length > 1 ? 's' : ''}
                    </div>
                  </div>
                );
              })()}
            </div>
          </ClayCard>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
            <ClayCard spotlight>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
                <ProgressRing
                  value={readiness.overallReadiness}
                  size={120}
                  strokeWidth={10}
                  color="var(--accent-primary)"
                  label={`${readiness.overallReadiness}`}
                  sublabel={`/ ${readiness.targetReadinessPct} target`}
                />
                <div style={{ flex: 1, minWidth: 180 }}>
                  <ClayBadge tone="sage">Explainable Readiness</ClayBadge>
                  <h2 style={{ fontSize: 19, fontWeight: 800, marginTop: 8 }}>JEE Readiness Score</h2>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {readiness.explainability.formula}
                  </p>
                  <div className="mono" style={{ fontSize: 13, color: 'var(--accent-gold)', marginTop: 8 }}>
                    Gap to target: {readiness.gapToTarget} pts
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8, marginTop: 14 }}>
                <div className="clay-inset" style={{ padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Syllabus</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{readiness.explainability.syllabusPct}%</div>
                </div>
                <div className="clay-inset" style={{ padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>PYQ Accuracy</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{readiness.explainability.pyqAccuracyPct}%</div>
                </div>
                <div className="clay-inset" style={{ padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Mock Avg</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    {readiness.explainability.mockAccuracyPct !== null ? `${readiness.explainability.mockAccuracyPct}%` : '—'}
                  </div>
                </div>
                <div className="clay-inset" style={{ padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>14d Consistency</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{readiness.explainability.consistencyPct}%</div>
                </div>
              </div>
            </ClayCard>

            <ClayCard>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700 }}>Target &amp; Workload Estimate</h2>
                <ClayBadge tone="neutral">Estimate Only</ClayBadge>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                <div className="clay-inset" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target Goal</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    {readiness.target.targetScore}/300 · {readiness.target.targetPercentile}%ile
                  </div>
                </div>
                <div className="clay-inset" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Remaining Topics</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    <AnimatedNumber value={readiness.workloadEstimate.remainingTopics} /> / {readiness.workloadEstimate.totalTopics}
                  </div>
                </div>
                <div className="clay-inset" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Est. Workload</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    ~{readiness.workloadEstimate.estimatedHoursRemaining}h
                  </div>
                </div>
                <div className="clay-inset" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Est. Days at Target Pace</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    {readiness.workloadEstimate.estimatedDaysAtTargetPace ?? '—'}d
                  </div>
                </div>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{readiness.workloadEstimate.disclaimer}</p>
            </ClayCard>
          </div>

          <ClayCard>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Subject-Wise Readiness vs Target</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              {readiness.subjects.map((s) => (
                <div key={s.id} className="clay-inset" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{s.name}</span>
                    <span className="mono" style={{ fontSize: 13, color: 'var(--accent-primary)' }}>
                      {s.readinessStrength}% / {s.targetPct}%
                    </span>
                  </div>
                  <AnimatedProgressBar value={s.readinessStrength} color="var(--accent-primary)" height={7} />
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8 }}>
                    {s.completedTopics}/{s.totalTopics} topics &middot; {s.pyqAccuracyPct}% PYQ accuracy
                  </div>
                </div>
              ))}
            </div>
          </ClayCard>
        </div>
      )}

      {/* TAB 2: INTELLIGENT DAILY STUDY PLANNER */}
      {tab === 'PLANNER' && (
        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Today&apos;s Recommended Study Plan</h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                Prioritizes overdue revisions, weak topics, and unfinished tasks. Accepting adds a task without overwriting your existing list.
              </p>
            </div>
            <ClayButton variant="ghost" onClick={() => void regeneratePlan()}>
              <RefreshCw size={14} /> Recalculate Plan
            </ClayButton>
          </div>

          {planner.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No recommendations yet. Click Recalculate Plan.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {planner.map((rec) => (
                <div key={rec.id} className="clay-inset" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                      <ClayBadge tone={rec.status === 'ACCEPTED' ? 'mint' : rec.status === 'REJECTED' ? 'neutral' : 'sage'}>
                        {rec.status}
                      </ClayBadge>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {rec.estimated_minutes} min &middot; Priority {rec.priority_score}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{rec.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{rec.reason}</div>
                  </div>
                  {rec.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <ClayButton variant="mint" onClick={() => void actOnPlan(rec.id, 'ACCEPT')} style={{ padding: '6px 12px', fontSize: 12 }}>
                        <Check size={13} /> Accept
                      </ClayButton>
                      <ClayButton
                        variant="ghost"
                        onClick={() => {
                          setEditRec(rec);
                          setEditTitle(rec.title);
                          setEditMinutes(rec.estimated_minutes);
                        }}
                        style={{ padding: '6px 10px', fontSize: 12 }}
                      >
                        <Edit3 size={13} /> Edit
                      </ClayButton>
                      <ClayButton variant="ghost" onClick={() => void actOnPlan(rec.id, 'REJECT')} style={{ padding: '6px 10px', fontSize: 12 }}>
                        <X size={13} color="var(--accent-coral)" />
                      </ClayButton>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </ClayCard>
      )}

      {/* TAB 3: SMART REVISION SYSTEM */}
      {tab === 'REVISION' && (
        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Spaced Repetition Revision Queue</h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                First (+1d), Second (+7d), and Final (+21d) revisions ordered by forgetting risk.
              </p>
            </div>
            <ClayBadge tone={overdueCount > 0 ? 'coral' : 'mint'}>
              {overdueCount} overdue
            </ClayBadge>
          </div>

          {revisions.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Start studying any topic in Subjects to automatically schedule its spaced-repetition revisions.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {revisions.map((r) => (
                <div key={r.id} className="clay-inset" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      <ClayBadge tone="sage">{r.subject_name}</ClayBadge>
                      <ClayBadge tone="neutral">{STAGE_LABEL[r.stage] ?? r.stage}</ClayBadge>
                      {r.completed_at ? (
                        <ClayBadge tone="mint">Completed {r.accuracy_pct !== null ? `· ${r.accuracy_pct}%` : ''}</ClayBadge>
                      ) : r.isOverdue ? (
                        <ClayBadge tone="coral">Overdue {r.overdueDays}d</ClayBadge>
                      ) : (
                        <ClayBadge tone="neutral">Due {r.due_date}</ClayBadge>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{r.topic_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {r.chapter_name} {!r.completed_at && `· Forgetting risk: ${r.forgettingRisk}%`}
                    </div>
                  </div>
                  {!r.completed_at && (
                    <ClayButton
                      onClick={() => {
                        setCompleteRev(r);
                        setRevAccuracy(80);
                      }}
                      style={{ padding: '7px 12px', fontSize: 12 }}
                    >
                      Mark Revised
                    </ClayButton>
                  )}
                </div>
              ))}
            </div>
          )}
        </ClayCard>
      )}

      {/* TAB 4: ADVANCED PYQ TRACKER */}
      {tab === 'PYQ' && pyqData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <ClayCard>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>Difficulty &amp; Accuracy Breakdown</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <div className="clay-inset" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Attempted</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 800 }}>{pyqData.totals.attempted}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {pyqData.totals.correct} correct · {pyqData.totals.incorrect} wrong
                </div>
              </div>
              {pyqData.byDifficulty.map((d) => (
                <div key={d.difficulty} className="clay-inset" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{d.difficulty}</div>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 800 }}>{d.accuracyPct}%</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {d.correct}/{d.attempted} solved
                  </div>
                </div>
              ))}
            </div>
          </ClayCard>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
            <ClayCard>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Topic Accuracy &amp; Improvement</h2>
              {pyqData.topicAnalytics.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Attempt PYQs in Practice or Topic Challenges to see diagnostics.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {pyqData.topicAnalytics.map((t) => (
                    <div key={t.topicId} className="clay-inset" style={{ padding: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
                        <span>{t.topicName}</span>
                        <span className="mono">{t.accuracyPct}% ({t.correct}/{t.attempted})</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                        <span>{t.subjectName} · {t.avgSeconds}s avg</span>
                        <span>
                          {t.improvementDeltaPct !== 0
                            ? `${t.improvementDeltaPct > 0 ? '+' : ''}${t.improvementDeltaPct}% trend`
                            : t.needsPractice
                              ? 'Needs more practice'
                              : 'Steady'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ClayCard>

            <ClayCard>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <AlertTriangle size={17} color="var(--accent-coral)" />
                <h2 style={{ fontSize: 17, fontWeight: 700 }}>Repeated Mistakes</h2>
              </div>
              {pyqData.repeatedMistakes.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No repeated wrong questions recorded yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {pyqData.repeatedMistakes.map((m) => (
                    <div key={m.question_id} className="clay-inset" style={{ padding: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <ClayBadge tone="sage">{m.topic_name}</ClayBadge>
                        <ClayBadge tone="coral">{m.wrong_count}x wrong</ClayBadge>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 6 }}>{m.prompt.slice(0, 120)}...</div>
                    </div>
                  ))}
                </div>
              )}
            </ClayCard>
          </div>
        </div>
      )}

      {/* TAB 5: PERFORMANCE INTELLIGENCE */}
      {tab === 'PERFORMANCE' && perfData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>8-Week Consistency</div>
              <div className="mono" style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{perfData.consistencyScore}%</div>
            </ClayCard>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Best Week</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'var(--accent-mint)' }}>
                {perfData.bestPeriod ? `${perfData.bestPeriod.weekLabel} (${perfData.bestPeriod.focusHours}h)` : '—'}
              </div>
            </ClayCard>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Lowest Activity Week</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'var(--accent-gold)' }}>
                {perfData.worstPeriod ? `${perfData.worstPeriod.weekLabel} (${perfData.worstPeriod.focusHours}h)` : '—'}
              </div>
            </ClayCard>
          </div>

          <ClayCard>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 14 }}>Weekly Focus Hours &amp; Accuracy (8 Weeks)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 150 }}>
              {perfData.weekly.map((w) => {
                const maxH = Math.max(1, ...perfData.weekly.map((x) => x.focusHours));
                const hPct = Math.max(8, Math.round((w.focusHours / maxH) * 100));
                return (
                  <div key={w.weekLabel} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{w.focusHours}h</span>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 32,
                        height: `${hPct}%`,
                        background: 'var(--accent-primary)',
                        borderRadius: '6px 6px 2px 2px',
                      }}
                      title={`${w.weekLabel}: ${w.focusHours}h, ${w.accuracyPct}% acc`}
                    />
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{w.weekLabel}</span>
                  </div>
                );
              })}
            </div>
          </ClayCard>
        </div>
      )}

      {/* TAB 6: PREMIUM WEEKLY INSIGHTS & PERSONAL BESTS */}
      {tab === 'WEEKLY' && weeklyInsights && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Productive Hours (7d)</div>
              <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{weeklyInsights.productiveHoursThisWeek}h</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>vs {weeklyInsights.productiveHoursLastWeek}h prior week</div>
            </ClayCard>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Subject Needing Focus</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'var(--accent-gold)' }}>{weeklyInsights.subjectNeedingAttention}</div>
            </ClayCard>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Longest Streak</div>
              <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{weeklyInsights.personalBests.longestStreakDays}d</div>
            </ClayCard>
            <ClayCard padding="16px">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Best Focus / Mock</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                {weeklyInsights.personalBests.longestFocusMinutes}m &middot; {weeklyInsights.personalBests.highestMockScore}/300
              </div>
            </ClayCard>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
            <ClayCard>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>What Improved This Week</h2>
              {weeklyInsights.improved.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Log more sessions and PYQs to compare week-over-week gains.</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--accent-mint)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {weeklyInsights.improved.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              )}
              <h3 style={{ fontSize: 15, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>What Became Weaker</h3>
              {weeklyInsights.weakened.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No regressions detected this week.</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--accent-coral)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {weeklyInsights.weakened.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              )}
            </ClayCard>

            <ClayCard>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>Next Week Priorities</h2>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {weeklyInsights.nextWeekPriorities.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
              {weeklyInsights.topicsNeedingAttention.length > 0 && (
                <>
                  <h3 style={{ fontSize: 15, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>Topics Needing Attention</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {weeklyInsights.topicsNeedingAttention.map((t, i) => (
                      <div key={i} className="clay-inset" style={{ padding: '8px 10px', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <span>{t.name} ({t.subjectName})</span>
                        <span className="mono" style={{ color: 'var(--accent-coral)' }}>{t.accuracyPct}%</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </ClayCard>
          </div>
        </div>
      )}

      {/* Modals */}
      <ResponsiveModal open={targetModal} onClose={() => setTargetModal(false)} title="Configure JEE Target" maxWidth={460}>
        <form onSubmit={saveTarget} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label style={{ fontSize: 12 }}>Target Percentile
              <input type="number" step="0.1" className="clay-input" value={targetForm.targetPercentile} onChange={(e) => setTargetForm({ ...targetForm, targetPercentile: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: 12 }}>Target Score (/300)
              <input type="number" className="clay-input" value={targetForm.targetScore} onChange={(e) => setTargetForm({ ...targetForm, targetScore: Number(e.target.value) })} />
            </label>
          </div>
          <label style={{ fontSize: 12 }}>Daily Study Goal (minutes)
            <input type="number" className="clay-input" value={targetForm.targetDailyMinutes} onChange={(e) => setTargetForm({ ...targetForm, targetDailyMinutes: Number(e.target.value) })} />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <label style={{ fontSize: 12 }}>Physics %
              <input type="number" className="clay-input" value={targetForm.physicsTargetPct} onChange={(e) => setTargetForm({ ...targetForm, physicsTargetPct: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: 12 }}>Chemistry %
              <input type="number" className="clay-input" value={targetForm.chemistryTargetPct} onChange={(e) => setTargetForm({ ...targetForm, chemistryTargetPct: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: 12 }}>Math %
              <input type="number" className="clay-input" value={targetForm.mathTargetPct} onChange={(e) => setTargetForm({ ...targetForm, mathTargetPct: Number(e.target.value) })} />
            </label>
          </div>
          <ClayButton type="submit">Save Target</ClayButton>
        </form>
      </ResponsiveModal>

      <ResponsiveModal open={Boolean(editRec)} onClose={() => setEditRec(null)} title="Edit & Accept Recommendation" maxWidth={440}>
        {editRec && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input className="clay-input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            <label style={{ fontSize: 12 }}>Estimated Minutes
              <input type="number" className="clay-input" value={editMinutes} onChange={(e) => setEditMinutes(Number(e.target.value))} />
            </label>
            <ClayButton onClick={() => void actOnPlan(editRec.id, 'ACCEPT', editTitle, editMinutes)}>
              Accept &amp; Add to My Tasks
            </ClayButton>
          </div>
        )}
      </ResponsiveModal>

      <ResponsiveModal open={Boolean(completeRev)} onClose={() => setCompleteRev(null)} title="Complete Revision" maxWidth={420}>
        {completeRev && (
          <form onSubmit={submitRevisionComplete} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              {completeRev.topic_name} ({STAGE_LABEL[completeRev.stage] ?? completeRev.stage})
            </div>
            <label style={{ fontSize: 12 }}>Revision Practice Accuracy (%)
              <input type="number" min={0} max={100} className="clay-input" value={revAccuracy} onChange={(e) => setRevAccuracy(Number(e.target.value))} />
            </label>
            <ClayButton type="submit">Mark Revision Completed</ClayButton>
          </form>
        )}
      </ResponsiveModal>
    </div>
  );
}
