import type { ReactNode } from 'react';

type Tone = 'violet' | 'gold' | 'mint' | 'neutral' | 'coral' | 'teal' | 'sage' | 'terracotta';

const TONE_MAP: Record<Tone, { bg: string; fg: string; border: string }> = {
  teal: { bg: 'var(--badge-teal-bg)', fg: 'var(--badge-teal-fg)', border: 'var(--badge-teal-border)' },
  violet: { bg: 'var(--badge-teal-bg)', fg: 'var(--badge-teal-fg)', border: 'var(--badge-teal-border)' },
  sage: { bg: 'var(--badge-teal-bg)', fg: 'var(--badge-teal-fg)', border: 'var(--badge-teal-border)' },
  mint: { bg: 'var(--status-success-bg)', fg: 'var(--status-success-fg)', border: 'var(--status-success-border)' },
  terracotta: { bg: 'var(--badge-terracotta-bg)', fg: 'var(--badge-terracotta-fg)', border: 'var(--badge-terracotta-border)' },
  gold: { bg: 'var(--badge-terracotta-bg)', fg: 'var(--badge-terracotta-fg)', border: 'var(--badge-terracotta-border)' },
  coral: { bg: 'var(--badge-coral-bg)', fg: 'var(--badge-coral-fg)', border: 'var(--badge-coral-border)' },
  neutral: { bg: 'var(--badge-neutral-bg)', fg: 'var(--badge-neutral-fg)', border: 'var(--badge-neutral-border)' },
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
