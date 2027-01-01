import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  Edit3,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import type { Advertisement } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface AdminStats {
  totalUsers: number;
  googleUsers: number;
  activeSessions: number;
  totalLogins: number;
  totalPyqAttempts: number;
  totalTasks: number;
  totalFocusHours: number;
}

interface AdminUser {
  id: string;
  email: string;
  google_sub: string | null;
  full_name: string | null;
  exam_track: string | null;
  target_year: number | null;
  daily_hours: number | null;
  streak_days: number;
  active_sessions: number;
  last_login_at: string | null;
  last_device_name: string | null;
  questions_attempted: number;
  tasks_completed: number;
  focus_minutes: number;
  created_at: string;
}

interface AdminSession {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  device_name: string;
  device_id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export function AdminVaultPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem('jee_admin_token') || '');
  const [unlocked, setUnlocked] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<'USERS' | 'LOGINS' | 'ADS'>('USERS');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [search, setSearch] = useState('');

  // Ad Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ctaText, setCtaText] = useState('Explore');
  const [destinationUrl, setDestinationUrl] = useState('https://');
  const [imageUrl, setImageUrl] = useState('');
  const [placement, setPlacement] = useState<'DASHBOARD_CARD' | 'SECONDARY_BANNER'>('DASHBOARD_CARD');
  const [isActive, setIsActive] = useState(true);
  const [adNotice, setAdNotice] = useState('');

  const adminFetch = useCallback(
    async <T,>(path: string, options: RequestInit = {}, tokenOverride?: string): Promise<T> => {
      const t = tokenOverride ?? token;
      const res = await fetch(`${API_BASE}/admin${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${t}`,
          ...(options.headers || {}),
        },
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('Admin panel requires a connected live backend server (VITE_API_URL).');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Admin request failed');
      return data as T;
    },
    [token],
  );

  const loadAll = useCallback(
    async (tokenOverride?: string) => {
      const [statsRes, usersRes, sessRes, adsRes] = await Promise.all([
        adminFetch<AdminStats>('/stats', {}, tokenOverride),
        adminFetch<{ users: AdminUser[] }>('/users', {}, tokenOverride),
        adminFetch<{ sessions: AdminSession[] }>('/sessions', {}, tokenOverride),
        adminFetch<{ ads: Advertisement[] }>('/ads', {}, tokenOverride),
      ]);
      setStats(statsRes);
      setUsers(usersRes.users ?? []);
      setSessions(sessRes.sessions ?? []);
      setAds(adsRes.ads ?? []);
    },
    [adminFetch],
  );

  useEffect(() => {
    if (!token) return;
    loadAll(token)
      .then(() => setUnlocked(true))
      .catch(() => {
        sessionStorage.removeItem('jee_admin_token');
        setToken('');
        setUnlocked(false);
      });
  }, [token, loadAll]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('Admin panel requires a connected live backend server.');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid admin ID or password');
      sessionStorage.setItem('jee_admin_token', data.token);
      setToken(data.token);
      setPassword('');
      await loadAll(data.token);
      setUnlocked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('jee_admin_token');
    setToken('');
    setUnlocked(false);
  };

  const revokeSession = async (sessionId: string) => {
    await adminFetch(`/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' });
    await loadAll();
  };

  const handleSaveAd = async (e: FormEvent) => {
    e.preventDefault();
    setAdNotice('');
    const payload = {
      title: title.trim(),
      description: description.trim(),
      ctaText: ctaText.trim() || 'Explore',
      destinationUrl: destinationUrl.trim(),
      imageUrl: imageUrl.trim(),
      placement,
      isActive,
    };
    if (editingId) {
      await adminFetch(`/ads/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      setAdNotice('Advertisement updated.');
    } else {
      await adminFetch('/ads', { method: 'POST', body: JSON.stringify(payload) });
      setAdNotice('Advertisement created.');
    }
    setEditingId(null);
    setTitle('');
    setDescription('');
    setDestinationUrl('https://');
    setImageUrl('');
    await loadAll();
  };

  const deleteAd = async (id: string) => {
    await adminFetch(`/ads/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => `${u.full_name || ''} ${u.email}`.toLowerCase().includes(q));
  }, [users, search]);

  if (!unlocked) {
    return (
      <div
        style={{
          minHeight: '100svh',
          background: '#000000',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <ClayCard style={{ width: '100%', maxWidth: 380, padding: '26px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <Lock size={20} color="#D8AE70" />
            <div>
              <h1 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>Admin Vault</h1>
              <p style={{ fontSize: 12, color: '#888888', margin: 0 }}>Protected administrator access</p>
            </div>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ fontSize: 12, color: '#B3B3B3', display: 'flex', flexDirection: 'column', gap: 5 }}>
              Admin ID
              <input
                className="clay-input"
                required
                autoComplete="username"
                placeholder="Enter Admin ID"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <label style={{ fontSize: 12, color: '#B3B3B3', display: 'flex', flexDirection: 'column', gap: 5 }}>
              Password
              <input
                type="password"
                className="clay-input"
                required
                autoComplete="current-password"
                placeholder="Enter strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && <div style={{ fontSize: 12, color: '#F87171', fontWeight: 600 }}>{error}</div>}
            <ClayButton type="submit" fullWidth disabled={busy} style={{ minHeight: 44, marginTop: 4 }}>
              {busy ? 'Verifying...' : 'Sign In to Admin Panel'}
            </ClayButton>
          </form>
        </ClayCard>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100svh', background: '#000000', color: '#FFFFFF', padding: '18px 16px 40px' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>JEEMETRY Admin Panel</h1>
            <p style={{ fontSize: 12, color: '#888888', margin: '2px 0 0' }}>
              Live user logins, active sessions, activity stats &amp; sponsored ads
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ClayButton variant="secondary" onClick={() => void loadAll()} style={{ minHeight: 40, fontSize: 12 }}>
              <RefreshCw size={14} /> Refresh
            </ClayButton>
            <ClayButton variant="ghost" onClick={handleLogout} style={{ minHeight: 40, fontSize: 12, color: '#F87171' }}>
              <LogOut size={14} /> Logout
            </ClayButton>
          </div>
        </div>

        {/* KPI Cards */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            {[
              { label: 'Total Users', value: stats.totalUsers },
              { label: 'Google Accounts', value: stats.googleUsers },
              { label: 'Active Sessions', value: stats.activeSessions },
              { label: 'Total Logins', value: stats.totalLogins },
              { label: 'PYQ Attempts', value: stats.totalPyqAttempts },
              { label: 'Tasks Created', value: stats.totalTasks },
              { label: 'Focus Hours', value: `${stats.totalFocusHours}h` },
            ].map((k) => (
              <ClayCard key={k.label} style={{ padding: '12px 14px' }}>
                <div style={{ fontSize: 11, color: '#888888' }}>{k.label}</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{k.value}</div>
              </ClayCard>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ClayButton variant={tab === 'USERS' ? 'primary' : 'ghost'} onClick={() => setTab('USERS')} style={{ minHeight: 40, fontSize: 13 }}>
            <Users size={15} /> Users ({users.length})
          </ClayButton>
          <ClayButton variant={tab === 'LOGINS' ? 'primary' : 'ghost'} onClick={() => setTab('LOGINS')} style={{ minHeight: 40, fontSize: 13 }}>
            <Activity size={15} /> Login History ({sessions.length})
          </ClayButton>
          <ClayButton variant={tab === 'ADS' ? 'primary' : 'ghost'} onClick={() => setTab('ADS')} style={{ minHeight: 40, fontSize: 13 }}>
            <Megaphone size={15} /> Ads ({ads.length})
          </ClayButton>
        </div>

        {/* USERS TAB */}
        {tab === 'USERS' && (
          <ClayCard style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} color="#7A7A7A" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="clay-input"
                style={{ paddingLeft: 34 }}
                placeholder="Search users by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 720 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: '#888888', borderBottom: '1px solid #262626' }}>
                    <th style={{ padding: '8px 10px' }}>Student</th>
                    <th style={{ padding: '8px 10px' }}>Auth</th>
                    <th style={{ padding: '8px 10px' }}>Status</th>
                    <th style={{ padding: '8px 10px' }}>Last Login</th>
                    <th style={{ padding: '8px 10px' }}>PYQs</th>
                    <th style={{ padding: '8px 10px' }}>Tasks</th>
                    <th style={{ padding: '8px 10px' }}>Focus</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id} style={{ borderBottom: '1px solid #1C1C1C' }}>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 600 }}>{u.full_name || 'Student'}</div>
                        <div style={{ fontSize: 11, color: '#888888' }}>{u.email}</div>
                      </td>
                      <td style={{ padding: '10px' }}>
                        <ClayBadge tone={u.google_sub ? 'mint' : 'neutral'}>
                          {u.google_sub ? 'Google' : 'Local'}
                        </ClayBadge>
                      </td>
                      <td style={{ padding: '10px' }}>
                        <ClayBadge tone={u.active_sessions > 0 ? 'mint' : 'neutral'}>
                          {u.active_sessions > 0 ? 'Active' : 'Offline'}
                        </ClayBadge>
                      </td>
                      <td style={{ padding: '10px', fontSize: 12, color: '#B3B3B3' }}>
                        {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}
                        {u.last_device_name && (
                          <div style={{ fontSize: 11, color: '#666666' }}>{u.last_device_name}</div>
                        )}
                      </td>
                      <td className="mono" style={{ padding: '10px' }}>{u.questions_attempted}</td>
                      <td className="mono" style={{ padding: '10px' }}>{u.tasks_completed}</td>
                      <td className="mono" style={{ padding: '10px' }}>{u.focus_minutes}m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ClayCard>
        )}

        {/* LOGIN HISTORY TAB */}
        {tab === 'LOGINS' && (
          <ClayCard style={{ padding: 14, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 680 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: '#888888', borderBottom: '1px solid #262626' }}>
                  <th style={{ padding: '8px 10px' }}>User</th>
                  <th style={{ padding: '8px 10px' }}>Device</th>
                  <th style={{ padding: '8px 10px' }}>Login Time</th>
                  <th style={{ padding: '8px 10px' }}>Status</th>
                  <th style={{ padding: '8px 10px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => {
                  const isRevoked = Boolean(s.revoked_at);
                  const expired = new Date(s.expires_at).getTime() < Date.now();
                  return (
                    <tr key={s.id} style={{ borderBottom: '1px solid #1C1C1C' }}>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 600 }}>{s.full_name || 'Student'}</div>
                        <div style={{ fontSize: 11, color: '#888888' }}>{s.email}</div>
                      </td>
                      <td style={{ padding: '10px', fontSize: 12, color: '#B3B3B3' }}>{s.device_name}</td>
                      <td style={{ padding: '10px', fontSize: 12, color: '#B3B3B3' }}>
                        {new Date(s.created_at).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px' }}>
                        <ClayBadge tone={!isRevoked && !expired ? 'mint' : 'neutral'}>
                          {isRevoked ? 'Revoked' : expired ? 'Expired' : 'Active'}
                        </ClayBadge>
                      </td>
                      <td style={{ padding: '10px' }}>
                        {!isRevoked && !expired && (
                          <ClayButton
                            variant="ghost"
                            onClick={() => void revokeSession(s.id)}
                            style={{ minHeight: 34, fontSize: 11, color: '#F87171' }}
                          >
                            Revoke
                          </ClayButton>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ClayCard>
        )}

        {/* ADS TAB */}
        {tab === 'ADS' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ClayCard style={{ padding: 14 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>
                {editingId ? 'Edit Advertisement' : 'Create Advertisement'}
              </h2>
              <form onSubmit={handleSaveAd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <input className="clay-input" required placeholder="Ad Title" value={title} onChange={(e) => setTitle(e.target.value)} />
                <textarea className="clay-textarea" required rows={2} placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input className="clay-input" placeholder="CTA Text" value={ctaText} onChange={(e) => setCtaText(e.target.value)} />
                  <input className="clay-input" required placeholder="Destination URL" value={destinationUrl} onChange={(e) => setDestinationUrl(e.target.value)} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input className="clay-input" placeholder="Image URL (optional)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
                  <select className="clay-select" value={placement} onChange={(e) => setPlacement(e.target.value as 'DASHBOARD_CARD' | 'SECONDARY_BANNER')}>
                    <option value="DASHBOARD_CARD">Dashboard Card</option>
                    <option value="SECONDARY_BANNER">Secondary Banner</option>
                  </select>
                </div>
                <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <ClayButton type="submit" style={{ minHeight: 40 }}>
                    <Plus size={14} /> {editingId ? 'Update Ad' : 'Create Ad'}
                  </ClayButton>
                  {adNotice && <span style={{ fontSize: 12, color: '#4ADE80', alignSelf: 'center' }}>{adNotice}</span>}
                </div>
              </form>
            </ClayCard>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
              {ads.map((ad) => (
                <ClayCard key={ad.id} style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700 }}>{ad.title}</span>
                    <ClayBadge tone={ad.is_active ? 'mint' : 'neutral'}>{ad.is_active ? 'Active' : 'Hidden'}</ClayBadge>
                  </div>
                  <p style={{ fontSize: 12, color: '#B3B3B3', margin: 0 }}>{ad.description}</p>
                  <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                    <ClayButton
                      variant="secondary"
                      onClick={() => {
                        setEditingId(ad.id);
                        setTitle(ad.title);
                        setDescription(ad.description);
                        setCtaText(ad.cta_text);
                        setDestinationUrl(ad.destination_url);
                        setImageUrl(ad.image_url || '');
                        setPlacement(ad.placement);
                        setIsActive(Boolean(ad.is_active));
                      }}
                      style={{ minHeight: 36, fontSize: 12 }}
                    >
                      <Edit3 size={13} /> Edit
                    </ClayButton>
                    <ClayButton variant="ghost" onClick={() => void deleteAd(ad.id)} style={{ minHeight: 36, fontSize: 12, color: '#F87171' }}>
                      <Trash2 size={13} /> Delete
                    </ClayButton>
                  </div>
                </ClayCard>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
