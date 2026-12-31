import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

const INTRO_KEY = 'jeemetry_intro_seen_v2';

export function JeemetryIntro({ onDone }: { onDone?: () => void }) {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !sessionStorage.getItem(INTRO_KEY);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) {
      onDone?.();
      return;
    }
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      // ignore
    }
    const ms = prefersReduced ? 350 : 1750;
    const t = window.setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, ms);
    return () => window.clearTimeout(t);
  }, [visible, prefersReduced, onDone]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="presentation"
          onClick={() => {
            setVisible(false);
            onDone?.();
          }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: '#000000',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 20,
            cursor: 'pointer',
            padding: 24,
          }}
        >
          {/* Assembling Jeemetry Emblem (Larger & Higher Contrast) */}
          <svg width="124" height="124" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <motion.rect
              width="64"
              height="64"
              rx="16"
              fill="#111111"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.rect
              x="1.5"
              y="1.5"
              width="61"
              height="61"
              rx="14.5"
              stroke="#3F3F3F"
              strokeWidth="1.8"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.08 }}
            />
            {/* Horizontal & Vertical axes coming together */}
            <motion.path
              d="M16 46H48"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.45"
              initial={{ x: -16, opacity: 0 }}
              animate={{ x: 0, opacity: 0.45 }}
              transition={{ duration: 0.4, delay: 0.15 }}
            />
            <motion.path
              d="M18 16V48"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.45"
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 0.45 }}
              transition={{ duration: 0.4, delay: 0.15 }}
            />
            {/* Primary J stroke */}
            <motion.path
              d="M36 16V35C36 41.0751 31.0751 46 25 46C21.6 46 18.8 44.3 17 41.8"
              stroke="#FFFFFF"
              strokeWidth="4.2"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.55, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
            />
            {/* Growth vector */}
            <motion.path
              d="M24 34L36 22L47 16"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.42, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
            {/* Target dot */}
            <motion.circle
              cx="47"
              cy="16"
              r="3.5"
              fill="#77B69A"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25, delay: 0.92 }}
            />
          </svg>

          {/* Wordmark */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.55 }}
            style={{ textAlign: 'center' }}
          >
            <div
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                fontSize: 34,
                fontWeight: 800,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
                lineHeight: 1.1,
              }}
            >
              Jeemetry
            </div>
          </motion.div>

          {/* Powered by MyBooksX (no URL) */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.85 }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 12px',
              borderRadius: 999,
              background: '#0F0F0F',
              border: '1px solid #262626',
            }}
          >
            <span style={{ fontSize: 11, color: '#888888', fontWeight: 500 }}>Powered by</span>
            <img
              src="/assets/mybooksx-logo.png"
              alt="MyBooksX"
              style={{ width: 16, height: 16, borderRadius: 4, objectFit: 'cover' }}
            />
            <span style={{ fontSize: 12, color: '#FFFFFF', fontWeight: 700, letterSpacing: '-0.01em' }}>
              MyBooksX
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
