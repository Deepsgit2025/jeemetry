import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Play, Search } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge, type BadgeTone } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import type { Chapter, Subject } from '../types';

function getDifficultyTone(diff?: string): BadgeTone {
  if (diff === 'EASY') return 'mint';
  if (diff === 'HARD') return 'coral';
  return 'intermediate';
}

function getChapterStatusKey(ch: Chapter): string {
  if (ch.totalTopics > 0 && ch.masteredTopics === ch.totalTopics) return 'COMPLETED';
  if (ch.completionPct > 0 || ch.topics.some((t) => t.progress.status !== 'NOT_STARTED')) return 'IN_PROGRESS';
  return 'NOT_STARTED';
}

export function ChaptersPage() {
  const [searchParams] = useSearchParams();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectFilter] = useState<string>(searchParams.get('subject') ?? 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'ORDER' | 'PROGRESS_ASC' | 'PROGRESS_DESC'>('ORDER');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>('/syllabus')
      .then((res) => setSubjects(res.subjects ?? []))
      .finally(() => setLoading(false));
  }, []);

  const allChapters = useMemo(
    () =>
      subjects.flatMap((s) =>
        s.chapters.map((ch) => ({
          ...ch,
          subjectName: s.name,
          subjectCode: s.code,
        })),
      ),
    [subjects],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allChapters.filter((ch) => {
      if (subjectFilter !== 'ALL' && ch.subjectId !== subjectFilter) return false;
      if (statusFilter !== 'ALL' && getChapterStatusKey(ch) !== statusFilter) return false;
      if (q && !ch.name.toLowerCase().includes(q) && !ch.topics.some((t) => t.name.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
    if (sortBy === 'PROGRESS_ASC') return [...list].sort((a, b) => a.completionPct - b.completionPct);
    if (sortBy === 'PROGRESS_DESC') return [...list].sort((a, b) => b.completionPct - a.completionPct);
    return list;
  }, [allChapters, subjectFilter, statusFilter, sortBy, search]);

  if (loading) {
    return <div className="clay-card" style={{ height: 140, opacity: 0.5 }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Single-line Controls: Search | Topic Status | Sort */}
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
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">Status</option>
          <option value="NOT_STARTED">Not Started</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
        </select>

        <select
          className="clay-select"
          aria-label="Sort chapters"
          style={{ fontSize: 12, padding: '0 8px', minHeight: 40 }}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
        >
          <option value="ORDER">Sort</option>
          <option value="PROGRESS_ASC">Low %</option>
          <option value="PROGRESS_DESC">High %</option>
        </select>
      </div>

      {/* Compact Chapter Rows */}
      {filtered.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>No chapters match.</div>
        </ClayCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {filtered.map((ch) => {
            const firstTopicId = ch.topics[0]?.id;
            const diff = ch.difficulty || 'MEDIUM';
            return (
              <ClayCard key={ch.id} style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {/* Same line: Chapter Name | Difficulty | Start */}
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

                {/* Compact footer: progress + corner View Formulas button */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {ch.subjectCode} · {ch.completionPct}%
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
      )}
    </div>
  );
}
