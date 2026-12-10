import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Coins, Flame, Lock, Sparkles, Trophy } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayCard } from '../components/ui/ClayCard';

interface RewardsResponse {
  xp: number;
  coins: number;
  streakDays: number;
  history: Array<{
    id: string;
    event_type: string;
    title: string;
    description: string;
    xp_delta: number;
    coins_delta: number;
    created_at: string;
  }>;
  achievements: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    category: string;
    xpReward: number;
    coinsReward: number;
    unlockedAt: string | null;
  }>;
}

export function RewardsPage() {
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<RewardsResponse>('/rewards')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading rewards...</div>;
  }

  const level = Math.floor((data?.xp ?? 0) / 250) + 1;
  const levelProgress = Math.round((((data?.xp ?? 0) % 250) / 250) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Rewards & Achievements</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Earned through verified topic challenges, deep focus sessions, goal completion, and study streaks.
        </p>
      </div>

      {/* Balance Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Scholar Level</span>
            <Sparkles size={18} color="var(--accent-violet)" />
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>
            Level {level}
          </div>
          <div className="clay-progress-track" style={{ height: 7, marginTop: 10 }}>
            <div className="clay-progress-fill" style={{ width: `${levelProgress}%`, background: 'var(--accent-violet)' }} />
          </div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
            {data?.xp ?? 0} total XP
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Study Coins</span>
            <Coins size={18} color="var(--accent-gold)" />
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 8, color: 'var(--accent-gold)' }}>
            {data?.coins ?? 0}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
            Balanced rewards for genuine mastery
          </div>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Active Streak</span>
            <Flame size={18} color="var(--accent-mint)" />
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 800, marginTop: 8, color: 'var(--accent-mint)' }}>
            {data?.streakDays ?? 0} days
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
            Study daily to unlock streak trophies
          </div>
        </ClayCard>
      </div>

      {/* Achievement Collection */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Trophy size={19} color="var(--accent-gold)" />
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>Achievement Collection</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {(data?.achievements ?? []).map((ach) => {
            const unlocked = Boolean(ach.unlockedAt);
            return (
              <div
                key={ach.id}
                className="clay-inset"
                style={{
                  padding: 16,
                  opacity: unlocked ? 1 : 0.68,
                  border: unlocked ? '1px solid rgba(230, 199, 123, 0.3)' : '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <ClayBadge tone={unlocked ? 'gold' : 'neutral'}>{ach.category}</ClayBadge>
                  {unlocked ? (
                    <CheckCircle2 size={17} color="var(--accent-mint)" />
                  ) : (
                    <Lock size={16} color="var(--text-muted)" />
                  )}
                </div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{ach.title}</div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{ach.description}</p>
                <div className="mono" style={{ fontSize: 12, color: 'var(--accent-gold)', marginTop: 8 }}>
                  +{ach.xpReward} XP &middot; +{ach.coinsReward} Coins
                </div>
              </div>
            );
          })}
        </div>
      </ClayCard>

      {/* Rewards History */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Award size={19} color="var(--accent-violet)" />
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>Rewards History</h2>
        </div>
        {!data?.history.length ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            Complete a topic verification challenge, daily goal, or 25m focus session to earn your first reward.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.history.map((ev) => (
              <div key={ev.id} className="clay-inset" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{ev.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ev.description}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    {new Date(ev.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-gold)', whiteSpace: 'nowrap' }}>
                  +{ev.xp_delta} XP &middot; +{ev.coins_delta} C
                </div>
              </div>
            ))}
          </div>
        )}
      </ClayCard>
    </div>
  );
}
