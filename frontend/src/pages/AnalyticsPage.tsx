import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BarChart3, CheckCircle2, Info, Zap } from 'lucide-react';
import { apiFetch } from '../api/client';
import { VisualAnalyticsPanel } from '../components/analytics/VisualAnalyticsPanel';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ProgressRing } from '../components/ui/ProgressRing';
import { SponsoredAdCard } from '../components/ui/SponsoredAdCard';
import type { AnalyticsOverview } from '../types';

export function AnalyticsPage() {
  const [tab, setTab] = useState<'EVALUATION' | 'OVERVIEW' | 'VISUAL'>('EVALUATION');
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [evaluation, setEvaluation] = useState<{
    classification: string;
    hasSufficientData: boolean;
    categories: Array<{
      key: string;
      title: string;
      result: string;
      status: 'GOOD' | 'NEEDS_WORK' | 'INSUFFICIENT_DATA';
      evidenceUsed: string;
      whyAssigned: string;
      improvementNeeded: string;
      recommendedAction: string;
    }>;
    subjectComparisons: Array<{
      subjectId: string;
      code: string;
      name: string;
      syllabusPct: number;
      verifiedMasteredTopics: number;
      totalTopics: number;
      pyqAttempted: number;
      pyqCorrect: number;
      pyqIncorrect: number;
      pyqAccuracyPct: number | null;
      selfConfidenceAvg: number | null;
      revisionCompletedChapters: number;
      totalChapters: number;
      weakTopics: string[];
      strongTopics: string[];
      conclusion: string;
      discrepancyNote: string | null;
    }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<AnalyticsOverview>('/analytics/overview'),
      apiFetch<typeof evaluation>('/intelligence/evaluation').catch(() => null),
    ])
      .then(([aRes, eRes]) => {
        setData(aRes);
        setEvaluation(eRes);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Computing analytics...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800 }}>Personal Preparation Analytics</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Real performance diagnostics, heatmaps, and trends computed from your stored activity.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ClayButton variant={tab === 'EVALUATION' ? 'primary' : 'ghost'} onClick={() => setTab('EVALUATION')}>
            Evaluation &amp; Subjects
          </ClayButton>
          <ClayButton variant={tab === 'OVERVIEW' ? 'primary' : 'ghost'} onClick={() => setTab('OVERVIEW')}>
            Health &amp; Diagnostics
          </ClayButton>
          <ClayButton variant={tab === 'VISUAL' ? 'primary' : 'ghost'} onClick={() => setTab('VISUAL')}>
            Visual Heatmaps &amp; Trends
          </ClayButton>
        </div>
      </div>

      {tab === 'EVALUATION' && evaluation ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <ClayCard>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
                  Student Preparation Evaluation
                </h2>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                  Transparent, rule-based evaluation separating self-reported confidence from verified PYQ &amp; mock evidence.
                </p>
              </div>
              <ClayBadge tone={evaluation.classification === 'Exam-ready' || evaluation.classification === 'Advanced' ? 'mint' : 'teal'}>
                Classification: {evaluation.classification}
              </ClayBadge>
            </div>
          </ClayCard>

          {/* Subject-wise Comparison */}
          <ClayCard>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 14 }}>
              Subject-Wise Performance &amp; Comparison
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              {evaluation.subjectComparisons.map((sub) => (
                <div
                  key={sub.subjectId}
                  style={{
                    background: '#0A0A0A',
                    border: '1px solid #262626',
                    borderRadius: 10,
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{sub.name}</span>
                    <span className="mono" style={{ fontSize: 13, color: '#FFFFFF' }}>{sub.syllabusPct}% verified</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#B3B3B3' }}>
                    PYQs: {sub.pyqAttempted} attempted • {sub.pyqCorrect} correct • {sub.pyqIncorrect} incorrect (
                    {sub.pyqAccuracyPct === null ? 'N/A' : `${sub.pyqAccuracyPct}%`})
                  </div>
                  <div style={{ fontSize: 12, color: '#B3B3B3' }}>
                    Chapter mastery: {sub.verifiedMasteredTopics}/{sub.totalTopics} topics • Revisions: {sub.revisionCompletedChapters}/{sub.totalChapters} chapters
                  </div>
                  {sub.discrepancyNote && (
                    <div style={{ fontSize: 12, color: '#D8AE70', background: 'rgba(216,174,112,0.1)', padding: '8px 10px', borderRadius: 8 }}>
                      {sub.discrepancyNote}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: '#FFFFFF', fontWeight: 600 }}>{sub.conclusion}</div>
                  {sub.weakTopics.length > 0 && (
                    <div style={{ fontSize: 11, color: '#D77B7B' }}>Weak: {sub.weakTopics.join(', ')}</div>
                  )}
                  {sub.strongTopics.length > 0 && (
                    <div style={{ fontSize: 11, color: '#77B69A' }}>Strong: {sub.strongTopics.join(', ')}</div>
                  )}
                </div>
              ))}
            </div>
          </ClayCard>

          {/* 10 Evaluation Categories */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
            {evaluation.categories.map((cat) => (
              <ClayCard key={cat.key} padding="16px">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{cat.title}</span>
                  <ClayBadge
                    tone={cat.status === 'GOOD' ? 'mint' : cat.status === 'NEEDS_WORK' ? 'terracotta' : 'neutral'}
                  >
                    {cat.status === 'GOOD' ? 'Good' : cat.status === 'NEEDS_WORK' ? 'Needs Work' : 'Insufficient Data'}
                  </ClayBadge>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF', marginBottom: 8 }}>{cat.result}</div>
                <div style={{ fontSize: 12, color: '#B3B3B3', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div><strong>Evidence:</strong> {cat.evidenceUsed}</div>
                  <div><strong>Why:</strong> {cat.whyAssigned}</div>
                  <div><strong>Improve:</strong> {cat.improvementNeeded}</div>
                  <div style={{ color: '#FFFFFF' }}><strong>Next:</strong> {cat.recommendedAction}</div>
                </div>
              </ClayCard>
            ))}
          </div>
        </div>
      ) : tab === 'VISUAL' ? (
        <VisualAnalyticsPanel />
      ) : (
        <>

      {/* Health Score + Documented Formula */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
          <ProgressRing
            value={data.healthScore.score}
            size={124}
            strokeWidth={11}
            color="var(--accent-violet)"
            label={`${data.healthScore.score}`}
            sublabel="/ 100"
          />
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2 style={{ fontSize: 19, fontWeight: 800 }}>Preparation Health Score</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              Transparent formula: {data.healthScore.formula}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginTop: 14 }}>
              <div className="clay-inset" style={{ padding: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Syllabus (40%)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{data.healthScore.breakdown.syllabusPct}%</div>
              </div>
              <div className="clay-inset" style={{ padding: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Accuracy (30%)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{data.healthScore.breakdown.accuracyPct}%</div>
              </div>
              <div className="clay-inset" style={{ padding: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Goals (15%)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{data.healthScore.breakdown.goalCompletionPct}%</div>
              </div>
              <div className="clay-inset" style={{ padding: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Consistency (15%)</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>{data.healthScore.breakdown.consistencyPct}%</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
              <Info size={13} /> This score measures preparation health and is not a JEE rank predictor.
            </div>
          </div>
        </div>
      </ClayCard>

      {/* Recommendations */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Zap size={18} color="var(--accent-gold)" />
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>Actionable Recommendations</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {data.recommendations.map((rec, i) => (
            <div key={i} className="clay-inset" style={{ padding: '12px 14px', fontSize: 14, color: 'var(--text-primary)' }}>
              {rec}
            </div>
          ))}
        </div>
      </ClayCard>

      {/* Key Solving Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Questions Attempted</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{data.totals.questionsAttempted}</div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Correct / Incorrect</div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            <span style={{ color: 'var(--accent-mint)' }}>{data.totals.correctAnswers}</span> /{' '}
            <span style={{ color: 'var(--accent-coral)' }}>{data.totals.incorrectAnswers}</span>
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Overall Accuracy</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-violet)' }}>
            {data.totals.accuracyPct}%
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Avg Speed / Question</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>
            {data.totals.avgTimePerQuestionSeconds}s
          </div>
        </ClayCard>
      </div>

      {/* Strongest & Weakest Chapters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <CheckCircle2 size={18} color="var(--accent-mint)" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Strongest Chapters</h2>
          </div>
          {data.strongestChapters.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Attempt questions to identify your strongest chapters.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.strongestChapters.map((c) => (
                <div key={c.id} className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{c.subjectCode} &middot; {c.name}</span>
                  <ClayBadge tone="mint">{c.accuracyPct}% ({c.attempted}Q)</ClayBadge>
                </div>
              ))}
            </div>
          )}
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertTriangle size={18} color="var(--accent-coral)" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Weakest Chapters & Revision Queue</h2>
          </div>
          {data.weakestChapters.length === 0 && data.topicsRequiringRevision.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No weak chapters flagged yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.weakestChapters.map((c) => (
                <div key={c.id} className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{c.subjectCode} &middot; {c.name}</span>
                  <ClayBadge tone="coral">{c.accuracyPct}% ({c.attempted}Q)</ClayBadge>
                </div>
              ))}
              {data.topicsRequiringRevision.slice(0, 3).map((t) => (
                <Link key={t.id} to={`/syllabus/topic/${t.id}`} style={{ textDecoration: 'none' }}>
                  <div className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-primary)' }}>
                    <span style={{ fontSize: 13 }}>Revise: {t.name}</span>
                    <ClayBadge tone="gold">{t.accuracyPct}%</ClayBadge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </ClayCard>
      </div>

      {/* Chapter-wise Table */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <BarChart3 size={18} color="var(--accent-violet)" />
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Chapter-Wise Breakdown</h2>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px 6px' }}>Chapter</th>
                <th style={{ padding: '8px 6px' }}>Completion</th>
                <th style={{ padding: '8px 6px' }}>Attempts</th>
                <th style={{ padding: '8px 6px' }}>Accuracy</th>
                <th style={{ padding: '8px 6px' }}>Time</th>
              </tr>
            </thead>
            <tbody>
              {data.chapters.map((c) => (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '10px 6px', fontWeight: 500 }}>
                    <span style={{ color: 'var(--text-muted)', marginRight: 6 }}>{c.subjectCode}</span>
                    {c.name}
                  </td>
                  <td className="mono" style={{ padding: '10px 6px' }}>{c.completionPct}%</td>
                  <td className="mono" style={{ padding: '10px 6px' }}>{c.attempted}</td>
                  <td className="mono" style={{ padding: '10px 6px' }}>
                    {c.accuracyPct === null ? '—' : `${c.accuracyPct}%`}
                  </td>
                  <td className="mono" style={{ padding: '10px 6px' }}>{Math.round(c.timeSpentSeconds / 60)}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ClayCard>
        </>
      )}

      <SponsoredAdCard placement="SECONDARY_BANNER" />
    </div>
  );
}
