import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronDown, ChevronUp, ExternalLink, FileEdit, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';
import { CHAPTER_SHORT_NOTES } from '../data/chapterShortNotes';

interface TopicNoteItem {
  id: string;
  topic_id: string;
  subject_label: string;
  topic_label: string;
  title: string;
  content_markdown: string;
  formulas: string;
  examples: string;
  observations: string;
  updated_at: string;
}

export function NotesPage() {
  const [tab, setTab] = useState<'CHAPTERS' | 'PERSONAL'>('CHAPTERS');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | 'PHY' | 'CHE' | 'MAT'>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(['phy-units']));
  const [notes, setNotes] = useState<TopicNoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeNote, setActiveNote] = useState<TopicNoteItem | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ notes: TopicNoteItem[] }>('/workspace/notes');
      setNotes(res.notes ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleExpand = (chapterId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const handleSave = async () => {
    if (!activeNote) return;
    setSaving(true);
    try {
      await apiFetch(`/workspace/notes/topic/${activeNote.topic_id}`, {
        method: 'PUT',
        body: JSON.stringify({
          subjectLabel: activeNote.subject_label,
          topicLabel: activeNote.topic_label,
          title: activeNote.title,
          contentMarkdown: activeNote.content_markdown,
          formulas: activeNote.formulas,
          examples: activeNote.examples,
          observations: activeNote.observations,
        }),
      });
      setActiveNote(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/notes/${id}`, { method: 'DELETE' });
    await load();
  };

  const filteredChapters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CHAPTER_SHORT_NOTES.filter((c) => {
      if (subjectFilter !== 'ALL' && c.subjectCode !== subjectFilter) return false;
      if (!q) return true;
      return `${c.chapterName} ${c.subjectCode} ${c.keyFormulas.join(' ')} ${c.coreConcepts.join(' ')} ${c.examTraps.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [subjectFilter, search]);

  const filteredPersonal = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) =>
      `${n.title} ${n.subject_label} ${n.topic_label} ${n.content_markdown} ${n.formulas} ${n.examples} ${n.observations}`
        .toLowerCase()
        .includes(q),
    );
  }, [notes, search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Short Notes ({CHAPTER_SHORT_NOTES.length} Chapters)</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2 }}>
            High-yield formulas, core concepts, and exam traps for every JEE chapter — plus your personal notes.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <ClayButton variant={tab === 'CHAPTERS' ? 'primary' : 'ghost'} onClick={() => setTab('CHAPTERS')} style={{ minHeight: 44 }}>
            <BookOpen size={15} /> Chapter Short Notes (52)
          </ClayButton>
          <ClayButton variant={tab === 'PERSONAL' ? 'primary' : 'ghost'} onClick={() => setTab('PERSONAL')} style={{ minHeight: 44 }}>
            <FileEdit size={15} /> My Notes ({notes.length})
          </ClayButton>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            className="clay-input"
            style={{ paddingLeft: 36 }}
            placeholder={tab === 'CHAPTERS' ? 'Search any chapter or formula...' : 'Search your personal notes...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {tab === 'CHAPTERS' && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([
              ['ALL', 'All'],
              ['PHY', 'Physics'],
              ['CHE', 'Chemistry'],
              ['MAT', 'Maths'],
            ] as const).map(([code, label]) => (
              <ClayButton
                key={code}
                variant={subjectFilter === code ? 'primary' : 'ghost'}
                onClick={() => setSubjectFilter(code)}
                style={{ minHeight: 44, padding: '6px 12px', fontSize: 13 }}
              >
                {label}
              </ClayButton>
            ))}
          </div>
        )}
      </div>

      {tab === 'CHAPTERS' ? (
        filteredChapters.length === 0 ? (
          <ClayCard style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>No chapters match your search</div>
          </ClayCard>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredChapters.map((ch) => {
              const isExpanded = expandedIds.has(ch.chapterId);
              const panelId = `short-note-${ch.chapterId}`;
              return (
                <ClayCard key={ch.chapterId} style={{ padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      onClick={() => toggleExpand(ch.chapterId)}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
                        <ClayBadge tone={ch.subjectCode === 'PHY' ? 'teal' : ch.subjectCode === 'CHE' ? 'mint' : 'gold'}>
                          {ch.subjectCode}
                        </ClayBadge>
                        <span style={{ fontSize: 15, fontWeight: 700 }}>{ch.chapterName}</span>
                      </div>
                      <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, flexShrink: 0 }}>
                        {isExpanded ? 'Hide' : 'Notes'}
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </span>
                    </button>
                  </div>

                  {isExpanded && (
                    <div
                      id={panelId}
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div className="clay-inset" style={{ padding: '10px 12px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-gold)', marginBottom: 4 }}>
                          Key Formulas
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, lineHeight: 1.55 }} className="mono">
                          {ch.keyFormulas.map((f) => (
                            <li key={f}>{f}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="clay-inset" style={{ padding: '10px 12px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-mint)', marginBottom: 4 }}>
                          Core Concepts
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                          {ch.coreConcepts.map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="clay-inset" style={{ padding: '10px 12px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-coral)', marginBottom: 4 }}>
                          Exam Traps
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                          {ch.examTraps.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                        <Link to={`/syllabus/chapter/${ch.chapterId}`} style={{ textDecoration: 'none' }}>
                          <ClayButton variant="ghost" style={{ minHeight: 44, fontSize: 12 }}>
                            Open Chapter
                          </ClayButton>
                        </Link>
                        <Link to={`/pyq?chapter=${ch.chapterId}`} style={{ textDecoration: 'none' }}>
                          <ClayButton style={{ minHeight: 44, fontSize: 12 }}>
                            Practise 5-Set (1E · 1M · 3H) <ExternalLink size={13} />
                          </ClayButton>
                        </Link>
                      </div>
                    </div>
                  )}
                </ClayCard>
              );
            })}
          </div>
        )
      ) : loading ? (
        <div className="clay-card" style={{ height: 120, opacity: 0.6 }} />
      ) : filteredPersonal.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '28px 16px' }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>No personal topic notes saved yet</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, marginBottom: 14 }}>
            Open any topic in Subjects to save your own formulas, examples, and observations.
          </p>
          <Link to="/syllabus" style={{ textDecoration: 'none' }}>
            <ClayButton style={{ minHeight: 44 }}>Browse Subjects</ClayButton>
          </Link>
        </ClayCard>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
          {filteredPersonal.map((n) => (
            <ClayCard key={n.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <ClayBadge tone="sage">{n.subject_label || 'Topic Note'}</ClayBadge>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {new Date(n.updated_at).toLocaleDateString()}
                </span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{n.topic_label || n.title}</div>
              {n.formulas && (
                <div className="clay-inset mono" style={{ padding: '8px 10px', fontSize: 12, color: 'var(--accent-gold)', whiteSpace: 'pre-wrap' }}>
                  {n.formulas}
                </div>
              )}
              {n.content_markdown && (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, whiteSpace: 'pre-wrap' }}>
                  {n.content_markdown.slice(0, 140)}{n.content_markdown.length > 140 ? '...' : ''}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                <ClayButton variant="secondary" onClick={() => setActiveNote(n)} style={{ minHeight: 44, padding: '6px 12px', fontSize: 12 }}>
                  <FileEdit size={13} /> Edit
                </ClayButton>
                <Link to={`/syllabus/topic/${n.topic_id}`} style={{ textDecoration: 'none' }}>
                  <ClayButton variant="ghost" style={{ minHeight: 44, padding: '6px 10px', fontSize: 12 }}>
                    <ExternalLink size={13} /> Topic
                  </ClayButton>
                </Link>
                <ClayButton variant="ghost" onClick={() => void handleDelete(n.id)} style={{ minHeight: 44, marginLeft: 'auto', padding: '6px 10px', color: 'var(--accent-coral)' }}>
                  <Trash2 size={14} />
                </ClayButton>
              </div>
            </ClayCard>
          ))}
        </div>
      )}

      <ResponsiveModal open={Boolean(activeNote)} onClose={() => setActiveNote(null)} title={activeNote?.topic_label || 'Edit Note'} maxWidth={560}>
        {activeNote && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Formulas
              <textarea className="clay-textarea mono" rows={3} value={activeNote.formulas} onChange={(e) => setActiveNote({ ...activeNote, formulas: e.target.value })} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Key Concepts
              <textarea className="clay-textarea" rows={3} value={activeNote.content_markdown} onChange={(e) => setActiveNote({ ...activeNote, content_markdown: e.target.value })} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Examples
              <textarea className="clay-textarea" rows={2} value={activeNote.examples} onChange={(e) => setActiveNote({ ...activeNote, examples: e.target.value })} />
            </label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Observations
              <textarea className="clay-textarea" rows={2} value={activeNote.observations} onChange={(e) => setActiveNote({ ...activeNote, observations: e.target.value })} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <ClayButton variant="ghost" onClick={() => setActiveNote(null)} style={{ minHeight: 44 }}>Cancel</ClayButton>
              <ClayButton onClick={() => void handleSave()} disabled={saving} style={{ minHeight: 44 }}>
                {saving ? 'Saving...' : 'Save Note'}
              </ClayButton>
            </div>
          </div>
        )}
      </ResponsiveModal>
    </div>
  );
}
