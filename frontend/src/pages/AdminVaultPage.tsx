import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Lock, LogOut, ShieldAlert, Users, Wallet, X } from 'lucide-react';
import { handleLocalApi } from '../api/localFallback';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface AdminOverview {
  upiId: string;
  priceInr: number;
  totalUsers: number;
  freeUsers?: number;
  activePro: number;
  pendingPayments: number;
  verifiedPayments?: number;
  failedPayments?: number;
  refundedPayments?: number;
  deviceTransfers?: number;
  totalRevenueInr: number;
  totalTasks: number;
  totalAttempts: number;
}

interface AdminAudit {
  id: string;
  admin_action: string;
  target_payment_id: string;
  user_id: string;
  bank_ref_confirmed: number;
  note: string;
  created_at: string;
}

interface AdminPayment {
  id: string;
  user_id: string;
  order_id: string;
  email: string;
  full_name: string | null;
  provider: string;
  utr_number: string | null;
  payer_upi: string | null;
  amount_inr: number;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'REVOKED' | 'FAILED' | 'REFUNDED';
  purchased_at: string;
  verified_at: string | null;
  admin_note: string | null;
}

interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  xp: number;
  coins: number;
  streak_days: number;
  is_premium: number;
  active_devices: number;
  created_at: string;
}

