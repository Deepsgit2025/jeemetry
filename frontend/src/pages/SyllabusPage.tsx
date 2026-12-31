import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Play, Search } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge, type BadgeTone } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import type { Subject, TopicStatus } from '../types';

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

  const filteredChapters = useMemo(() => {
    if (!currentSubject) return [];
    const q = search.trim().toLowerCase();
    const list = currentSubject.chapters
      .map((ch) => {
        const topics = ch.topics.filter((t) => {
          const matchesStatus = statusFilter === 'ALL' || t.progress.status === statusFilter;
          const matchesSearch =
            !q || ch.name.toLowerCase().includes(q) || t.name.toLowerCase().includes(q);
          return matchesStatus && matchesSearch;
        });
        return { ...ch, topics };
      })
      .filter((ch) => ch.topics.length > 0);

    if (sortBy === 'COMPLETION_ASC') return [...list].sort((a, b) => a.completionPct - b.completionPct);
    if (sortBy === 'COMPLETION_DESC') return [...list].sort((a, b) => b.completionPct - a.completionPct);
    return list;
  }, [currentSubject, search, statusFilter, sortBy]);

  if (loading) {
    return <div className="clay-card" style={{ height: 140, opacity: 0.5 }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Subject Tabs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        {subjects.map((sub) => (
          <ClayButton
            key={sub.id}
            variant={sub.id === activeSubjectId ? 'primary' : 'ghost'}
            onClick={() => setActiveSubjectId(sub.id)}
            style={{ minHeight: 40, fontSize: 12, padding: '0 6px' }}
          >
            {sub.code === 'MAT' ? 'Maths' : sub.name}
          </ClayButton>
        ))}
      </div>

      {/* Single-line controls: Search | Topic Status | Sort */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 0.9fr)',
          gap: 6,
          alignItems: 'center',
        }}
      >
        <div style={{ position: 'relative', minWidth: 0 }}>
          <Search
            size={14}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
          />
          <input
            className="clay-input"
            aria-label="Search chapters"
            style={{ paddingLeft: 30, paddingRight: 8, fontSize: 12, minHeight: 40 }}
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="clay-select"
          aria-label="Topic Status"
          style={{ fontSize: 12, padding: '0 8px', minHeight: 40 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TopicStatus)}
        >
          <option value="ALL">Status</option>
          <option value="NOT_STARTED">Not Started</option>
          <option value="LEARNING">Learning</option>
          <option value="PRACTICING">Practicing</option>
          <option value="MASTERED">Mastered</option>
        </select>

        <select
          className="clay-select"
          aria-label="Sort chapters"
          style={{ fontSize: 12, padding: '0 8px', minHeight: 40 }}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
        >
          <option value="ORDER">Sort</option>
          <option value="COMPLETION_ASC">Low %</option>
          <option value="COMPLETION_DESC">High %</option>
        </select>
      </div>

      {/* Compact Chapter Rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {filteredChapters.map((ch) => {
          const diff = ch.difficulty || 'MEDIUM';
          const firstTopicId = ch.topics[0]?.id;
          return (
            <ClayCard key={ch.id} style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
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
                    {ch.name}
                  </span>
                  <ClayBadge tone={getDifficultyTone(diff)}>{diff[0] + diff.slice(1).toLowerCase()}</ClayBadge>
                </div>

                <Link
                  to={firstTopicId ? `/syllabus/topic/${firstTopicId}` : `/syllabus/chapter/${ch.id}`}
                  style={{ textDecoration: 'none', flexShrink: 0 }}
                >
                  <ClayButton style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}>
                    <Play size={11} /> Start
                  </ClayButton>
                </Link>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {ch.completionPct}% complete
                </span>
                <Link
                  to={`/formulas/${ch.id}`}
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#D8AE70',
                    textDecoration: 'none',
                    padding: '2px 8px',
                    borderRadius: 6,
                    border: '1px solid rgba(216, 174, 112, 0.35)',
                  }}
                >
                  View Formulas
                </Link>
              </div>
            </ClayCard>
          );
        })}
      </div>
    </div>
  );
}
