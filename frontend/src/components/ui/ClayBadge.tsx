import type { ReactNode } from 'react';

type Tone = 'violet' | 'gold' | 'mint' | 'neutral' | 'coral' | 'teal' | 'sage' | 'terracotta';

const TONE_MAP: Record<Tone, { bg: string; fg: string; border: string }> = {
  teal: { bg: '#E9EEE5', fg: '#173F3A', border: '#CBD6C4' },
  violet: { bg: '#E9EEE5', fg: '#173F3A', border: '#CBD6C4' },
  sage: { bg: '#E9EEE5', fg: '#49634D', border: '#CBD6C4' },
  mint: { bg: '#E7EFE8', fg: '#3E6244', border: '#C7DAC9' },
  terracotta: { bg: '#F5E8DF', fg: '#9A5230', border: '#E8CBB8' },
  gold: { bg: '#F5E8DF', fg: '#9A5230', border: '#E8CBB8' },
  coral: { bg: '#F9EAE8', fg: '#9E453B', border: '#EAC7C3' },
  neutral: { bg: '#F3EFE4', fg: '#5D6057', border: '#E6DDCB' },
};

export function ClayBadge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const c = TONE_MAP[tone];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '3px 10px',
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
