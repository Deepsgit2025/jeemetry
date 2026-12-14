import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ExternalLink, FileText, FolderOpen, Link2, Plus, Search, Trash2, Upload, Video } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

interface MaterialItem {
  id: string;
  title: string;
  subject_label: string;
  chapter_label: string;
  topic_label: string;
  resource_type: 'PDF' | 'NOTE' | 'LINK' | 'VIDEO' | 'DOCUMENT';
  url_or_ref: string;
  file_name: string;
  file_mime: string;
  file_size: number;
  file_data: string;
  description: string;
  created_at: string;
}

export function LibraryPage() {
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<MaterialItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [subjectLabel, setSubjectLabel] = useState('Physics');
  const [chapterLabel, setChapterLabel] = useState('');
  const [topicLabel, setTopicLabel] = useState('');
  const [resourceType, setResourceType] = useState<MaterialItem['resource_type']>('LINK');
  const [urlOrRef, setUrlOrRef] = useState('');
  const [description, setDescription] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileMime, setFileMime] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [fileData, setFileData] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ materials: MaterialItem[] }>('/workspace/materials');
      setMaterials(res.materials ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      setError('File size must be under 500 KB for fast offline & cloud storage. For larger PDFs, save a reference link instead.');
      return;
    }
    setError('');
    setFileName(file.name);
    setFileMime(file.type || 'application/octet-stream');
    setFileSize(file.size);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setFileData(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (ev: FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/workspace/materials', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subjectLabel,
          chapterLabel,
          topicLabel,
          resourceType,
          urlOrRef,
          fileName,
          fileMime,
          fileSize,
          fileData,
          description,
        }),
      });
      setModalOpen(false);
      setTitle('');
      setChapterLabel('');
      setTopicLabel('');
      setUrlOrRef('');
      setDescription('');
      setFileName('');
      setFileMime('');
      setFileSize(0);
      setFileData('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save resource');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/materials/${id}`, { method: 'DELETE' });
    await load();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (subjectFilter !== 'ALL' && m.subject_label !== subjectFilter) return false;
      if (!q) return true;
      return `${m.title} ${m.subject_label} ${m.chapter_label} ${m.topic_label} ${m.description}`
        .toLowerCase()
        .includes(q);
    });
  }, [materials, search, subjectFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Study Material Library</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Organize chapter-wise PDFs, video lectures, reference links, and study notes.
          </p>
        </div>
        <ClayButton magnetic onClick={() => setModalOpen(true)}>
          <Plus size={16} /> Add Resource
        </ClayButton>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 10 }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
          <input
            className="clay-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search materials by title, chapter, or topic..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="clay-select" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
          <option value="ALL">All Subjects</option>
          <option value="Physics">Physics</option>
          <option value="Chemistry">Chemistry</option>
          <option value="Mathematics">Mathematics</option>
          <option value="General">General</option>
        </select>
      </div>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : filtered.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <FolderOpen size={28} color="var(--accent-primary)" style={{ marginBottom: 8 }} />
          <div style={{ fontSize: 16, fontWeight: 600 }}>Your study library is empty</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Save lecture links, formula sheets, or compact PDFs (up to 500 KB) by chapter.
          </p>
        </ClayCard>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
          {filtered.map((m) => {
            const Icon = m.resource_type === 'VIDEO' ? Video : m.resource_type === 'LINK' ? Link2 : FileText;
            return (
              <ClayCard key={m.id} interactive style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <ClayBadge tone="sage">{m.subject_label}</ClayBadge>
                    <ClayBadge tone="neutral">{m.resource_type}</ClayBadge>
                  </div>
                  <Icon size={16} color="var(--accent-primary)" />
                </div>

                <div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{m.title}</div>
                  {(m.chapter_label || m.topic_label) && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {[m.chapter_label, m.topic_label].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  {m.description && (
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>{m.description}</p>
                  )}
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--border-soft)' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {m.url_or_ref && (
                      <a href={m.url_or_ref} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                        <ClayButton variant="ghost" style={{ padding: '5px 10px', fontSize: 12 }}>
                          <ExternalLink size={12} /> Open
                        </ClayButton>
                      </a>
                    )}
                    {m.file_data && (
                      <ClayButton variant="ghost" onClick={() => setPreviewItem(m)} style={{ padding: '5px 10px', fontSize: 12 }}>
                        Preview
                      </ClayButton>
                    )}
                  </div>
                  <ClayButton variant="ghost" onClick={() => void handleDelete(m.id)} style={{ padding: '5px 8px' }}>
                    <Trash2 size={13} color="var(--accent-coral)" />
                  </ClayButton>
                </div>
              </ClayCard>
            );
          })}
        </div>
      )}

      <ResponsiveModal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Study Material" maxWidth={520}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input className="clay-input" required placeholder="Resource title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <select className="clay-select" value={subjectLabel} onChange={(e) => setSubjectLabel(e.target.value)}>
              <option value="Physics">Physics</option>
              <option value="Chemistry">Chemistry</option>
              <option value="Mathematics">Mathematics</option>
              <option value="General">General</option>
            </select>
            <select className="clay-select" value={resourceType} onChange={(e) => setResourceType(e.target.value as MaterialItem['resource_type'])}>
              <option value="LINK">Reference Link</option>
              <option value="VIDEO">Video Lecture</option>
              <option value="PDF">PDF Document</option>
              <option value="NOTE">Notes</option>
              <option value="DOCUMENT">Document</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input className="clay-input" placeholder="Chapter (optional)" value={chapterLabel} onChange={(e) => setChapterLabel(e.target.value)} />
            <input className="clay-input" placeholder="Topic (optional)" value={topicLabel} onChange={(e) => setTopicLabel(e.target.value)} />
          </div>
          <input className="clay-input" type="url" placeholder="URL (optional, https://...)" value={urlOrRef} onChange={(e) => setUrlOrRef(e.target.value)} />
          <label className="clay-inset" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
            <Upload size={16} color="var(--accent-primary)" />
            <span>{fileName ? `${fileName} (${Math.round(fileSize / 1024)} KB)` : 'Or attach file (PDF/Image/Text, max 500 KB)'}</span>
            <input type="file" accept=".pdf,.txt,.md,image/*" onChange={handleFile} style={{ display: 'none' }} />
          </label>
          <textarea className="clay-textarea" rows={2} placeholder="Short description..." value={description} onChange={(e) => setDescription(e.target.value)} />
          {error && <div style={{ fontSize: 12, color: 'var(--accent-coral)' }}>{error}</div>}
          <ClayButton type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save to Library'}
          </ClayButton>
        </form>
      </ResponsiveModal>

      <ResponsiveModal open={Boolean(previewItem)} onClose={() => setPreviewItem(null)} title={previewItem?.title ?? 'Preview'} maxWidth={640}>
        {previewItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {previewItem.file_mime.startsWith('image/') ? (
              <img src={previewItem.file_data} alt={previewItem.title} style={{ maxWidth: '100%', borderRadius: 10 }} />
            ) : previewItem.file_mime === 'application/pdf' ? (
              <iframe src={previewItem.file_data} title={previewItem.title} style={{ width: '100%', height: 420, border: '1px solid var(--border-subtle)', borderRadius: 10 }} />
            ) : (
              <a href={previewItem.file_data} download={previewItem.file_name || 'resource'} className="clay-btn clay-btn-primary">
                Download {previewItem.file_name}
              </a>
            )}
          </div>
        )}
      </ResponsiveModal>
    </div>
  );
}
