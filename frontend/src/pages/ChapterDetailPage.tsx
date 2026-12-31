import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayCard } from '../components/ui/ClayCard';
import type { Chapter, Subject } from '../types';

export function ChapterDetailPage() {
  const { chapterId } = useParams<{ chapterId: string }>();
  const [chapter, setChapter] = useState<(Chapter & { subjectName: string }) | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>('/syllabus')
      .then((res) => {
        for (const s of res.subjects) {
          const found = s.chapters.find((c) => c.id === chapterId);
          if (found) {
            setChapter({ ...found, subjectName: s.name });
            break;
          }
        }
      })
      .finally(() => setLoading(false));
  }, [chapterId]);

  if (loading) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading chapter...</div>;
  }

  if (!chapter) {
    return (
      <ClayCard>
        <p>Chapter not found.</p>
        <Link to="/syllabus" style={{ color: 'var(--accent-violet)' }}>Back to Syllabus</Link>
      </ClayCard>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <Link
          to="/chapters"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', textDecoration: 'none', fontSize: 14 }}
        >
          <ArrowLeft size={16} /> Back to Chapters
        </Link>
        <Link
          to="/syllabus"
          style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: 13 }}
        >
          Syllabus View
        </Link>
      </div>

      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <ClayBadge tone="intermediate">{chapter.subjectName}</ClayBadge>
          {chapter.classLevel && <ClayBadge tone="neutral">{chapter.classLevel}</ClayBadge>}
          {chapter.difficulty && (
            <ClayBadge tone={chapter.difficulty === 'EASY' ? 'mint' : chapter.difficulty === 'HARD' ? 'coral' : 'intermediate'}>
              {chapter.difficulty}
            </ClayBadge>
          )}
          <ClayBadge tone="beginner">
            {chapter.examScope === 'JEE_MAIN' ? 'JEE Main Only' : chapter.examScope === 'JEE_ADVANCED' ? 'JEE Advanced Only' : 'Main & Advanced'}
          </ClayBadge>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{chapter.name}</h1>
          <Link
            to={`/formulas/${chapter.id}`}
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#D8AE70',
              textDecoration: 'none',
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid rgba(216, 174, 112, 0.35)',
              whiteSpace: 'nowrap',
            }}
          >
            View Formulas
          </Link>
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
          {chapter.masteredTopics}/{chapter.totalTopics} topics mastered &middot; {chapter.completionPct}% overall &middot; Requires 2 correct PYQs per topic
        </div>
        <div className="clay-progress-track" style={{ marginTop: 14 }}>
          <div className="clay-progress-fill" style={{ width: `${chapter.completionPct}%`, background: 'var(--accent-violet)' }} />
        </div>
      </ClayCard>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {chapter.topics.map((t) => (
          <Link key={t.id} to={`/syllabus/topic/${t.id}`} style={{ textDecoration: 'none' }}>
            <ClayCard interactive padding="18px">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 260px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>{t.name}</span>
                    <ClayBadge
                      tone={
                        t.progress.status === 'MASTERED'
                          ? 'mint'
                          : t.progress.status === 'REVISION_REQUIRED'
                            ? 'terracotta'
                            : t.progress.status === 'PRACTICING'
                              ? 'intermediate'
                              : 'neutral'
                      }
                    >
                      {t.progress.status === 'REVISION_REQUIRED' ? 'Needs revision' : t.progress.status.replace('_', ' ')}
                    </ClayBadge>
                  </div>
                  {t.learningObjective && (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {t.learningObjective}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                    Subtopics: {t.subtopics.join(', ')}
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                    {t.progress.questionsAttempted} Q attempted &middot; {t.progress.accuracyPct}% accuracy &middot;{' '}
                    {Math.round(t.progress.timeSpentSeconds / 60)} min studied
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ChevronRight size={18} color="var(--text-secondary)" />
                </div>
              </div>
            </ClayCard>
          </Link>
        ))}
      </div>
    </div>
  );
}
