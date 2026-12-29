import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Search } from 'lucide-react';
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

function getExamLabel(scope: string): string {
  if (scope === 'JEE_MAIN') return 'JEE Main Only';
  if (scope === 'JEE_ADVANCED') return 'JEE Advanced Only';
  return 'Main & Advanced';
}

function getChapterStatus(ch: Chapter): { label: string; tone: BadgeTone; filterKey: string } {
  if (ch.totalTopics > 0 && ch.masteredTopics === ch.totalTopics) {
    return { label: 'Completed', tone: 'mint', filterKey: 'COMPLETED' };
  }
  const hasRev = ch.topics.some((t) => t.progress.status === 'REVISION_REQUIRED');
  if (hasRev) {
    return { label: 'Needs revision', tone: 'terracotta', filterKey: 'REVISION' };
  }
  if (ch.completionPct > 0 || ch.topics.some((t) => t.progress.status !== 'NOT_STARTED')) {
    return { label: 'In progress', tone: 'intermediate', filterKey: 'IN_PROGRESS' };
  }
  return { label: 'Not started', tone: 'neutral', filterKey: 'NOT_STARTED' };
}

export function ChaptersPage() {
  const [searchParams] = useSearchParams();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<string>(searchParams.get('subject') ?? 'ALL');
  const [examFilter, setExamFilter] = useState<'ALL' | 'BOTH' | 'JEE_MAIN' | 'JEE_ADVANCED'>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | 'EASY' | 'MEDIUM' | 'HARD'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ subjects: Subject[] }>('/syllabus')
      .then((res) => setSubjects(res.subjects ?? []))
      .finally(() => setLoading(false));
  }, []);

  const allChapters = useMemo(() => {
    return subjects.flatMap((s) =>
      s.chapters.map((ch) => ({
        ...ch,
        subjectName: s.name,
        subjectCode: s.code,
      })),
    );
  }, [subjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allChapters.filter((ch) => {
      if (subjectFilter !== 'ALL' && ch.subjectId !== subjectFilter) return false;
      if (examFilter === 'JEE_MAIN' && ch.examScope === 'JEE_ADVANCED') return false;
      if (examFilter === 'JEE_ADVANCED' && ch.examScope === 'JEE_MAIN') return false;
      if (examFilter === 'BOTH' && ch.examScope !== 'BOTH') return false;
      if (difficultyFilter !== 'ALL' && (ch.difficulty || 'MEDIUM') !== difficultyFilter) return false;
      const st = getChapterStatus(ch);
      if (statusFilter !== 'ALL' && st.filterKey !== statusFilter) return false;
      if (
        q &&
        !ch.name.toLowerCase().includes(q) &&
        !ch.topics.some(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.subtopics.some((sub) => sub.toLowerCase().includes(q)),
        )
      ) {
        return false;
      }
      return true;
    });
  }, [allChapters, subjectFilter, examFilter, difficultyFilter, statusFilter, search]);

  if (loading) {
    return <div className="clay-card" style={{ height: 180 }} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Chapter Library</h1>
            <ClayBadge tone="teal">{allChapters.length} verified chapters</ClayBadge>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            Official NTA JEE Main &amp; IIT JEE Advanced syllabus across Physics, Chemistry, and Mathematics.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {subjects.map((s) => (
            <ClayBadge key={s.id} tone="neutral">
              {s.name}: {s.chapters.length} chapters
            </ClayBadge>
          ))}
        </div>
      </div>

      {/* Filters (One-tap buttons + Search) */}
      <ClayCard padding="16px">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ClayButton
              variant={subjectFilter === 'ALL' ? 'primary' : 'ghost'}
              style={{ padding: '7px 14px', fontSize: 13 }}
              onClick={() => setSubjectFilter('ALL')}
            >
              All Subjects ({allChapters.length})
            </ClayButton>
            {subjects.map((s) => (
              <ClayButton
                key={s.id}
                variant={subjectFilter === s.id ? 'primary' : 'ghost'}
                style={{ padding: '7px 14px', fontSize: 13 }}
                onClick={() => setSubjectFilter(s.id)}
              >
                {s.name} ({s.chapters.length})
              </ClayButton>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="clay-input"
                style={{ paddingLeft: 34 }}
                placeholder="Search chapter or subtopic..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="clay-select"
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value as typeof examFilter)}
            >
              <option value="ALL">All Exams (Main &amp; Advanced)</option>
              <option value="JEE_MAIN">Applicable to JEE Main</option>
              <option value="JEE_ADVANCED">Applicable to JEE Advanced</option>
              <option value="BOTH">Common to Both</option>
            </select>

            <select
              className="clay-select"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as typeof difficultyFilter)}
            >
              <option value="ALL">All Difficulties</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>

            <select
              className="clay-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="NOT_STARTED">Not started</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="REVISION">Needs revision</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
        </div>
      </ClayCard>

      {/* Chapter Cards */}
      {filtered.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: 32 }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>No chapters match your filters</div>
        </ClayCard>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
          {filtered.map((ch) => {
            const st = getChapterStatus(ch);
            return (
              <Link key={ch.id} to={`/syllabus/chapter/${ch.id}`} style={{ textDecoration: 'none' }}>
                <ClayCard interactive style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <BookOpen size={16} color="#FFFFFF" style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF' }}>{ch.name}</span>
                      <ClayBadge tone={st.tone}>{st.label}</ClayBadge>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <ClayBadge tone="neutral">{ch.subjectName}</ClayBadge>
                    <ClayBadge tone={getDifficultyTone(ch.difficulty)}>{ch.difficulty || 'MEDIUM'}</ClayBadge>
                    <ClayBadge tone={ch.examScope === 'BOTH' ? 'teal' : 'advanced'}>
                      {getExamLabel(ch.examScope)}
                    </ClayBadge>
                    {ch.classLevel && <ClayBadge tone="neutral">{ch.classLevel}</ClayBadge>}
                  </div>

                  <div style={{ marginTop: 'auto', paddingTop: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#B3B3B3', marginBottom: 6 }}>
                      <span>{ch.masteredTopics}/{ch.totalTopics} topics verified (2+ PYQs)</span>
                      <span className="mono" style={{ fontWeight: 700, color: '#FFFFFF' }}>{ch.completionPct}%</span>
                    </div>
                    <div className="clay-progress-track" style={{ height: 6 }}>
                      <div className="clay-progress-fill" style={{ width: `${ch.completionPct}%`, background: '#FFFFFF' }} />
                    </div>
                  </div>
                </ClayCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
