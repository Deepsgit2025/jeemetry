import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 8: 46-50s (120 frames: 1380..1500)
// Plain background, ONLY simple text "Jeemetry" and "1 January se". NO logo.
export const Scene8End: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleIn = spring({ frame, fps, config: { damping: 18, stiffness: 90 } });
  const dateIn = spring({
    frame: Math.max(0, frame - 24),
    fps,
    config: { damping: 18, stiffness: 90 },
  });

  return (
    <div
      style={{
        flex: 1,
        backgroundColor: THEME.bgPrimary,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24,
          marginBottom: 120,
        }}
      >
        <h1
          style={{
            margin: 0,
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
            fontSize: 96,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: THEME.textPrimary,
            opacity: titleIn,
            transform: `translateY(${interpolate(titleIn, [0, 1], [24, 0])}px)`,
          }}
        >
          Jeemetry
        </h1>

        <div
          style={{
            width: 80,
            height: 3,
            backgroundColor: THEME.accentWarm,
            borderRadius: 2,
            opacity: dateIn,
          }}
        />

        <p
          style={{
            margin: 0,
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
            fontSize: 40,
            fontWeight: 600,
            color: THEME.accentWarm,
            letterSpacing: '0.02em',
            opacity: dateIn,
            transform: `translateY(${interpolate(dateIn, [0, 1], [16, 0])}px)`,
          }}
        >
          1 January se
        </p>
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Jeemetry. 1 January se.',
            startFrame: 4,
            endFrame: 118,
          },
        ]}
      />
    </div>
  );
};
