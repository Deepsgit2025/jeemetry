import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge, type BadgeTone } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import type { Subject, TopicStatus } from '../types';

const STATUS_LABELS: Record<TopicStatus, string> = {
  NOT_STARTED: 'Not Started',
  LEARNING: 'Learning',
  PRACTICING: 'Practicing',
  REVISION_REQUIRED: 'Revision Required',
  MASTERED: 'Mastered',
};

function getDifficultyTone(diff?: string): BadgeTone {
  if (diff === 'EASY') return 'mint';
  if (diff === 'HARD') return 'coral';
  return 'intermediate';
}

export function SyllabusPage() {
  const [searchParams] = useSearchParams();
  const initialSubject = searchParams.get('subject') ?? 'phy';
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [activeSubjectId, setActiveSubjectId] = useState<string>(initialSubject);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TopicStatus>('ALL');
  const [sortBy, setSortBy] = useState<'ORDER' | 'COMPLETION_ASC' | 'COMPLETION_DESC'>('ORDER');
  const [loading, setLoading] = useState(true);
  const [expandedChapterIds, setExpandedChapterIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>('/syllabus')
      .then((res) => {
        setSubjects(res.subjects);
        if (res.subjects.length > 0 && !res.subjects.some((s) => s.id === activeSubjectId)) {
          setActiveSubjectId(res.subjects[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId) ?? subjects[0];

  useEffect(() => {
    if (currentSubject && currentSubject.chapters.length > 0) {
      setExpandedChapterIds(new Set([currentSubject.chapters[0].id]));
    }
  }, [currentSubject?.id]);

  const toggleChapter = (chapterId: string) => {
    setExpandedChapterIds((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) {
        next.delete(chapterId);
      } else {
        next.add(chapterId);
      }
      return next;
    });
  };

  const filteredChapters = useMemo(() => {
    if (!currentSubject) return [];
    const q = search.trim().toLowerCase();
    const list = currentSubject.chapters
      .map((ch) => {
        const topics = ch.topics.filter((t) => {
          const matchesStatus = statusFilter === 'ALL' || t.progress.status === statusFilter;
          const matchesSearch =
            !q ||
            ch.name.toLowerCase().includes(q) ||
            t.name.toLowerCase().includes(q) ||
            t.subtopics.some((s) => s.toLowerCase().includes(q));
          return matchesStatus && matchesSearch;
        });
        return { ...ch, topics };
      })
      .filter((ch) => ch.topics.length > 0);

    if (sortBy === 'COMPLETION_ASC') {
      list.sort((a, b) => a.completionPct - b.completionPct);
    } else if (sortBy === 'COMPLETION_DESC') {
      list.sort((a, b) => b.completionPct - a.completionPct);
    }
    return list;
  }, [currentSubject, search, statusFilter, sortBy]);

  if (loading) {
    return <div style={{ padding: '40px 0', color: 'var(--text-secondary)' }}>Loading JEE syllabus...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>JEE Syllabus Tracker</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4, marginBottom: 0 }}>
            Verified NTA JEE Main &amp; IIT JEE Advanced hierarchy: Subject &rarr; Chapter &rarr; Topic &rarr; Subtopic.
          </p>
        </div>
        <Link to="/chapters" style={{ textDecoration: 'none' }}>
          <ClayButton variant="secondary" style={{ fontSize: 13 }}>
            Open Chapter Library
          </ClayButton>
        </Link>
      </div>

      {/* Subject Tabs */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {subjects.map((sub) => (
            <ClayButton
              key={sub.id}
              variant={sub.id === activeSubjectId ? 'primary' : 'ghost'}
              onClick={() => setActiveSubjectId(sub.id)}
            >
              <span>{sub.name}</span>
              <ClayBadge tone="neutral">{sub.chapters.length} chapters</ClayBadge>
              <span className="mono" style={{ opacity: 0.85, fontSize: 12 }}>
                {sub.completionPct}%
              </span>
            </ClayButton>
          ))}
        </div>
        {filteredChapters.length > 1 && (
          <ClayButton
            variant="ghost"
            style={{ fontSize: 12, padding: '6px 12px' }}
            onClick={() => {
              const allExpanded = filteredChapters.every((ch) => expandedChapterIds.has(ch.id));
              setExpandedChapterIds(
                allExpanded ? new Set() : new Set(filteredChapters.map((ch) => ch.id)),
              );
            }}
          >
            {filteredChapters.every((ch) => expandedChapterIds.has(ch.id))
              ? 'Collapse All'
              : 'Expand All'}
          </ClayButton>
        )}
      </div>

      {/* Search, Filter, Sort */}
      <ClayCard padding="14px">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 10 }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={16}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              className="clay-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search chapter, topic, subtopic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="clay-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TopicStatus)}
          >
            <option value="ALL">All Topic Statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="clay-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'ORDER' | 'COMPLETION_ASC' | 'COMPLETION_DESC')}
          >
            <option value="ORDER">Sort: Syllabus Order</option>
            <option value="COMPLETION_ASC">Sort: Lowest Completion</option>
            <option value="COMPLETION_DESC">Sort: Highest Completion</option>
          </select>
        </div>
      </ClayCard>

      {/* Chapters List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {filteredChapters.length === 0 ? (
          <ClayCard>
            <p style={{ color: 'var(--text-secondary)' }}>No chapters or topics match your filter.</p>
          </ClayCard>
        ) : (
          filteredChapters.map((ch) => {
            const isExpanded =
              Boolean(search.trim()) ||
              statusFilter !== 'ALL' ||
              expandedChapterIds.has(ch.id);
            return (
              <ClayCard key={ch.id} padding="16px">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: isExpanded ? 12 : 8 }}>
                  <button
                    type="button"
                    onClick={() => toggleChapter(ch.id)}
                    aria-expanded={isExpanded}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: 'inherit',
                      flex: '1 1 200px',
                      minWidth: 0,
                    }}
                  >
                    <span style={{ marginTop: 3, color: 'var(--text-secondary)', flexShrink: 0 }}>
                      {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 16 }}>
                          {ch.name}
                        </span>
                        <ClayBadge tone={ch.weightageTag === 'HIGH' ? 'terracotta' : 'neutral'}>
                          {ch.weightageTag} weightage
                        </ClayBadge>
                        {ch.difficulty && (
                          <ClayBadge tone={getDifficultyTone(ch.difficulty)}>
                            {ch.difficulty}
                          </ClayBadge>
                        )}
                        {ch.classLevel && (
                          <ClayBadge tone="neutral">{ch.classLevel}</ClayBadge>
                        )}
                        {ch.examScope !== 'BOTH' && (
                          <ClayBadge tone="beginner">
                            {ch.examScope === 'JEE_MAIN' ? 'JEE Main Only' : 'JEE Adv Only'}
                          </ClayBadge>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {ch.masteredTopics}/{ch.totalTopics} topics mastered &middot; {ch.completionPct}% complete
                      </div>
                    </div>
                  </button>
                  <Link to={`/syllabus/chapter/${ch.id}`} style={{ textDecoration: 'none' }}>
                    <ClayButton variant="ghost" style={{ padding: '7px 12px', fontSize: 13 }}>
                      Chapter View <ChevronRight size={15} />
                    </ClayButton>
                  </Link>
                </div>

                <div className="clay-progress-track" style={{ height: 7, marginBottom: isExpanded ? 14 : 0 }}>
                  <div
                    className="clay-progress-fill"
                    style={{ width: `${ch.completionPct}%`, background: 'var(--accent-violet)' }}
                  />
                </div>

                {isExpanded && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ch.topics.map((t) => {
                  const tone =
                    t.progress.status === 'MASTERED'
                      ? 'mint'
                      : t.progress.status === 'REVISION_REQUIRED'
                        ? 'coral'
                        : t.progress.status === 'PRACTICING'
                          ? 'gold'
                          : t.progress.status === 'LEARNING'
                            ? 'violet'
                            : 'neutral';
                  return (
                    <Link key={t.id} to={`/syllabus/topic/${t.id}`} style={{ textDecoration: 'none' }}>
                      <div
                        className="clay-inset"
                        style={{
                          padding: '12px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
                            {t.name}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            {t.subtopics.slice(0, 3).join(' · ')}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {t.progress.questionsAttempted > 0 && (
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              {t.progress.accuracyPct}% ({t.progress.questionsAttempted}Q)
                            </span>
                          )}
                          <ClayBadge tone={tone}>{STATUS_LABELS[t.progress.status]}</ClayBadge>
                        </div>
                      </div>
                    </Link>
                  );
                })}
                  </div>
                )}
              </ClayCard>
            );
          })
        )}
      </div>
    </div>
  );
}
