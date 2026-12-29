import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CheckCircle2, Target } from 'lucide-react';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 6: 33-40s (210 frames: 990..1200)
// Match cut from circular clock -> circular Preparation Readiness % ring (IntelligencePage.tsx)
// + Chapter ticks (SyllabusPage.tsx) + Gap to Target (no fake score predictor!)
export const Scene6Progress: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardIn = spring({ frame, fps, config: { damping: 16, stiffness: 100 } });
  const pushIn = interpolate(frame, [0, 210], [0.97, 1.04], {
    extrapolateRight: 'clamp',
  });

  // Animated progress ring fill (e.g. 0 -> 72%)
  const pct = Math.round(
    interpolate(frame, [10, 120], [0, 72], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const chapters = [
    { name: 'Rotational Motion', status: 'Mastered', done: true },
    { name: 'Electrostatics', status: 'Mastered', done: true },
    { name: 'Chemical Bonding', status: 'Practicing', done: true },
    { name: 'Definite Integration', status: 'Gap: Needs Practice', done: false },
  ];

  return (
    <div
      style={{
        flex: 1,
        backgroundColor: THEME.bgPrimary,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: 880,
          backgroundColor: THEME.bgCard,
          border: `2px solid ${THEME.borderHighlight}`,
          borderRadius: 32,
          padding: 44,
          boxShadow: '0 28px 80px rgba(0, 0, 0, 0.45)',
          transform: `scale(${cardIn * pushIn}) translateY(-80px)`,
          display: 'flex',
          flexDirection: 'column',
          gap: 28,
        }}
      >
        {/* Top Row: Circular Progress Ring (Match cut with Scene 1 Clock) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 36 }}>
          <div style={{ position: 'relative', width: 200, height: 200, flexShrink: 0 }}>
            <svg width="200" height="200" viewBox="0 0 200 200">
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke={THEME.bgInset}
                strokeWidth="16"
              />
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke={THEME.accentWarm}
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 100 100)"
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  fontFamily: 'monospace',
                  fontSize: 44,
                  fontWeight: 800,
                  color: THEME.textPrimary,
                }}
              >
                {pct}%
              </span>
              <span style={{ fontSize: 16, color: THEME.textSecondary, fontWeight: 600 }}>
                Readiness
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Target size={24} color={THEME.accentWarm} />
              <span style={{ fontSize: 30, fontWeight: 800, color: THEME.textPrimary }}>
                Preparation Health
              </span>
            </div>
            <span style={{ fontSize: 21, color: THEME.textSecondary, lineHeight: 1.4 }}>
              Syllabus coverage, PYQ accuracy &amp; consistency — sab ek jagah.
            </span>
          </div>
        </div>

        {/* Chapter Ticks + Gap Indicator */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {chapters.map((ch, idx) => {
            const tickAt = 35 + idx * 24;
            const spr = spring({
              frame: Math.max(0, frame - tickAt),
              fps,
              config: { damping: 14, stiffness: 120 },
            });
            return (
              <div
                key={ch.name}
                style={{
                  backgroundColor: THEME.bgInset,
                  border: `1px solid ${ch.done ? '#3F5243' : '#553F3E'}`,
                  borderRadius: 16,
                  padding: '16px 22px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  opacity: spr,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <CheckCircle2
                    size={24}
                    color={ch.done ? THEME.accentMint : THEME.accentWarm}
                  />
                  <span style={{ fontSize: 23, fontWeight: 600, color: THEME.textPrimary }}>
                    {ch.name}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    color: ch.done ? THEME.accentMint : '#B47F7C',
                  }}
                >
                  {ch.status}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Kitni preparation hui, aur kahan gap hai, sab clear.',
            startFrame: 8,
            endFrame: 150,
          },
        ]}
      />
    </div>
  );
};
