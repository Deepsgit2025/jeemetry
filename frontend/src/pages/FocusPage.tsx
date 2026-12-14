import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Square } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';
import type { RewardGrant, Subject } from '../types';

interface FocusSummary {
  totalSeconds: number;
  todaySeconds: number;
  weekSeconds: number;
  bySubject: Array<{ subjectId: string; code: string; name: string; durationSeconds: number }>;
  sessions: Array<Record<string, unknown>>;
}

function formatHms(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function FocusPage() {
  const { isPremium, profile, showReward } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [summary, setSummary] = useState<FocusSummary | null>(null);

  const [subjectId, setSubjectId] = useState('phy');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [presetMinutes, setPresetMinutes] = useState<number>(0); // 0 = Stopwatch, 25/50/90 = Countdown
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [questionsSolved, setQuestionsSolved] = useState(0);
  const [sessionOutcome, setSessionOutcome] = useState<'PRODUCTIVE' | 'REVISION' | 'PRACTICE' | 'NEEDS_REVIEW'>('PRODUCTIVE');
  const [notice, setNotice] = useState('');
  const lastTickRef = useRef<number>(Date.now());

  const loadData = useCallback(async () => {
    const fRes = await apiFetch<FocusSummary>('/focus/summary');
    setSummary(fRes);
    if (isPremium) {
      const sRes = await apiFetch<{ subjects: Subject[] }>('/syllabus');
      setSubjects(sRes.subjects);
    } else {
      setSubjects([
        { id: 'phy', code: 'PHY', name: 'Physics', examScope: 'BOTH', completionPct: 0, masteredTopics: 0, totalTopics: 0, chapters: [] },
        { id: 'che', code: 'CHE', name: 'Chemistry', examScope: 'BOTH', completionPct: 0, masteredTopics: 0, totalTopics: 0, chapters: [] },
        { id: 'mat', code: 'MAT', name: 'Mathematics', examScope: 'BOTH', completionPct: 0, masteredTopics: 0, totalTopics: 0, chapters: [] },
      ]);
    }
  }, [isPremium]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Accurate elapsed timer: only increments while active & visible (no background inflation)
  useEffect(() => {
    if (!running || paused) return;
    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden') {
        lastTickRef.current = Date.now();
        return;
      }
      const now = Date.now();
      const delta = Math.floor((now - lastTickRef.current) / 1000);
      if (delta >= 1) {
        lastTickRef.current += delta * 1000;
        setElapsedSeconds((prev) => prev + delta);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, paused]);

  const currentSubject = subjects.find((s) => s.id === subjectId);
  const currentChapter = currentSubject?.chapters.find((c) => c.id === chapterId);

  const handleStart = () => {
    setNotice('');
    setElapsedSeconds(0);
    setStartedAt(new Date().toISOString());
    setRunning(true);
    setPaused(false);
  };

  const handleStopAndSave = async () => {
    if (!startedAt) return;
    const finalSeconds = elapsedSeconds;
    setRunning(false);
    setPaused(false);
    setElapsedSeconds(0);

    if (finalSeconds < 10) {
      setNotice('Sessions under 10 seconds are not saved.');
      return;
    }

    const res = await apiFetch<{ id: string; durationSeconds: number; reward: RewardGrant | null }>(
      '/focus/sessions',
      {
        method: 'POST',
        body: JSON.stringify({
          subjectId,
          chapterId: chapterId || null,
          topicId: topicId || null,
          startedAt,
          endedAt: new Date().toISOString(),
          durationSeconds: finalSeconds,
          sessionNotes,
          questionsSolved,
          sessionOutcome,
        }),
      },
    );

    setSessionNotes('');
    setQuestionsSolved(0);

    setNotice(`Saved ${Math.round(res.durationSeconds / 60)}m (${res.durationSeconds}s) focus session.`);
    if (res.reward) showReward(res.reward);
    await loadData();
  };

  const totalSubjectSec = Math.max(
    1,
    summary?.bySubject.reduce((a, b) => a + b.durationSeconds, 0) ?? 1,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Focus Tracker</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Tracks actual elapsed study time. Sessions of 25+ minutes earn balanced focus XP.
        </p>
      </div>

      {/* Timer Card */}
      <ClayCard padding="28px">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          {[
            { label: 'Stopwatch', mins: 0 },
            { label: '25m Pomodoro', mins: 25 },
            { label: '50m Deep Work', mins: 50 },
            { label: '90m JEE Sprint', mins: 90 },
          ].map((mode) => (
            <ClayButton
              key={mode.mins}
              type="button"
              disabled={running}
              variant={presetMinutes === mode.mins ? 'primary' : 'ghost'}
              onClick={() => setPresetMinutes(mode.mins)}
              style={{ padding: '7px 12px', fontSize: 12 }}
            >
              {mode.label}
            </ClayButton>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 24 }}>
          <select
            className="clay-select"
            disabled={running}
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterId('');
              setTopicId('');
            }}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            className="clay-select"
            disabled={running}
            value={chapterId}
            onChange={(e) => {
              setChapterId(e.target.value);
              setTopicId('');
            }}
          >
            <option value="">All Chapters (General)</option>
            {(currentSubject?.chapters ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            className="clay-select"
            disabled={running || !chapterId}
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
          >
            <option value="">All Topics</option>
            {(currentChapter?.topics ?? []).map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>

        <div className="clay-inset" style={{ padding: '32px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {running
              ? paused
                ? 'Paused'
                : presetMinutes > 0
                  ? `${presetMinutes}m Focus Target`
                  : 'Active Study Session'
              : presetMinutes > 0
                ? `${presetMinutes}m Preset Ready`
                : 'Ready to Focus'}
          </div>
          <div className="mono" style={{ fontSize: 'clamp(40px, 8vw, 64px)', fontWeight: 800, marginTop: 6, color: 'var(--text-primary)' }}>
            {presetMinutes > 0
              ? formatHms(Math.max(0, presetMinutes * 60 - elapsedSeconds))
              : formatHms(elapsedSeconds)}
          </div>
          {presetMinutes > 0 && (
            <div className="clay-progress-track" style={{ maxWidth: 320, height: 6, margin: '12px auto 0' }}>
              <div
                className="clay-progress-fill"
                style={{
                  width: `${Math.min(100, Math.round((elapsedSeconds / (presetMinutes * 60)) * 100))}%`,
                  background: 'var(--accent-mint)',
                }}
              />
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 22, flexWrap: 'wrap' }}>
            {!running ? (
              <ClayButton variant="primary" onClick={handleStart}>
                <Play size={16} /> Start Session
              </ClayButton>
            ) : (
              <>
                <ClayButton variant="gold" onClick={() => setPaused((p) => !p)}>
                  {paused ? <Play size={16} /> : <Pause size={16} />}
                  {paused ? 'Resume' : 'Pause'}
                </ClayButton>
                <ClayButton variant="mint" onClick={() => void handleStopAndSave()}>
                  <Square size={16} /> Stop & Save
                </ClayButton>
              </>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginTop: 18, textAlign: 'left' }}>
            <input
              className="clay-input"
              placeholder="Session notes (optional)"
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
            />
            <input
              type="number"
              min={0}
              className="clay-input"
              placeholder="Questions solved"
              value={questionsSolved || ''}
              onChange={(e) => setQuestionsSolved(Number(e.target.value))}
            />
            <select
              className="clay-select"
              value={sessionOutcome}
              onChange={(e) => setSessionOutcome(e.target.value as typeof sessionOutcome)}
            >
              <option value="PRODUCTIVE">Outcome: Productive</option>
              <option value="PRACTICE">Outcome: Practice</option>
              <option value="REVISION">Outcome: Revision</option>
              <option value="NEEDS_REVIEW">Outcome: Needs Review</option>
            </select>
          </div>
          {notice && <div style={{ fontSize: 13, color: 'var(--accent-mint)', marginTop: 14 }}>{notice}</div>}
        </div>
      </ClayCard>

      {/* Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Today's Focus</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>
            {Math.round((summary?.todaySeconds ?? 0) / 60)} min
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>This Week</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>
            {((summary?.weekSeconds ?? 0) / 3600).toFixed(1)} hrs
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>All-Time Focus</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>
            {((summary?.totalSeconds ?? 0) / 3600).toFixed(1)} hrs
          </div>
        </ClayCard>
        <ClayCard padding="16px">
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Study Streak</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--accent-gold)' }}>
            {profile?.streakDays ?? 0} days
          </div>
        </ClayCard>
      </div>

      {/* Subject Distribution + Session History */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Subject-Wise Time Distribution</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(summary?.bySubject ?? []).map((s) => {
              const pct = Math.round((s.durationSeconds / totalSubjectSec) * 100);
              return (
                <div key={s.subjectId}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span>{s.name}</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {Math.round(s.durationSeconds / 60)}m ({pct}%)
                    </span>
                  </div>
                  <div className="clay-progress-track" style={{ height: 7 }}>
                    <div className="clay-progress-fill" style={{ width: `${pct}%`, background: 'var(--accent-violet)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </ClayCard>

        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Recent Sessions</h2>
          {!summary?.sessions.length ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No focus sessions recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {summary.sessions.slice(0, 6).map((s) => (
                <div key={String(s.id)} className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {String(s.subject_name)} {s.chapter_name ? `· ${String(s.chapter_name)}` : ''}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(String(s.started_at)).toLocaleString()}
                    </div>
                  </div>
                  <ClayBadge tone="mint">{Math.round(Number(s.duration_seconds) / 60)}m</ClayBadge>
                </div>
              ))}
            </div>
          )}
        </ClayCard>
      </div>
    </div>
  );
}
