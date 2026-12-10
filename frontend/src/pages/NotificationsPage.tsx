import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  kind: string;
  is_read: number;
  created_at: string;
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const res = await apiFetch<{ notifications: NotificationRow[] }>('/rewards/notifications');
    setItems(res.notifications);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const markAllRead = async () => {
    await apiFetch('/rewards/notifications/read-all', { method: 'POST' });
    await load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800 }}>Notifications</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Achievement unlocks, study reminders, and account updates.
          </p>
        </div>
        <ClayButton variant="ghost" onClick={() => void markAllRead()}>
          <CheckCheck size={16} /> Mark All Read
        </ClayButton>
      </div>

      {loading ? (
        <div style={{ color: 'var(--text-secondary)' }}>Loading notifications...</div>
      ) : items.length === 0 ? (
        <ClayCard>
          <p style={{ color: 'var(--text-secondary)' }}>You are all caught up.</p>
        </ClayCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((n) => (
            <ClayCard key={n.id} padding="16px" style={{ opacity: n.is_read ? 0.72 : 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Bell size={16} color={n.is_read ? 'var(--text-muted)' : 'var(--accent-gold)'} />
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{n.title}</span>
                </div>
                <ClayBadge tone={n.is_read ? 'neutral' : 'violet'}>{n.kind}</ClayBadge>
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>{n.body}</p>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                {new Date(n.created_at).toLocaleString()}
              </div>
            </ClayCard>
          ))}
        </div>
      )}
    </div>
  );
}
