import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, XCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';
import { useMood } from '../context/MoodContext';
import type { Question, RewardGrant, Subject } from '../types';

export function PyqPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showReward } = useAuth();
  const { recordMoodActivity } = useMood();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [activeSubCode, setActiveSubCode] = useState<'PHY' | 'CHE' | 'MAT'>('PHY');
  const [chapterId, setChapterId] = useState<string>(() => searchParams.get('chapter') ?? '');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<
    Record<string, { isCorrect: boolean; correctAnswer: string; explanation: string }>
  >({});

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>('/syllabus').then((r) => setSubjects(r.subjects ?? []));
  }, []);

  const loadChapterQuestions = useCallback(async (cid: string) => {
    if (!cid) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ questions: Question[] }>(`/questions?chapterId=${encodeURIComponent(cid)}`);
      const list = res.questions ?? [];
      const easy = list.filter((q) => q.difficulty === 'EASY').slice(0, 1);
      const med = list.filter((q) => q.difficulty === 'MEDIUM').slice(0, 1);
      const hard = list.filter((q) => q.difficulty === 'HARD').slice(0, 3);
      const pickedIds = new Set([...easy, ...med, ...hard].map((q) => q.id));
      const ordered = [...easy, ...med, ...hard, ...list.filter((q) => !pickedIds.has(q.id))];
      setQuestions(ordered);
      setActiveIndex(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (chapterId) {
      void loadChapterQuestions(chapterId);
    }
  }, [chapterId, loadChapterQuestions]);

  const activeSubject = subjects.find((s) => s.code === activeSubCode) ?? subjects[0];
  const selectedChapterName = useMemo(() => {
    for (const s of subjects) {
      const ch = s.chapters.find((c) => c.id === chapterId);
      if (ch) return ch.name;
    }
    return '';
  }, [subjects, chapterId]);

  const selectChapter = (cid: string) => {
    setChapterId(cid);
    setSearchParams({ chapter: cid });
  };

  const clearChapter = () => {
    setChapterId('');
    setQuestions([]);
    setSearchParams({});
  };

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

  // CHAPTER SELECTION VIEW (3 Subjects + 1-line chapters only)
  if (!chapterId) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>PYQ</h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
          {([
            ['PHY', 'Physics'],
            ['CHE', 'Chemistry'],
            ['MAT', 'Mathematics'],
          ] as const).map(([code, label]) => (
            <ClayButton
              key={code}
              variant={activeSubCode === code ? 'primary' : 'ghost'}
              onClick={() => setActiveSubCode(code)}
              style={{ minHeight: 40, fontSize: 12, padding: '0 6px' }}
            >
              {label}
            </ClayButton>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(activeSubject?.chapters ?? []).map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => selectChapter(ch.id)}
              style={{
                width: '100%',
                minHeight: 44,
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--bg-card)',
                border: '1px solid #2A2A2A',
                boxShadow: '0 3px 10px rgba(0,0,0,0.35)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {ch.name}
              </span>
              <ChevronRight size={15} color="#7A7A7A" style={{ flexShrink: 0 }} />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // QUESTION SOLVING VIEW (clean, distraction-free, 1 question at a time)
  const q = questions[activeIndex];
  const fb = q ? feedback[q.id] : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button
          type="button"
          onClick={clearChapter}
          style={{
            minHeight: 38,
            padding: '0 10px',
            borderRadius: 8,
            background: '#1A1A1A',
            border: '1px solid #262626',
            color: '#FFFFFF',
            fontSize: 12,
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={14} /> Chapters
        </button>
        <span
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: '#FFFFFF',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {selectedChapterName}
        </span>
      </div>

      {/* Question Pills + Prev/Next */}
      {questions.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {questions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                style={{
                  minWidth: 34,
                  minHeight: 34,
                  borderRadius: 8,
                  border: idx === activeIndex ? '2px solid #FFFFFF' : '1px solid #262626',
                  background: feedback[item.id]
                    ? feedback[item.id].isCorrect
                      ? 'rgba(34, 197, 94, 0.2)'
                      : 'rgba(239, 68, 68, 0.2)'
                    : '#111111',
                  color: '#FFFFFF',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {idx + 1}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              aria-label="Previous question"
              style={{ minWidth: 36, minHeight: 36, borderRadius: 8, background: '#1A1A1A', border: '1px solid #262626', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', opacity: activeIndex === 0 ? 0.4 : 1 }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              disabled={activeIndex >= questions.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(questions.length - 1, i + 1))}
              aria-label="Next question"
              style={{ minWidth: 36, minHeight: 36, borderRadius: 8, background: '#1A1A1A', border: '1px solid #262626', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', opacity: activeIndex >= questions.length - 1 ? 0.4 : 1 }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="clay-card" style={{ height: 180, opacity: 0.5 }} />
      ) : !q ? (
        <ClayCard style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
          No questions available for this chapter.
        </ClayCard>
      ) : (
        <ClayCard style={{ padding: '14px' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            <ClayBadge tone={q.difficulty === 'HARD' ? 'coral' : q.difficulty === 'MEDIUM' ? 'gold' : 'mint'}>
              {q.difficulty}
            </ClayBadge>
            <ClayBadge tone="neutral">{q.questionType}</ClayBadge>
          </div>

          <p style={{ fontSize: 15, fontWeight: 500, margin: '0 0 12px', lineHeight: 1.55 }}>{q.prompt}</p>

          {q.questionType === 'MCQ' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                      borderRadius: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: selected ? '#222222' : '#0A0A0A',
                      border: selected ? '1px solid #FFFFFF' : '1px solid #262626',
                      color: '#FFFFFF',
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
            <ClayButton onClick={() => void submitAttempt(q)} style={{ minHeight: 42, padding: '0 18px' }}>
              Check Answer
            </ClayButton>
          </div>

          {fb && (
            <div
              style={{
                marginTop: 12,
                padding: 12,
                borderRadius: 10,
                background: fb.isCorrect ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                border: fb.isCorrect ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(239, 68, 68, 0.4)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                {fb.isCorrect ? <CheckCircle2 size={16} color="#4ADE80" /> : <XCircle size={16} color="#F87171" />}
                {fb.isCorrect ? 'Correct!' : `Incorrect — Answer: ${fb.correctAnswer}`}
              </div>
              <p style={{ fontSize: 13, color: '#D4D4D4', margin: '6px 0 0', lineHeight: 1.5 }}>{fb.explanation}</p>
            </div>
          )}
        </ClayCard>
      )}
    </div>
  );
}
