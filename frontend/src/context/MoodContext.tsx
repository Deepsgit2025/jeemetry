import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';

export interface MoodLevel {
  minPoints: number;
  maxPoints: number | null;
  emoji: string;
  label: string;
  message: string;
}

const MOOD_LEVELS: MoodLevel[] = [
  { minPoints: 0, maxPoints: 1, emoji: '😐', label: 'Starting', message: "Let's get started." },
  { minPoints: 2, maxPoints: 4, emoji: '🙂', label: 'Improving', message: "Nice! You're making progress." },
  { minPoints: 5, maxPoints: 9, emoji: '😊', label: 'Happy', message: "You're building momentum." },
  { minPoints: 10, maxPoints: 19, emoji: '😄', label: 'Very happy', message: 'Look at you go!' },
  { minPoints: 20, maxPoints: null, emoji: '🤩', label: 'Extremely happy', message: "You're absolutely on fire!" },
];

interface MoodState {
  points: number;
  rewardedKeys: string[];
}

interface MoodContextValue {
  points: number;
  level: MoodLevel;
  nextLevel: MoodLevel | null;
  recordMoodActivity: (uniqueKey: string, delta: number) => boolean;
}

const MoodContext = createContext<MoodContextValue | null>(null);

function readMoodState(storageKey: string): MoodState {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { points: 0, rewardedKeys: [] };
    const parsed = JSON.parse(raw) as Partial<MoodState>;
    const points = typeof parsed.points === 'number' && parsed.points >= 0 ? Math.floor(parsed.points) : 0;
    const rewardedKeys = Array.isArray(parsed.rewardedKeys)
      ? parsed.rewardedKeys.filter((k): k is string => typeof k === 'string')
      : [];
    return { points, rewardedKeys };
  } catch {
    return { points: 0, rewardedKeys: [] };
  }
}

export function MoodProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const storageKey = `jeemetry_mood_${user?.id || 'guest'}`;
  const [state, setState] = useState<MoodState>(() => readMoodState(storageKey));

  useEffect(() => {
    setState(readMoodState(storageKey));
  }, [storageKey]);

  const recordMoodActivity = useCallback(
    (uniqueKey: string, delta: number): boolean => {
      if (!uniqueKey || delta <= 0) return false;
      let added = false;
      setState((prev) => {
        if (prev.rewardedKeys.includes(uniqueKey)) return prev;
        added = true;
        const next: MoodState = {
          points: prev.points + Math.floor(delta),
          rewardedKeys: [...prev.rewardedKeys.slice(-499), uniqueKey],
        };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
        return next;
      });
      return added;
    },
    [storageKey],
  );

  const value = useMemo<MoodContextValue>(() => {
    const idx = MOOD_LEVELS.reduce((best, lvl, i) => (state.points >= lvl.minPoints ? i : best), 0);
    return {
      points: state.points,
      level: MOOD_LEVELS[idx],
      nextLevel: MOOD_LEVELS[idx + 1] ?? null,
      recordMoodActivity,
    };
  }, [state.points, recordMoodActivity]);

  return <MoodContext.Provider value={value}>{children}</MoodContext.Provider>;
}

export function useMood(): MoodContextValue {
  const ctx = useContext(MoodContext);
  if (!ctx) {
    return {
      points: 0,
      level: MOOD_LEVELS[0],
      nextLevel: MOOD_LEVELS[1],
      recordMoodActivity: () => false,
    };
  }
  return ctx;
}
