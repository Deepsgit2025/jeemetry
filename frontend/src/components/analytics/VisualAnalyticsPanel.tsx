import { useEffect, useState } from 'react';
import { Calendar, Flame, Target } from 'lucide-react';
import { apiFetch } from '../../api/client';
import { ClayButton } from '../ui/ClayButton';
import { ClayCard } from '../ui/ClayCard';
import type { VisualAnalytics } from '../../types';

function heatColor(score: number): string {
  if (score <= 0) return 'rgba(255, 255, 255, 0.05)';
  if (score <= 2) return 'rgba(169, 149, 232, 0.28)';
  if (score <= 5) return 'rgba(169, 149, 232, 0.55)';
  if (score <= 9) return 'rgba(155, 215, 180, 0.72)';
  return '#E6C77B';
}

export function VisualAnalyticsPanel() {
  const [range, setRange] = useState<'WEEKLY' | 'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [data, setData] = useState<VisualAnalytics | null>(null);
  const [hoverInfo, setHoverInfo] = useState<string>('Hover any day cell to inspect exact study activity.');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<VisualAnalytics>(`/analytics/visual?range=${range}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [range]);

  if (loading || !data) {
    return <div style={{ color: 'var(--text-secondary)', padding: '24px 0' }}>Loading visual charts...</div>;
  }

  const maxFocus = Math.max(30, ...data.series.map((s) => s.focusMinutes));
  const maxTasks = Math.max(3, ...data.series.map((s) => s.tasksCompleted));
  const totalSubjectMin = Math.max(1, data.subjectFocus.reduce((a, b) => a + b.minutes, 0));

  // Group 365 heatmap days into columns of 7 days (weeks)
  const weeks: Array<VisualAnalytics['heatmap']> = [];
  for (let i = 0; i < data.heatmap.length; i += 7) {
    weeks.push(data.heatmap.slice(i, i + 7));
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Range Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {(['WEEKLY', 'MONTHLY', 'YEARLY'] as const).map((r) => (
            <ClayButton
              key={r}
              variant={range === r ? 'primary' : 'ghost'}
              onClick={() => setRange(r)}
              style={{ padding: '7px 14px', fontSize: 13 }}
            >
              {r.charAt(0) + r.slice(1).toLowerCase()}
            </ClayButton>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 13 }}>
          <span className="mono" style={{ color: 'var(--accent-gold)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Flame size={15} /> Current: {data.streaks.currentStreak}d
          </span>
          <span className="mono" style={{ color: 'var(--accent-mint)' }}>
            Longest: {data.streaks.longestStreak}d
          </span>
          <span className="mono" style={{ color: 'var(--text-secondary)' }}>
            Active (30d): {data.streaks.activeDaysLast30}/30
          </span>
        </div>
      </div>

      {/* GitHub-style Contribution Heatmap */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>365-Day Contribution Heatmap</h2>
          <span className="mono" style={{ fontSize: 12, color: 'var(--accent-violet)' }}>{hoverInfo}</span>
        </div>

        <div className="clay-inset" style={{ padding: 14, overflowX: 'auto' }}>
          <div style={{ display: 'flex', gap: 3, minWidth: 680 }}>
            {weeks.map((week, wIdx) => (
              <div key={wIdx} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {week.map((day) => (
                  <div
                    key={day.date}
                    onMouseEnter={() =>
                      setHoverInfo(
                        `${day.date}: ${day.tasksCompleted} tasks · ${day.focusMinutes}m focus · ${day.questionsAttempted} Qs`,
                      )
                    }
                    title={`${day.date}: ${day.tasksCompleted} tasks, ${day.focusMinutes}m focus, ${day.questionsAttempted} Qs`}
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 3,
                      background: heatColor(day.score),
                      transition: 'transform 120ms ease',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </ClayCard>

      {/* Completion Trend & Focus Hours Graph */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
            Task Completion Trend ({range.toLowerCase()})
          </h2>
          <div
            className="clay-inset"
            style={{
              padding: '18px 12px 10px',
              display: 'flex',
              alignItems: 'flex-end',
              gap: 4,
              height: 170,
              overflowX: 'auto',
            }}
          >
            {data.series.map((pt) => {
              const hPct = Math.max(5, Math.round((pt.tasksCompleted / maxTasks) * 100));
              return (
                <div
                  key={pt.label}
                  title={`${pt.label}: ${pt.tasksCompleted} tasks completed`}
                  style={{
                    flex: 1,
                    minWidth: 14,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 20,
                      height: `${hPct}%`,
                      borderRadius: 6,
                      background: pt.tasksCompleted > 0 ? 'var(--accent-mint)' : 'rgba(255,255,255,0.06)',
                    }}
                  />
                  <span className="mono" style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                    {pt.label.slice(-2)}
                  </span>
                </div>
              );
            })}
          </div>
        </ClayCard>

        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
            Focus Hours & Productivity ({range.toLowerCase()})
          </h2>
          <div
            className="clay-inset"
            style={{
              padding: '18px 12px 10px',
              display: 'flex',
              alignItems: 'flex-end',
              gap: 4,
              height: 170,
              overflowX: 'auto',
            }}
          >
            {data.series.map((pt) => {
              const hPct = Math.max(5, Math.round((pt.focusMinutes / maxFocus) * 100));
              return (
                <div
                  key={pt.label}
                  title={`${pt.label}: ${pt.focusMinutes} min focus`}
                  style={{
                    flex: 1,
                    minWidth: 14,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 20,
                      height: `${hPct}%`,
                      borderRadius: 6,
                      background: pt.focusMinutes > 0 ? 'var(--accent-violet)' : 'rgba(255,255,255,0.06)',
                    }}
                  />
                  <span className="mono" style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                    {pt.label.slice(-2)}
                  </span>
                </div>
              );
            })}
          </div>
        </ClayCard>
      </div>

      {/* Monthly Activity Calendar + Goal Success + Subject & Category Distribution */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 16 }}>
        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Calendar size={17} color="var(--accent-gold)" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Monthly Activity & Streak Calendar</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {data.monthlyCalendar.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.tasksCompleted} tasks, ${day.focusMinutes}m focus`}
                style={{
                  padding: '8px 4px',
                  borderRadius: 10,
                  textAlign: 'center',
                  fontSize: 11,
                  background: heatColor(day.score),
                  color: day.score > 5 ? '#101013' : 'var(--text-primary)',
                  fontWeight: 600,
                }}
              >
                {day.date.slice(-2)}
              </div>
            ))}
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Target size={17} color="var(--accent-mint)" />
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Goal Success & Subject Focus</h2>
          </div>
          <div className="clay-inset" style={{ padding: 12, marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span>Goal Completion Rate</span>
              <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-mint)' }}>
                {data.goalSuccess.ratePct}% ({data.goalSuccess.completed}/{data.goalSuccess.total})
              </span>
            </div>
            <div className="clay-progress-track" style={{ height: 7, marginTop: 8 }}>
              <div className="clay-progress-fill" style={{ width: `${data.goalSuccess.ratePct}%`, background: 'var(--accent-mint)' }} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.subjectFocus.map((s) => {
              const pct = Math.round((s.minutes / totalSubjectMin) * 100);
              return (
                <div key={s.code}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span>{s.name}</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>{s.minutes}m ({pct}%)</span>
                  </div>
                  <div className="clay-progress-track" style={{ height: 6 }}>
                    <div className="clay-progress-fill" style={{ width: `${pct}%`, background: 'var(--accent-violet)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </ClayCard>

        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Category-Wise Task Progress</h2>
          {data.categoryStats.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Create custom tasks to view category-wise completion trends.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.categoryStats.map((c) => {
                const pct = c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0;
                return (
                  <div key={c.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span>{c.name}</span>
                      <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                        {c.completed}/{c.total} ({pct}%)
                      </span>
                    </div>
                    <div className="clay-progress-track" style={{ height: 6 }}>
                      <div className="clay-progress-fill" style={{ width: `${pct}%`, background: c.color }} />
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
