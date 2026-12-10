import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Laptop, RefreshCw, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { apiFetch, getOrCreateDeviceId } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';

interface LicensingStatus {
  isPremium: boolean;
  priceInr: number;
  currency: string;
  maxDevices: number;
  activeDeviceCount: number;
  paymentGatewayConfigured: boolean;
  devices: Array<{
    id: string;
    device_id: string;
    device_name: string;
    platform: 'WEB' | 'ANDROID';
    last_seen_at: string;
  }>;
}

export function SettingsPage() {
  const [status, setStatus] = useState<LicensingStatus | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<LicensingStatus>('/licensing/status');
    setStatus(res);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePurchase = async () => {
    setMessage('');
    setError('');
    try {
      const order = await apiFetch<{ orderId: string; amount: number; keyId: string }>(
        '/licensing/create-order',
        { method: 'POST' },
      );
      setMessage(
        `Order ${order.orderId} created (${order.amount / 100} INR). Complete payment in Razorpay checkout.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start purchase');
    }
  };

  const handleRestore = async () => {
    setMessage('');
    setError('');
    try {
      const dev = await getOrCreateDeviceId();
      await apiFetch('/licensing/restore', {
        method: 'POST',
        body: JSON.stringify({ deviceId: dev.deviceId }),
      });
      setMessage('Purchase entitlement verified and restored on this device.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No active purchase found');
    }
  };

  const revokeDevice = async (deviceId: string) => {
    await apiFetch(`/licensing/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Settings & Licensing</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Account-bound ₹{status?.priceInr ?? 99} Pro entitlement and registered device security.
        </p>
      </div>

      {/* License Card */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={20} color="var(--accent-gold)" />
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Account License Status</h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              Entitlements are tied to your verified student account, never to a raw APK file.
            </p>
          </div>
          <ClayBadge tone={status?.isPremium ? 'gold' : 'neutral'}>
            {status?.isPremium ? 'PRO ACTIVE' : `FREE TIER · ₹${status?.priceInr ?? 99} PRO`}
          </ClayBadge>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          {!status?.isPremium && (
            <ClayButton variant="gold" onClick={() => void handlePurchase()}>
              <CreditCard size={16} /> Upgrade to Pro (₹{status?.priceInr ?? 99})
            </ClayButton>
          )}
          <ClayButton variant="ghost" onClick={() => void handleRestore()}>
            <RefreshCw size={15} /> Restore Purchase
          </ClayButton>
        </div>

        {!status?.paymentGatewayConfigured && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 12 }}>
            Payment gateway status: Configure <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> on the backend to accept live ₹99 UPI/card payments.
          </div>
        )}
        {message && <div style={{ color: 'var(--accent-mint)', fontSize: 13, marginTop: 10 }}>{message}</div>}
        {error && <div style={{ color: 'var(--accent-coral)', fontSize: 13, marginTop: 10 }}>{error}</div>}
      </ClayCard>

      {/* Registered Devices */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Registered Devices</h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Up to {status?.maxDevices ?? 2} concurrent devices allowed per account.
            </p>
          </div>
          <span className="mono" style={{ fontSize: 13, color: 'var(--accent-violet)' }}>
            {status?.activeDeviceCount ?? 0}/{status?.maxDevices ?? 2} active
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(status?.devices ?? []).map((d) => (
            <div
              key={d.id}
              className="clay-inset"
              style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {d.platform === 'ANDROID' ? <Smartphone size={18} color="var(--accent-mint)" /> : <Laptop size={18} color="var(--accent-violet)" />}
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{d.device_name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {d.platform} &middot; Last active {new Date(d.last_seen_at).toLocaleString()}
                  </div>
                </div>
              </div>
              <ClayButton
                variant="ghost"
                onClick={() => void revokeDevice(d.device_id)}
                style={{ padding: '6px 10px', color: 'var(--accent-coral)', fontSize: 12 }}
              >
                <Trash2 size={14} /> Revoke
              </ClayButton>
            </div>
          ))}
        </div>
      </ClayCard>
    </div>
  );
}
