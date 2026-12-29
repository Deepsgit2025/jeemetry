import type { ReactNode } from 'react';

export type BadgeTone =
  | 'violet'
  | 'gold'
  | 'mint'
  | 'neutral'
  | 'coral'
  | 'teal'
  | 'sage'
  | 'terracotta'
  | 'beginner'
  | 'intermediate'
  | 'advanced';

const TONE_MAP: Record<BadgeTone, { bg: string; fg: string; border: string }> = {
  // Soft muted blue-grey (Beginner / Neutral Accent)
  beginner: {
    bg: 'rgba(139, 159, 196, 0.12)',
    fg: '#B9C7E0',
    border: 'rgba(139, 159, 196, 0.24)',
  },
  // Soft blue (Intermediate)
  intermediate: {
    bg: 'rgba(104, 144, 210, 0.14)',
    fg: '#9EC1F2',
    border: 'rgba(104, 144, 210, 0.26)',
  },
  // Soft purple-grey (Advanced)
  advanced: {
    bg: 'rgba(154, 138, 194, 0.14)',
    fg: '#C4B7E3',
    border: 'rgba(154, 138, 194, 0.28)',
  },
  teal: { bg: 'rgba(139, 159, 196, 0.13)', fg: '#C5D3EB', border: 'rgba(139, 159, 196, 0.25)' },
  violet: { bg: 'rgba(154, 138, 194, 0.14)', fg: '#C4B7E3', border: 'rgba(154, 138, 194, 0.26)' },
  sage: { bg: 'rgba(139, 159, 196, 0.12)', fg: '#B9C7E0', border: 'rgba(139, 159, 196, 0.24)' },
  // Completed (Soft green)
  mint: { bg: 'rgba(119, 182, 154, 0.12)', fg: '#88C8AB', border: 'rgba(119, 182, 154, 0.26)' },
  // Needs revision / Warning (Soft amber)
  terracotta: { bg: 'rgba(216, 174, 112, 0.13)', fg: '#E0BA80', border: 'rgba(216, 174, 112, 0.28)' },
  gold: { bg: 'rgba(216, 174, 112, 0.13)', fg: '#E0BA80', border: 'rgba(216, 174, 112, 0.28)' },
  // Missed / Error (Soft muted red)
  coral: { bg: 'rgba(215, 123, 123, 0.13)', fg: '#E19595', border: 'rgba(215, 123, 123, 0.28)' },
  // Sponsored / Neutral
  neutral: { bg: '#1A1A1A', fg: '#B3B3B3', border: '#262626' },
};

export function ClayBadge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  const c = TONE_MAP[tone];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        height: 22,
        padding: '0 9px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 600,
        lineHeight: 1,
        backgroundColor: c.bg,
        color: c.fg,
        border: `1px solid ${c.border}`,
        whiteSpace: 'nowrap',
        verticalAlign: 'middle',
      }}
    >
      {children}
    </span>
  );
}
