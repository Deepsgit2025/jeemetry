import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ClipboardCheck, Clock, Flag, Plus, Play, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { AnimatedProgressBar, ResponsiveModal } from '../components/ui/MotionPrimitives';
import type { Question, Subject } from '../types';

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

  // Custom Paper Builder state
  const [viewMode, setViewMode] = useState<'REVIEWS' | 'BUILDER'>('REVIEWS');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [paperTitle, setPaperTitle] = useState('Custom JEE Practice Paper');
  const [paperCount, setPaperCount] = useState(15);
  const [paperMinutes, setPaperMinutes] = useState(45);
  const [paperPattern, setPaperPattern] = useState<'JEE_MAIN' | 'JEE_ADVANCED'>('JEE_MAIN');
  const [paperQuestions, setPaperQuestions] = useState<Question[]>([]);
  const [paperIndex, setPaperIndex] = useState(0);
  const [paperAnswers, setPaperAnswers] = useState<Record<string, string>>({});
  const [paperReviewFlags, setPaperReviewFlags] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paperRunning, setPaperRunning] = useState(false);
  const [paperSubmitting, setPaperSubmitting] = useState(false);
  const [builderNotice, setBuilderNotice] = useState('');
  const submitPaperRef = useRef<() => Promise<void>>(async () => {});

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
    apiFetch<{ subjects: Subject[] }>('/syllabus')
      .then((res) => {
        const list = res.subjects ?? [];
        setSubjects(list);
        setSelectedSubjectIds(list.map((s) => s.id));
      })
      .catch(() => {});
  }, [load]);

  const toggleBuilderSubject = (id: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const startCustomPaper = async () => {
    setBuilderNotice('');
    if (selectedSubjectIds.length === 0) {
      setBuilderNotice('Select at least one subject to generate a custom paper.');
      return;
    }
    const responses = await Promise.all(
      selectedSubjectIds.map((sid) => apiFetch<{ questions: Question[] }>(`/questions?subjectId=${sid}`)),
    );
    const deduped = new Map<string, Question>();
    for (const r of responses) {
      for (const q of r.questions ?? []) {
        if (!deduped.has(q.id)) deduped.set(q.id, q);
      }
    }
    const pool = Array.from(deduped.values());
    if (pool.length === 0) {
      setBuilderNotice('No verified questions found for the selected subjects.');
      return;
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, paperCount);
    if (picked.length < paperCount) {
      setBuilderNotice(
        `Built with ${picked.length} unique verified questions (maximum available in bank for selected subjects).`,
      );
    }
    setPaperQuestions(picked);
    setPaperIndex(0);
    setPaperAnswers({});
    setPaperReviewFlags({});
    setSecondsLeft(Math.max(1, paperMinutes) * 60);
    setPaperRunning(true);
  };

  const submitCustomPaper = useCallback(async () => {
    if (!paperRunning || paperSubmitting || paperQuestions.length === 0) return;
    setPaperSubmitting(true);
    setPaperRunning(false);

    try {
      let correct = 0;
      let incorrect = 0;
      let unattempted = 0;
      let phyMarks = 0;
      let chemMarks = 0;
      let mathMarks = 0;

      const results = await Promise.all(
        paperQuestions.map(async (q) => {
          const ans = (paperAnswers[q.id] ?? '').trim();
          if (!ans) {
            unattempted++;
            return { q, status: 'UNATTEMPTED' as const, marks: 0 };
          }
          const res = await apiFetch<{ isCorrect: boolean }>(`/questions/${q.id}/attempt`, {
            method: 'POST',
            body: JSON.stringify({ studentAnswer: ans, timeTakenSeconds: 60 }),
          });
          let marks = 0;
          if (res.isCorrect) {
            correct++;
            marks = 4;
          } else {
            incorrect++;
            // Official JEE pattern: JEE Main -1 for MCQ & Numerical; JEE Advanced -1 MCQ, 0 Numerical
            marks = paperPattern === 'JEE_ADVANCED' && q.questionType === 'NUMERICAL' ? 0 : -1;
          }
          const code = (q.subjectCode || '').toUpperCase();
          if (code === 'PHY') phyMarks += marks;
          else if (code === 'CHEM') chemMarks += marks;
          else if (code === 'MATH') mathMarks += marks;
          return { q, status: res.isCorrect ? ('CORRECT' as const) : ('INCORRECT' as const), marks };
        }),
      );

      const elapsedMin = Math.max(1, Math.round((paperMinutes * 60 - secondsLeft) / 60));
      const totalScore = phyMarks + chemMarks + mathMarks;
      const maxPaperScore = paperQuestions.length * 4;

      const created = await apiFetch<{ id: string }>('/workspace/tests', {
        method: 'POST',
        body: JSON.stringify({
          testName: `${paperTitle.trim() || 'Custom JEE Paper'} (${paperPattern === 'JEE_MAIN' ? 'JEE Main' : 'JEE Adv'})`,
          testDate: new Date().toISOString().slice(0, 10),
          totalQuestions: paperQuestions.length,
          correctCount: correct,
          incorrectCount: incorrect,
          unattemptedCount: unattempted,
          timeTakenMinutes: elapsedMin,
          physicsMarks: phyMarks,
          chemistryMarks: chemMarks,
          mathMarks: mathMarks,
          totalScore,
          maxScore: maxPaperScore,
        }),
      });

      const wrongItems = results.filter((r) => r.status === 'INCORRECT').slice(0, 15);
      await Promise.all(
        wrongItems.map((item, idx) =>
          apiFetch(`/workspace/tests/${created.id}/questions`, {
            method: 'POST',
            body: JSON.stringify({
              questionRef: `${item.q.subjectCode || 'JEE'} #${idx + 1}`,
              subjectLabel: item.q.subjectName || 'General',
              chapterLabel: item.q.chapterName || '',
              isCorrect: false,
              unattempted: false,
              timeSpentSec: 60,
              difficulty: item.q.difficulty,
              mistakeReason: 'Marked incorrect during Custom Paper Builder test',
              nextTimePlan: 'Review concept and re-attempt',
              toRevise: true,
            }),
          }),
        ),
      );

      setPaperQuestions([]);
      setViewMode('REVIEWS');
      setSelectedId(created.id);
      await load();
    } finally {
      setPaperSubmitting(false);
    }
  }, [paperRunning, paperSubmitting, paperQuestions, paperAnswers, paperPattern, paperMinutes, secondsLeft, paperTitle, load]);

  useEffect(() => {
    submitPaperRef.current = submitCustomPaper;
  }, [submitCustomPaper]);

  useEffect(() => {
    if (!paperRunning) return;
    if (secondsLeft <= 0) {
      void submitPaperRef.current();
      return;
    }
    const id = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [paperRunning, secondsLeft]);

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
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Mock Tests & Custom Paper Builder</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Build timed custom JEE papers with official marking or analyze completed mock test reviews.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ClayButton
            variant={viewMode === 'REVIEWS' ? 'primary' : 'ghost'}
            onClick={() => setViewMode('REVIEWS')}
            style={{ minHeight: 44 }}
          >
            Test Reviews
          </ClayButton>
          <ClayButton
            variant={viewMode === 'BUILDER' ? 'primary' : 'ghost'}
            onClick={() => setViewMode('BUILDER')}
            style={{ minHeight: 44 }}
          >
            <Play size={15} /> Custom Paper Builder
          </ClayButton>
          {viewMode === 'REVIEWS' && (
            <ClayButton magnetic onClick={() => setTestModal(true)} style={{ minHeight: 44 }}>
              <Plus size={16} /> Log Completed Test
            </ClayButton>
          )}
        </div>
      </div>

      {viewMode === 'BUILDER' ? (
        paperRunning && paperQuestions.length > 0 ? (
          <ClayCard>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{paperTitle}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Question {paperIndex + 1} of {paperQuestions.length} &middot; {paperPattern === 'JEE_MAIN' ? 'JEE Main (+4/-1)' : 'JEE Advanced (+4/-1 MCQ, +4/0 Num)'}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ClayBadge tone={secondsLeft < 120 ? 'coral' : 'gold'}>
                  <Clock size={13} /> {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}
                </ClayBadge>
                <ClayButton variant="mint" disabled={paperSubmitting} onClick={() => void submitCustomPaper()} style={{ minHeight: 44 }}>
                  {paperSubmitting ? 'Scoring...' : 'Submit Paper'}
                </ClayButton>
              </div>
            </div>

            {(() => {
              const q = paperQuestions[paperIndex];
              const ans = paperAnswers[q.id] ?? '';
              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, marginTop: 14 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                      <ClayBadge tone="violet">{q.subjectCode} &middot; {q.topicName}</ClayBadge>
                      <ClayBadge tone="neutral">{q.questionType}</ClayBadge>
                      {paperReviewFlags[q.id] && <ClayBadge tone="gold">Marked for Review</ClayBadge>}
                    </div>
                    <p style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.6, marginBottom: 14 }}>{q.prompt}</p>
                    {q.questionType === 'MCQ' ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                        {q.options.map((opt) => {
                          const selected = ans === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setPaperAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                              style={{
                                minHeight: 44,
                                padding: '10px 12px',
                                borderRadius: 12,
                                textAlign: 'left',
                                cursor: 'pointer',
                                background: selected ? 'var(--bg-secondary-card)' : 'var(--bg-inset)',
                                border: selected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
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
                        placeholder="Enter numerical answer..."
                        value={ans}
                        onChange={(e) => setPaperAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      />
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <ClayButton
                        variant="ghost"
                        onClick={() => setPaperAnswers((prev) => {
                          const copy = { ...prev };
                          delete copy[q.id];
                          return copy;
                        })}
                        style={{ minHeight: 44 }}
                      >
                        Clear Response
                      </ClayButton>
                      <ClayButton
                        variant={paperReviewFlags[q.id] ? 'gold' : 'ghost'}
                        onClick={() => setPaperReviewFlags((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                        style={{ minHeight: 44 }}
                      >
                        <Flag size={14} /> {paperReviewFlags[q.id] ? 'Unmark Review' : 'Mark for Review'}
                      </ClayButton>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <ClayButton
                        variant="ghost"
                        disabled={paperIndex === 0}
                        onClick={() => setPaperIndex((i) => Math.max(0, i - 1))}
                        style={{ minHeight: 44 }}
                      >
                        Previous
                      </ClayButton>
                      <ClayButton
                        variant="primary"
                        disabled={paperIndex >= paperQuestions.length - 1}
                        onClick={() => setPaperIndex((i) => Math.min(paperQuestions.length - 1, i + 1))}
                        style={{ minHeight: 44 }}
                      >
                        Next
                      </ClayButton>
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>Question Palette (Unique Questions)</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {paperQuestions.map((pq, idx) => {
                        const isAns = Boolean((paperAnswers[pq.id] ?? '').trim());
                        const isRev = Boolean(paperReviewFlags[pq.id]);
                        const isCur = idx === paperIndex;
                        return (
                          <button
                            key={pq.id}
                            type="button"
                            onClick={() => setPaperIndex(idx)}
                            style={{
                              minWidth: 44,
                              minHeight: 44,
                              borderRadius: 10,
                              border: isCur ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                              background: isRev ? 'var(--badge-terracotta-bg)' : isAns ? 'var(--status-success-bg)' : 'var(--bg-inset)',
                              color: 'var(--text-primary)',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </ClayCard>
        ) : (
          <ClayCard>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>Configure Custom Mock Paper</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
              Samples unique verified questions without duplicates, runs a countdown timer, and scores against official JEE marking.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Paper Title
                <input className="clay-input" style={{ marginTop: 4 }} value={paperTitle} onChange={(e) => setPaperTitle(e.target.value)} />
              </label>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Question Count
                <select className="clay-select" style={{ marginTop: 4 }} value={paperCount} onChange={(e) => setPaperCount(Number(e.target.value))}>
                  {[10, 15, 25, 30, 60, 75].map((n) => <option key={n} value={n}>{n} Questions</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Duration (Minutes)
                <input type="number" min={5} max={240} className="clay-input" style={{ marginTop: 4 }} value={paperMinutes} onChange={(e) => setPaperMinutes(Number(e.target.value))} />
              </label>
              <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Official Pattern
                <select className="clay-select" style={{ marginTop: 4 }} value={paperPattern} onChange={(e) => setPaperPattern(e.target.value as 'JEE_MAIN' | 'JEE_ADVANCED')}>
                  <option value="JEE_MAIN">JEE Main (+4 / -1)</option>
                  <option value="JEE_ADVANCED">JEE Advanced (+4 / -1 MCQ, +4 / 0 Num)</option>
                </select>
              </label>
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>Select Subjects</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {subjects.map((s) => {
                  const active = selectedSubjectIds.includes(s.id);
                  return (
                    <ClayButton
                      key={s.id}
                      type="button"
                      variant={active ? 'primary' : 'ghost'}
                      onClick={() => toggleBuilderSubject(s.id)}
                      style={{ minHeight: 44 }}
                    >
                      {s.name}
                    </ClayButton>
                  );
                })}
              </div>
            </div>

            {builderNotice && (
              <div style={{ marginTop: 12, fontSize: 13, color: 'var(--accent-gold)' }}>{builderNotice}</div>
            )}

            <div style={{ marginTop: 16 }}>
              <ClayButton variant="mint" onClick={() => void startCustomPaper()} style={{ minHeight: 44 }}>
                <Play size={15} /> Start Timed Custom Paper
              </ClayButton>
            </div>
          </ClayCard>
        )
      ) : loading ? (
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
