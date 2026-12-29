import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 1: 0-4s (0 - 120 frames)
// Dark room, study lamp, clock showing 2:00 AM
export const Scene1Lamp: React.FC = () => {
  const frame = useCurrentFrame();

  // Slow cinematic push-in
  const scale = interpolate(frame, [0, 120], [1, 1.08], {
    extrapolateRight: 'clamp',
  });

  // Subtle warm lamp flicker / breathing
  const glowOpacity = interpolate(
    Math.sin(frame * 0.08),
    [-1, 1],
    [0.24, 0.34],
  );

  // Clock minute hand subtle tick at 2:00 AM
  const secondHandAngle = interpolate(frame, [0, 120], [0, 24]);

  return (
    <div
      style={{
        flex: 1,
        backgroundColor: '#161817',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Scene container with slow push-in */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `scale(${scale})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Warm study lamp cone */}
        <div
          style={{
            position: 'absolute',
            top: 260,
            width: 900,
            height: 900,
            borderRadius: '50%',
            background: `radial-gradient(circle, rgba(182, 161, 123, ${glowOpacity}) 0%, rgba(182, 161, 123, 0.06) 45%, transparent 72%)`,
          }}
        />

        {/* Minimalist Study Lamp SVG */}
        <svg
          width="360"
          height="320"
          viewBox="0 0 360 320"
          style={{ marginBottom: 40, opacity: 0.92 }}
        >
          {/* Lamp Stand */}
          <path
            d="M 110 290 L 155 150 L 205 110"
            stroke="#49534B"
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="75" y="286" width="80" height="12" rx="6" fill="#3A423C" />
          {/* Lamp Shade */}
          <path
            d="M 175 95 L 265 135 L 245 170 L 160 120 Z"
            fill="#323934"
            stroke={THEME.accentWarm}
            strokeWidth="2.5"
          />
          {/* Warm Bulb Glow */}
          <ellipse
            cx="215"
            cy="148"
            rx="24"
            ry="12"
            transform="rotate(22 215 148)"
            fill={THEME.accentWarm}
            opacity="0.85"
          />
        </svg>

        {/* 2:00 AM Circular Clock (sets up match cut for Scene 6) */}
        <div
          style={{
            width: 300,
            height: 300,
            borderRadius: '50%',
            backgroundColor: THEME.bgCard,
            border: `4px solid ${THEME.accentWarm}`,
            boxShadow: `0 0 60px rgba(182, 161, 123, 0.2), inset 0 0 30px rgba(0,0,0,0.4)`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          <svg width="260" height="260" viewBox="0 0 260 260">
            {/* Hour ticks */}
            {Array.from({ length: 12 }).map((_, i) => {
              const angle = (i * 30 * Math.PI) / 180;
              const x1 = 130 + Math.sin(angle) * 106;
              const y1 = 130 - Math.cos(angle) * 106;
              const x2 = 130 + Math.sin(angle) * 116;
              const y2 = 130 - Math.cos(angle) * 116;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={i === 0 || i === 2 ? THEME.accentWarm : '#5A635C'}
                  strokeWidth={i % 3 === 0 ? 4 : 2}
                  strokeLinecap="round"
                />
              );
            })}
            {/* Hour hand -> 2 */}
            <line
              x1="130"
              y1="130"
              x2={130 + Math.sin((60 * Math.PI) / 180) * 64}
              y2={130 - Math.cos((60 * Math.PI) / 180) * 64}
              stroke={THEME.textPrimary}
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Minute hand -> 12 */}
            <line
              x1="130"
              y1="130"
              x2="130"
              y2="38"
              stroke={THEME.accentWarm}
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Second hand */}
            <line
              x1="130"
              y1="130"
              x2={130 + Math.sin((secondHandAngle * Math.PI) / 180) * 96}
              y2={130 - Math.cos((secondHandAngle * Math.PI) / 180) * 96}
              stroke={THEME.accentSage}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="130" cy="130" r="7" fill={THEME.accentWarm} />
          </svg>
          <div
            style={{
              position: 'absolute',
              bottom: 48,
              fontFamily: 'monospace',
              fontSize: 28,
              fontWeight: 700,
              color: THEME.accentWarm,
              letterSpacing: '0.12em',
            }}
          >
            02:00 AM
          </div>
        </div>
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Raat ke 2 baje... room ki light abhi bhi on hai.',
            startFrame: 4,
            endFrame: 107,
          },
        ]}
      />
    </div>
  );
};
