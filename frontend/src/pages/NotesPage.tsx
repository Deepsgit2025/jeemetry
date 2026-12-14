import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, FileEdit, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) =>
      `${n.title} ${n.subject_label} ${n.topic_label} ${n.content_markdown} ${n.formulas} ${n.examples} ${n.observations}`
        .toLowerCase()
        .includes(q),
    );
  }, [notes, search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 27, fontWeight: 800 }}>My Topic Notes</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          All personal formulas, key concepts, examples, and observations linked to your JEE syllabus topics.
        </p>
      </div>

      <div style={{ position: 'relative' }}>
        <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
        <input
          className="clay-input"
          style={{ paddingLeft: 36 }}
          placeholder="Search across all topic notes and formulas..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : filtered.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>No topic notes saved yet</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, marginBottom: 14 }}>
            Open any topic in Subjects to write structured notes, formulas, and examples.
          </p>
          <Link to="/syllabus" style={{ textDecoration: 'none' }}>
            <ClayButton>Browse Subjects</ClayButton>
          </Link>
        </ClayCard>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
          {filtered.map((n) => (
            <ClayCard key={n.id} interactive style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <ClayBadge tone="sage">{n.subject_label || 'Topic Note'}</ClayBadge>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {new Date(n.updated_at).toLocaleDateString()}
                </span>
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{n.title || n.topic_label}</div>
                {n.formulas && (
                  <div className="clay-inset mono" style={{ padding: 8, fontSize: 12, marginTop: 8, whiteSpace: 'pre-wrap' }}>
                    {n.formulas.slice(0, 140)}{n.formulas.length > 140 ? '...' : ''}
                  </div>
                )}
                {n.content_markdown && (
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8, whiteSpace: 'pre-wrap' }}>
                    {n.content_markdown.slice(0, 140)}{n.content_markdown.length > 140 ? '...' : ''}
                  </p>
                )}
              </div>
              <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--border-soft)' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <ClayButton variant="ghost" onClick={() => setActiveNote(n)} style={{ padding: '5px 10px', fontSize: 12 }}>
                    <FileEdit size={12} /> Edit
                  </ClayButton>
                  <Link to={`/syllabus/topic/${n.topic_id}`} style={{ textDecoration: 'none' }}>
                    <ClayButton variant="ghost" style={{ padding: '5px 10px', fontSize: 12 }}>
                      <ExternalLink size={12} /> Topic
                    </ClayButton>
                  </Link>
                </div>
                <ClayButton variant="ghost" onClick={() => void handleDelete(n.id)} style={{ padding: '5px 8px' }}>
                  <Trash2 size={13} color="var(--accent-coral)" />
                </ClayButton>
              </div>
            </ClayCard>
          ))}
        </div>
      )}

      <ResponsiveModal open={Boolean(activeNote)} onClose={() => setActiveNote(null)} title={activeNote?.topic_label ?? 'Edit Note'} maxWidth={580}>
        {activeNote && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea
              className="clay-textarea"
              rows={4}
              placeholder="Key concepts & bullet points..."
              value={activeNote.content_markdown}
              onChange={(e) => setActiveNote({ ...activeNote, content_markdown: e.target.value })}
            />
            <textarea
              className="clay-textarea mono"
              rows={3}
              placeholder="Important formulas..."
              value={activeNote.formulas}
              onChange={(e) => setActiveNote({ ...activeNote, formulas: e.target.value })}
            />
            <textarea
              className="clay-textarea"
              rows={2}
              placeholder="Worked examples..."
              value={activeNote.examples}
              onChange={(e) => setActiveNote({ ...activeNote, examples: e.target.value })}
            />
            <textarea
              className="clay-textarea"
              rows={2}
              placeholder="Personal observations..."
              value={activeNote.observations}
              onChange={(e) => setActiveNote({ ...activeNote, observations: e.target.value })}
            />
            <ClayButton onClick={() => void handleSave()} disabled={saving}>
              {saving ? 'Saving...' : 'Save Note'}
            </ClayButton>
          </div>
        )}
      </ResponsiveModal>
    </div>
  );
}
