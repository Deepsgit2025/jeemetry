import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { ResponsiveModal } from '../components/ui/MotionPrimitives';

interface ReminderItem {
  id: string;
  title: string;
  category: 'DOUBT' | 'REVISION' | 'TASK' | 'MOCK_TEST' | 'DEADLINE' | 'GOAL';
  remind_at: string;
  repeat_rule: 'NONE' | 'DAILY' | 'WEEKLY';
  status: 'PENDING' | 'COMPLETED' | 'SNOOZED';
  snoozed_until: string | null;
  notes: string;
}

export function RemindersPage() {
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ReminderItem['category']>('REVISION');
  const [remindAt, setRemindAt] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [repeatRule, setRepeatRule] = useState<ReminderItem['repeat_rule']>('NONE');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ reminders: ReminderItem[] }>('/workspace/reminders');
      setReminders(res.reminders ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const requestNotifPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/workspace/reminders', {
      method: 'POST',
      body: JSON.stringify({ title, category, remindAt, repeatRule, notes }),
    });
    setModalOpen(false);
    setTitle('');
    setNotes('');
    await load();
  };

  const completeReminder = async (id: string) => {
    await apiFetch(`/workspace/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    await load();
  };

  const snoozeReminder = async (id: string) => {
    const next = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16);
    await apiFetch(`/workspace/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'SNOOZED', remindAt: next, snoozedUntil: next }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/workspace/reminders/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800 }}>Smart Reminder Centre</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Schedule revision, doubt follow-ups, mock tests, and study deadlines.
          </p>
        </div>
        <ClayButton magnetic onClick={() => setModalOpen(true)}>
          <Plus size={16} /> New Reminder
        </ClayButton>
      </div>

      {/* Explicit Notification Preference */}
      <ClayCard padding="14px 18px" style={{ background: 'var(--bg-elevated)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Bell size={18} color="var(--accent-primary)" />
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Browser Notification Permission</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Status: {notifPermission === 'granted' ? 'Enabled by you' : notifPermission === 'denied' ? 'Blocked in browser settings' : notifPermission === 'unsupported' ? 'Not supported on this device' : 'Not requested yet'}
              </div>
            </div>
          </div>
          {notifPermission === 'default' && (
            <ClayButton variant="ghost" onClick={() => void requestNotifPermission()} style={{ padding: '6px 12px', fontSize: 12 }}>
              Enable Alerts
            </ClayButton>
          )}
        </div>
      </ClayCard>

      {loading ? (
        <div className="clay-card" style={{ height: 140, opacity: 0.6 }} />
      ) : reminders.length === 0 ? (
        <ClayCard style={{ textAlign: 'center', padding: '36px 20px' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>No reminders scheduled</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Create reminders for pending doubts, spaced revision, or upcoming mock tests.
          </p>
        </ClayCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {reminders.map((r) => (
            <ClayCard key={r.id} padding="14px 16px">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                    <ClayBadge tone="sage">{r.category}</ClayBadge>
                    <ClayBadge tone={r.status === 'COMPLETED' ? 'mint' : r.status === 'SNOOZED' ? 'gold' : 'neutral'}>
                      {r.status}
                    </ClayBadge>
                    {r.repeat_rule !== 'NONE' && <ClayBadge tone="neutral">{r.repeat_rule}</ClayBadge>}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, textDecoration: r.status === 'COMPLETED' ? 'line-through' : 'none' }}>
                    {r.title}
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {new Date(r.remind_at).toLocaleString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {r.status !== 'COMPLETED' && (
                    <>
                      <ClayButton variant="mint" onClick={() => void completeReminder(r.id)} style={{ padding: '5px 10px', fontSize: 12 }}>
                        <CheckCircle2 size={13} /> Done
                      </ClayButton>
                      <ClayButton variant="ghost" onClick={() => void snoozeReminder(r.id)} style={{ padding: '5px 10px', fontSize: 12 }}>
                        <Clock size={13} /> +1h
                      </ClayButton>
                    </>
                  )}
                  <ClayButton variant="ghost" onClick={() => void handleDelete(r.id)} style={{ padding: '5px 8px' }}>
                    <Trash2 size={13} color="var(--accent-coral)" />
                  </ClayButton>
                </div>
              </div>
            </ClayCard>
          ))}
        </div>
      )}

      <ResponsiveModal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Reminder" maxWidth={460}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="clay-input" required placeholder="Reminder title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select className="clay-select" value={category} onChange={(e) => setCategory(e.target.value as ReminderItem['category'])}>
              <option value="REVISION">Revision Session</option>
              <option value="DOUBT">Pending Doubt</option>
              <option value="TASK">Incomplete Task</option>
              <option value="MOCK_TEST">Mock Test</option>
              <option value="DEADLINE">Study Deadline</option>
              <option value="GOAL">Personal Goal</option>
            </select>
            <select className="clay-select" value={repeatRule} onChange={(e) => setRepeatRule(e.target.value as ReminderItem['repeat_rule'])}>
              <option value="NONE">One-time</option>
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
            </select>
          </div>
          <input type="datetime-local" className="clay-input" required value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
          <textarea className="clay-textarea" rows={2} placeholder="Notes (optional)..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          <ClayButton type="submit">Save Reminder</ClayButton>
        </form>
      </ResponsiveModal>
    </div>
  );
}
