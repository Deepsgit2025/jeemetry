import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Lock, LogOut, Megaphone, Plus, Trash2, Users } from 'lucide-react';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import type { Advertisement } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  xp: number;
  streak_days: number;
  created_at: string;
}

export function AdminVaultPage() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem('jee_admin_key') || '');
  const [unlocked, setUnlocked] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState('');

  const [tab, setTab] = useState<'ADS' | 'USERS'>('ADS');
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);

  // Ad Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ctaText, setCtaText] = useState('Explore');
  const [destinationUrl, setDestinationUrl] = useState('https://');
  const [imageUrl, setImageUrl] = useState('');
  const [placement, setPlacement] = useState<'DASHBOARD_CARD' | 'SECONDARY_BANNER'>('DASHBOARD_CARD');
  const [isActive, setIsActive] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [adNotice, setAdNotice] = useState('');

  const adminFetch = useCallback(
    async <T,>(path: string, options: RequestInit = {}, keyOverride?: string): Promise<T> => {
      const k = keyOverride ?? adminKey;
      const res = await fetch(`${API_BASE}/admin${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': k,
          ...(options.headers || {}),
        },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Admin API requires a live backend server.');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Admin request failed');
      return data as T;
    },
    [adminKey],
  );

  const loadAll = useCallback(
    async (keyOverride?: string) => {
      const [adsRes, usersRes] = await Promise.all([
        adminFetch<{ ads: Advertisement[] }>('/ads', {}, keyOverride),
        adminFetch<{ users: AdminUser[] }>('/users', {}, keyOverride),
      ]);
      setAds(adsRes.ads ?? []);
      setUsers(usersRes.users ?? []);
    },
    [adminFetch],
  );

  useEffect(() => {
    if (!adminKey) return;
    loadAll(adminKey)
      .then(() => setUnlocked(true))
      .catch(() => {
        sessionStorage.removeItem('jee_admin_key');
        setAdminKey('');
        setUnlocked(false);
      });
  }, [adminKey, loadAll]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminFetch<{ ok: boolean }>(
        '/verify-key',
        { method: 'POST', body: JSON.stringify({ key: keyInput }) },
        keyInput,
      );
      sessionStorage.setItem('jee_admin_key', keyInput);
      setAdminKey(keyInput);
      setUnlocked(true);
      await loadAll(keyInput);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin key');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCtaText('Explore');
    setDestinationUrl('https://');
    setImageUrl('');
    setPlacement('DASHBOARD_CARD');
    setIsActive(true);
    setStartDate('');
    setEndDate('');
  };

  const startEdit = (ad: Advertisement) => {
    setEditingId(ad.id);
    setTitle(ad.title);
    setDescription(ad.description);
    setCtaText(ad.cta_text);
    setDestinationUrl(ad.destination_url);
    setImageUrl(ad.image_url || '');
    setPlacement(ad.placement);
    setIsActive(Boolean(ad.is_active));
    setStartDate(ad.start_date || '');
    setEndDate(ad.end_date || '');
  };

  const handleSaveAd = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setAdNotice('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        ctaText: ctaText.trim(),
        destinationUrl: destinationUrl.trim(),
        imageUrl: imageUrl.trim(),
        placement,
        isActive,
        startDate: startDate || null,
        endDate: endDate || null,
      };
      if (editingId) {
        await adminFetch(`/ads/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setAdNotice('Advertisement updated.');
      } else {
        await adminFetch('/ads', { method: 'POST', body: JSON.stringify(payload) });
        setAdNotice('Advertisement created.');
      }
      resetForm();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save advertisement');
    }
  };

  const toggleAd = async (ad: Advertisement) => {
    await adminFetch(`/ads/${ad.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !ad.is_active }),
    });
    await loadAll();
  };

  const deleteAd = async (id: string) => {
    await adminFetch(`/ads/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  if (!unlocked) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: '#000000' }}>
        <ClayCard style={{ maxWidth: 420, width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <Lock size={20} color="#FFFFFF" />
            <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0, color: '#FFFFFF' }}>
              JEEMETRY Admin Console
            </h1>
          </div>
          <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 0 }}>
            Authorized administrators only. Enter the server admin secret key.
          </p>
          {error && <div style={{ color: '#D77B7B', fontSize: 13, marginBottom: 12 }}>{error}</div>}
          <form onSubmit={(e) => void handleUnlock(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              className="clay-input"
              type="password"
              required
              placeholder="Admin secret key"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
            <ClayButton type="submit">Unlock Console</ClayButton>
          </form>
        </ClayCard>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#000000', padding: '28px 20px' }}>
      <div style={{ maxWidth: 1040, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
              JEEMETRY Admin Console
            </h1>
            <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
              Manage sponsored advertisements and view registered student accounts.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ClayButton variant={tab === 'ADS' ? 'primary' : 'secondary'} onClick={() => setTab('ADS')}>
              <Megaphone size={15} /> Advertisements
            </ClayButton>
            <ClayButton variant={tab === 'USERS' ? 'primary' : 'secondary'} onClick={() => setTab('USERS')}>
              <Users size={15} /> Students ({users.length})
            </ClayButton>
            <ClayButton
              variant="ghost"
              onClick={() => {
                sessionStorage.removeItem('jee_admin_key');
                setUnlocked(false);
                setAdminKey('');
              }}
            >
              <LogOut size={15} /> Lock
            </ClayButton>
          </div>
        </div>

        {error && <div style={{ color: '#D9534F', fontSize: 13, fontWeight: 600 }}>{error}</div>}
        {adNotice && <div style={{ color: '#34845C', fontSize: 13, fontWeight: 600 }}>{adNotice}</div>}

        {tab === 'ADS' ? (
          <>
            <ClayCard>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 14 }}>
                {editingId ? 'Edit Advertisement' : 'Create Advertisement'}
              </h2>
              <form onSubmit={(e) => void handleSaveAd(e)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Title</label>
                  <input className="clay-input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ad headline" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>CTA Text</label>
                  <input className="clay-input" required value={ctaText} onChange={(e) => setCtaText(e.target.value)} placeholder="Explore MyBooksX" />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Description</label>
                  <input className="clay-input" required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short sponsored description" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Destination URL (https://)</label>
                  <input className="clay-input" type="url" required value={destinationUrl} onChange={(e) => setDestinationUrl(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Image URL (Optional)</label>
                  <input className="clay-input" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Placement</label>
                  <select className="clay-select" value={placement} onChange={(e) => setPlacement(e.target.value as typeof placement)}>
                    <option value="DASHBOARD_CARD">Dashboard Sponsored Card</option>
                    <option value="SECONDARY_BANNER">Secondary Page Banner</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Start Date (Optional)</label>
                  <input className="clay-input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>End Date (Optional)</label>
                  <input className="clay-input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input id="ad-active" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  <label htmlFor="ad-active" style={{ fontSize: 13, fontWeight: 600 }}>Active</label>
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10 }}>
                  <ClayButton type="submit">
                    <Plus size={15} /> {editingId ? 'Save Changes' : 'Add Advertisement'}
                  </ClayButton>
                  {editingId && (
                    <ClayButton type="button" variant="ghost" onClick={resetForm}>
                      Cancel Edit
                    </ClayButton>
                  )}
                </div>
              </form>
            </ClayCard>

            <ClayCard>
              <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 14 }}>
                Configured Advertisements ({ads.length})
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {ads.map((ad) => (
                  <div
                    key={ad.id}
                    style={{
                      padding: 16,
                      borderRadius: 12,
                      border: '1px solid #262626',
                      background: '#0A0A0A',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, fontSize: 15 }}>{ad.title}</span>
                        <ClayBadge tone={ad.is_active ? 'mint' : 'neutral'}>
                          {ad.is_active ? 'Active' : 'Disabled'}
                        </ClayBadge>
                        <ClayBadge tone="teal">{ad.placement}</ClayBadge>
                      </div>
                      <div style={{ fontSize: 13, color: '#B3B3B3' }}>{ad.description}</div>
                      <div style={{ fontSize: 12, color: '#FFFFFF', marginTop: 4 }}>{ad.destination_url}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <ClayButton variant="secondary" onClick={() => void toggleAd(ad)}>
                        {ad.is_active ? 'Disable' : 'Enable'}
                      </ClayButton>
                      <ClayButton variant="ghost" onClick={() => startEdit(ad)}>
                        <Edit3 size={14} />
                      </ClayButton>
                      <ClayButton variant="coral" onClick={() => void deleteAd(ad.id)}>
                        <Trash2 size={14} />
                      </ClayButton>
                    </div>
                  </div>
                ))}
              </div>
            </ClayCard>
          </>
        ) : (
          <ClayCard>
            <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 14 }}>
              Registered Students ({users.length})
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {users.map((u) => (
                <div
                  key={u.id}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid #262626',
                    background: '#0A0A0A',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <strong>{u.full_name || 'Student'}</strong> — <span style={{ color: '#B3B3B3' }}>{u.email}</span>
                  </div>
                  <div style={{ color: '#B3B3B3' }}>
                    {u.xp} XP • {u.streak_days}d streak
                  </div>
                </div>
              ))}
            </div>
          </ClayCard>
        )}
      </div>
    </div>
  );
}
