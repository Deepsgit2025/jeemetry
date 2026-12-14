import { useState, type ChangeEvent } from 'react';
import { Download, FileSpreadsheet, FileText, ShieldAlert, Upload } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}

export function BackupExportPage() {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [pendingImport, setPendingImport] = useState<Record<string, unknown> | null>(null);

  const exportJson = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await apiFetch<Record<string, unknown>>('/workspace/export');
      downloadBlob(`jeemetry-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
      setStatusMsg('Full JSON backup downloaded.');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async (section: 'tasks' | 'journalEntries' | 'doubts' | 'topicProgress') => {
    setBusy(true);
    setError('');
    try {
      const data = await apiFetch<Record<string, Array<Record<string, unknown>>>>('/workspace/export');
      const rows = data[section] ?? [];
      if (rows.length === 0) {
        setStatusMsg(`No records found in ${section} yet.`);
        return;
      }
      downloadBlob(`jeemetry-${section}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows), 'text/csv');
      setStatusMsg(`Exported ${rows.length} rows to CSV.`);
    } finally {
      setBusy(false);
    }
  };

  const exportJournalMarkdown = async () => {
    setBusy(true);
    try {
      const data = await apiFetch<{ journalEntries?: Array<Record<string, string>> }>('/workspace/export');
      const entries = data.journalEntries ?? [];
      const md = entries
        .map(
          (e) =>
            `## ${e.entry_date}\n**Studied:** ${e.studied}\n**Understood:** ${e.understood}\n**Difficulties:** ${e.difficulties}\n**Learnings:** ${e.learnings}\n**Next Day:** ${e.next_day_notes}\n`,
        )
        .join('\n---\n\n');
      downloadBlob(`jeemetry-journal-${new Date().toISOString().slice(0, 10)}.md`, md || '# Study Journal\nNo entries yet.', 'text/markdown');
      setStatusMsg('Study journal downloaded as Markdown.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object' || !parsed.version) {
          setError('Invalid backup JSON file: missing version field.');
          return;
        }
        setPendingImport(parsed);
      } catch {
        setError('Unable to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ message: string }>('/workspace/import', {
        method: 'POST',
        body: JSON.stringify(pendingImport),
      });
      setStatusMsg(res.message);
      setPendingImport(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 820 }}>
      <div>
        <h1 style={{ fontSize: 27, fontWeight: 800 }}>Progress Export &amp; Backup</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Download your personal JEE preparation records, study journal, and CSV reports.
        </p>
      </div>

      <ClayCard>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Export Personal Data</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ClayButton magnetic disabled={busy} onClick={() => void exportJson()}>
            <Download size={15} /> Full JSON Backup
          </ClayButton>
          <ClayButton variant="ghost" disabled={busy} onClick={() => void exportJournalMarkdown()}>
            <FileText size={15} /> Study Journal (.md)
          </ClayButton>
          <ClayButton variant="ghost" disabled={busy} onClick={() => void exportCsv('tasks')}>
            <FileSpreadsheet size={15} /> Tasks CSV
          </ClayButton>
          <ClayButton variant="ghost" disabled={busy} onClick={() => void exportCsv('doubts')}>
            <FileSpreadsheet size={15} /> Doubts CSV
          </ClayButton>
          <ClayButton variant="ghost" disabled={busy} onClick={() => void exportCsv('topicProgress')}>
            <FileSpreadsheet size={15} /> Syllabus Progress CSV
          </ClayButton>
        </div>
      </ClayCard>

      <ClayCard>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>Restore From Backup</h2>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          Safely import a previously exported Jeemetry JSON backup. Existing records are never overwritten.
        </p>
        <label className="clay-btn clay-btn-ghost" style={{ cursor: 'pointer', display: 'inline-flex' }}>
          <Upload size={15} /> Select Backup JSON
          <input type="file" accept=".json,application/json" onChange={handleImportFile} style={{ display: 'none' }} />
        </label>
      </ClayCard>

      {statusMsg && <div style={{ fontSize: 13, color: 'var(--accent-mint)' }}>{statusMsg}</div>}
      {error && <div style={{ fontSize: 13, color: 'var(--accent-coral)' }}>{error}</div>}

      <ResponsiveModal open={Boolean(pendingImport)} onClose={() => setPendingImport(null)} title="Confirm Safe Restore" maxWidth={440}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <ShieldAlert size={20} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              This will restore missing journal entries, doubts, and exam events from your backup file without overwriting any existing records.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <ClayButton variant="ghost" onClick={() => setPendingImport(null)}>Cancel</ClayButton>
            <ClayButton disabled={busy} onClick={() => void confirmImport()}>
              {busy ? 'Restoring...' : 'Confirm Restore'}
            </ClayButton>
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
}
