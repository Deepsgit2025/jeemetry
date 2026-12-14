import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertOctagon, CheckCircle2, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

type MistakeCategory = 'CONCEPTUAL' | 'CALCULATION' | 'SILLY' | 'TIME_MANAGEMENT';

interface MistakeEntry {
  id: string;
  question_ref: string;
  subject_label: string;
  chapter_label: string;
  topic_label: string;
  category: MistakeCategory;
  reason: string;
  personal_notes: string;
  is_resolved: number;
  reattempt_count: number;
  last_reattempted_at: string | null;
  created_at: string;
}

interface CategoryStat {
  category: MistakeCategory;
  count: number;
  unresolvedCount: number;
}

const CAT_LABEL: Record<MistakeCategory, string> = {
  CONCEPTUAL: 'Conceptual',
  CALCULATION: 'Calculation',
  SILLY: 'Silly Mistake',
  TIME_MANAGEMENT: 'Time Management',
};

export function MistakesPage() {
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [questionRef, setQuestionRef] = useState('');
  const [subjectLabel, setSubjectLabel] = useState('Physics');
  const [chapterLabel, setChapterLabel] = useState('');
  const [topicLabel, setTopicLabel] = useState('');
  const [category, setCategory] = useState<MistakeCategory>('CONCEPTUAL');
  const [reason, setReason] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ mistakes: MistakeEntry[]; categoryBreakdown: CategoryStat[] }>('/workspace/mistakes');
      setMistakes(res.mistakes ?? []);
      setCategories(res.categoryBreakdown ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/workspace/mistakes', {
      method: 'POST',
      body: JSON.stringify({
        questionRef,
        subjectLabel,
        chapterLabel,
        topicLabel,
        category,
        reason,
        personalNotes,
      }),
    });
    setModalOpen(false);
    setQuestionRef('');
    setChapterLabel('');
    setTopicLabel('');
    setReason('');
    setPersonalNotes('');
    await load();
  };

  const toggleResolved = async (m: MistakeEntry) => {
    await apiFetch(`/workspace/mistakes/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isResolved: !m.is_resolved }),
    });
    await load();
  };

  const logReattempt = async (id: string) => {
    await apiFetch(`/workspace/mistakes/${id}/reattempt`, { method: 'POST' });
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/mistakes/${id}`, { method: 'DELETE' });
    await load();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mistakes.filter((m) => {
      if (catFilter !== 'ALL' && m.category !== catFilter) return false;
      if (!q) return true;
      return `${m.question_ref} ${m.subject_label} ${m.chapter_label} ${m.topic_label} ${m.reason} ${m.personal_notes}`
        .toLowerCase()
        .includes(q);
    });
  }, [mistakes, search, catFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Mistake Notebook</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Categorize wrong questions, track repeated patterns, and reattempt until resolved.
          </p>
        </div>
        <ClayButton magnetic onClick={() => setModalOpen(true)}>
          <Plus size={16} /> Log Mistake
        </ClayButton>
      </div>

      {/* Frequent Mistake Categories Dashboard */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
        {categories.map((c) => (
          <ClayCard key={c.category} padding="14px 16px" interactive onClick={() => setCatFilter(catFilter === c.category ? 'ALL' : c.category)} style={{ cursor: 'pointer', borderColor: catFilter === c.category ? 'var(--accent-primary)' : undefined }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{CAT_LABEL[c.category]}</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{c.count}</div>
            <div style={{ fontSize: 11, color: c.unresolvedCount > 0 ? 'var(--accent-coral)' : 'var(--accent-mint)' }}>
              {c.unresolvedCount} unresolved
            </div>
          </ClayCard>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 10 }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
          <input className="clay-input" style={{ paddingLeft: 36 }} placeholder="Search saved mistakes..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="clay-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="ALL">All Categories</option>
          <option value="CONCEPTUAL">Conceptual</option>
          <option value="CALCULATION">Calculation</option>
          <option value="SILLY">Silly Mistake</option>
          <option value="TIME_MANAGEMENT">Time Management</option>
        </select>
      </div>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : filtered.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <AlertOctagon size={28} color="var(--accent-primary)" style={{ marginBottom: 8 }} />
          <div style={{ fontSize: 16, fontWeight: 600 }}>No mistakes logged yet</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Save tricky wrong questions here so you never repeat the same mistake on exam day.
          </p>
        </ClayCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((m) => (
            <ClayCard key={m.id} padding="16px">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <ClayBadge tone="sage">{m.subject_label}</ClayBadge>
                  <ClayBadge tone={m.category === 'CONCEPTUAL' ? 'coral' : 'gold'}>{CAT_LABEL[m.category]}</ClayBadge>
                  <ClayBadge tone={m.is_resolved ? 'mint' : 'neutral'}>
                    {m.is_resolved ? 'Resolved' : 'Needs Review'}
                  </ClayBadge>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Reattempts: {m.reattempt_count}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <ClayButton variant="ghost" onClick={() => void logReattempt(m.id)} style={{ padding: '5px 10px', fontSize: 12 }}>
                    <RotateCcw size={12} /> Reattempt
                  </ClayButton>
                  <ClayButton variant={m.is_resolved ? 'ghost' : 'mint'} onClick={() => void toggleResolved(m)} style={{ padding: '5px 10px', fontSize: 12 }}>
                    <CheckCircle2 size={12} /> {m.is_resolved ? 'Reopen' : 'Resolve'}
                  </ClayButton>
                  <ClayButton variant="ghost" onClick={() => void handleDelete(m.id)} style={{ padding: '5px 8px' }}>
                    <Trash2 size={13} color="var(--accent-coral)" />
                  </ClayButton>
                </div>
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 8 }}>{m.question_ref}</div>
              {(m.chapter_label || m.topic_label) && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {[m.chapter_label, m.topic_label].filter(Boolean).join(' · ')}
                </div>
              )}
              {m.reason && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>Reason: {m.reason}</div>}
              {m.personal_notes && (
                <div className="clay-inset" style={{ padding: 10, fontSize: 12, marginTop: 8 }}>
                  {m.personal_notes}
                </div>
              )}
            </ClayCard>
          ))}
        </div>
      )}

      <ResponsiveModal open={modalOpen} onClose={() => setModalOpen(false)} title="Save Mistake to Notebook" maxWidth={500}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="clay-input" required placeholder="Question reference (e.g. JEE Main 2024 Rotational Q4)" value={questionRef} onChange={(e) => setQuestionRef(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select className="clay-select" value={subjectLabel} onChange={(e) => setSubjectLabel(e.target.value)}>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>
            <select className="clay-select" value={category} onChange={(e) => setCategory(e.target.value as MistakeCategory)}>
              <option value="CONCEPTUAL">Conceptual</option>
              <option value="CALCULATION">Calculation</option>
              <option value="SILLY">Silly Mistake</option>
              <option value="TIME_MANAGEMENT">Time Management</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input className="clay-input" placeholder="Chapter" value={chapterLabel} onChange={(e) => setChapterLabel(e.target.value)} />
            <input className="clay-input" placeholder="Topic" value={topicLabel} onChange={(e) => setTopicLabel(e.target.value)} />
          </div>
          <textarea className="clay-textarea" rows={2} placeholder="Why did the mistake happen?" value={reason} onChange={(e) => setReason(e.target.value)} />
          <textarea className="clay-textarea" rows={2} placeholder="Personal takeaway / formula note..." value={personalNotes} onChange={(e) => setPersonalNotes(e.target.value)} />
          <ClayButton type="submit">Save Mistake</ClayButton>
        </form>
      </ResponsiveModal>
    </div>
  );
}
