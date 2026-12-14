import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ClipboardCheck, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { AnimatedProgressBar, ResponsiveModal } from '../components/ui/MotionPrimitives';

interface ReviewQuestion {
  id: string;
  question_ref: string;
  subject_label: string;
  chapter_label: string;
  is_correct: number;
  unattempted: number;
  time_spent_sec: number;
  difficulty: string;
  mistake_reason: string;
  next_time_plan: string;
  to_revise: number;
}

interface TestReview {
  id: string;
  test_name: string;
  test_date: string;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  time_taken_minutes: number;
  physics_marks?: number;
  chemistry_marks?: number;
  math_marks?: number;
  total_score?: number;
  max_score?: number;
  questions: ReviewQuestion[];
}

export function TestReviewPage() {
  const [reviews, setReviews] = useState<TestReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('');
  const [qFilter, setQFilter] = useState<'ALL' | 'INCORRECT' | 'SLOW' | 'UNATTEMPTED' | 'REVISE'>('ALL');
  const [testModal, setTestModal] = useState(false);
  const [qModal, setQModal] = useState(false);

  const [testName, setTestName] = useState('');
  const [testDate, setTestDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [totalQuestions, setTotalQuestions] = useState(90);
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [unattemptedCount, setUnattemptedCount] = useState(0);
  const [timeTakenMinutes, setTimeTakenMinutes] = useState(180);
  const [physicsMarks, setPhysicsMarks] = useState(0);
  const [chemistryMarks, setChemistryMarks] = useState(0);
  const [mathMarks, setMathMarks] = useState(0);
  const [maxScore, setMaxScore] = useState(300);

  const [questionRef, setQuestionRef] = useState('');
  const [subjectLabel, setSubjectLabel] = useState('Physics');
  const [chapterLabel, setChapterLabel] = useState('');
  const [isCorrect, setIsCorrect] = useState(false);
  const [unattempted, setUnattempted] = useState(false);
  const [timeSpentSec, setTimeSpentSec] = useState(90);
  const [difficulty, setDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [mistakeReason, setMistakeReason] = useState('');
  const [nextTimePlan, setNextTimePlan] = useState('');
  const [toRevise, setToRevise] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ reviews: TestReview[] }>('/workspace/tests');
      setReviews(res.reviews ?? []);
      if (!selectedId && res.reviews?.length > 0) setSelectedId(res.reviews[0].id);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeReview = useMemo(
    () => reviews.find((r) => r.id === selectedId) ?? reviews[0] ?? null,
    [reviews, selectedId],
  );

  const filteredQuestions = useMemo(() => {
    if (!activeReview) return [];
    return (activeReview.questions ?? []).filter((q) => {
      if (qFilter === 'INCORRECT') return !q.is_correct && !q.unattempted;
      if (qFilter === 'SLOW') return q.time_spent_sec >= 120;
      if (qFilter === 'UNATTEMPTED') return Boolean(q.unattempted);
      if (qFilter === 'REVISE') return Boolean(q.to_revise);
      return true;
    });
  }, [activeReview, qFilter]);

  const createTest = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ id: string }>('/workspace/tests', {
      method: 'POST',
      body: JSON.stringify({
        testName,
        testDate,
        totalQuestions,
        correctCount,
        incorrectCount,
        unattemptedCount,
        timeTakenMinutes,
        physicsMarks,
        chemistryMarks,
        mathMarks,
        totalScore: physicsMarks + chemistryMarks + mathMarks,
        maxScore,
      }),
    });
    setTestModal(false);
    setTestName('');
    setSelectedId(res.id);
    await load();
  };

  const addQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeReview) return;
    await apiFetch(`/workspace/tests/${activeReview.id}/questions`, {
      method: 'POST',
      body: JSON.stringify({
        questionRef,
        subjectLabel,
        chapterLabel,
        isCorrect: unattempted ? false : isCorrect,
        unattempted,
        timeSpentSec,
        difficulty,
        mistakeReason,
        nextTimePlan,
        toRevise,
      }),
    });
    setQModal(false);
    setQuestionRef('');
    setMistakeReason('');
    setNextTimePlan('');
    await load();
  };

  const toggleRevise = async (q: ReviewQuestion) => {
    await apiFetch(`/workspace/tests/questions/${q.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ toRevise: !q.to_revise }),
    });
    await load();
  };

  const deleteTest = async (id: string) => {
    await apiFetch(`/workspace/tests/${id}`, { method: 'DELETE' });
    setSelectedId('');
    await load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Test Review Workspace</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Analyze mock test accuracy, question-level mistakes, and actionable improvements.
          </p>
        </div>
        <ClayButton magnetic onClick={() => setTestModal(true)}>
          <Plus size={16} /> Log Completed Test
        </ClayButton>
      </div>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : reviews.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <ClipboardCheck size={28} color="var(--accent-primary)" style={{ marginBottom: 8 }} />
          <div style={{ fontSize: 16, fontWeight: 600 }}>No test reviews logged yet</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Record your mock or practice tests to track accuracy trends and review mistakes.
          </p>
        </ClayCard>
      ) : (
        <>
          {/* Test Trend Strip */}
          <ClayCard>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Recent Test Accuracy Trend</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 10 }}>
              {reviews.map((r) => {
                const attempted = r.correct_count + r.incorrect_count;
                const acc = attempted > 0 ? Math.round((r.correct_count / attempted) * 100) : 0;
                const active = activeReview?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className="clay-inset"
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      cursor: 'pointer',
                      border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-soft)',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{r.test_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{r.test_date}</div>
                    <div className="mono" style={{ fontSize: 13, color: 'var(--accent-primary)', marginTop: 6 }}>
                      {acc}% accuracy &middot; {r.correct_count}/{r.total_questions}
                    </div>
                  </button>
                );
              })}
            </div>
          </ClayCard>

          {activeReview && (
            <ClayCard>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 700 }}>{activeReview.test_name}</h2>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {activeReview.test_date} &middot; {activeReview.time_taken_minutes} min &middot;{' '}
                    {activeReview.correct_count} correct / {activeReview.incorrect_count} incorrect / {activeReview.unattempted_count} unattempted
                    {typeof activeReview.total_score === 'number' && activeReview.total_score > 0
                      ? ` · Score ${activeReview.total_score}/${activeReview.max_score ?? 300} (P:${activeReview.physics_marks ?? 0} C:${activeReview.chemistry_marks ?? 0} M:${activeReview.math_marks ?? 0})`
                      : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <ClayButton onClick={() => setQModal(true)} style={{ padding: '7px 12px', fontSize: 12 }}>
                    <Plus size={14} /> Log Question
                  </ClayButton>
                  <ClayButton variant="ghost" onClick={() => void deleteTest(activeReview.id)} style={{ padding: '7px 10px' }}>
                    <Trash2 size={14} color="var(--accent-coral)" />
                  </ClayButton>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <AnimatedProgressBar
                  value={Math.round((activeReview.correct_count / Math.max(1, activeReview.total_questions)) * 100)}
                  color="var(--accent-mint)"
                  height={7}
                />
              </div>

              {/* Question Filters */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {[
                  { id: 'ALL', label: 'All Logged' },
                  { id: 'INCORRECT', label: 'Incorrect' },
                  { id: 'SLOW', label: 'Slow (>=120s)' },
                  { id: 'UNATTEMPTED', label: 'Unattempted' },
                  { id: 'REVISE', label: 'To Revise' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setQFilter(f.id as typeof qFilter)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: 999,
                      border: qFilter === f.id ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: qFilter === f.id ? 'var(--bg-sage-soft)' : 'var(--bg-inset)',
                      color: qFilter === f.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredQuestions.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  No question reviews match this filter yet. Click &ldquo;Log Question&rdquo; to record mistake reasons and revision tags.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {filteredQuestions.map((q) => (
                    <div key={q.id} className="clay-inset" style={{ padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{q.question_ref}</span>
                          <ClayBadge tone="sage">{q.subject_label}</ClayBadge>
                          {q.chapter_label && <ClayBadge tone="neutral">{q.chapter_label}</ClayBadge>}
                          <ClayBadge tone={q.is_correct ? 'mint' : q.unattempted ? 'neutral' : 'coral'}>
                            {q.is_correct ? 'Correct' : q.unattempted ? 'Unattempted' : 'Incorrect'}
                          </ClayBadge>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {q.time_spent_sec}s &middot; {q.difficulty}
                          </span>
                        </div>
                        <ClayButton
                          variant={q.to_revise ? 'gold' : 'ghost'}
                          onClick={() => void toggleRevise(q)}
                          style={{ padding: '4px 10px', fontSize: 11 }}
                        >
                          {q.to_revise ? 'Marked to Revise' : 'Mark Revise'}
                        </ClayButton>
                      </div>
                      {q.mistake_reason && (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                          Mistake reason: {q.mistake_reason}
                        </div>
                      )}
                      {q.next_time_plan && (
                        <div style={{ fontSize: 12, color: 'var(--accent-primary)', marginTop: 3 }}>
                          Next time: {q.next_time_plan}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </ClayCard>
          )}
        </>
      )}

      <ResponsiveModal open={testModal} onClose={() => setTestModal(false)} title="Log Completed Test" maxWidth={480}>
        <form onSubmit={createTest} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="clay-input" required placeholder="Test name (e.g. Full Mock #4)" value={testName} onChange={(e) => setTestName(e.target.value)} />
          <input type="date" className="clay-input" required value={testDate} onChange={(e) => setTestDate(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label style={{ fontSize: 12 }}>Total Qs<input type="number" className="clay-input" value={totalQuestions} onChange={(e) => setTotalQuestions(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>Time (min)<input type="number" className="clay-input" value={timeTakenMinutes} onChange={(e) => setTimeTakenMinutes(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>Correct<input type="number" className="clay-input" value={correctCount} onChange={(e) => setCorrectCount(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>Incorrect<input type="number" className="clay-input" value={incorrectCount} onChange={(e) => setIncorrectCount(Number(e.target.value))} /></label>
          </div>
          <label style={{ fontSize: 12 }}>Unattempted<input type="number" className="clay-input" value={unattemptedCount} onChange={(e) => setUnattemptedCount(Number(e.target.value))} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
            <label style={{ fontSize: 11 }}>Phy Marks<input type="number" className="clay-input" value={physicsMarks} onChange={(e) => setPhysicsMarks(Number(e.target.value))} /></label>
            <label style={{ fontSize: 11 }}>Chem Marks<input type="number" className="clay-input" value={chemistryMarks} onChange={(e) => setChemistryMarks(Number(e.target.value))} /></label>
            <label style={{ fontSize: 11 }}>Math Marks<input type="number" className="clay-input" value={mathMarks} onChange={(e) => setMathMarks(Number(e.target.value))} /></label>
            <label style={{ fontSize: 11 }}>Max Score<input type="number" className="clay-input" value={maxScore} onChange={(e) => setMaxScore(Number(e.target.value))} /></label>
          </div>
          <ClayButton type="submit">Save Test Review</ClayButton>
        </form>
      </ResponsiveModal>

      <ResponsiveModal open={qModal} onClose={() => setQModal(false)} title="Log Question Review" maxWidth={480}>
        <form onSubmit={addQuestion} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="clay-input" required placeholder="Question ref (e.g. Q14 Physics)" value={questionRef} onChange={(e) => setQuestionRef(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select className="clay-select" value={subjectLabel} onChange={(e) => setSubjectLabel(e.target.value)}>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>
            <input className="clay-input" placeholder="Chapter" value={chapterLabel} onChange={(e) => setChapterLabel(e.target.value)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label style={{ fontSize: 12 }}>Time (sec)<input type="number" className="clay-input" value={timeSpentSec} onChange={(e) => setTimeSpentSec(Number(e.target.value))} /></label>
            <label style={{ fontSize: 12 }}>Difficulty
              <select className="clay-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD')}>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', gap: 14, fontSize: 13 }}>
            <label><input type="checkbox" checked={isCorrect} disabled={unattempted} onChange={(e) => setIsCorrect(e.target.checked)} /> Correct</label>
            <label><input type="checkbox" checked={unattempted} onChange={(e) => setUnattempted(e.target.checked)} /> Unattempted</label>
            <label><input type="checkbox" checked={toRevise} onChange={(e) => setToRevise(e.target.checked)} /> To Revise</label>
          </div>
          <textarea className="clay-textarea" rows={2} placeholder="Reason for mistake or skip..." value={mistakeReason} onChange={(e) => setMistakeReason(e.target.value)} />
          <textarea className="clay-textarea" rows={2} placeholder="What to do differently next time..." value={nextTimePlan} onChange={(e) => setNextTimePlan(e.target.value)} />
          <ClayButton type="submit">Add Question Log</ClayButton>
        </form>
      </ResponsiveModal>
    </div>
  );
}
