import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';
import { useMood } from '../context/MoodContext';
import type { Question, RewardGrant, TopicProgress, TopicStatus } from '../types';

interface TopicDetailData {
  id: string;
  chapterId: string;
  chapterName: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  name: string;
  examScope: string;
  subtopics: string[];
  checklist: string[];
  progress: TopicProgress;
}

interface ChallengeResult {
  passed: boolean;
  correctCount: number;
  results: Array<{
    questionId: string;
    studentAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanation: string;
    attemptNumber: number;
    timeTakenSeconds: number;
  }>;
  reward: RewardGrant | null;
}

export function TopicDetailPage() {
  const { topicId } = useParams<{ topicId: string }>();
  const { showReward } = useAuth();
  const { recordMoodActivity } = useMood();
  const [topic, setTopic] = useState<TopicDetailData | null>(null);
  const [attempts, setAttempts] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [challengeQuestions, setChallengeQuestions] = useState<Question[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [questionStartMs, setQuestionStartMs] = useState<number>(Date.now());
  const [challengeResult, setChallengeResult] = useState<ChallengeResult | null>(null);
  const [lastShownIds, setLastShownIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [noteContent, setNoteContent] = useState('');
  const [noteFormulas, setNoteFormulas] = useState('');
  const [noteExamples, setNoteExamples] = useState('');
  const [noteObservations, setNoteObservations] = useState('');
  const [noteSaveState, setNoteSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const loadTopic = useCallback(async () => {
    if (!topicId) {
      setLoading(false);
      setTopic(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{
        topic: TopicDetailData;
        attempts: Array<Record<string, unknown>>;
      }>(`/syllabus/topics/${encodeURIComponent(topicId)}`);
      setTopic(res.topic);
      setAttempts(res.attempts);
      const noteRes = await apiFetch<{
        note: {
          content_markdown?: string;
          formulas?: string;
          examples?: string;
          observations?: string;
        } | null;
      }>(`/workspace/notes/topic/${encodeURIComponent(res.topic.id)}`).catch(() => ({ note: null }));
      if (noteRes.note) {
        setNoteContent(noteRes.note.content_markdown ?? '');
        setNoteFormulas(noteRes.note.formulas ?? '');
        setNoteExamples(noteRes.note.examples ?? '');
        setNoteObservations(noteRes.note.observations ?? '');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load topic';
      if (msg.toLowerCase().includes('not found') || msg.includes('404')) {
        setTopic(null);
        setLoadError(null);
      } else {
        setLoadError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [topicId]);

  const saveTopicNote = useCallback(async () => {
    if (!topic) return;
    setNoteSaveState('saving');
    try {
      await apiFetch(`/workspace/notes/topic/${topic.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          subjectLabel: topic.subjectName,
          topicLabel: topic.name,
          title: `${topic.chapterName} — ${topic.name}`,
          contentMarkdown: noteContent,
          formulas: noteFormulas,
          examples: noteExamples,
          observations: noteObservations,
        }),
      });
      setNoteSaveState('saved');
    } catch {
      setNoteSaveState('idle');
    }
  }, [topic, noteContent, noteFormulas, noteExamples, noteObservations]);

  useEffect(() => {
    void loadTopic();
  }, [loadTopic]);

  const toggleChecklist = async (index: number) => {
    if (!topic) return;
    const current = new Set(topic.progress.checklistDone);
    if (current.has(index)) current.delete(index);
    else current.add(index);

    const nextDone = Array.from(current).sort((a, b) => a - b);
    await apiFetch(`/syllabus/topics/${topic.id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ checklistDone: nextDone }),
    });
    await loadTopic();
  };

  const updateStatus = async (status: TopicStatus) => {
    if (!topic) return;
    await apiFetch(`/syllabus/topics/${topic.id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadTopic();
  };

  const startChallenge = async (excludeIds: string[] = []) => {
    if (!topic) return;
    setError('');
    setChallengeResult(null);
    setAnswers({});
    try {
      const res = await apiFetch<{ questions: Question[] }>(
        `/syllabus/topics/${topic.id}/challenge/start`,
        {
          method: 'POST',
          body: JSON.stringify({ excludeQuestionIds: excludeIds }),
        },
      );
      setChallengeQuestions(res.questions);
      setLastShownIds(res.questions.map((q) => q.id));
      setQuestionStartMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start challenge');
    }
  };

  const submitChallenge = async () => {
    if (!topic || !challengeQuestions) return;
    const elapsedPerQ = Math.max(5, Math.round((Date.now() - questionStartMs) / 2000));
    const payload = challengeQuestions.map((q) => ({
      questionId: q.id,
      studentAnswer: (answers[q.id] ?? '').trim(),
      timeTakenSeconds: elapsedPerQ,
    }));

    if (payload.some((p) => !p.studentAnswer)) {
      setError('Please answer both questions before submitting.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<ChallengeResult>(
        `/syllabus/topics/${topic.id}/challenge/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers: payload }),
        },
      );
      setChallengeResult(res);
      if (res.passed) {
        recordMoodActivity(`topic:${topic.id}`, 1);
      }
      if (res.reward) {
        showReward(res.reward);
      }
      await loadTopic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit challenge');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading topic...</div>;
  }

  if (loadError) {
    return (
      <ClayCard style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Could not load topic</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0 }}>{loadError}</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ClayButton onClick={() => void loadTopic()}>
            <RefreshCw size={15} /> Retry
          </ClayButton>
          <Link to="/chapters" style={{ textDecoration: 'none' }}>
            <ClayButton variant="secondary">Return to Chapters</ClayButton>
          </Link>
        </div>
      </ClayCard>
    );
  }

  if (!topic) {
    return (
      <ClayCard style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Topic unavailable</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0 }}>
          We could not find a syllabus topic matching this link. Choose a topic from your chapters or syllabus below.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/chapters" style={{ textDecoration: 'none' }}>
            <ClayButton>Browse Chapters</ClayButton>
          </Link>
          <Link to="/syllabus" style={{ textDecoration: 'none' }}>
            <ClayButton variant="secondary">Open Syllabus Search</ClayButton>
          </Link>
        </div>
      </ClayCard>
    );
  }

  const checklistComplete =
    topic.checklist.length > 0 && topic.progress.checklistDone.length >= topic.checklist.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <Link
        to={`/syllabus/chapter/${topic.chapterId}`}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', textDecoration: 'none', fontSize: 14 }}
      >
        <ArrowLeft size={16} /> Back to {topic.chapterName}
      </Link>

      {/* Topic Header */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <ClayBadge tone="violet">{topic.subjectName}</ClayBadge>
              <ClayBadge tone={topic.progress.challengeUnlockedAt ? 'mint' : 'neutral'}>
                {topic.progress.challengeUnlockedAt ? 'Challenge Unlocked' : 'Verification Pending'}
              </ClayBadge>
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 800, marginTop: 10 }}>{topic.name}</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
              Subtopics: {topic.subtopics.join(' · ')}
            </p>
          </div>

          <div style={{ minWidth: 190 }}>
            <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Learning Status
            </label>
            <select
              className="clay-select"
              value={topic.progress.status}
              onChange={(e) => void updateStatus(e.target.value as TopicStatus)}
            >
              <option value="NOT_STARTED">Not Started</option>
              <option value="LEARNING">Learning</option>
              <option value="PRACTICING">Practicing</option>
              <option value="REVISION_REQUIRED">Revision Required</option>
              <option value="MASTERED">Mastered</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, marginTop: 18 }}>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Completion</div>
            <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{topic.progress.completionPct}%</div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Questions</div>
            <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{topic.progress.questionsAttempted}</div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Accuracy</div>
            <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{topic.progress.accuracyPct}%</div>
          </div>
          <div className="clay-inset" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Time Spent</div>
            <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
              {Math.round(topic.progress.timeSpentSeconds / 60)}m
            </div>
          </div>
        </div>
      </ClayCard>

      {/* Study Checklist */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>1. Study Checklist</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              Complete all steps before taking the 2-question verification challenge.
            </p>
          </div>
          <span className="mono" style={{ fontSize: 13, color: 'var(--accent-mint)' }}>
            {topic.progress.checklistDone.length}/{topic.checklist.length}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {topic.checklist.map((item, idx) => {
            const done = topic.progress.checklistDone.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => void toggleChecklist(idx)}
                className="clay-inset"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 14px',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  color: done ? 'var(--text-secondary)' : 'var(--text-primary)',
                  textDecoration: done ? 'line-through' : 'none',
                }}
              >
                {done ? (
                  <CheckCircle2 size={18} color="var(--accent-mint)" />
                ) : (
                  <Circle size={18} color="var(--text-muted)" />
                )}
                <span style={{ fontSize: 14 }}>{item}</span>
              </button>
            );
          })}
        </div>
      </ClayCard>

      {/* 2-Question Verification Challenge */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={19} color="var(--accent-gold)" />
              2. Two-Question Verification Challenge
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
              Answer both questions correctly to unlock the topic completion reward (+60 XP, +20 Coins).
            </p>
          </div>

          {!challengeQuestions && (
            <ClayButton
              variant={checklistComplete ? 'gold' : 'ghost'}
              onClick={() => void startChallenge([])}
            >
              {checklistComplete ? 'Start 2-Question Challenge' : 'Start Challenge Anyway'}
            </ClayButton>
          )}
        </div>

        {error && (
          <div style={{ color: 'var(--accent-coral)', fontSize: 13, marginTop: 12 }}>{error}</div>
        )}

        {challengeQuestions && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 18 }}>
            {challengeQuestions.map((q, idx) => {
              const res = challengeResult?.results.find((r) => r.questionId === q.id);
              return (
                <div key={q.id} className="clay-inset" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <ClayBadge tone="violet">
                      Question {idx + 1} &middot; {q.difficulty} &middot; {q.questionType}
                    </ClayBadge>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {q.isVerifiedPyq && q.examYear ? `${q.examType} ${q.examYear}` : q.sourceLabel}
                    </span>
                  </div>

                  <p style={{ fontSize: 15, fontWeight: 500, marginBottom: 12 }}>{q.prompt}</p>

                  {q.questionType === 'MCQ' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                      {q.options.map((opt) => {
                        const selected = answers[q.id] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(challengeResult)}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 12,
                              textAlign: 'left',
                              cursor: challengeResult ? 'default' : 'pointer',
                              background: selected ? 'var(--bg-secondary-card)' : 'var(--bg-card)',
                              border: selected
                                ? '1px solid var(--accent-primary)'
                                : '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                              fontSize: 14,
                            }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      className="clay-input mono"
                      disabled={Boolean(challengeResult)}
                      placeholder="Enter numerical value..."
                      value={answers[q.id] ?? ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    />
                  )}

                  {res && (
                    <div
                      style={{
                        marginTop: 12,
                        padding: 12,
                        borderRadius: 12,
                        background: res.isCorrect ? 'var(--status-success-bg)' : 'var(--status-error-bg)',
                        border: res.isCorrect
                          ? '1px solid var(--status-success-border)'
                          : '1px solid var(--status-error-border)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                        {res.isCorrect ? (
                          <CheckCircle2 size={16} color="var(--accent-mint)" />
                        ) : (
                          <XCircle size={16} color="var(--accent-coral)" />
                        )}
                        {res.isCorrect
                          ? 'Correct!'
                          : `Incorrect — Correct answer: ${res.correctAnswer}`}
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
                        {res.explanation}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}

            {!challengeResult ? (
              <ClayButton variant="gold" disabled={submitting} onClick={() => void submitChallenge()}>
                {submitting ? 'Evaluating...' : 'Submit Both Answers'}
              </ClayButton>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ fontWeight: 700, color: challengeResult.passed ? 'var(--accent-mint)' : 'var(--accent-gold)' }}>
                  {challengeResult.passed
                    ? 'Both answers correct! Topic completion reward unlocked.'
                    : `Scored ${challengeResult.correctCount}/2. Both must be correct to unlock the reward.`}
                </div>
                {!challengeResult.passed && (
                  <ClayButton variant="primary" onClick={() => void startChallenge(lastShownIds)}>
                    <RefreshCw size={15} /> Retry with Different Questions
                  </ClayButton>
                )}
              </div>
            )}
          </div>
        )}
      </ClayCard>

      {/* Topic-Wise Personal Notes */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Personal Topic Notes &amp; Formulas</h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Connected to your private study notebook.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: noteSaveState === 'saved' ? 'var(--accent-mint)' : 'var(--text-muted)' }}>
              {noteSaveState === 'saving' ? 'Saving...' : noteSaveState === 'saved' ? 'Saved' : ''}
            </span>
            <ClayButton variant="ghost" onClick={() => void saveTopicNote()} style={{ padding: '6px 12px', fontSize: 12 }}>
              Save Notes
            </ClayButton>
            <Link to="/notes" style={{ fontSize: 12, color: 'var(--accent-primary)', textDecoration: 'none' }}>
              All Notes
            </Link>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
          <textarea
            className="clay-textarea"
            rows={3}
            placeholder="Key concepts, headings & bullet points..."
            value={noteContent}
            onChange={(e) => { setNoteContent(e.target.value); setNoteSaveState('idle'); }}
            onBlur={() => void saveTopicNote()}
          />
          <textarea
            className="clay-textarea mono"
            rows={3}
            placeholder="Important formulas..."
            value={noteFormulas}
            onChange={(e) => { setNoteFormulas(e.target.value); setNoteSaveState('idle'); }}
            onBlur={() => void saveTopicNote()}
          />
          <textarea
            className="clay-textarea"
            rows={2}
            placeholder="Worked examples..."
            value={noteExamples}
            onChange={(e) => { setNoteExamples(e.target.value); setNoteSaveState('idle'); }}
            onBlur={() => void saveTopicNote()}
          />
          <textarea
            className="clay-textarea"
            rows={2}
            placeholder="Personal observations & common traps..."
            value={noteObservations}
            onChange={(e) => { setNoteObservations(e.target.value); setNoteSaveState('idle'); }}
            onBlur={() => void saveTopicNote()}
          />
        </div>
      </ClayCard>

      {/* Attempt History */}
      {attempts.length > 0 && (
        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Recorded Attempt History</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {attempts.slice(0, 8).map((a) => (
              <div
                key={String(a.id)}
                className="clay-inset"
                style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
              >
                <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                  {String(a.prompt).slice(0, 85)}...
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    Attempt #{String(a.attempt_number)} &middot; {String(a.time_taken_seconds)}s &middot;{' '}
                    {new Date(String(a.created_at)).toLocaleDateString()}
                  </div>
                </div>
                <ClayBadge tone={a.is_correct ? 'mint' : 'coral'}>
                  {a.is_correct ? 'Correct' : 'Incorrect'}
                </ClayBadge>
              </div>
            ))}
          </div>
        </ClayCard>
      )}
    </div>
  );
}
