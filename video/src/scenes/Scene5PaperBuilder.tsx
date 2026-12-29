import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { ClipboardCheck } from 'lucide-react';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 5: 26-33s (210 frames: 780..990)
// NOTE: Custom Paper Builder is NOT in the codebase (TestReviewPage.tsx logs completed tests).
// In the storyboard, we show a clean Subject Test Card (Physics / Chemistry / Math) based on TestReviewPage.tsx
// and explicitly flag to the user whether to keep this or build/confirm Custom Paper Builder.
export const Scene5PaperBuilder: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardIn = spring({ frame, fps, config: { damping: 16, stiffness: 100 } });
  const pushIn = interpolate(frame, [0, 210], [0.96, 1.04], {
    extrapolateRight: 'clamp',
  });

  const subjects = [
    { name: 'Physics', status: 'Selected', color: THEME.accentSage },
    { name: 'Chemistry', status: 'Selected', color: THEME.accentWarm },
    { name: 'Mathematics', status: 'Selected', color: THEME.accentMint },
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
          gap: 24,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <ClipboardCheck size={30} color={THEME.accentWarm} />
            <span style={{ fontSize: 32, fontWeight: 800, color: THEME.textPrimary }}>
              Subject Test &amp; Review
            </span>
          </div>
          <span
            style={{
              backgroundColor: '#34332C',
              color: THEME.accentWarm,
              border: '1px solid #4A463B',
              borderRadius: 999,
              padding: '8px 18px',
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            PCM Breakdown
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {subjects.map((sub, i) => {
            const itemAt = 24 + i * 26;
            const itemSpr = spring({
              frame: Math.max(0, frame - itemAt),
              fps,
              config: { damping: 14, stiffness: 110 },
            });
            return (
              <div
                key={sub.name}
                style={{
                  backgroundColor: THEME.bgInset,
                  border: `1px solid ${THEME.borderSubtle}`,
                  borderLeft: `8px solid ${sub.color}`,
                  borderRadius: 18,
                  padding: '22px 26px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  opacity: itemSpr,
                  transform: `translateX(${interpolate(itemSpr, [0, 1], [-30, 0])}px)`,
                }}
              >
                <span style={{ fontSize: 26, fontWeight: 700, color: THEME.textPrimary }}>
                  {sub.name}
                </span>
                <span
                  style={{
                    fontSize: 20,
                    fontWeight: 600,
                    color: sub.color,
                    backgroundColor: 'rgba(255,255,255,0.04)',
                    padding: '6px 16px',
                    borderRadius: 999,
                  }}
                >
                  {sub.status}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Jis subject ka chahe, apna test khud banaye.',
            startFrame: 8,
            endFrame: 140,
          },
        ]}
      />
    </div>
  );
};
