import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Pause, Play, Square } from 'lucide-react';
import { useSimpleFocus } from '../../context/FocusTimerContext';
import { ClayButton } from '../ui/ClayButton';
import { ResponsiveModal } from '../ui/MotionPrimitives';

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function SimpleFocusModal() {
  const {
    modalOpen,
    closeModal,
    session,
    startSession,
    pauseSession,
    resumeSession,
    endEarly,
    dismissCompleted,
  } = useSimpleFocus();

  const [subject, setSubject] = useState('');
  const [minutesInput, setMinutesInput] = useState('25');
  const [error, setError] = useState('');

  const handleStart = (e: FormEvent) => {
    e.preventDefault();
    const cleanSub = subject.trim();
    const mins = Number(minutesInput);
    if (!cleanSub) {
      setError('Please enter what you are studying.');
      return;
    }
    if (!Number.isFinite(mins) || mins < 1 || mins > 240) {
      setError('Enter a duration between 1 and 240 minutes.');
      return;
    }
    setError('');
    startSession(cleanSub, mins);
  };

  return (
    <ResponsiveModal
      open={modalOpen}
      onClose={closeModal}
      title={
        session?.status === 'COMPLETED'
          ? 'Focus Complete'
          : session?.status === 'ACTIVE'
            ? 'Focus Session'
            : 'Start Focus'
      }
      maxWidth={420}
    >
      {session?.status === 'COMPLETED' ? (
        <div style={{ textAlign: 'center', padding: '12px 4px', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          <CheckCircle2 size={36} color="#77B69A" />
          <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--text-primary)' }}>
            Focus session completed!
          </div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <div>Subject: <strong style={{ color: 'var(--text-primary)' }}>{session.subject}</strong></div>
            <div>Completed Duration: <strong style={{ color: 'var(--text-primary)' }}>{session.durationMinutes} min</strong></div>
            <div>Status: <strong style={{ color: '#77B69A' }}>Completed</strong></div>
          </div>
          <ClayButton fullWidth onClick={dismissCompleted} style={{ minHeight: 44 }}>
            Done
          </ClayButton>
        </div>
      ) : session?.status === 'ACTIVE' ? (
        <div style={{ textAlign: 'center', padding: '10px 4px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
            {session.subject}
          </div>
          <div className="mono" style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)', lineHeight: 1 }}>
            {formatCountdown(session.remainingSeconds)}
          </div>
          <div style={{ fontSize: 13, color: session.isPaused ? '#D8AE70' : '#77B69A' }}>
            {session.isPaused ? 'Session paused.' : 'Focus mode active.'}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {session.isPaused ? (
              <ClayButton fullWidth onClick={resumeSession} style={{ minHeight: 44 }}>
                <Play size={15} /> Resume
              </ClayButton>
            ) : (
              <ClayButton fullWidth variant="secondary" onClick={pauseSession} style={{ minHeight: 44 }}>
                <Pause size={15} /> Pause
              </ClayButton>
            )}
            <ClayButton fullWidth variant="ghost" onClick={endEarly} style={{ minHeight: 44 }}>
              <Square size={14} /> End session
            </ClayButton>
          </div>
        </div>
      ) : (
        <form onSubmit={handleStart} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label htmlFor="focus-subject-input" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Subject
            </label>
            <input
              id="focus-subject-input"
              className="clay-input"
              placeholder="What are you studying?"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {['Mathematics', 'Physics', 'Chemistry'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubject(s)}
                  style={{
                    minHeight: 36,
                    padding: '4px 10px',
                    borderRadius: 8,
                    border: subject === s ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: subject === s ? 'var(--bg-sage-soft)' : 'var(--bg-inset)',
                    color: 'var(--text-primary)',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="focus-duration-input" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Duration (minutes)
            </label>
            <input
              id="focus-duration-input"
              type="number"
              min={1}
              max={240}
              className="clay-input mono"
              placeholder="Enter minutes"
              value={minutesInput}
              onChange={(e) => setMinutesInput(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinutesInput(String(m))}
                  style={{
                    minHeight: 36,
                    padding: '4px 10px',
                    borderRadius: 8,
                    border: minutesInput === String(m) ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: minutesInput === String(m) ? 'var(--bg-sage-soft)' : 'var(--bg-inset)',
                    color: 'var(--text-primary)',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  {m} min
                </button>
              ))}
            </div>
          </div>

          {error && <div style={{ fontSize: 12, color: 'var(--status-error-fg)' }}>{error}</div>}

          <ClayButton type="submit" fullWidth style={{ minHeight: 44, marginTop: 4 }}>
            <Clock size={15} /> START FOCUS
          </ClayButton>
        </form>
      )}
    </ResponsiveModal>
  );
}
