import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Bookmark, CheckCircle2, FileEdit, Search } from 'lucide-react';
import { THEME } from '../theme';
import { WordCaptions } from '../components/WordCaptions';

// Scene 4: 18-26s (240 frames: 540..780)
// 18-22s (0..120): Floating zoomed-in PYQ & Question Engine card (PyqPage.tsx)
// 22-26s (120..240): Floating zoomed-in Topic Notes card (NotesPage.tsx)
export const Scene4PyqNotes: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const showNotes = frame >= 120;

  // Card 1 (PYQ) entrance & exit
  const pyqIn = spring({ frame, fps, config: { damping: 16, stiffness: 100 } });
  const pyqOut = interpolate(frame, [108, 124], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pyqPush = interpolate(frame, [0, 120], [0.96, 1.03], {
    extrapolateRight: 'clamp',
  });

  // Card 2 (Notes) entrance
  const notesIn = spring({
    frame: Math.max(0, frame - 120),
    fps,
    config: { damping: 16, stiffness: 100 },
  });
  const notesPush = interpolate(frame, [120, 240], [0.96, 1.03], {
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
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Subtle warm radial glow behind floating card */}
      <div
        style={{
          position: 'absolute',
          width: 820,
          height: 820,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(145, 163, 148, 0.14) 0%, rgba(182, 161, 123, 0.06) 45%, transparent 70%)',
        }}
      />

      {!showNotes ? (
        /* Floating Card 1: PYQ & Question Engine (PyqPage.tsx) */
        <div
          style={{
            width: 880,
            backgroundColor: THEME.bgCard,
            border: `2px solid ${THEME.borderHighlight}`,
            borderRadius: 32,
            padding: 44,
            boxShadow: '0 28px 80px rgba(0, 0, 0, 0.45)',
            transform: `scale(${pyqIn * pyqPush}) translateY(${interpolate(pyqIn, [0, 1], [60, -80])}px)`,
            opacity: pyqOut,
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span
              style={{
                fontSize: 32,
                fontWeight: 800,
                color: THEME.textPrimary,
                fontFamily: 'Inter, sans-serif',
              }}
            >
              PYQ &amp; Question Engine
            </span>
            <span
              style={{
                backgroundColor: '#303C33',
                color: '#C3D0C5',
                border: '1px solid #405044',
                borderRadius: 999,
                padding: '8px 18px',
                fontSize: 20,
                fontWeight: 700,
              }}
            >
              JEE Main &amp; Adv
            </span>
          </div>

          {/* Filter Pills matching PyqPage.tsx */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {['Physics', 'JEE Main', 'Medium'].map((pill, i) => (
              <div
                key={pill}
                style={{
                  backgroundColor: i === 0 ? '#303C33' : THEME.bgInset,
                  border: `1px solid ${i === 0 ? THEME.accentSage : THEME.borderSubtle}`,
                  color: i === 0 ? THEME.textPrimary : THEME.textSecondary,
                  borderRadius: 14,
                  padding: '12px 20px',
                  fontSize: 22,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                {i === 0 && <Search size={18} color={THEME.accentSage} />}
                {pill}
              </div>
            ))}
            <div
              style={{
                backgroundColor: '#34332C',
                border: '1px solid #4A463B',
                color: THEME.accentWarm,
                borderRadius: 14,
                padding: '12px 20px',
                fontSize: 22,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Bookmark size={18} color={THEME.accentWarm} /> Bookmarked
            </div>
          </div>

          {/* Single Question Preview */}
          <div
            style={{
              backgroundColor: THEME.bgInset,
              border: `1px solid ${THEME.borderSubtle}`,
              borderRadius: 20,
              padding: 28,
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 20, fontWeight: 700, color: THEME.accentWarm }}>
                Kinematics • Topic Question
              </span>
              <span style={{ fontSize: 18, color: THEME.accentMint, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={18} /> Step-by-step Solution
              </span>
            </div>
            <div style={{ fontSize: 25, color: THEME.textPrimary, lineHeight: 1.45, fontWeight: 500 }}>
              A particle moves along a straight line with constant acceleration...
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {['A) 10 m/s', 'B) 15 m/s', 'C) 20 m/s', 'D) 25 m/s'].map((opt, idx) => (
                <div
                  key={opt}
                  style={{
                    padding: '14px 18px',
                    borderRadius: 12,
                    backgroundColor: idx === 2 ? '#2A362D' : THEME.bgCard,
                    border: `1px solid ${idx === 2 ? '#3F5243' : THEME.borderSubtle}`,
                    color: idx === 2 ? THEME.accentMint : THEME.textSecondary,
                    fontSize: 21,
                    fontWeight: 600,
                  }}
                >
                  {opt}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Floating Card 2: My Topic Notes (NotesPage.tsx) */
        <div
          style={{
            width: 880,
            backgroundColor: THEME.bgCard,
            border: `2px solid ${THEME.borderHighlight}`,
            borderRadius: 32,
            padding: 44,
            boxShadow: '0 28px 80px rgba(0, 0, 0, 0.45)',
            transform: `scale(${notesIn * notesPush}) translateY(${interpolate(notesIn, [0, 1], [60, -80])}px)`,
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <FileEdit size={30} color={THEME.accentWarm} />
              <span style={{ fontSize: 32, fontWeight: 800, color: THEME.textPrimary }}>
                My Topic Notes
              </span>
            </div>
            <span
              style={{
                backgroundColor: '#303C33',
                color: '#C3D0C5',
                border: '1px solid #405044',
                borderRadius: 999,
                padding: '8px 18px',
                fontSize: 20,
                fontWeight: 700,
              }}
            >
              Physics • Electrostatics
            </span>
          </div>

          {/* Structured Note Sections from NotesPage.tsx: Formulas, Key Concepts, Observations */}
          <div
            style={{
              backgroundColor: THEME.bgInset,
              border: `1px solid ${THEME.borderSubtle}`,
              borderRadius: 20,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18, fontWeight: 700, color: THEME.accentWarm, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Formulas
            </span>
            <span style={{ fontFamily: 'monospace', fontSize: 26, color: THEME.textPrimary, fontWeight: 600 }}>
              E = k · q / r²   |   V = k · q / r
            </span>
          </div>

          <div
            style={{
              backgroundColor: THEME.bgInset,
              border: `1px solid ${THEME.borderSubtle}`,
              borderRadius: 20,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18, fontWeight: 700, color: THEME.accentSage, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Key Observations
            </span>
            <span style={{ fontSize: 23, color: THEME.textSecondary, lineHeight: 1.45 }}>
              Electric field inside a uniformly charged hollow sphere is always zero.
            </span>
          </div>
        </div>
      )}

      <WordCaptions
        lines={[
          {
            text: 'Jeemetry mein previous year questions, chapter-wise.',
            startFrame: 6,
            endFrame: 118,
          },
          {
            text: 'Saath mein short notes.',
            startFrame: 126,
            endFrame: 232,
          },
        ]}
      />
    </div>
  );
};
