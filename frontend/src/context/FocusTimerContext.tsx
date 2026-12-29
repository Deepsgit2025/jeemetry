import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiFetch } from '../api/client';
import { useMood } from './MoodContext';

export interface ActiveFocusSession {
  id: string;
  subject: string;
  durationMinutes: number;
  startedAtIso: string;
  endTimestampMs: number | null;
  remainingSeconds: number;
  isPaused: boolean;
  status: 'ACTIVE' | 'COMPLETED';
}

interface FocusTimerContextValue {
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  session: ActiveFocusSession | null;
  startSession: (subject: string, durationMinutes: number) => void;
  pauseSession: () => void;
  resumeSession: () => void;
  endEarly: () => void;
  dismissCompleted: () => void;
}

const STORAGE_KEY = 'jeemetry_simple_focus_v1';
const RECORDED_KEY = 'jeemetry_simple_focus_recorded_v1';

const FocusTimerContext = createContext<FocusTimerContextValue | null>(null);

function loadStoredSession(): ActiveFocusSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<ActiveFocusSession>;
    if (!p.id || !p.subject || typeof p.durationMinutes !== 'number') return null;
    if (p.status === 'COMPLETED') {
      return p as ActiveFocusSession;
    }
    if (p.isPaused) {
      return {
        id: p.id,
        subject: p.subject,
        durationMinutes: p.durationMinutes,
        startedAtIso: p.startedAtIso || new Date().toISOString(),
        endTimestampMs: null,
        remainingSeconds: Math.max(0, Number(p.remainingSeconds ?? 0)),
        isPaused: true,
        status: 'ACTIVE',
      };
    }
    if (typeof p.endTimestampMs === 'number') {
      const rem = Math.max(0, Math.ceil((p.endTimestampMs - Date.now()) / 1000));
      return {
        id: p.id,
        subject: p.subject,
        durationMinutes: p.durationMinutes,
        startedAtIso: p.startedAtIso || new Date().toISOString(),
        endTimestampMs: p.endTimestampMs,
        remainingSeconds: rem,
        isPaused: false,
        status: rem <= 0 ? 'COMPLETED' : 'ACTIVE',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(s: ActiveFocusSession | null) {
  try {
    if (!s) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function hasRecordedId(id: string): boolean {
  try {
    const raw = localStorage.getItem(RECORDED_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

function markRecordedId(id: string) {
  try {
    const raw = localStorage.getItem(RECORDED_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    const next = Array.isArray(list) ? [...list.slice(-99), id] : [id];
    localStorage.setItem(RECORDED_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const { recordMoodActivity } = useMood();
  const [modalOpen, setModalOpen] = useState(false);
  const [session, setSession] = useState<ActiveFocusSession | null>(() => loadStoredSession());
  const completingRef = useRef<string | null>(null);

  const recordCompletionOnce = useCallback(
    async (completed: ActiveFocusSession) => {
      if (completingRef.current === completed.id || hasRecordedId(completed.id)) return;
      completingRef.current = completed.id;
      markRecordedId(completed.id);
      recordMoodActivity(`focus:${completed.id}`, 2);

      const sLower = completed.subject.toLowerCase();
      const subjectId = sLower.includes('chem') ? 'chem' : sLower.includes('math') ? 'math' : 'phy';
      try {
        await apiFetch('/focus/sessions', {
          method: 'POST',
          body: JSON.stringify({
            subjectId,
            startedAt: completed.startedAtIso,
            endedAt: new Date().toISOString(),
            durationSeconds: completed.durationMinutes * 60,
            sessionNotes: `Focus Pomodoro: ${completed.subject}`,
            questionsSolved: 0,
            sessionOutcome: 'PRODUCTIVE',
          }),
        });
      } catch {
        // Offline/unauthenticated safe fallback — mood & local completion already recorded
      }
    },
    [recordMoodActivity],
  );

  // Sync deadline-based countdown on interval & visibilitychange
  useEffect(() => {
    if (!session || session.status !== 'ACTIVE' || session.isPaused || !session.endTimestampMs) {
      if (session?.status === 'COMPLETED') {
        void recordCompletionOnce(session);
      }
      return;
    }

    const syncRemaining = () => {
      setSession((prev) => {
        if (!prev || prev.status !== 'ACTIVE' || prev.isPaused || !prev.endTimestampMs) return prev;
        const rem = Math.max(0, Math.ceil((prev.endTimestampMs - Date.now()) / 1000));
        if (rem <= 0) {
          const done: ActiveFocusSession = {
            ...prev,
            remainingSeconds: 0,
            status: 'COMPLETED',
          };
          saveStoredSession(done);
          return done;
        }
        if (rem === prev.remainingSeconds) return prev;
        const updated = { ...prev, remainingSeconds: rem };
        saveStoredSession(updated);
        return updated;
      });
    };

    syncRemaining();
    const id = window.setInterval(syncRemaining, 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [session?.id, session?.status, session?.isPaused, session?.endTimestampMs, recordCompletionOnce]);

  const startSession = useCallback((subject: string, durationMinutes: number) => {
    const cleanSub = subject.trim();
    const mins = Math.max(1, Math.min(240, Math.round(durationMinutes)));
    const totalSec = mins * 60;
    const next: ActiveFocusSession = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      subject: cleanSub,
      durationMinutes: mins,
      startedAtIso: new Date().toISOString(),
      endTimestampMs: Date.now() + totalSec * 1000,
      remainingSeconds: totalSec,
      isPaused: false,
      status: 'ACTIVE',
    };
    saveStoredSession(next);
    setSession(next);
  }, []);

  const pauseSession = useCallback(() => {
    setSession((prev) => {
      if (!prev || prev.status !== 'ACTIVE' || prev.isPaused || !prev.endTimestampMs) return prev;
      const rem = Math.max(0, Math.ceil((prev.endTimestampMs - Date.now()) / 1000));
      const next: ActiveFocusSession = {
        ...prev,
        isPaused: true,
        endTimestampMs: null,
        remainingSeconds: rem,
      };
      saveStoredSession(next);
      return next;
    });
  }, []);

  const resumeSession = useCallback(() => {
    setSession((prev) => {
      if (!prev || prev.status !== 'ACTIVE' || !prev.isPaused) return prev;
      const rem = Math.max(1, prev.remainingSeconds);
      const next: ActiveFocusSession = {
        ...prev,
        isPaused: false,
        endTimestampMs: Date.now() + rem * 1000,
      };
      saveStoredSession(next);
      return next;
    });
  }, []);

  const endEarly = useCallback(() => {
    saveStoredSession(null);
    setSession(null);
  }, []);

  const dismissCompleted = useCallback(() => {
    saveStoredSession(null);
    setSession(null);
    setModalOpen(false);
  }, []);

  return (
    <FocusTimerContext.Provider
      value={{
        modalOpen,
        openModal: () => setModalOpen(true),
        closeModal: () => setModalOpen(false),
        session,
        startSession,
        pauseSession,
        resumeSession,
        endEarly,
        dismissCompleted,
      }}
    >
      {children}
    </FocusTimerContext.Provider>
  );
}

export function useSimpleFocus(): FocusTimerContextValue {
  const ctx = useContext(FocusTimerContext);
  if (!ctx) throw new Error('useSimpleFocus must be used within FocusTimerProvider');
  return ctx;
}
