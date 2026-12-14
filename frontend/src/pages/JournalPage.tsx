import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookMarked, Calendar, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

interface JournalEntry {
  id: string;
  entry_date: string;
  studied: string;
  understood: string;
  difficulties: string;
  learnings: string;
  next_day_notes: string;
  prompt_question: string;
  created_at: string;
  updated_at: string;
}

const PROMPTS = [
  'What did you improve today?',
  'Which concept finally clicked for you?',
  'What mistake will you avoid tomorrow?',
  'What was your most focused study block today?',
];

export function JournalPage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [saving, setSaving] = useState(false);

  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [studied, setStudied] = useState('');
  const [understood, setUnderstood] = useState('');
  const [difficulties, setDifficulties] = useState('');
  const [learnings, setLearnings] = useState('');
  const [nextDayNotes, setNextDayNotes] = useState('');

  const todayPrompt = useMemo(() => PROMPTS[new Date().getDate() % PROMPTS.length], []);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ entries: JournalEntry[] }>('/workspace/journal');
      setEntries(res.entries ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setEntryDate(new Date().toISOString().slice(0, 10));
    setStudied('');
    setUnderstood('');
    setDifficulties('');
    setLearnings('');
    setNextDayNotes('');
    setModalOpen(true);
  };

  const openEdit = (e: JournalEntry) => {
    setEditing(e);
    setEntryDate(e.entry_date);
    setStudied(e.studied);
    setUnderstood(e.understood);
    setDifficulties(e.difficulties);
    setLearnings(e.learnings);
    setNextDayNotes(e.next_day_notes);
    setModalOpen(true);
  };

  const handleSave = async (ev: FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    try {
      const payload = {
        entryDate,
        studied,
        understood,
        difficulties,
        learnings,
        nextDayNotes,
        promptQuestion: todayPrompt,
      };
      if (editing) {
        await apiFetch(`/workspace/journal/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/workspace/journal', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/journal/${id}`, { method: 'DELETE' });
    await load();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (dateFilter && e.entry_date !== dateFilter) return false;
      if (!q) return true;
      return `${e.studied} ${e.understood} ${e.difficulties} ${e.learnings} ${e.next_day_notes}`
        .toLowerCase()
        .includes(q);
    });
  }, [entries, search, dateFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Personal Study Journal</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Reflect on what you studied, understood, and want to focus on tomorrow.
          </p>
        </div>
        <ClayButton magnetic onClick={openCreate}>
          <Plus size={16} /> New Journal Entry
        </ClayButton>
      </div>

      {/* Daily Writing Prompt */}
      <ClayCard spotlight padding="16px 20px" style={{ background: 'var(--bg-elevated)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookMarked size={18} color="var(--accent-primary)" />
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Optional Reflection Prompt
              </div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{todayPrompt}</div>
            </div>
          </div>
          <ClayButton variant="ghost" onClick={openCreate} style={{ padding: '7px 12px', fontSize: 12 }}>
            Write Today&apos;s Reflection
          </ClayButton>
        </div>
      </ClayCard>

      {/* Search & Date Filter */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 10 }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
          <input
            className="clay-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search journal history..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <input
          type="date"
          className="clay-input"
          style={{ width: 165 }}
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by date"
        />
      </div>

      {/* Timeline */}
      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : filtered.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>No journal entries yet</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
            Record a reflection whenever it helps you organize your thoughts.
          </p>
        </ClayCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map((entry) => (
            <ClayCard key={entry.id} interactive>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ClayBadge tone="sage">
                    <Calendar size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    {entry.entry_date}
                  </ClayBadge>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{entry.prompt_question}</span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <ClayButton variant="ghost" onClick={() => openEdit(entry)} style={{ padding: '6px 10px', fontSize: 12 }}>
                    <Edit3 size={13} /> Edit
                  </ClayButton>
                  <ClayButton variant="ghost" onClick={() => void handleDelete(entry.id)} style={{ padding: '6px 10px', fontSize: 12 }}>
                    <Trash2 size={13} color="var(--accent-coral)" />
                  </ClayButton>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                {entry.studied && (
                  <div className="clay-inset" style={{ padding: 12 }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>What Was Studied</div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{entry.studied}</div>
                  </div>
                )}
                {entry.understood && (
                  <div className="clay-inset" style={{ padding: 12 }}>
                    <div style={{ fontSize: 11, color: 'var(--accent-mint)', marginBottom: 4 }}>Understood Well</div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{entry.understood}</div>
                  </div>
                )}
                {entry.difficulties && (
                  <div className="clay-inset" style={{ padding: 12 }}>
                    <div style={{ fontSize: 11, color: 'var(--accent-coral)', marginBottom: 4 }}>Difficulties Faced</div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{entry.difficulties}</div>
                  </div>
                )}
                {entry.learnings && (
                  <div className="clay-inset" style={{ padding: 12 }}>
                    <div style={{ fontSize: 11, color: 'var(--accent-primary)', marginBottom: 4 }}>Important Learnings</div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{entry.learnings}</div>
                  </div>
                )}
                {entry.next_day_notes && (
                  <div className="clay-inset" style={{ padding: 12 }}>
                    <div style={{ fontSize: 11, color: 'var(--accent-gold)', marginBottom: 4 }}>Notes for Next Day</div>
                    <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{entry.next_day_notes}</div>
                  </div>
                )}
              </div>
            </ClayCard>
          ))}
        </div>
      )}

      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Journal Entry' : 'New Study Journal Entry'}
        maxWidth={560}
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Date</label>
            <input type="date" className="clay-input" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} required />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>What did you study?</label>
            <textarea className="clay-textarea" rows={2} value={studied} onChange={(e) => setStudied(e.target.value)} placeholder="Chapters, lectures, problem sets..." />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>What did you understand clearly?</label>
            <textarea className="clay-textarea" rows={2} value={understood} onChange={(e) => setUnderstood(e.target.value)} placeholder="Concepts that clicked..." />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Difficulties faced</label>
            <textarea className="clay-textarea" rows={2} value={difficulties} onChange={(e) => setDifficulties(e.target.value)} placeholder="Tricky derivations or question types..." />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Important learnings</label>
            <textarea className="clay-textarea" rows={2} value={learnings} onChange={(e) => setLearnings(e.target.value)} placeholder="Key takeaways..." />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Notes for tomorrow</label>
            <textarea className="clay-textarea" rows={2} value={nextDayNotes} onChange={(e) => setNextDayNotes(e.target.value)} placeholder="First thing to revise or solve next..." />
          </div>
          <ClayButton type="submit" disabled={saving}>
            {saving ? 'Saving...' : editing ? 'Update Entry' : 'Save Entry'}
          </ClayButton>
        </form>
      </ResponsiveModal>
    </div>
  );
}
