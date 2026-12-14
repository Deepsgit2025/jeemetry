import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calendar as CalendarIcon, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

interface ExamEvent {
  id: string;
  title: string;
  event_type: 'JEE_MAIN' | 'JEE_ADVANCED' | 'MOCK_TEST' | 'REVISION' | 'DEADLINE' | 'MILESTONE';
  event_date: string;
  is_verified: number;
  notes: string;
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function CalendarPage() {
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<ExamEvent['event_type']>('JEE_MAIN');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isVerified, setIsVerified] = useState(false);
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ events: ExamEvent[] }>('/workspace/calendar');
      setEvents(res.events ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/workspace/calendar', {
      method: 'POST',
      body: JSON.stringify({ title, eventType, eventDate, isVerified, notes }),
    });
    setModalOpen(false);
    setTitle('');
    setNotes('');
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/calendar/${id}`, { method: 'DELETE' });
    await load();
  };

  const sorted = useMemo(
    () => [...events].sort((a, b) => a.event_date.localeCompare(b.event_date)),
    [events],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Exam Calendar &amp; Countdown</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Track JEE Main, JEE Advanced, mock tests, and personal revision deadlines.
          </p>
        </div>
        <ClayButton magnetic onClick={() => setModalOpen(true)}>
          <Plus size={16} /> Add Exam / Deadline
        </ClayButton>
      </div>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : sorted.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <CalendarIcon size={28} color="var(--accent-primary)" style={{ marginBottom: 8 }} />
          <div style={{ fontSize: 16, fontWeight: 600 }}>No exam dates configured yet</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Add your target JEE Main, JEE Advanced, or mock test dates manually. Official NTA dates are never guessed.
          </p>
        </ClayCard>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 12 }}>
          {sorted.map((ev) => {
            const days = daysUntil(ev.event_date);
            return (
              <ClayCard key={ev.id} interactive style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <ClayBadge tone="sage">{ev.event_type.replace('_', ' ')}</ClayBadge>
                  <ClayBadge tone={ev.is_verified ? 'mint' : 'gold'}>
                    {ev.is_verified ? 'Confirmed' : 'Tentative / Unverified'}
                  </ClayBadge>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{ev.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{ev.event_date}</div>
                  {ev.notes && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>{ev.notes}</p>}
                </div>
                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--border-soft)' }}>
                  <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: days >= 0 ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                    {days > 0 ? `${days} days left` : days === 0 ? 'Today' : `${Math.abs(days)} days ago`}
                  </span>
                  <ClayButton variant="ghost" onClick={() => void handleDelete(ev.id)} style={{ padding: '5px 8px' }}>
                    <Trash2 size={13} color="var(--accent-coral)" />
                  </ClayButton>
                </div>
              </ClayCard>
            );
          })}
        </div>
      )}

      <ResponsiveModal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Exam or Deadline" maxWidth={460}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="clay-input" required placeholder="Event title (e.g. JEE Main Session 1)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select className="clay-select" value={eventType} onChange={(e) => setEventType(e.target.value as ExamEvent['event_type'])}>
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_ADVANCED">JEE Advanced</option>
              <option value="MOCK_TEST">Mock Test</option>
              <option value="REVISION">Revision Deadline</option>
              <option value="DEADLINE">Study Deadline</option>
              <option value="MILESTONE">Milestone</option>
            </select>
            <input type="date" className="clay-input" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </div>
          <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={isVerified} onChange={(e) => setIsVerified(e.target.checked)} />
            Date officially confirmed by NTA / IIT
          </label>
          <textarea className="clay-textarea" rows={2} placeholder="Notes..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          <ClayButton type="submit">Save Event</ClayButton>
        </form>
      </ResponsiveModal>
    </div>
  );
}
