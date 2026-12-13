import { Sparkles, X } from 'lucide-react';
import type { RewardGrant } from '../../types';

interface RewardToastProps {
  reward: RewardGrant | null;
  onClose: () => void;
}

export function RewardToast({ reward, onClose }: RewardToastProps) {
  if (!reward) return null;

  return (
    <div
      className="clay-card animate-reward-pop"
      style={{
        position: 'fixed',
        right: 20,
        bottom: 92,
        zIndex: 90,
        maxWidth: 340,
        padding: '16px 18px',
        border: '1px solid var(--badge-terracotta-border)',
        background: 'var(--bg-elevated)',
        boxShadow: 'var(--shadow-card-hover)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            background: 'var(--badge-terracotta-bg)',
            color: 'var(--accent-gold)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Sparkles size={20} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
            Milestone Earned
          </div>
          <div style={{ fontSize: 13, color: 'var(--accent-gold)', marginTop: 3, fontWeight: 600 }}>
            +{reward.xpDelta} XP &middot; +{reward.coinsDelta} Coins
          </div>
          {reward.unlockedAchievements.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--accent-sage)', marginTop: 4, fontWeight: 500 }}>
              Badge unlocked: {reward.unlockedAchievements.map((a) => a.title).join(', ')}
            </div>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Dismiss reward"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            padding: 2,
          }}
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
