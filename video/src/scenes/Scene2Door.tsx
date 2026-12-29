import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 2: 4-11s (210 frames)
// Half-open door parent's view, student silhouette at desk
export const Scene2Door: React.FC = () => {
  const frame = useCurrentFrame();

  // Door slowly opens slightly & camera pushes in
  const doorWidth = interpolate(frame, [0, 90], [260, 420], {
    extrapolateRight: 'clamp',
  });
  const pushIn = interpolate(frame, [0, 210], [1, 1.09], {
    extrapolateRight: 'clamp',
  });

  // Question mark pulse in second half ("next kya padhna hai?")
  const questionOpacity = interpolate(frame, [105, 130], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        flex: 1,
        backgroundColor: '#121413',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Hallway darkness framing the half-open door */}
      <div
        style={{
          transform: `scale(${pushIn})`,
          width: 820,
          height: 1180,
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Door Frame */}
        <div
          style={{
            width: 560,
            height: 980,
            border: '14px solid #232724',
            backgroundColor: '#191C1A',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 30px 80px rgba(0,0,0,0.65)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          {/* Warm lit room visible through the gap */}
          <div
            style={{
              width: doorWidth,
              height: '100%',
              background: `linear-gradient(135deg, #272C29 0%, #32342C 60%, rgba(182, 161, 123, 0.25) 100%)`,
              position: 'relative',
              overflow: 'hidden',
              borderLeft: `6px solid #2D332F`,
            }}
          >
            {/* Warm lamp light spill on floor & desk */}
            <div
              style={{
                position: 'absolute',
                top: 220,
                right: -40,
                width: 440,
                height: 440,
                borderRadius: '50%',
                background:
                  'radial-gradient(circle, rgba(182, 161, 123, 0.35) 0%, transparent 70%)',
              }}
            />

            {/* Student Silhouette hunched over desk */}
            <svg
              width="380"
              height="520"
              viewBox="0 0 380 520"
              style={{ position: 'absolute', bottom: 90, right: 20 }}
            >
              {/* Desk */}
              <rect x="40" y="340" width="320" height="16" rx="4" fill="#1E221F" />
              <rect x="70" y="356" width="14" height="150" fill="#1A1D1B" />
              <rect x="310" y="356" width="14" height="150" fill="#1A1D1B" />
              {/* Open book on desk */}
              <path
                d="M 160 338 L 210 326 L 265 338 L 210 344 Z"
                fill={THEME.accentWarm}
                opacity="0.7"
              />
              {/* Student silhouette */}
              <circle cx="155" cy="215" r="34" fill="#141615" />
              <path
                d="M 105 340 C 105 260, 145 248, 175 256 C 202 264, 215 305, 210 340 Z"
                fill="#141615"
              />
              {/* Subtle floating "?" over student */}
              <g opacity={questionOpacity}>
                <circle
                  cx="155"
                  cy="125"
                  r="32"
                  fill="rgba(32, 35, 33, 0.85)"
                  stroke={THEME.accentWarm}
                  strokeWidth="2.5"
                />
                <text
                  x="155"
                  y="137"
                  textAnchor="middle"
                  fill={THEME.accentWarm}
                  fontSize="36"
                  fontWeight="800"
                  fontFamily="Inter, sans-serif"
                >
                  ?
                </text>
              </g>
            </svg>
          </div>
        </div>
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Aapka baccha mehnat kar raha hai.',
            startFrame: 14,
            endFrame: 102,
          },
          {
            text: 'Par kya use pata hai, next kya padhna hai?',
            startFrame: 106,
            endFrame: 184,
          },
        ]}
      />
    </div>
  );
};
