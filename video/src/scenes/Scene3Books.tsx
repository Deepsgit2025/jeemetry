import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 3: 11-18s (210 frames: 330..540)
// Books & notes pile grows, then FREEZES at 17s (frame 180 local) for a 1s beat silence
const BOOKS = [
  { label: 'Mechanics Vol. 1', w: 460, h: 68, color: '#2C322E', accent: '#91A394', tilt: -1.5 },
  { label: 'Organic Chemistry', w: 430, h: 64, color: '#323934', accent: '#B6A17B', tilt: 1.2 },
  { label: 'Calculus & Algebra', w: 480, h: 70, color: '#272C29', accent: '#91A394', tilt: -0.8 },
  { label: 'Practice Sheet Bank', w: 410, h: 58, color: '#363D38', accent: '#B6A17B', tilt: 2.0 },
  { label: 'Mock Papers Bundle', w: 445, h: 62, color: '#2C322E', accent: '#899E9A', tilt: -1.8 },
  { label: 'Formula Sheets', w: 390, h: 54, color: '#323934', accent: '#B6A17B', tilt: 1.4 },
  { label: 'Revision Notes', w: 420, h: 60, color: '#2A362D', accent: '#86A58B', tilt: -0.6 },
];

export const Scene3Books: React.FC = () => {
  const rawFrame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Freeze everything at local frame 180 (17.0s global) for the 1s beat silence
  const frame = Math.min(rawFrame, 180);

  const pushIn = interpolate(frame, [0, 180], [1, 1.06], {
    extrapolateRight: 'clamp',
  });

  const freezeDesaturate = interpolate(rawFrame, [175, 185], [1, 0.72], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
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
          transform: `scale(${pushIn})`,
          opacity: freezeDesaturate,
          display: 'flex',
          flexDirection: 'column-reverse',
          alignItems: 'center',
          gap: 6,
          marginBottom: 140,
        }}
      >
        {BOOKS.map((book, idx) => {
          const dropAt = idx * 18;
          const spr = spring({
            frame: Math.max(0, frame - dropAt),
            fps,
            config: { damping: 14, stiffness: 120 },
          });
          const translateY = interpolate(spr, [0, 1], [-420, 0]);
          const opacity = frame >= dropAt ? Math.min(1, spr * 1.4) : 0;

          return (
            <div
              key={book.label}
              style={{
                width: book.w,
                height: book.h,
                backgroundColor: book.color,
                border: `2px solid ${THEME.borderHighlight}`,
                borderLeft: `12px solid ${book.accent}`,
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 24px',
                transform: `translateY(${translateY}px) rotate(${book.tilt}deg)`,
                opacity,
                boxShadow: '0 10px 24px rgba(0, 0, 0, 0.35)',
              }}
            >
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: 22,
                  fontWeight: 700,
                  color: THEME.textPrimary,
                  letterSpacing: '0.01em',
                }}
              >
                {book.label}
              </span>
              <span
                style={{
                  width: 48,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: book.accent,
                  opacity: 0.7,
                }}
              />
            </div>
          );
        })}
      </div>

      <WordCaptions
        lines={[
          {
            text: 'Books bahut hain, questions hazaaron.',
            startFrame: 10,
            endFrame: 76,
          },
          {
            text: 'Kami mehnat ki nahi, direction ki hai.',
            startFrame: 80,
            endFrame: 148,
          },
        ]}
      />
    </div>
  );
};
