import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Coins,
  Compass,
  Flame,
  Layers,
  Lock,
  Palette,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  ResponsiveModal,
} from '../components/ui/MotionPrimitives';

interface Achievement {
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
}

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
  achievements: Achievement[];
}

const RARITY_TONE: Record<string, 'neutral' | 'violet' | 'mint' | 'gold'> = {
  COMMON: 'neutral',
  RARE: 'mint',
  EPIC: 'violet',
  LEGENDARY: 'gold',
};

const MEDALLION_STYLE: Record<
  Achievement['rarity'],
  { bg: string; ring: string; fg: string; label: string }
> = {
  COMMON: {
    bg: 'linear-gradient(145deg, #F1F2F0 0%, #DFE2DD 100%)',
    ring: '#CED3CD',
    fg: '#4B524D',
    label: 'Brushed Pewter',
  },
  RARE: {
    bg: 'linear-gradient(145deg, #E8EDE9 0%, #C8D7CC 100%)',
    ring: '#9BB1A2',
    fg: '#3C5644',
    label: 'Sage Enamel',
  },
  EPIC: {
    bg: 'linear-gradient(145deg, #EAEEF0 0%, #CCD6DB 100%)',
    ring: '#93A5AF',
    fg: '#3B4D57',
    label: 'Slate Alloy',
  },
  LEGENDARY: {
    bg: 'linear-gradient(145deg, #F6EFE6 0%, #E7D4B6 100%)',
    ring: '#C5A477',
    fg: '#7A5B32',
    label: 'Antique Gold',
  },
};

const CELEBRATED_KEY = 'jee_celebrated_badges_v1';

function getCategoryIcon(category: string) {
  const c = category.toLowerCase();
  if (c.includes('consist') || c.includes('streak')) return Flame;
  if (c.includes('topic') || c.includes('chapter')) return Layers;
  if (c.includes('pyq') || c.includes('question')) return Target;
  if (c.includes('accur') || c.includes('perf')) return Zap;
  if (c.includes('revis')) return Compass;
  if (c.includes('mock')) return Shield;
  return Trophy;
}

function estimateProgress(ach: Achievement, data: RewardsResponse): { pct: number; detail: string } {
  if (ach.unlockedAt) {
    return { pct: 100, detail: 'Requirement completed' };
  }
  const text = `${ach.code} ${ach.title} ${ach.unlockCondition}`.toLowerCase();
  const numMatch = ach.unlockCondition.match(/\d+/);
  const target = numMatch ? Number(numMatch[0]) : 1;

  if (text.includes('streak') || text.includes('consecutive')) {
    const cur = Math.min(target, data.streakDays);
    return {
      pct: Math.round((cur / Math.max(1, target)) * 100),
      detail: `${cur} / ${target} days`,
    };
  }
  if (text.includes('focus') || text.includes('hour')) {
    const cur = Math.min(target, Math.round(data.profileStats.totalFocusHours));
    return {
      pct: Math.round((cur / Math.max(1, target)) * 100),
      detail: `${cur} / ${target} focus hrs`,
    };
  }
  if (text.includes('challenge')) {
    const cur = Math.min(target, data.profileStats.challengesCompleted);
    return {
      pct: Math.round((cur / Math.max(1, target)) * 100),
      detail: `${cur} / ${target} challenges`,
    };
  }
  if (text.includes('task') || text.includes('first step')) {
    const cur = Math.min(target, data.profileStats.tasksCompleted);
    return {
      pct: Math.round((cur / Math.max(1, target)) * 100),
      detail: `${cur} / ${target} tasks`,
    };
  }
  if (text.includes('xp')) {
    const cur = Math.min(target, data.xp);
    return {
      pct: Math.round((cur / Math.max(1, target)) * 100),
      detail: `${cur} / ${target} XP`,
    };
  }
  return { pct: 0, detail: ach.unlockCondition };
}

function BadgeMedallion({
  achievement,
  size = 54,
  unlocked,
}: {
  achievement: Achievement;
  size?: number;
  unlocked: boolean;
}) {
  const Icon = getCategoryIcon(achievement.category);
  const style = MEDALLION_STYLE[achievement.rarity] ?? MEDALLION_STYLE.COMMON;

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        background: unlocked ? style.bg : 'var(--bg-inset)',
        border: `1.5px solid ${unlocked ? style.ring : 'var(--border-subtle)'}`,
        color: unlocked ? style.fg : 'var(--text-muted)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: unlocked
          ? 'inset 0 1px 0 rgba(255,255,255,0.75), 0 4px 12px rgba(52, 57, 54, 0.08)'
          : 'none',
        flexShrink: 0,
        position: 'relative',
      }}
    >
      <Icon size={Math.round(size * 0.44)} strokeWidth={1.75} />
    </div>
  );
}

