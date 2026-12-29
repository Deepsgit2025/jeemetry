import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useMood } from '../../context/MoodContext';

export function MoodMaker({ align = 'right' }: { align?: 'left' | 'right' }) {
  const { points, level, nextLevel } = useMood();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const progressPct = nextLevel
    ? Math.min(
        100,
        Math.round(((points - level.minPoints) / Math.max(1, nextLevel.minPoints - level.minPoints)) * 100),
      )
    : 100;

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <motion.button
        type="button"
        aria-label={`Mood Maker: ${level.label}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        initial={false}
        animate={prefersReduced ? undefined : { scale: [1, 1.08, 1] }}
        transition={{ duration: 0.28 }}
        key={level.emoji}
        style={{
          minWidth: 44,
          minHeight: 44,
          padding: '0 10px',
          borderRadius: 10,
          background: '#1A1A1A',
          border: '1px solid #262626',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          fontSize: 18,
          lineHeight: 1,
          color: '#FFFFFF',
        }}
      >
        <span aria-hidden="true">{level.emoji}</span>
      </motion.button>

      {open && (
        <div
          role="dialog"
          aria-label="Mood Maker status"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            [align === 'left' ? 'left' : 'right']: 0,
            width: 'min(260px, calc(100vw - 28px))',
            background: '#111111',
            border: '1px solid #262626',
            borderRadius: 12,
            padding: 14,
            boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            zIndex: 80,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 24 }}>{level.emoji}</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF' }}>
                Mood Maker · {level.label}
              </div>
              <div style={{ fontSize: 12, color: '#B3B3B3', marginTop: 2 }}>{level.message}</div>
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#888888', marginBottom: 4 }}>
              <span>{points} pts</span>
              <span>{nextLevel ? `Next: ${nextLevel.emoji} at ${nextLevel.minPoints} pts` : 'Max mood'}</span>
            </div>
            <div style={{ height: 5, borderRadius: 99, background: '#1A1A1A', overflow: 'hidden' }}>
              <div style={{ width: `${progressPct}%`, height: '100%', background: '#77B69A', transition: 'width 200ms ease' }} />
            </div>
          </div>

          <div style={{ fontSize: 11, color: '#888888', marginTop: 10, lineHeight: 1.45 }}>
            Earn progress: +1 topic completed, +1 practice activity, +2 focus session completed.
          </div>
        </div>
      )}
    </div>
  );
}
