import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ProGate } from '../components/ui/ProGate';
import { useAuth } from '../context/AuthContext';
import type { Goal, RewardGrant, Subject } from '../types';

export function GoalsPage() {
  const { isPremium, showReward } = useAuth();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    completed: 0,
    missed: 0,
    weeklyCompletionRate: 0,
  });
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [metricType, setMetricType] = useState<'TOPICS' | 'QUESTIONS' | 'MINUTES' | 'CHAPTERS' | 'MOCK_TESTS'>('TOPICS');
  const [targetValue, setTargetValue] = useState(3);
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [tab, setTab] = useState<'ACTIVE' | 'COMPLETED' | 'MISSED'>('ACTIVE');

  const load = useCallback(async () => {
    if (!isPremium) return;
    const [gRes, sRes] = await Promise.all([
      apiFetch<{ goals: Goal[]; summary: typeof summary }>('/goals'),
      apiFetch<{ subjects: Subject[] }>('/syllabus'),
    ]);
    setGoals(gRes.goals);
    setSummary(gRes.summary);
    setSubjects(sRes.subjects);
  }, [isPremium]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const subjectTopics = selectedSubject
    ? selectedSubject.chapters.flatMap((c) => c.topics.map((t) => ({ id: t.id, name: `${c.name}: ${t.name}` })))
    : [];

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/goals', {
      method: 'POST',
      body: JSON.stringify({
        title,
        period,
        metricType,
        targetValue: Number(targetValue),
        subjectId: subjectId || null,
        topicId: topicId || null,
        dueDate,
      }),
    });
    setTitle('');
    await load();
  };

  const incrementGoal = async (g: Goal, delta: number) => {
    const nextVal = Math.min(g.targetValue, g.currentValue + delta);
    const res = await apiFetch<{ reward: RewardGrant | null }>(`/goals/${g.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ currentValue: nextVal }),
    });
    if (res.reward) showReward(res.reward);
    await load();
  };

  const completeGoal = async (g: Goal) => {
    const res = await apiFetch<{ reward: RewardGrant | null }>(`/goals/${g.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ currentValue: g.targetValue, status: 'COMPLETED' }),
    });
    if (res.reward) showReward(res.reward);
    await load();
  };

  const deleteGoal = async (id: string) => {
    await apiFetch(`/goals/${id}`, { method: 'DELETE' });
    await load();
  };

  const filtered = goals.filter((g) => g.status === tab);

  if (!isPremium) {
    return (
      <ProGate
        title="Intelligent Goal Planner (Pro)"
        description="Create daily, weekly, and monthly goals linked directly to JEE syllabus topics for ₹99."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Goal Planner</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Create daily, weekly, and monthly targets linked directly to JEE syllabus topics.
        </p>
      </div>

      {/* Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Active Goals</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{summary.active}</div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Completed</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-mint)' }}>
            {summary.completed}
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Missed</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-coral)' }}>
            {summary.missed}
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Weekly Rate</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-gold)' }}>
            {summary.weeklyCompletionRate}%
          </div>
        </ClayCard>
      </div>

      {/* Create Goal Form */}
      <ClayCard>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Create New Goal</h2>
        <form onSubmit={handleCreate} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <input
            className="clay-input"
            required
            placeholder="e.g. Solve 30 Electrostatics PYQs"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{ gridColumn: 'span 2' }}
          />
          <select className="clay-select" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
            <option value="DAILY">Daily Goal</option>
            <option value="WEEKLY">Weekly Goal</option>
            <option value="MONTHLY">Monthly Goal</option>
          </select>
          <select className="clay-select" value={metricType} onChange={(e) => setMetricType(e.target.value as typeof metricType)}>
            <option value="TOPICS">Topics</option>
            <option value="QUESTIONS">Questions</option>
            <option value="MINUTES">Minutes</option>
            <option value="CHAPTERS">Chapters</option>
            <option value="MOCK_TESTS">Mock Tests</option>
          </select>
          <input
            className="clay-input mono"
            type="number"
            min={1}
            max={1000}
            value={targetValue}
            onChange={(e) => setTargetValue(Number(e.target.value))}
            placeholder="Target"
          />
          <input
            className="clay-input mono"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <select
            className="clay-select"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
          >
            <option value="">Link Subject (Optional)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select className="clay-select" value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!subjectId}>
            <option value="">Link Topic (Optional)</option>
            {subjectTopics.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <ClayButton type="submit" variant="primary">
            <Plus size={16} /> Add Goal
          </ClayButton>
        </form>
      </ClayCard>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8 }}>
        {(['ACTIVE', 'COMPLETED', 'MISSED'] as const).map((t) => (
          <ClayButton key={t} variant={tab === t ? 'primary' : 'ghost'} onClick={() => setTab(t)}>
            {t.charAt(0) + t.slice(1).toLowerCase()}
          </ClayButton>
        ))}
      </div>

      {/* Goal List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {filtered.length === 0 ? (
          <ClayCard>
            <p style={{ color: 'var(--text-secondary)' }}>No {tab.toLowerCase()} goals.</p>
          </ClayCard>
        ) : (
          filtered.map((g) => {
            const pct = Math.min(100, Math.round((g.currentValue / g.targetValue) * 100));
            return (
              <ClayCard key={g.id} padding="16px">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <ClayBadge tone="violet">{g.period}</ClayBadge>
                      {g.subjectCode && <ClayBadge tone="gold">{g.subjectCode}</ClayBadge>}
                      {g.topicName && <ClayBadge tone="neutral">{g.topicName}</ClayBadge>}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 16, marginTop: 8 }}>{g.title}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Progress: {g.currentValue}/{g.targetValue} {g.metricType.toLowerCase()} &middot; Due {g.dueDate}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {g.status === 'ACTIVE' && (
                      <>
                        <ClayButton variant="ghost" onClick={() => void incrementGoal(g, 1)} style={{ padding: '7px 12px' }}>
                          +1
                        </ClayButton>
                        <ClayButton variant="mint" onClick={() => void completeGoal(g)} style={{ padding: '7px 12px' }}>
                          <Check size={15} /> Complete
                        </ClayButton>
                      </>
                    )}
                    <ClayButton
                      variant="ghost"
                      aria-label="Delete goal"
                      onClick={() => void deleteGoal(g.id)}
                      style={{ padding: '7px 10px', color: 'var(--accent-coral)' }}
                    >
                      <Trash2 size={15} />
                    </ClayButton>
                  </div>
                </div>
                <div className="clay-progress-track" style={{ height: 7, marginTop: 12 }}>
                  <div
                    className="clay-progress-fill"
                    style={{
                      width: `${pct}%`,
                      background: g.status === 'MISSED' ? 'var(--accent-coral)' : 'var(--accent-mint)',
                    }}
                  />
                </div>
              </ClayCard>
            );
          })
        )}
      </div>
    </div>
  );
}