export function RewardsPage() {
  const reduced = useReducedMotion();
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [themeMsg, setThemeMsg] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedBadge, setSelectedBadge] = useState<Achievement | null>(null);
  const [celebratingBadge, setCelebratingBadge] = useState<Achievement | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<RewardsResponse>('/rewards');
    setData(res);
    setLoading(false);

    // One-time celebration for newly unlocked badges (never replays on refresh)
    try {
      const seenRaw = localStorage.getItem(CELEBRATED_KEY);
      const seen: string[] = seenRaw ? (JSON.parse(seenRaw) as string[]) : [];
      const newlyUnlocked = res.achievements.filter(
        (a) => a.unlockedAt && !seen.includes(a.id),
      );
      if (newlyUnlocked.length > 0) {
        if (seenRaw !== null) {
          setCelebratingBadge(newlyUnlocked[0]);
        }
        const updated = Array.from(
          new Set([...seen, ...res.achievements.filter((a) => a.unlockedAt).map((a) => a.id)]),
        );
        localStorage.setItem(CELEBRATED_KEY, JSON.stringify(updated));
      }
    } catch {
      // Ignore storage failures
    }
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
      setThemeMsg(`Profile appearance updated to ${themeId}.`);
      await load();
    } catch (err) {
      setThemeMsg(err instanceof Error ? err.message : 'Theme locked');
    }
  };

  const categories = useMemo(() => {
    if (!data) return ['ALL'];
    const set = new Set<string>(data.achievements.map((a) => a.category));
    return ['ALL', ...Array.from(set)];
  }, [data]);

  const filteredAchievements = useMemo(() => {
    if (!data) return [];
    if (selectedCategory === 'ALL') return data.achievements;
    return data.achievements.filter((a) => a.category === selectedCategory);
  }, [data, selectedCategory]);

  const featuredAchievement = useMemo(() => {
    if (!data || data.achievements.length === 0) return null;
    const locked = data.achievements
      .filter((a) => !a.unlockedAt)
      .map((a) => ({ ach: a, prog: estimateProgress(a, data) }))
      .sort((a, b) => b.prog.pct - a.prog.pct);
    if (locked.length > 0) return locked[0].ach;
    return data.achievements[0];
  }, [data]);

  const recentUnlocked = useMemo(() => {
    if (!data) return [];
    return data.achievements
      .filter((a) => Boolean(a.unlockedAt))
      .sort((a, b) => new Date(b.unlockedAt!).getTime() - new Date(a.unlockedAt!).getTime())
      .slice(0, 6);
  }, [data]);

  if (loading || !data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
        <div className="clay-card" style={{ height: 220, opacity: 0.5 }} />
      </div>
    );
  }

  const level = Math.floor(data.xp / 250) + 1;
  const levelProgress = Math.round(((data.xp % 250) / 250) * 100);
  const featuredProgress = featuredAchievement ? estimateProgress(featuredAchievement, data) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: 27, fontWeight: 800 }}>Achievements &amp; Rewards</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Meaningful milestones calculated from your real study consistency, topics, and accuracy.
        </p>
      </div>

      {/* One-time milestone celebration banner */}
      {celebratingBadge && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="clay-card"
          style={{
            padding: 18,
            background: 'var(--bg-terracotta-soft)',
            borderColor: 'var(--badge-terracotta-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <BadgeMedallion achievement={celebratingBadge} size={52} unlocked />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--badge-terracotta-fg)' }}>
                <Sparkles size={14} /> NEW MILESTONE UNLOCKED
              </div>
              <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>{celebratingBadge.title}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                +{celebratingBadge.xpReward} XP &middot; +{celebratingBadge.coinsReward} Coins added to your balance
              </div>
            </div>
          </div>
          <ClayButton variant="ghost" onClick={() => setCelebratingBadge(null)}>
            Dismiss
          </ClayButton>
        </motion.div>
      )}

      {/* Personal Progress Summary + Featured Achievement */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 16 }}>
        <ClayCard spotlight>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
            <div>
              <ClayBadge tone="gold">Level {level} Scholar &middot; {data.profileTheme}</ClayBadge>
              <div style={{ fontSize: 19, fontWeight: 800, marginTop: 8 }}>Preparation Standing</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mono" style={{ fontSize: 21, fontWeight: 800, color: 'var(--accent-gold)' }}>
                <AnimatedNumber value={data.xp} suffix=" XP" />
              </div>
              <div className="mono" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                <AnimatedNumber value={data.coins} suffix=" Coins" />
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 5 }}>
              <span>Level {level} Progress</span>
              <span className="mono">{levelProgress}%</span>
            </div>
            <AnimatedProgressBar value={levelProgress} color="var(--accent-primary)" height={7} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <div className="clay-inset" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tasks</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>
                <AnimatedNumber value={data.profileStats.tasksCompleted} />
              </div>
            </div>
            <div className="clay-inset" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Focus</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>
                <AnimatedNumber value={data.profileStats.totalFocusHours} decimals={1} suffix="h" />
              </div>
            </div>
            <div className="clay-inset" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Badges</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-mint)' }}>
                {data.profileStats.badgesEarned}/{data.profileStats.totalBadges}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-soft)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, marginBottom: 8, color: 'var(--text-secondary)' }}>
              <Palette size={14} color="var(--accent-primary)" /> Profile Frame
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {data.themes.map((t) => (
                <ClayButton
                  key={t.id}
                  variant={data.profileTheme === t.id ? 'primary' : 'ghost'}
                  disabled={!t.unlocked}
                  onClick={() => void selectTheme(t.id)}
                  style={{ padding: '6px 11px', fontSize: 12 }}
                >
                  {t.label} {!t.unlocked && `(${t.minXp} XP)`}
                </ClayButton>
              ))}
            </div>
            {themeMsg && <div style={{ fontSize: 12, color: 'var(--accent-mint)', marginTop: 6 }}>{themeMsg}</div>}
          </div>
        </ClayCard>

        {/* Featured Achievement */}
        {featuredAchievement && featuredProgress && (
          <ClayCard
            spotlight
            interactive
            onClick={() => setSelectedBadge(featuredAchievement)}
            style={{
              cursor: 'pointer',
              background: 'var(--bg-elevated)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <ClayBadge tone="gold">
                  {featuredAchievement.unlockedAt ? 'Featured Milestone' : 'Next Milestone'}
                </ClayBadge>
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent-gold)', fontWeight: 700 }}>
                  +{featuredAchievement.xpReward} XP &middot; +{featuredAchievement.coinsReward} C
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <motion.div
                  animate={reduced ? undefined : { y: [0, -4, 0] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <BadgeMedallion
                    achievement={featuredAchievement}
                    size={68}
                    unlocked={Boolean(featuredAchievement.unlockedAt)}
                  />
                </motion.div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 19, fontWeight: 800 }}>{featuredAchievement.title}</div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {featuredAchievement.description}
                  </p>
                </div>
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                <span style={{ color: 'var(--text-secondary)' }}>{featuredAchievement.unlockCondition}</span>
                <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                  {featuredProgress.detail}
                </span>
              </div>
              <AnimatedProgressBar
                value={featuredProgress.pct}
                color={featuredAchievement.unlockedAt ? 'var(--accent-mint)' : 'var(--accent-gold)'}
                height={9}
              />
            </div>
          </ClayCard>
        )}
      </div>

      {/* Achievement Showcase with Category Filters */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={19} color="var(--accent-gold)" />
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Achievement Showcase</h2>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: active ? 'var(--bg-sage-soft)' : 'var(--bg-inset)',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                  }}
                >
                  {cat === 'ALL' ? 'All Categories' : cat}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))', gap: 12 }}>
          {filteredAchievements.map((ach, idx) => {
            const unlocked = Boolean(ach.unlockedAt);
            const prog = estimateProgress(ach, data);
            return (
              <motion.button
                key={ach.id}
                type="button"
                onClick={() => setSelectedBadge(ach)}
                initial={reduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.24) }}
                whileHover={reduced ? undefined : { y: -3, scale: 1.01 }}
                whileTap={reduced ? undefined : { scale: 0.985 }}
                className={`badge-shine ${unlocked ? 'clay-card' : 'clay-inset'}`}
                style={{
                  textAlign: 'left',
                  padding: 16,
                  cursor: 'pointer',
                  opacity: unlocked ? 1 : 0.78,
                  border: unlocked ? '1px solid var(--border-highlight)' : '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <BadgeMedallion achievement={ach} size={46} unlocked={unlocked} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ClayBadge tone={RARITY_TONE[ach.rarity] ?? 'neutral'}>{ach.rarity}</ClayBadge>
                    {unlocked ? (
                      <CheckCircle2 size={16} color="var(--accent-mint)" />
                    ) : (
                      <Lock size={14} color="var(--text-muted)" />
                    )}
                  </div>
                </div>

                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{ach.title}</div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.45 }}>
                    {ach.description}
                  </p>
                </div>

                <div style={{ marginTop: 'auto' }}>
                  {!unlocked && (
                    <div style={{ marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                        <span>{ach.unlockCondition}</span>
                        <span className="mono">{prog.pct}%</span>
                      </div>
                      <AnimatedProgressBar value={prog.pct} color="var(--accent-primary)" height={5} />
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {unlocked
                        ? `Unlocked ${new Date(ach.unlockedAt!).toLocaleDateString()}`
                        : ach.category}
                    </span>
                    <span className="mono" style={{ color: 'var(--accent-gold)', fontWeight: 700 }}>
                      +{ach.xpReward} XP &middot; +{ach.coinsReward} C
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </ClayCard>

      {/* Recent Achievements Timeline + Rewards Ledger */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Sparkles size={18} color="var(--accent-gold)" />
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Recent Achievements</h2>
          </div>
          {recentUnlocked.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Your chronological achievement timeline will appear here as you unlock your first milestone.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentUnlocked.map((ach) => (
                <button
                  key={ach.id}
                  type="button"
                  onClick={() => setSelectedBadge(ach)}
                  className="clay-inset"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    textAlign: 'left',
                    cursor: 'pointer',
                    border: '1px solid var(--border-soft)',
                  }}
                >
                  <BadgeMedallion achievement={ach} size={40} unlocked />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{ach.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ach.description}</div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(ach.unlockedAt!).toLocaleDateString()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Award size={18} color="var(--accent-primary)" />
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Rewards History</h2>
          </div>
          {data.history.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Complete tasks, challenges, topic verifications, or focus sessions to earn XP and coins.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.history.slice(0, 8).map((ev) => (
                <div
                  key={ev.id}
                  className="clay-inset"
                  style={{
                    padding: '11px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{ev.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ev.description}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {new Date(ev.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-gold)', whiteSpace: 'nowrap' }}>
                    +{ev.xp_delta} XP &middot; +{ev.coins_delta} <Coins size={12} style={{ verticalAlign: 'middle' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </ClayCard>
      </div>

      {/* Achievement Detail Modal / Mobile Bottom Sheet */}
      <ResponsiveModal
        open={Boolean(selectedBadge)}
        onClose={() => setSelectedBadge(null)}
        title={selectedBadge?.title ?? 'Achievement Details'}
      >
        {selectedBadge && (() => {
          const unlocked = Boolean(selectedBadge.unlockedAt);
          const prog = estimateProgress(selectedBadge, data);
          const medStyle = MEDALLION_STYLE[selectedBadge.rarity] ?? MEDALLION_STYLE.COMMON;
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                className="clay-inset"
                style={{
                  padding: 22,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 12,
                }}
              >
                <motion.div
                  initial={reduced ? false : { scale: 0.85, rotate: -6 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                >
                  <BadgeMedallion achievement={selectedBadge} size={86} unlocked={unlocked} />
                </motion.div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <ClayBadge tone={RARITY_TONE[selectedBadge.rarity] ?? 'neutral'}>
                    {selectedBadge.rarity} &middot; {medStyle.label}
                  </ClayBadge>
                  <ClayBadge tone={unlocked ? 'mint' : 'neutral'}>
                    {unlocked ? 'Earned' : 'Locked'}
                  </ClayBadge>
                </div>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 360 }}>
                  {selectedBadge.description}
                </p>
              </div>

              <div className="clay-inset" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {unlocked ? 'Status' : `Requirement: ${selectedBadge.unlockCondition}`}
                  </span>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                    {prog.detail}
                  </span>
                </div>
                <AnimatedProgressBar
                  value={prog.pct}
                  color={unlocked ? 'var(--accent-mint)' : 'var(--accent-gold)'}
                  height={8}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {unlocked
                    ? `Unlocked on ${new Date(selectedBadge.unlockedAt!).toLocaleDateString()}`
                    : `Category: ${selectedBadge.category}`}
                </span>
                <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-gold)' }}>
                  +{selectedBadge.xpReward} XP &middot; +{selectedBadge.coinsReward} Coins
                </span>
              </div>
            </div>
          );
        })()}
      </ResponsiveModal>
    </div>
  );
}
