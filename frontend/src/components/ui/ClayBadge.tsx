import type { ReactNode } from 'react';

type Tone = 'violet' | 'gold' | 'mint' | 'neutral' | 'coral';

const TONE_MAP: Record<Tone, { bg: string; fg: string; border: string }> = {
  violet: { bg: 'rgba(169, 149, 232, 0.14)', fg: '#A995E8', border: 'rgba(169, 149, 232, 0.28)' },
  gold: { bg: 'rgba(230, 199, 123, 0.14)', fg: '#E6C77B', border: 'rgba(230, 199, 123, 0.28)' },
  mint: { bg: 'rgba(155, 215, 180, 0.14)', fg: '#9BD7B4', border: 'rgba(155, 215, 180, 0.28)' },
  coral: { bg: 'rgba(229, 140, 138, 0.14)', fg: '#E58C8A', border: 'rgba(229, 140, 138, 0.28)' },
  neutral: { bg: 'rgba(255, 255, 255, 0.06)', fg: '#A6A3AE', border: 'rgba(255, 255, 255, 0.08)' },
};

export function ClayBadge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const c = TONE_MAP[tone];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '4px 10px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        backgroundColor: c.bg,
        color: c.fg,
        border: `1px solid ${c.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}
