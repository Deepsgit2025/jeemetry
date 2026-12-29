import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Compass,
  Edit3,
  Flag,
  Flame,
  Lock,
  MapPin,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ProgressRing } from '../components/ui/ProgressRing';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  ResponsiveModal,
} from '../components/ui/MotionPrimitives';

interface JourneyResponse {
  destination: {
    studentName: string;
    examTrack: 'JEE_MAIN' | 'JEE_MAIN_ADVANCED';
    targetYear: number;
    targetExamDate: string;
    targetCollege: string;
    targetScoreOrPercentile: string;
    targetPyqCount: number;
    targetMockCount: number;
    daysRemaining: number;
  };
  overallProgress: {
    overallPct: number;
    breakdown: Array<{
      label: string;
      weightPct: number;
      scorePct: number;
      detail: string;
    }>;
  };
  milestones: Array<{
    key: string;
    step: number;
    title: string;
    requiredConditions: string;
    progressPct: number;
    status: 'COMPLETED' | 'CURRENT' | 'UPCOMING';
    completedAt: string | null;
    remainingText: string;
    nextMilestoneTitle: string | null;
  }>;
  distanceLeft: {
    topicsRemaining: number;
    chaptersNeedingImprovement: number;
    pyqsRemaining: number;
    revisionsPending: number;
    mockTestsRemaining: number;
    weakChaptersCount: number;
    weakChapters: Array<{
      id: string;
      name: string;
      subjectCode: string;
      accuracyPct: number;
      attempted: number;
    }>;
    nextMilestoneSummary: string;
  };
  subjectJourneys: Array<{
    id: string;
    code: string;
    name: string;
    totalTopics: number;
    topicsMastered: number;
    topicsRemaining: number;
    pyqsSolved: number;
    accuracyPct: number;
    revisionRequiredCount: number;
    revisionStatus: string;
  }>;
  personalMilestones: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    category: string;
    rarity: string;
    unlockCondition: string;
    unlockedAt: string | null;
  }>;
  recentTimeline: Array<{
    id: string;
    event_type: string;
    title: string;
    description: string;
    created_at: string;
  }>;
  nextStep: {
    title: string;
    reason: string;
    actionLabel: string;
    actionPath: string;
  };
  stats: {
    streakDays: number;
    longestStreak: number;
    focusHours: number;
    pyqsSolved: number;
    overallAccuracyPct: number;
  };
}

