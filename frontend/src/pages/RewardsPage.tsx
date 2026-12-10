import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Coins, Flame, Lock, Palette, Sparkles, Trophy } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';

interface RewardsResponse {
  xp: number;
  coins: number;
  streakDays: number;
  longestStreak: number;
  profileTheme: string;
  themes: Array<{ id: string; label: string; minXp: number; unlocked: boolean }>;
  profileStats: {
    tasksCompleted: number;
    challengesCompleted: number;
    totalFocusHours: number;
    badgesEarned: number;
    totalBadges: number;
    monthlyConsistencyPct: number;
  };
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
    rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
    unlockCondition: string;
    xpReward: number;
    coinsReward: number;
    unlockedAt: string | null;
  }>;
}

const RARITY_TONE: Record<string, 'neutral' | 'violet' | 'mint' | 'gold'> = {
  COMMON: 'neutral',
  RARE: 'mint',
  EPIC: 'violet',
  LEGENDARY: 'gold',
};

const THEME_BORDER: Record<string, string> = {
  VIOLET: 'rgba(169, 149, 232, 0.35)',
  MINT: 'rgba(155, 215, 180, 0.35)',
  GOLD: 'rgba(230, 199, 123, 0.45)',
  AURORA: 'rgba(169, 149, 232, 0.5)',
};

export function RewardsPage() {
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [themeMsg, setThemeMsg] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<RewardsResponse>('/rewards');
    setData(res);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectTheme = async (themeId: string) => {
    setThemeMsg('');
    try {
      await apiFetch('/rewards/theme', {
        method: 'PATCH',
        body: JSON.stringify({ theme: themeId }),
      });
      setThemeMsg(`Profile theme updated to ${themeId}.`);
      await load();
    } catch (err) {
      setThemeMsg(err instanceof Error ? err.message : 'Theme locked');
    }
  };

  if (loading || !data) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading rewards & profile...</div>;
  }

  const level = Math.floor(data.xp / 250) + 1;
  const levelProgress = Math.round(((data.xp % 250) / 250) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Progress Profile, Badges & Rewards</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Unified XP, coins, rarity badges, and customizable profile themes.
        </p>
      </div>

      {/* Personalized Progress Profile */}
      <ClayCard style={{ border: `1px solid ${THEME_BORDER[data.profileTheme] ?? THEME_BORDER.VIOLET}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <div>
            <ClayBadge tone="gold">Level {level} Scholar &middot; {data.profileTheme} Theme</ClayBadge>
            <div style={{ fontSize: 20, fontWeight: 800, marginTop: 8 }}>Personal Progress Summary</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="mono" style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent-gold)' }}>
              {data.xp} XP &middot; {data.coins} Coins
            </div>
            <div className="clay-progress-track" style={{ width: 180, height: 6, marginTop: 6, marginLeft: 'auto' }}>
              <div className="clay-progress-fill" style={{ width: `${levelProgress}%`, background: 'var(--accent-violet)' }} />
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tasks Completed</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800 }}>{data.profileStats.tasksCompleted}</div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Focus Hours</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800 }}>{data.profileStats.totalFocusHours}h</div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Current / Longest Streak</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent-mint)' }}>
              {data.streakDays}d / {data.longestStreak}d
            </div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Badges Earned</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800 }}>
              {data.profileStats.badgesEarned}/{data.profileStats.totalBadges}
            </div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Challenges Done</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800 }}>{data.profileStats.challengesCompleted}</div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>30-Day Consistency</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent-violet)' }}>
              {data.profileStats.monthlyConsistencyPct}%
            </div>
          </div>
        </div>

        {/* Theme Customization */}
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: 13, fontWeight: 700 }}>
            <Palette size={15} color="var(--accent-violet)" /> Customize Profile Appearance
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {data.themes.map((t) => (
              <ClayButton
                key={t.id}
                variant={data.profileTheme === t.id ? 'primary' : 'ghost'}
                disabled={!t.unlocked}
                onClick={() => void selectTheme(t.id)}
                style={{ padding: '7px 12px', fontSize: 12 }}
              >
                {t.label} {!t.unlocked && `(${t.minXp} XP)`}
              </ClayButton>
            ))}
          </div>
          {themeMsg && <div style={{ fontSize: 12, color: 'var(--accent-mint)', marginTop: 8 }}>{themeMsg}</div>}
        </div>
      </ClayCard>

      {/* Achievement & Badge Collection */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Trophy size={19} color="var(--accent-gold)" />
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>Badge Collection</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(245px, 1fr))', gap: 12 }}>
          {data.achievements.map((ach) => {
            const unlocked = Boolean(ach.unlockedAt);
            return (
              <div
                key={ach.id}
                className={`clay-inset ${unlocked ? 'animate-reward-pop' : ''}`}
                style={{
                  padding: 16,
                  opacity: unlocked ? 1 : 0.68,
                  border: unlocked ? '1px solid rgba(230, 199, 123, 0.35)' : '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <ClayBadge tone={RARITY_TONE[ach.rarity] ?? 'neutral'}>{ach.rarity}</ClayBadge>
                    <ClayBadge tone="neutral">{ach.category}</ClayBadge>
                  </div>
                  {unlocked ? (
                    <CheckCircle2 size={17} color="var(--accent-mint)" />
                  ) : (
                    <Lock size={15} color="var(--text-muted)" />
                  )}
                </div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{ach.title}</div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{ach.description}</p>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                  {unlocked
                    ? `Unlocked ${new Date(ach.unlockedAt!).toLocaleDateString()}`
                    : `Requirement: ${ach.unlockCondition}`}
                </div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--accent-gold)', marginTop: 6 }}>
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
        {data.history.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            Complete tasks, challenges, topic verifications, or focus sessions to earn XP and coins.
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
                  +{ev.xp_delta} XP &middot; +{ev.coins_delta} <Coins size={12} style={{ verticalAlign: 'middle' }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </ClayCard>

      {/* Keep unused icon imports cleanly utilized or remove */}
      <div style={{ display: 'none' }}><Flame /><Sparkles /></div>
    </div>
  );
}