export function AdminVaultPage() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem('jee_admin_key') || '');
  const [unlocked, setUnlocked] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAudit[]>([]);
  const [bankChecked, setBankChecked] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<'PAYMENTS' | 'USERS' | 'AUDIT'>('PAYMENTS');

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
      if (!contentType.includes('application/json') && !import.meta.env.VITE_API_URL) {
        return handleLocalApi<T>(`/admin${path}`, options, null, k);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Admin request failed');
      }
      return data as T;
    },
    [adminKey],
  );

  const loadAll = useCallback(
    async (keyOverride?: string) => {
      const [ov, pay, usr, aud] = await Promise.all([
        adminFetch<AdminOverview>('/overview', {}, keyOverride),
        adminFetch<{ payments: AdminPayment[] }>('/payments', {}, keyOverride),
        adminFetch<{ users: AdminUser[] }>('/users', {}, keyOverride),
        adminFetch<{ logs: AdminAudit[] }>('/audit-logs', {}, keyOverride).catch(() => ({ logs: [] })),
      ]);
      setOverview(ov);
      setPayments(pay.payments);
      setUsers(usr.users);
      setAuditLogs(aud.logs ?? []);
    },
    [adminFetch],
  );

  useEffect(() => {
    if (!adminKey) return;
    adminFetch<{ ok: boolean }>('/verify-key', {
      method: 'POST',
      body: JSON.stringify({ key: adminKey }),
    })
      .then(() => {
        setUnlocked(true);
        return loadAll(adminKey);
      })
      .catch(() => {
        sessionStorage.removeItem('jee_admin_key');
        setAdminKey('');
        setUnlocked(false);
      });
  }, [adminKey, adminFetch, loadAll]);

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
      setError(err instanceof Error ? err.message : 'Access denied');
    }
  };

  const approvePayment = async (id: string) => {
    if (!bankChecked[id]) {
      setError('Check "Bank statement entry confirmed" before approving.');
      return;
    }
    setError('');
    await adminFetch(`/payments/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ bankRefConfirmed: true, note: 'Reconciled against receiving bank statement' }),
    });
    await loadAll();
  };

  const rejectPayment = async (id: string) => {
    await adminFetch(`/payments/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note: 'UTR did not match UPI statement' }),
    });
    await loadAll();
  };

  const toggleUserPro = async (u: AdminUser) => {
    await adminFetch(`/users/${u.id}/${u.is_premium ? 'revoke-pro' : 'grant-pro'}`, {
      method: 'POST',
    });
    await loadAll();
  };

  const lockVault = () => {
    sessionStorage.removeItem('jee_admin_key');
    setAdminKey('');
    setUnlocked(false);
    setKeyInput('');
  };

  if (!unlocked) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: 'var(--bg-primary)',
        }}
      >
        <ClayCard padding="28px" style={{ width: '100%', maxWidth: 400 }}>
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <div
              className="clay-inset"
              style={{
                width: 50,
                height: 50,
                borderRadius: 15,
                margin: '0 auto 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-gold)',
              }}
            >
              <ShieldAlert size={24} />
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 800 }}>Admin Vault</h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              Enter your server secret key to manage UPI approvals and Pro licenses.
            </p>
          </div>

          <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              className="clay-input mono"
              type="password"
              required
              placeholder="Admin Secret Key"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
            {error && <div style={{ fontSize: 13, color: 'var(--accent-coral)' }}>{error}</div>}
            <ClayButton type="submit" variant="gold" fullWidth>
              <Lock size={15} /> Unlock Admin Panel
            </ClayButton>
          </form>
        </ClayCard>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', padding: '24px 20px' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <ClayBadge tone="gold">SECRET ADMIN PANEL</ClayBadge>
            <h1 style={{ fontSize: 26, fontWeight: 800, marginTop: 6 }}>
              UPI Verification & License Console
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Merchant UPI: <span className="mono">{overview?.upiId}</span> &middot; Price: ₹{overview?.priceInr}
            </p>
          </div>
          <ClayButton variant="ghost" onClick={lockVault}>
            <LogOut size={15} /> Lock Vault
          </ClayButton>
        </div>

        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Pending UPI Approvals</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent-gold)', marginTop: 4 }}>
              {overview?.pendingPayments ?? 0}
            </div>
          </ClayCard>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Verified Revenue</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent-mint)', marginTop: 4 }}>
              ₹{overview?.totalRevenueInr ?? 0}
            </div>
          </ClayCard>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Free / Premium Users</div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
              {overview?.freeUsers ?? 0} / {overview?.activePro ?? 0}
            </div>
          </ClayCard>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Failed / Refunded</div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent-coral)', marginTop: 4 }}>
              {overview?.failedPayments ?? 0} / {overview?.refundedPayments ?? 0}
            </div>
          </ClayCard>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Device Transfers</div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
              {overview?.deviceTransfers ?? 0}
            </div>
          </ClayCard>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Active Pro / Total Users</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
              {overview?.activePro ?? 0} / {overview?.totalUsers ?? 0}
            </div>
          </ClayCard>
          <ClayCard padding="16px">
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tasks / Attempts</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
              {overview?.totalTasks ?? 0} / {overview?.totalAttempts ?? 0}
            </div>
          </ClayCard>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ClayButton variant={tab === 'PAYMENTS' ? 'primary' : 'ghost'} onClick={() => setTab('PAYMENTS')}>
            <Wallet size={15} /> Reconciliation ({payments.length})
          </ClayButton>
          <ClayButton variant={tab === 'USERS' ? 'primary' : 'ghost'} onClick={() => setTab('USERS')}>
            <Users size={15} /> Students ({users.length})
          </ClayButton>
          <ClayButton variant={tab === 'AUDIT' ? 'primary' : 'ghost'} onClick={() => setTab('AUDIT')}>
            Audit History ({auditLogs.length})
          </ClayButton>
        </div>

        {error && <div style={{ color: 'var(--accent-coral)', fontSize: 13 }}>{error}</div>}

        {tab === 'AUDIT' ? (
          <ClayCard>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {auditLogs.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No admin reconciliation actions recorded yet.</p>
              ) : (
                auditLogs.map((a) => (
                  <div key={a.id} className="clay-inset" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{a.admin_action} · Payment {a.target_payment_id.slice(0, 8)}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{a.note} · User {a.user_id.slice(0, 8)}</div>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{new Date(a.created_at).toLocaleString()}</div>
                  </div>
                ))
              )}
            </div>
          </ClayCard>
        ) : tab === 'PAYMENTS' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {payments.length === 0 ? (
              <ClayCard>
                <p style={{ color: 'var(--text-secondary)' }}>No UPI or Razorpay payment submissions yet.</p>
              </ClayCard>
            ) : (
              payments.map((p) => (
                <ClayCard key={p.id} padding="16px">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <ClayBadge tone={p.status === 'ACTIVE' ? 'mint' : p.status === 'PENDING' ? 'gold' : 'coral'}>
                          {p.status}
                        </ClayBadge>
                        <ClayBadge tone="neutral">{p.provider}</ClayBadge>
                        <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>₹{p.amount_inr}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8 }}>
                        {p.full_name || p.email} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({p.email})</span>
                      </div>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--accent-violet)', marginTop: 3 }}>
                        Order: {p.order_id} &middot; UTR: {p.utr_number || 'N/A'} {p.payer_upi ? `· From: ${p.payer_upi}` : ''}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        Account: {p.user_id.slice(0, 12)} &middot; Submitted {new Date(p.purchased_at).toLocaleString()}
                      </div>
                    </div>

                    {p.status === 'PENDING' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
                        <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(bankChecked[p.id])}
                            onChange={(e) => setBankChecked({ ...bankChecked, [p.id]: e.target.checked })}
                          />
                          Bank statement entry confirmed
                        </label>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <ClayButton variant="mint" onClick={() => void approvePayment(p.id)}>
                            <Check size={15} /> Approve Pro
                          </ClayButton>
                          <ClayButton variant="ghost" onClick={() => void rejectPayment(p.id)} style={{ color: 'var(--accent-coral)' }}>
                            <X size={15} /> Reject
                          </ClayButton>
                        </div>
                      </div>
                    )}
                  </div>
                </ClayCard>
              ))
            )}
          </div>
        ) : (
          <ClayCard>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '8px 6px' }}>Student</th>
                    <th style={{ padding: '8px 6px' }}>Email</th>
                    <th style={{ padding: '8px 6px' }}>XP / Streak</th>
                    <th style={{ padding: '8px 6px' }}>Devices</th>
                    <th style={{ padding: '8px 6px' }}>License</th>
                    <th style={{ padding: '8px 6px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 6px', fontWeight: 600 }}>{u.full_name || '—'}</td>
                      <td style={{ padding: '10px 6px', color: 'var(--text-secondary)' }}>{u.email}</td>
                      <td className="mono" style={{ padding: '10px 6px' }}>{u.xp} XP · {u.streak_days}d</td>
                      <td className="mono" style={{ padding: '10px 6px' }}>{u.active_devices}</td>
                      <td style={{ padding: '10px 6px' }}>
                        <ClayBadge tone={u.is_premium ? 'gold' : 'neutral'}>
                          {u.is_premium ? 'PRO' : 'FREE'}
                        </ClayBadge>
                      </td>
                      <td style={{ padding: '10px 6px' }}>
                        <ClayButton
                          variant={u.is_premium ? 'ghost' : 'gold'}
                          onClick={() => void toggleUserPro(u)}
                          style={{ padding: '5px 10px', fontSize: 12 }}
                        >
                          {u.is_premium ? 'Revoke Pro' : 'Grant Pro'}
                        </ClayButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ClayCard>
        )}
      </div>
    </div>
  );
}
