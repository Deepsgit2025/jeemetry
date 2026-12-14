import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, HelpCircle, Image as ImageIcon, Plus, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

interface DoubtItem {
  id: string;
  subject_label: string;
  chapter_label: string;
  topic_label: string;
  description: string;
  attachment_data: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'UNRESOLVED' | 'WORKING_ON_IT' | 'RESOLVED';
  resolution_notes: string;
  resolved_at: string | null;
  created_at: string;
}

export function DoubtsPage() {
  const [doubts, setDoubts] = useState<DoubtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DoubtItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [subjectLabel, setSubjectLabel] = useState('Physics');
  const [chapterLabel, setChapterLabel] = useState('');
  const [topicLabel, setTopicLabel] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentData, setAttachmentData] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [status, setStatus] = useState<'UNRESOLVED' | 'WORKING_ON_IT' | 'RESOLVED'>('UNRESOLVED');
  const [resolutionNotes, setResolutionNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ doubts: DoubtItem[] }>('/workspace/doubts');
      setDoubts(res.doubts ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setSubjectLabel('Physics');
    setChapterLabel('');
    setTopicLabel('');
    setDescription('');
    setAttachmentData('');
    setPriority('MEDIUM');
    setStatus('UNRESOLVED');
    setResolutionNotes('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (d: DoubtItem) => {
    setEditing(d);
    setSubjectLabel(d.subject_label);
    setChapterLabel(d.chapter_label);
    setTopicLabel(d.topic_label);
    setDescription(d.description);
    setAttachmentData(d.attachment_data);
    setPriority(d.priority);
    setStatus(d.status);
    setResolutionNotes(d.resolution_notes);
    setError('');
    setModalOpen(true);
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      setError('Image attachment must be under 400 KB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAttachmentData(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (ev: FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        subjectLabel,
        chapterLabel,
        topicLabel,
        description,
        attachmentData,
        priority,
        status,
        resolutionNotes,
      };
      if (editing) {
        await apiFetch(`/workspace/doubts/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/workspace/doubts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save doubt');
    } finally {
      setSaving(false);
    }
  };

  const quickResolve = async (d: DoubtItem) => {
    await apiFetch(`/workspace/doubts/${d.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'RESOLVED' }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/doubts/${id}`, { method: 'DELETE' });
    await load();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doubts.filter((d) => {
      if (subjectFilter !== 'ALL' && d.subject_label !== subjectFilter) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (!q) return true;
      return `${d.subject_label} ${d.chapter_label} ${d.topic_label} ${d.description} ${d.resolution_notes}`
        .toLowerCase()
        .includes(q);
    });
  }, [doubts, search, subjectFilter, statusFilter]);

  const unresolvedList = filtered.filter((d) => d.status !== 'RESOLVED');
  const resolvedList = filtered.filter((d) => d.status === 'RESOLVED');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Doubt Tracker</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Capture unresolved questions, track resolution explanations, and review solved doubts.
          </p>
        </div>
        <ClayButton magnetic onClick={openCreate}>
          <Plus size={16} /> Log Doubt
        </ClayButton>
      </div>

      {/* Filters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
          <input
            className="clay-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search doubts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="clay-select" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
          <option value="ALL">All Subjects</option>
          <option value="Physics">Physics</option>
          <option value="Chemistry">Chemistry</option>
          <option value="Mathematics">Mathematics</option>
        </select>
        <select className="clay-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="UNRESOLVED">Unresolved</option>
          <option value="WORKING_ON_IT">Working On It</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {/* Unresolved Section */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={18} color="var(--accent-coral)" />
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Pending &amp; Unresolved Doubts</h2>
          </div>
          <ClayBadge tone={unresolvedList.length > 0 ? 'coral' : 'mint'}>
            {unresolvedList.length} pending
          </ClayBadge>
        </div>

        {loading ? (
          <div style={{ height: 80, opacity: 0.5 }} />
        ) : unresolvedList.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            No unresolved doubts right now. Log any tricky concept or PYQ you want to revisit.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {unresolvedList.map((d) => (
              <div key={d.id} className="clay-inset" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <ClayBadge tone="sage">{d.subject_label}</ClayBadge>
                    {d.chapter_label && <ClayBadge tone="neutral">{d.chapter_label}</ClayBadge>}
                    <ClayBadge tone={d.priority === 'HIGH' ? 'coral' : 'neutral'}>{d.priority}</ClayBadge>
                    <ClayBadge tone={d.status === 'WORKING_ON_IT' ? 'gold' : 'coral'}>
                      {d.status === 'WORKING_ON_IT' ? 'Working On It' : 'Unresolved'}
                    </ClayBadge>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <ClayButton variant="mint" onClick={() => void quickResolve(d)} style={{ padding: '5px 10px', fontSize: 12 }}>
                      <CheckCircle2 size={13} /> Resolve
                    </ClayButton>
                    <ClayButton variant="ghost" onClick={() => openEdit(d)} style={{ padding: '5px 10px', fontSize: 12 }}>
                      Edit
                    </ClayButton>
                    <ClayButton variant="ghost" onClick={() => void handleDelete(d.id)} style={{ padding: '5px 8px' }}>
                      <Trash2 size={13} color="var(--accent-coral)" />
                    </ClayButton>
                  </div>
                </div>
                <p style={{ fontSize: 14, marginTop: 10, whiteSpace: 'pre-wrap' }}>{d.description}</p>
                {d.attachment_data && (
                  <img
                    src={d.attachment_data}
                    alt="Doubt attachment"
                    style={{ marginTop: 10, maxWidth: '100%', maxHeight: 220, borderRadius: 10, border: '1px solid var(--border-subtle)' }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </ClayCard>

      {/* Resolved Section */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle size={18} color="var(--accent-mint)" />
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Resolved Doubts Archive</h2>
          </div>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{resolvedList.length} resolved</span>
        </div>

        {resolvedList.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Resolved doubts and their explanations will appear here.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {resolvedList.map((d) => (
              <div key={d.id} className="clay-inset" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <ClayBadge tone="mint">Resolved</ClayBadge>
                    <ClayBadge tone="neutral">{d.subject_label}</ClayBadge>
                    {d.chapter_label && <ClayBadge tone="neutral">{d.chapter_label}</ClayBadge>}
                  </div>
                  <ClayButton variant="ghost" onClick={() => openEdit(d)} style={{ padding: '5px 10px', fontSize: 12 }}>
                    View / Edit
                  </ClayButton>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8 }}>{d.description}</div>
                {d.resolution_notes && (
                  <div style={{ fontSize: 13, color: 'var(--accent-mint)', marginTop: 6 }}>
                    Resolution: {d.resolution_notes}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </ClayCard>

      <ResponsiveModal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Update Doubt' : 'Log New Doubt'} maxWidth={520}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <select className="clay-select" value={subjectLabel} onChange={(e) => setSubjectLabel(e.target.value)}>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
            </select>
            <select className="clay-select" value={priority} onChange={(e) => setPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}>
              <option value="LOW">Low Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="HIGH">High Priority</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input className="clay-input" placeholder="Chapter (e.g. Electrostatics)" value={chapterLabel} onChange={(e) => setChapterLabel(e.target.value)} />
            <input className="clay-input" placeholder="Topic (optional)" value={topicLabel} onChange={(e) => setTopicLabel(e.target.value)} />
          </div>
          <textarea
            className="clay-textarea"
            rows={3}
            required
            placeholder="Describe the exact doubt or question..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <select className="clay-select" value={status} onChange={(e) => setStatus(e.target.value as 'UNRESOLVED' | 'WORKING_ON_IT' | 'RESOLVED')}>
            <option value="UNRESOLVED">Unresolved</option>
            <option value="WORKING_ON_IT">Working On It</option>
            <option value="RESOLVED">Resolved</option>
          </select>
          <textarea
            className="clay-textarea"
            rows={2}
            placeholder="Resolution explanation (when resolved)..."
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
          />
          <label className="clay-inset" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
            <ImageIcon size={16} color="var(--accent-primary)" />
            <span>{attachmentData ? 'Image attached (click to replace)' : 'Attach question image (max 400KB)'}</span>
            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
          </label>
          {error && <div style={{ fontSize: 12, color: 'var(--accent-coral)' }}>{error}</div>}
          <ClayButton type="submit" disabled={saving}>
            {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Doubt'}
          </ClayButton>
        </form>
      </ResponsiveModal>
    </div>
  );
}
