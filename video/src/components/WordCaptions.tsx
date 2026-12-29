import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { SAFE, THEME } from '../theme';

export interface CaptionLine {
  text: string;
  /** Frame relative to the scene start when this line begins */
  startFrame: number;
  /** Frame relative to the scene start when this line ends */
  endFrame: number;
}

interface WordCaptionsProps {
  lines: CaptionLine[];
}

export const WordCaptions: React.FC<WordCaptionsProps> = ({ lines }) => {
  const frame = useCurrentFrame();

  const activeLine = lines.find(
    (l) => frame >= l.startFrame && frame <= l.endFrame,
  );

  if (!activeLine) return null;

  const words = activeLine.text.split(' ');
  const duration = Math.max(1, activeLine.endFrame - activeLine.startFrame);
  const progress = Math.min(
    1,
    Math.max(0, (frame - activeLine.startFrame) / duration),
  );
  const activeWordFloat = progress * words.length;

  const fadeIn = interpolate(
    frame,
    [activeLine.startFrame, activeLine.startFrame + 6],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const fadeOut = interpolate(
    frame,
    [activeLine.endFrame - 6, activeLine.endFrame],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE.horizontal,
        right: SAFE.horizontal,
        bottom: SAFE.bottom,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: Math.min(fadeIn, fadeOut),
        zIndex: 50,
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(20, 22, 21, 0.78)',
          border: `1px solid ${THEME.borderSubtle}`,
          borderRadius: 24,
          padding: '22px 32px',
          backdropFilter: 'blur(12px)',
          textAlign: 'center',
          maxWidth: 912,
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.35)',
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
            fontSize: 48,
            fontWeight: 700,
            lineHeight: 1.35,
            letterSpacing: '-0.01em',
          }}
        >
          {words.map((word, idx) => {
            const isPast = idx < Math.floor(activeWordFloat);
            const isCurrent = idx === Math.floor(activeWordFloat);
            const color = isCurrent
              ? THEME.accentWarm
              : isPast
                ? THEME.textPrimary
                : 'rgba(227, 230, 225, 0.42)';
            return (
              <span
                key={`${word}-${idx}`}
                style={{
                  color,
                  display: 'inline-block',
                  marginRight: idx < words.length - 1 ? 12 : 0,
                  transform: isCurrent ? 'scale(1.04)' : 'scale(1)',
                  textShadow: isCurrent
                    ? '0 0 24px rgba(182, 161, 123, 0.45)'
                    : 'none',
                }}
              >
                {word}
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
};
