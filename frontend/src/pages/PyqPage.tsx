import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bookmark, CheckCircle2, ChevronLeft, ChevronRight, Filter, Search, Upload, XCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';
import { useMood } from '../context/MoodContext';
import type { Question, RewardGrant, Subject } from '../types';

export function PyqPage() {
  const [searchParams] = useSearchParams();
  const { showReward } = useAuth();
  const { recordMoodActivity } = useMood();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState(() => searchParams.get('chapter') ?? '');
  const [examType, setExamType] = useState('');
  const [examYear, setExamYear] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [singleMode, setSingleMode] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<
    Record<string, { isCorrect: boolean; correctAnswer: string; explanation: string }>
  >({});

  const [showImporter, setShowImporter] = useState(false);
  const [importFormat, setImportFormat] = useState<'JSON' | 'CSV'>('JSON');
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState('');

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>('/syllabus').then((r) => setSubjects(r.subjects));
  }, []);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (subjectId) params.set('subjectId', subjectId);
    if (chapterId) params.set('chapterId', chapterId);
    if (examType) params.set('examType', examType);
    if (examYear) params.set('examYear', examYear);
    if (difficulty) params.set('difficulty', difficulty);
    if (bookmarkedOnly) params.set('bookmarkedOnly', 'true');
    if (search.trim()) params.set('search', search.trim());

    try {
      const res = await apiFetch<{ questions: Question[] }>(`/questions?${params.toString()}`);
      const list = res.questions ?? [];
      setQuestions(list);
      setActiveIndex(0);
    } finally {
      setLoading(false);
    }
  }, [subjectId, chapterId, examType, examYear, difficulty, bookmarkedOnly, search]);

  const availableChapters = useMemo(
    () =>
      subjects
        .filter((s) => !subjectId || s.id === subjectId)
        .flatMap((s) => s.chapters.map((c) => ({ id: c.id, name: `${s.code}: ${c.name}` }))),
    [subjects, subjectId],
  );

  // When a chapter is selected and no difficulty filter is active, present the balanced 5-question set (1E, 1M, 3H) first
  const orderedQuestions = useMemo(() => {
    if (!chapterId || difficulty) return questions;
    const easy = questions.filter((q) => q.difficulty === 'EASY').slice(0, 1);
    const med = questions.filter((q) => q.difficulty === 'MEDIUM').slice(0, 1);
    const hard = questions.filter((q) => q.difficulty === 'HARD').slice(0, 3);
    const pickedIds = new Set([...easy, ...med, ...hard].map((q) => q.id));
    const rest = questions.filter((q) => !pickedIds.has(q.id));
    return [...easy, ...med, ...hard, ...rest];
  }, [questions, chapterId, difficulty]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const submitAttempt = async (q: Question) => {
    const ans = (answers[q.id] ?? '').trim();
    if (!ans) return;

    const res = await apiFetch<{
      isCorrect: boolean;
      correctAnswer: string;
      explanation: string;
      unlockedAchievements: RewardGrant['unlockedAchievements'];
    }>(`/questions/${q.id}/attempt`, {
      method: 'POST',
      body: JSON.stringify({ studentAnswer: ans, timeTakenSeconds: 45 }),
    });

    setFeedback((prev) => ({
      ...prev,
      [q.id]: {
        isCorrect: res.isCorrect,
        correctAnswer: res.correctAnswer,
        explanation: res.explanation,
      },
    }));
    recordMoodActivity(`pyq:${q.id}`, 1);

    if (res.unlockedAchievements.length > 0) {
      showReward({
        xpDelta: res.unlockedAchievements.reduce((a, b) => a + b.xpReward, 0),
        coinsDelta: res.unlockedAchievements.reduce((a, b) => a + b.coinsReward, 0),
        unlockedAchievements: res.unlockedAchievements,
      });
    }
  };

  const toggleBookmark = async (questionId: string) => {
    const res = await apiFetch<{ bookmarked: boolean }>(`/questions/${questionId}/bookmark`, {
      method: 'POST',
    });
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, isBookmarked: res.bookmarked } : q)),
    );
  };

  const handleImport = async () => {
    setImportStatus('');
    try {
      const res = await apiFetch<{ imported: number; skipped: number; errors: string[] }>(
        '/questions/import',
        {
          method: 'POST',
          body: JSON.stringify({ format: importFormat, data: importText }),
        },
      );
      setImportStatus(
        `Imported ${res.imported} question(s), skipped ${res.skipped}. ${res.errors[0] ?? ''}`,
      );
      await loadQuestions();
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const visibleQuestions = singleMode
    ? orderedQuestions.slice(activeIndex, activeIndex + 1)
    : orderedQuestions.slice(0, 25);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>PYQ &amp; Practice Engine</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2 }}>
            5 questions per chapter (1 Easy · 1 Medium · 3 Hard) across all 52 chapters.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <ClayButton
            variant={singleMode ? 'primary' : 'ghost'}
            onClick={() => setSingleMode((v) => !v)}
            style={{ minHeight: 44, padding: '6px 12px', fontSize: 12 }}
          >
            {singleMode ? 'Single View' : 'List View'}
          </ClayButton>
          <ClayButton
            variant={showFilters ? 'primary' : 'ghost'}
            onClick={() => setShowFilters((v) => !v)}
            style={{ minHeight: 44, padding: '6px 12px', fontSize: 12 }}
          >
            <Filter size={14} /> Filters
          </ClayButton>
          <ClayButton
            variant="ghost"
            onClick={() => setShowImporter((v) => !v)}
            style={{ minHeight: 44, padding: '6px 12px', fontSize: 12 }}
          >
            <Upload size={14} /> Import
          </ClayButton>
        </div>
      </div>

      {showImporter && (
        <ClayCard>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Import Verified PYQs (JSON or CSV)</h2>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
            Required fields: topicId, examType (JEE_MAIN | JEE_ADVANCED), examYear, difficulty (EASY | MEDIUM | HARD), questionType (MCQ | NUMERICAL), prompt, options, correctAnswer, explanation.
          </p>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <ClayButton variant={importFormat === 'JSON' ? 'primary' : 'ghost'} onClick={() => setImportFormat('JSON')}>
              JSON
            </ClayButton>
            <ClayButton variant={importFormat === 'CSV' ? 'primary' : 'ghost'} onClick={() => setImportFormat('CSV')}>
              CSV
            </ClayButton>
          </div>
          <textarea
            className="clay-textarea mono"
            rows={4}
            placeholder={
              importFormat === 'JSON'
                ? '[{"topicId":"phy-unit-dim","examType":"JEE_MAIN","examYear":2024,"sourceLabel":"JEE Main 2024","difficulty":"MEDIUM","questionType":"NUMERICAL","prompt":"...","options":[],"correctAnswer":"10","explanation":"...","isVerifiedPyq":true}]'
                : 'topicId,examType,examYear,sourceLabel,difficulty,questionType,prompt,options,correctAnswer,explanation,isVerifiedPyq'
            }
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--accent-mint)' }}>{importStatus}</span>
            <ClayButton variant="mint" onClick={() => void handleImport()}>
              Run Import
            </ClayButton>
          </div>
        </ClayCard>
      )}

      {/* Quick Chapter Selector (always visible, zero scroll!) */}
      <ClayCard padding="12px">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <select
            className="clay-select"
            aria-label="Filter by subject"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterId('');
            }}
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            className="clay-select"
            aria-label="Filter by chapter"
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
          >
            <option value="">All 52 Chapters</option>
            {availableChapters.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {showFilters && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginTop: 8 }}>
            <div style={{ position: 'relative' }}>
              <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="clay-input"
                style={{ paddingLeft: 34 }}
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="clay-select"
              aria-label="Filter by exam year"
              value={examYear}
              onChange={(e) => setExamYear(e.target.value)}
            >
              <option value="">All Years (2018–2026)</option>
              {[2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].map((yr) => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
            <select className="clay-select" aria-label="Filter by exam type" value={examType} onChange={(e) => setExamType(e.target.value)}>
              <option value="">All Exams</option>
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_ADVANCED">JEE Advanced</option>
            </select>
            <select className="clay-select" aria-label="Filter by difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="">All Difficulties</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
            <ClayButton
              variant={bookmarkedOnly ? 'gold' : 'ghost'}
              onClick={() => setBookmarkedOnly((v) => !v)}
            >
              <Bookmark size={15} /> Bookmarked
            </ClayButton>
          </div>
        )}
      </ClayCard>

      {/* Compact Single-Question Stepper */}
      {!loading && orderedQuestions.length > 0 && singleMode && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
            {orderedQuestions.slice(0, 10).map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 8,
                  border: idx === activeIndex ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: feedback[q.id]
                    ? feedback[q.id].isCorrect
                      ? 'var(--status-success-bg)'
                      : 'var(--status-error-bg)'
                    : 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {idx + 1}
              </button>
            ))}
            {orderedQuestions.length > 10 && (
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 4 }}>
                {activeIndex + 1}/{orderedQuestions.length}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <ClayButton
              variant="ghost"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              style={{ minHeight: 44, padding: '6px 10px' }}
              aria-label="Previous question"
            >
              <ChevronLeft size={16} /> Prev
            </ClayButton>
            <ClayButton
              variant="ghost"
              disabled={activeIndex >= orderedQuestions.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(orderedQuestions.length - 1, i + 1))}
              style={{ minHeight: 44, padding: '6px 10px' }}
              aria-label="Next question"
            >
              Next <ChevronRight size={16} />
            </ClayButton>
          </div>
        </div>
      )}

      {/* Questions */}
      {loading ? (
        <div style={{ color: 'var(--text-secondary)' }}>Loading questions...</div>
      ) : orderedQuestions.length === 0 ? (
        <ClayCard>
          <p style={{ color: 'var(--text-secondary)' }}>
            {examYear
              ? `No verified questions tagged for ${examYear} yet. Use "Import" above to add verified ${examYear} PYQs.`
              : 'No questions match your current filters.'}
          </p>
        </ClayCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visibleQuestions.map((q) => {
            const fb = feedback[q.id];
            return (
              <ClayCard key={q.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <ClayBadge tone="violet">{q.subjectCode} &middot; {q.topicName}</ClayBadge>
                    <ClayBadge tone={q.difficulty === 'HARD' ? 'coral' : q.difficulty === 'MEDIUM' ? 'gold' : 'mint'}>
                      {q.difficulty}
                    </ClayBadge>
                    <ClayBadge tone="neutral">
                      {q.isVerifiedPyq && q.examYear ? `${q.examType} ${q.examYear}` : q.sourceLabel}
                    </ClayBadge>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleBookmark(q.id)}
                    aria-label="Bookmark question"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      minWidth: 44,
                      minHeight: 44,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: q.isBookmarked ? 'var(--accent-gold)' : 'var(--text-muted)',
                    }}
                  >
                    <Bookmark size={18} fill={q.isBookmarked ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <p style={{ fontSize: 15, fontWeight: 500, marginBottom: 12, lineHeight: 1.55 }}>{q.prompt}</p>

                {q.questionType === 'MCQ' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
                    {q.options.map((opt) => {
                      const selected = answers[q.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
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
                    value={answers[q.id] ?? ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  />
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <ClayButton variant="primary" onClick={() => void submitAttempt(q)}>
                    Check Answer
                  </ClayButton>
                </div>

                {fb && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 12,
                      background: fb.isCorrect ? 'var(--status-success-bg)' : 'var(--status-error-bg)',
                      border: fb.isCorrect ? '1px solid var(--status-success-border)' : '1px solid var(--status-error-border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                      {fb.isCorrect ? <CheckCircle2 size={16} color="var(--accent-mint)" /> : <XCircle size={16} color="var(--accent-coral)" />}
                      {fb.isCorrect ? 'Correct!' : `Incorrect — Answer: ${fb.correctAnswer}`}
                    </div>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>{fb.explanation}</p>
                  </div>
                )}
              </ClayCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
