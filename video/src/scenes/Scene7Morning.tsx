import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 7: 40-46s (180 frames: 1200..1380)
// Morning light, student relaxed, parent smiling warmly
export const Scene7Morning: React.FC = () => {
  const frame = useCurrentFrame();

  const sunrise = interpolate(frame, [0, 90], [0.15, 0.55], {
    extrapolateRight: 'clamp',
  });
  const pushIn = interpolate(frame, [0, 180], [1, 1.07], {
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        flex: 1,
        background: `linear-gradient(180deg, #272D29 0%, #2F352E 50%, #202321 100%)`,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Warm morning sunbeam from window */}
      <div
        style={{
          position: 'absolute',
          top: -120,
          right: -120,
          width: 960,
          height: 960,
          borderRadius: '50%',
          background: `radial-gradient(circle, rgba(214, 186, 138, ${sunrise}) 0%, rgba(182, 161, 123, 0.12) 45%, transparent 72%)`,
        }}
      />

      <div
        style={{
          transform: `scale(${pushIn})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 36,
          marginBottom: 120,
        }}
      >
        {/* Minimalist Window with Warm Morning Rays */}
        <svg width="640" height="580" viewBox="0 0 640 580">
          {/* Window frame */}
          <rect
            x="160"
            y="40"
            width="320"
            height="280"
            rx="16"
            fill="rgba(214, 186, 138, 0.16)"
            stroke={THEME.accentWarm}
            strokeWidth="4"
          />
          <line x1="320" y1="40" x2="320" y2="320" stroke={THEME.accentWarm} strokeWidth="3" opacity="0.6" />
          <line x1="160" y1="180" x2="480" y2="180" stroke={THEME.accentWarm} strokeWidth="3" opacity="0.6" />

          {/* Calm Student Silhouette (relaxed posture, tea/coffee cup) */}
          <circle cx="240" cy="390" r="34" fill="#2A302C" stroke={THEME.accentSage} strokeWidth="2" />
          <path
            d="M 190 520 C 190 445, 220 432, 240 432 C 265 432, 290 445, 290 520 Z"
            fill="#2A302C"
          />

          {/* Parent Silhouette beside student, warm smile */}
          <circle cx="400" cy="360" r="38" fill="#323833" stroke={THEME.accentWarm} strokeWidth="2.5" />
          {/* Gentle smile arc */}
          <path
            d="M 386 368 Q 400 380 414 368"
            stroke={THEME.accentWarm}
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 340 520 C 340 425, 375 408, 400 408 C 425 408, 460 425, 460 520 Z"
            fill="#323833"
          />
        </svg>
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Toh is saal, karo ek nayi shuruaat.',
            startFrame: 8,
            endFrame: 118,
          },
        ]}
      />
    </div>
  );
};
