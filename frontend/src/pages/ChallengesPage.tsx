import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Flame, Plus, Sparkles, Trash2, Trophy } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ProGate } from '../components/ui/ProGate';
import { useAuth } from '../context/AuthContext';
import type { Challenge, ChallengeTemplate, RewardGrant } from '../types';

export function ChallengesPage() {
  const { isPremium, showReward } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [templates, setTemplates] = useState<ChallengeTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [metricType, setMetricType] = useState<Challenge['metricType']>('TASKS');
  const [targetValue, setTargetValue] = useState(15);
  const [durationDays, setDurationDays] = useState(7);
  const [xpReward, setXpReward] = useState(150);
  const [coinsReward, setCoinsReward] = useState(40);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ challenges: Challenge[]; templates: ChallengeTemplate[] }>(
        '/challenges',
      );
      setChallenges(res.challenges);
      setTemplates(res.templates);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/challenges', {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim(),
        description,
        metricType,
        targetValue: Number(targetValue),
        durationDays: Number(durationDays),
        xpReward: Number(xpReward),
        coinsReward: Number(coinsReward),
      }),
    });
    setTitle('');
    setDescription('');
    await load();
  };

  const startTemplate = async (tpl: ChallengeTemplate) => {
    await apiFetch('/challenges', {
      method: 'POST',
      body: JSON.stringify({
        title: tpl.title,
        description: tpl.description,
        metricType: tpl.metricType,
        targetValue: tpl.targetValue,
        durationDays: tpl.durationDays,
        xpReward: tpl.xpReward,
        coinsReward: tpl.coinsReward,
        isPredefined: true,
      }),
    });
    await load();
  };

  const incrementManual = async (c: Challenge) => {
    const res = await apiFetch<{ reward: RewardGrant | null }>(`/challenges/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ currentValue: c.currentValue + 1 }),
    });
    if (res.reward) showReward(res.reward);
    await load();
  };

  const removeChallenge = async (id: string) => {
    await apiFetch(`/challenges/${id}`, { method: 'DELETE' });
    await load();
  };

  if (!isPremium) {
    return (
      <ProGate
        title="Custom & Sprint Challenges (Pro)"
        description="Create custom time-bound sprints, accept predefined JEE challenges, and earn bonus XP & coins."
      />
    );
  }

  if (loading) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading challenges...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Personal Challenges</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Start predefined sprints or build custom time-bound challenges synced with your real progress.
        </p>
      </div>

      {/* Predefined Templates */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Sparkles size={18} color="var(--accent-gold)" />
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Predefined Challenges</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
          {templates.map((tpl) => (
            <div key={tpl.key} className="clay-inset" style={{ padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <ClayBadge tone="violet">{tpl.durationDays}d</ClayBadge>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--accent-gold)' }}>
                    +{tpl.xpReward} XP
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8 }}>{tpl.title}</div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{tpl.description}</p>
              </div>
              <ClayButton variant="ghost" onClick={() => void startTemplate(tpl)} style={{ padding: '8px 12px', fontSize: 13 }}>
                Accept Challenge
              </ClayButton>
            </div>
          ))}
        </div>
      </ClayCard>

      {/* Custom Challenge Builder */}
      <ClayCard>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Create Custom Challenge</h2>
        <form onSubmit={handleCreate} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
          <input
            className="clay-input"
            required
            placeholder="Challenge name (e.g. 10 Revision Sessions)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{ gridColumn: 'span 2' }}
          />
          <select className="clay-select" value={metricType} onChange={(e) => setMetricType(e.target.value as Challenge['metricType'])}>
            <option value="TASKS">Custom Tasks</option>
            <option value="TOPICS">Syllabus Topics</option>
            <option value="QUESTIONS">Questions Solved</option>
            <option value="FOCUS_HOURS">Focus Hours</option>
            <option value="STREAK">Study Streak Days</option>
            <option value="CHAPTERS">Chapters (Manual)</option>
            <option value="REVISION">Revision Sessions (Manual)</option>
          </select>
          <input
            className="clay-input mono"
            type="number"
            min={1}
            max={5000}
            value={targetValue}
            onChange={(e) => setTargetValue(Number(e.target.value))}
            placeholder="Target"
          />
          <input
            className="clay-input mono"
            type="number"
            min={1}
            max={365}
            value={durationDays}
            onChange={(e) => setDurationDays(Number(e.target.value))}
            placeholder="Days"
          />
          <input
            className="clay-input mono"
            type="number"
            min={20}
            max={1000}
            value={xpReward}
            onChange={(e) => setXpReward(Number(e.target.value))}
            placeholder="XP Reward"
          />
          <input
            className="clay-input mono"
            type="number"
            min={5}
            max={300}
            value={coinsReward}
            onChange={(e) => setCoinsReward(Number(e.target.value))}
            placeholder="Coins"
          />
          <input
            className="clay-input"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <ClayButton type="submit" variant="primary">
            <Plus size={16} /> Launch Challenge
          </ClayButton>
        </form>
      </ClayCard>

      {/* Active & Completed Challenges */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {challenges.length === 0 ? (
          <ClayCard>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              No challenges active yet. Accept a template or create a custom challenge above.
            </p>
          </ClayCard>
        ) : (
          challenges.map((c) => {
            const pct = Math.min(100, Math.round((c.currentValue / c.targetValue) * 100));
            const manualMetric = c.metricType === 'CHAPTERS' || c.metricType === 'REVISION';
            return (
              <ClayCard key={c.id} padding="18px">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <ClayBadge tone={c.status === 'COMPLETED' ? 'mint' : c.status === 'EXPIRED' ? 'coral' : 'violet'}>
                        {c.status}
                      </ClayBadge>
                      <ClayBadge tone="gold">
                        <Trophy size={11} /> +{c.xpReward} XP &middot; +{c.coinsReward} C
                      </ClayBadge>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {c.startDate} &rarr; {c.endDate}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 17, marginTop: 8 }}>{c.title}</div>
                    {c.description && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{c.description}</div>}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent-mint)' }}>
                      {c.currentValue}/{c.targetValue}
                    </span>
                    {c.status === 'ACTIVE' && manualMetric && (
                      <ClayButton variant="mint" onClick={() => void incrementManual(c)} style={{ padding: '7px 12px' }}>
                        <Flame size={14} /> +1
                      </ClayButton>
                    )}
                    <ClayButton
                      variant="ghost"
                      aria-label="Delete challenge"
                      onClick={() => void removeChallenge(c.id)}
                      style={{ padding: '7px 10px', color: 'var(--accent-coral)' }}
                    >
                      <Trash2 size={14} />
                    </ClayButton>
                  </div>
                </div>
                <div className="clay-progress-track" style={{ height: 8, marginTop: 12 }}>
                  <div className="clay-progress-fill" style={{ width: `${pct}%`, background: c.status === 'COMPLETED' ? 'var(--accent-mint)' : 'var(--accent-violet)' }} />
                </div>
              </ClayCard>
            );
          })
        )}
      </div>
    </div>
  );
}