export function RewardsPage() {
  const [data, setData] = useState<JourneyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllTimeline, setShowAllTimeline] = useState(false);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [savingTarget, setSavingTarget] = useState(false);
  const [targetError, setTargetError] = useState('');

  // Target editor form state
  const [examTrack, setExamTrack] = useState<'JEE_MAIN' | 'JEE_MAIN_ADVANCED'>('JEE_MAIN_ADVANCED');
  const [targetExamDate, setTargetExamDate] = useState('');
  const [targetCollege, setTargetCollege] = useState('');
  const [targetScoreOrPercentile, setTargetScoreOrPercentile] = useState('');
  const [targetPyqCount, setTargetPyqCount] = useState(1000);
  const [targetMockCount, setTargetMockCount] = useState(25);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<JourneyResponse>('/rewards/journey');
      setData(res);
      setExamTrack(res.destination.examTrack);
      setTargetExamDate(res.destination.targetExamDate);
      setTargetCollege(res.destination.targetCollege);
      setTargetScoreOrPercentile(res.destination.targetScoreOrPercentile);
      setTargetPyqCount(res.destination.targetPyqCount);
      setTargetMockCount(res.destination.targetMockCount);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveTarget = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTarget(true);
    setTargetError('');
    try {
      const yearFromDate = Number(targetExamDate.slice(0, 4));
      const updated = await apiFetch<JourneyResponse>('/rewards/journey-target', {
        method: 'PATCH',
        body: JSON.stringify({
          examTrack,
          targetYear: Number.isFinite(yearFromDate) && yearFromDate >= 2025 ? yearFromDate : undefined,
          targetExamDate,
          targetCollege: targetCollege.trim(),
          targetScoreOrPercentile: targetScoreOrPercentile.trim() || '99+ percentile',
          targetPyqCount: Math.max(10, Number(targetPyqCount) || 1000),
          targetMockCount: Math.max(1, Number(targetMockCount) || 25),
        }),
      });
      setData(updated);
      setShowTargetModal(false);
    } catch (err) {
      setTargetError(err instanceof Error ? err.message : 'Unable to save target settings');
    } finally {
      setSavingTarget(false);
    }
  };

  const unlockedMilestones = useMemo(
    () => (data?.personalMilestones ?? []).filter((m) => Boolean(m.unlockedAt)),
    [data],
  );
  const nextUpcomingAchievement = useMemo(
    () => (data?.personalMilestones ?? []).find((m) => !m.unlockedAt) ?? null,
    [data],
  );

  if (loading || !data) {
    return (
      <div style={{ color: 'var(--text-secondary)', padding: '32px 0' }}>
        Loading your JEE journey...
      </div>
    );
  }

  const timelineItems = showAllTimeline
    ? data.recentTimeline
    : data.recentTimeline.slice(0, 7);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* 1. Section Identity */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 14,
        }}
      >
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>
            MY JEE JOURNEY
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Every step brings you closer.
          </p>
        </div>

        <ClayButton variant="ghost" onClick={() => setShowTargetModal(true)}>
          <Edit3 size={15} /> Edit Target
        </ClayButton>
      </div>

      {/* 2. Destination Header & 4. Overall Preparation Progress */}
      <ClayCard>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 22,
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <ClayBadge tone="gold">
                <Flag size={12} />{' '}
                {data.destination.examTrack === 'JEE_MAIN_ADVANCED'
                  ? 'JEE Main + Advanced'
                  : 'JEE Main'}
              </ClayBadge>
              {data.destination.targetCollege && (
                <ClayBadge tone="sage">
                  <MapPin size={12} /> {data.destination.targetCollege}
                </ClayBadge>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 12,
              }}
            >
              <div className="clay-inset" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Target Date
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} color="var(--accent-sage)" />
                  {data.destination.targetExamDate}
                </div>
              </div>

              <div className="clay-inset" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Days Remaining
                </div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent-gold)', marginTop: 2 }}>
                  <AnimatedNumber value={data.destination.daysRemaining} />d
                </div>
              </div>

              <div className="clay-inset" style={{ padding: 12 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Target Score / Rank
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>
                  {data.destination.targetScoreOrPercentile}
                </div>
              </div>
            </div>

            <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Preparation progress measures your tracked syllabus mastery, PYQ practice, revision status,
              and mock targets. It reflects study readiness—not a guarantee of IIT admission or rank.
            </p>
          </div>

          <div
            className="clay-inset"
            style={{
              padding: 18,
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              flexWrap: 'wrap',
            }}
          >
            <ProgressRing
              value={data.overallProgress.overallPct}
              size={104}
              strokeWidth={9}
              color="var(--accent-sage)"
              label={`${data.overallProgress.overallPct}%`}
              sublabel="Prepared"
            />
            <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                Transparent Progress Breakdown
              </div>
              {data.overallProgress.breakdown.map((b) => (
                <div key={b.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {b.label} ({b.weightPct}%)
                    </span>
                    <span className="mono" style={{ color: 'var(--text-primary)' }}>
                      {b.scorePct}% · {b.detail}
                    </span>
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <AnimatedProgressBar
                      value={b.scorePct}
                      color={b.scorePct >= 70 ? 'var(--accent-sage)' : 'var(--accent-gold)'}
                      height={5}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </ClayCard>

      {/* 5. Distance Left + Next Milestone Callout */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ fontSize: 19, fontWeight: 600 }}>Distance Left</h2>
          <ClayBadge tone="gold">{data.distanceLeft.nextMilestoneSummary}</ClayBadge>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 12,
          }}
        >
          {[
            { label: 'Topics Remaining', value: data.distanceLeft.topicsRemaining, sub: 'To master' },
            { label: 'Chapters to Improve', value: data.distanceLeft.chaptersNeedingImprovement, sub: 'Below 50% or low accuracy' },
            { label: 'PYQs Remaining', value: data.distanceLeft.pyqsRemaining, sub: `Target: ${data.destination.targetPyqCount}` },
            { label: 'Revisions Pending', value: data.distanceLeft.revisionsPending, sub: 'Flagged topics & goals' },
            { label: 'Mock Tests Left', value: data.distanceLeft.mockTestsRemaining, sub: `Target: ${data.destination.targetMockCount}` },
            { label: 'Weak Chapters', value: data.distanceLeft.weakChaptersCount, sub: 'Accuracy < 60%' },
          ].map((item) => (
            <ClayCard key={item.label} style={{ padding: 16 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.label}</div>
              <div className="mono" style={{ fontSize: 26, fontWeight: 700, marginTop: 6, color: 'var(--text-primary)' }}>
                <AnimatedNumber value={item.value} />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{item.sub}</div>
            </ClayCard>
          ))}
        </div>
      </div>

      {/* 3. Visual Journey Map (7 Milestones) */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: 19, fontWeight: 600 }}>The Road to JEE — Milestone Map</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              Your current stage is highlighted below based on verified preparation records.
            </p>
          </div>
          <span className="mono" style={{ fontSize: 12, color: 'var(--accent-sage)' }}>
            {data.milestones.filter((m) => m.status === 'COMPLETED').length} / {data.milestones.length} stages reached
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {data.milestones.map((m, idx) => {
            const isLast = idx === data.milestones.length - 1;
            const isCurrent = m.status === 'CURRENT';
            const isDone = m.status === 'COMPLETED';
            return (
              <div
                key={m.key}
                style={{
                  display: 'flex',
                  gap: 14,
                  alignItems: 'stretch',
                }}
              >
                {/* Connector column */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 28, flexShrink: 0 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isDone
                        ? 'var(--accent-sage)'
                        : isCurrent
                          ? 'var(--accent-gold)'
                          : 'var(--bg-inset)',
                      color: isDone || isCurrent ? '#17221E' : 'var(--text-muted)',
                      border: isCurrent
                        ? '2px solid var(--accent-gold)'
                        : '1px solid var(--border-subtle)',
                      flexShrink: 0,
                    }}
                  >
                    {isDone ? <CheckCircle2 size={16} /> : isCurrent ? <Compass size={15} /> : <Circle size={13} />}
                  </div>
                  {!isLast && (
                    <div
                      style={{
                        width: 2,
                        flex: 1,
                        minHeight: 20,
                        background: isDone ? 'var(--accent-sage)' : 'var(--border-subtle)',
                        margin: '4px 0',
                      }}
                    />
                  )}
                </div>

                {/* Milestone card */}
                <div
                  style={{
                    flex: 1,
                    marginBottom: isLast ? 0 : 12,
                    padding: '14px 16px',
                    borderRadius: 14,
                    background: isCurrent ? 'var(--bg-elevated)' : 'var(--bg-inset)',
                    border: isCurrent
                      ? '1px solid var(--accent-gold)'
                      : '1px solid var(--border-subtle)',
                    opacity: m.status === 'UPCOMING' ? 0.78 : 1,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        0{m.step}
                      </span>
                      <span style={{ fontSize: 15, fontWeight: 600 }}>{m.title}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {isDone && m.completedAt && (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Completed {new Date(m.completedAt).toLocaleDateString()}
                        </span>
                      )}
                      <ClayBadge tone={isDone ? 'mint' : isCurrent ? 'gold' : 'neutral'}>
                        {isDone ? 'Completed' : isCurrent ? 'Current Stage' : 'Upcoming'}
                      </ClayBadge>
                    </div>
                  </div>

                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                    {m.requiredConditions}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
                    <div style={{ flex: 1 }}>
                      <AnimatedProgressBar
                        value={m.progressPct}
                        color={isDone ? 'var(--accent-sage)' : isCurrent ? 'var(--accent-gold)' : 'var(--text-muted)'}
                        height={6}
                      />
                    </div>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 38, textAlign: 'right' }}>
                      {m.progressPct}%
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 8, fontSize: 12 }}>
                    <span style={{ color: isCurrent ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
                      {m.remainingText}
                    </span>
                    {m.nextMilestoneTitle && (
                      <span style={{ color: 'var(--text-muted)' }}>
                        Next: {m.nextMilestoneTitle}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ClayCard>

      {/* 6. Three Subject Journeys */}
      <div>
        <h2 style={{ fontSize: 19, fontWeight: 600, marginBottom: 12 }}>Subject Journeys</h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))',
            gap: 14,
          }}
        >
          {data.subjectJourneys.map((subj) => {
            const pct =
              subj.totalTopics > 0
                ? Math.round((subj.topicsMastered / subj.totalTopics) * 100)
                : 0;
            return (
              <ClayCard key={subj.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <BookOpen size={17} color="var(--accent-sage)" />
                    <h3 style={{ fontSize: 16, fontWeight: 600 }}>{subj.name}</h3>
                  </div>
                  <span className="mono" style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-sage)' }}>
                    {pct}%
                  </span>
                </div>

                <AnimatedProgressBar value={pct} color="var(--accent-sage)" height={6} />

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                    marginTop: 14,
                    fontSize: 12,
                  }}
                >
                  <div className="clay-inset" style={{ padding: 10 }}>
                    <div style={{ color: 'var(--text-muted)' }}>Mastered</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                      {subj.topicsMastered} / {subj.totalTopics}
                    </div>
                  </div>
                  <div className="clay-inset" style={{ padding: 10 }}>
                    <div style={{ color: 'var(--text-muted)' }}>Remaining</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                      {subj.topicsRemaining}
                    </div>
                  </div>
                  <div className="clay-inset" style={{ padding: 10 }}>
                    <div style={{ color: 'var(--text-muted)' }}>PYQs Solved</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                      {subj.pyqsSolved} ({subj.accuracyPct}%)
                    </div>
                  </div>
                  <div className="clay-inset" style={{ padding: 10 }}>
                    <div style={{ color: 'var(--text-muted)' }}>Revision</div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginTop: 3, color: subj.revisionRequiredCount > 0 ? 'var(--accent-gold)' : 'var(--accent-sage)' }}>
                      {subj.revisionStatus}
                    </div>
                  </div>
                </div>
              </ClayCard>
            );
          })}
        </div>
      </div>

      {/* 7. Personal Milestones */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 19, fontWeight: 600 }}>Personal Milestones</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              Automatically unlocked from verified study, PYQ, revision, and mock activity.
            </p>
          </div>
          <ClayBadge tone="sage">
            {unlockedMilestones.length} / {data.personalMilestones.length} unlocked
          </ClayBadge>
        </div>

        {nextUpcomingAchievement && (
          <div
            className="clay-inset"
            style={{
              padding: '12px 14px',
              marginBottom: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              borderLeft: '3px solid var(--accent-gold)',
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: 'var(--accent-gold)', textTransform: 'uppercase', fontWeight: 600 }}>
                Next Upcoming Milestone
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>
                {nextUpcomingAchievement.title} — {nextUpcomingAchievement.unlockCondition}
              </div>
            </div>
            <Target size={18} color="var(--accent-gold)" />
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
            gap: 12,
          }}
        >
          {data.personalMilestones.map((m) => {
            const unlocked = Boolean(m.unlockedAt);
            return (
              <div
                key={m.id}
                className="clay-inset"
                style={{
                  padding: 14,
                  opacity: unlocked ? 1 : 0.72,
                  border: unlocked ? '1px solid var(--border-highlight)' : '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{m.title}</span>
                    {unlocked ? (
                      <CheckCircle2 size={16} color="var(--accent-sage)" />
                    ) : (
                      <Lock size={14} color="var(--text-muted)" />
                    )}
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.45 }}>
                    {m.description}
                  </p>
                </div>
                <div style={{ fontSize: 11, color: unlocked ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
                  {unlocked && m.unlockedAt
                    ? `Unlocked ${new Date(m.unlockedAt).toLocaleDateString()}`
                    : `Condition: ${m.unlockCondition}`}
                </div>
              </div>
            );
          })}
        </div>
      </ClayCard>

      {/* 8. Recent Journey Timeline */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: 19, fontWeight: 600 }}>Recent Journey Timeline</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              Genuine study events recorded in your account.
            </p>
          </div>
          {data.recentTimeline.length > 7 && (
            <ClayButton
              variant="ghost"
              onClick={() => setShowAllTimeline((prev) => !prev)}
              style={{ padding: '6px 12px', fontSize: 12 }}
            >
              {showAllTimeline ? 'Show Recent' : `View All (${data.recentTimeline.length})`}
            </ClayButton>
          )}
        </div>

        {timelineItems.length === 0 ? (
          <div className="clay-inset" style={{ padding: 18, fontSize: 13, color: 'var(--text-secondary)' }}>
            Your journey timeline is ready. Complete a topic, solve PYQs, or finish a study session to record your first milestone.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {timelineItems.map((ev) => (
              <div
                key={ev.id}
                className="clay-inset"
                style={{
                  padding: '11px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Flame size={15} color="var(--accent-sage)" />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{ev.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ev.description}</div>
                  </div>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {new Date(ev.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </ClayCard>

      {/* 9. YOUR NEXT STEP */}
      <ClayCard style={{ borderColor: 'var(--accent-gold)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--accent-gold)', letterSpacing: '0.04em' }}>
              <TrendingUp size={15} /> YOUR NEXT STEP
            </div>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginTop: 6 }}>{data.nextStep.title}</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
              {data.nextStep.reason}
            </p>
          </div>
          <Link to={data.nextStep.actionPath} style={{ textDecoration: 'none' }}>
            <ClayButton variant="primary">
              {data.nextStep.actionLabel} <ArrowRight size={15} />
            </ClayButton>
          </Link>
        </div>
      </ClayCard>

      {/* Edit Target Modal */}
      <ResponsiveModal
        open={showTargetModal}
        onClose={() => setShowTargetModal(false)}
        maxWidth={480}
        title="Update JEE Destination Target"
      >
        <h3 style={{ fontSize: 19, fontWeight: 700 }}>Update JEE Destination Target</h3>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
          Changing your targets immediately updates your Distance Left metrics.
        </p>

        <form onSubmit={handleSaveTarget} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Target Examination
            </label>
            <select
              className="clay-input"
              value={examTrack}
              onChange={(e) => setExamTrack(e.target.value as 'JEE_MAIN' | 'JEE_MAIN_ADVANCED')}
            >
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_MAIN_ADVANCED">JEE Main + Advanced</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Target Exam Date
              </label>
              <input
                type="date"
                className="clay-input"
                required
                value={targetExamDate}
                onChange={(e) => setTargetExamDate(e.target.value)}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Target Score / Rank
              </label>
              <input
                className="clay-input"
                placeholder="e.g. AIR < 1500 or 99.5%ile"
                value={targetScoreOrPercentile}
                onChange={(e) => setTargetScoreOrPercentile(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Target College or IIT (Optional)
            </label>
            <input
              className="clay-input"
              placeholder="e.g. IIT Bombay · Electrical Engineering"
              value={targetCollege}
              onChange={(e) => setTargetCollege(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Target PYQ Count
              </label>
              <input
                type="number"
                min={10}
                max={20000}
                className="clay-input"
                value={targetPyqCount}
                onChange={(e) => setTargetPyqCount(Number(e.target.value))}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Target Mock Tests
              </label>
              <input
                type="number"
                min={1}
                max={200}
                className="clay-input"
                value={targetMockCount}
                onChange={(e) => setTargetMockCount(Number(e.target.value))}
              />
            </div>
          </div>

          {targetError && (
            <div style={{ fontSize: 12, color: 'var(--accent-coral)' }}>{targetError}</div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <ClayButton type="button" variant="ghost" onClick={() => setShowTargetModal(false)}>
              Cancel
            </ClayButton>
            <ClayButton type="submit" variant="primary" disabled={savingTarget}>
              {savingTarget ? 'Saving...' : 'Save Target'}
            </ClayButton>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
}
