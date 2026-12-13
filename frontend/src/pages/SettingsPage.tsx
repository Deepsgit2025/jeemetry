import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  ExternalLink,
  Laptop,
  Lock,
  Moon,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { apiFetch, getOrCreateDeviceId } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { BRAND } from '../config/brand';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

interface LicensingStatus {
  isPremium: boolean;
  priceInr: number;
  currency: string;
  upiId: string;
  upiPayUri: string;
  pendingRequest: {
    id: string;
    utr_number: string;
    payer_upi: string;
    amount_inr: number;
    status: string;
    purchased_at: string;
  } | null;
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
  const navigate = useNavigate();
  const { user, profile, refreshMe } = useAuth();
  const { theme, setTheme } = useTheme();
  const [status, setStatus] = useState<LicensingStatus | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerUpi, setPayerUpi] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [secretTapCount, setSecretTapCount] = useState(0);

  const load = useCallback(async () => {
    const res = await apiFetch<LicensingStatus>('/licensing/status');
    setStatus(res);
    if (res.upiPayUri) {
      const dataUrl = await QRCode.toDataURL(res.upiPayUri, {
        width: 200,
        margin: 1,
        color: { dark: '#173F3A', light: '#FFFEFA' },
      });
      setQrDataUrl(dataUrl);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleRazorpayCheckout = async () => {
    setMessage('');
    setError('');
    setSubmitting(true);
    try {
      const ok = await loadRazorpayScript();
      if (!ok || !window.Razorpay) {
        setError('Unable to load Razorpay Checkout SDK. Check your internet connection.');
        return;
      }

      const order = await apiFetch<{
        orderId: string;
        amount: number;
        currency: string;
        keyId: string;
      }>('/licensing/create-order', { method: 'POST' });

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: BRAND.appName,
        description: 'JEE Tracker Pro — Lifetime Unlock',
        order_id: order.orderId,
        prefill: {
          name: profile?.fullName || '',
          email: user?.email || '',
        },
        theme: { color: '#FF8A3D' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch('/licensing/verify-purchase', {
              method: 'POST',
              body: JSON.stringify({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            setMessage('Payment verified! Your JEE Tracker Pro license is now active.');
            await refreshMe();
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Payment verification failed');
          }
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpiSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/licensing/upi-submit', {
        method: 'POST',
        body: JSON.stringify({ utrNumber, payerUpi }),
      });
      setMessage(res.message);
      setUtrNumber('');
      setPayerUpi('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit UTR');
    } finally {
      setSubmitting(false);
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
      setMessage('Pro entitlement verified and restored on this device.');
      await refreshMe();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No active purchase found yet');
    }
  };

  const copyUpi = async () => {
    if (!status?.upiId) return;
    await navigator.clipboard.writeText(status.upiId);
    setMessage(`Copied UPI ID: ${status.upiId}`);
  };

  const revokeDevice = async (deviceId: string) => {
    await apiFetch(`/licensing/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    await load();
  };

  const handleVersionTap = () => {
    const next = secretTapCount + 1;
    setSecretTapCount(next);
    if (next >= 5) {
      setSecretTapCount(0);
      navigate('/__admin-vault');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 780 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Settings & Licensing</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Customize your study workspace, upgrade via Direct UPI (₹{status?.priceInr ?? 99}), and manage registered devices.
        </p>
      </div>

      {/* Theme Preference Card */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Workspace Theme</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
              Switch between Cloud Grey, Midnight Forest, and Warm Academic. Saved automatically.
            </p>
          </div>
          <ClayBadge tone="sage">
            {theme === 'cloud' ? 'Cloud Grey' : theme === 'forest' ? 'Midnight Forest' : 'Warm Academic'}
          </ClayBadge>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 12 }}>
          <button
            type="button"
            onClick={() => setTheme('cloud')}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: 14,
              border: theme === 'cloud' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
              background: theme === 'cloud' ? 'var(--bg-elevated)' : 'var(--bg-inset)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: '#F7F7F6',
                border: '1px solid #E3E5E2',
                color: '#7D9185',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Cloud size={18} />
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Cloud Grey</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Minimal neutral grey & sage
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('forest')}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: 14,
              border: theme === 'forest' ? '2px solid var(--accent-sage)' : '1px solid var(--border-subtle)',
              background: theme === 'forest' ? 'var(--bg-elevated)' : 'var(--bg-inset)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: '#17221E',
                border: '1px solid #35473C',
                color: '#A4B99B',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Moon size={18} />
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Midnight Forest</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Deep forest greens & warm ivory
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('warm')}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: 14,
              border: theme === 'warm' ? '2px solid var(--accent-sage)' : '1px solid var(--border-subtle)',
              background: theme === 'warm' ? 'var(--bg-elevated)' : 'var(--bg-inset)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: '#F7F3E9',
                border: '1px solid #E6DDCB',
                color: '#173F3A',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Sun size={18} />
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Warm Academic</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Calm paper cream & deep teal
              </div>
            </div>
          </button>
        </div>
      </ClayCard>

      {/* License Status Card */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={20} color="var(--accent-gold)" />
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Account License Status</h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              Free tier includes 1st chapter per subject, 10 starter PYQs, 3 tasks, and 2 goals.
            </p>
          </div>
          <ClayBadge tone={status?.isPremium ? 'gold' : 'neutral'}>
            {status?.isPremium ? 'PRO ACTIVE' : `FREE TIER · ₹${status?.priceInr ?? 99} PRO`}
          </ClayBadge>
        </div>

        {status?.isPremium ? (
          <div className="clay-inset" style={{ marginTop: 16, padding: 14, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--accent-mint)' }}>
            <CheckCircle2 size={18} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>
              All JEE chapters, PYQ engine, visual heatmaps, challenges, and unlimited tasks are unlocked.
            </span>
          </div>
        ) : status?.pendingRequest ? (
          <div className="clay-inset" style={{ marginTop: 16, padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Clock size={18} color="var(--accent-gold)" />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-gold)' }}>
                  Payment Verification Pending
                </div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  UTR: {status.pendingRequest.utr_number} &middot; ₹{status.pendingRequest.amount_inr}
                </div>
              </div>
            </div>
            <ClayButton variant="ghost" onClick={() => void handleRestore()}>
              <RefreshCw size={15} /> Check Status
            </ClayButton>
          </div>
        ) : (
          /* Razorpay + Direct UPI Payment Gateway */
          <div className="clay-inset" style={{ marginTop: 16, padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <QrCode size={18} color="var(--accent-gold)" />
                <span style={{ fontWeight: 700, fontSize: 15 }}>
                  Pay ₹{status?.priceInr ?? 99} to Unlock Pro
                </span>
              </div>
              <ClayBadge tone="mint">
                <Lock size={11} /> TLS Encrypted &middot; Zero Card/PIN Storage
              </ClayBadge>
            </div>

            {status?.paymentGatewayConfigured && (
              <div style={{ marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid var(--border-subtle)' }}>
                <ClayButton
                  type="button"
                  variant="primary"
                  disabled={submitting}
                  onClick={() => void handleRazorpayCheckout()}
                  fullWidth
                >
                  <CreditCard size={16} /> Pay ₹{status.priceInr} Instant via Razorpay (UPI / Cards / NetBanking)
                </ClayButton>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', marginTop: 6 }}>
                  Instant HMAC-verified activation — or use Direct UPI QR below
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 18, alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="UPI Payment QR Code"
                    style={{
                      width: 176,
                      height: 176,
                      borderRadius: 16,
                      padding: 8,
                      background: '#FFFEFA',
                      border: '1px solid #E6DDCB',
                    }}
                  />
                )}
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'center', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-gold)' }}>
                    {status?.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyUpi()}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12,
                    }}
                  >
                    <Copy size={13} /> Copy
                  </button>
                </div>
                {status?.upiPayUri && (
                  <a
                    href={status.upiPayUri}
                    style={{ display: 'inline-block', marginTop: 10, textDecoration: 'none' }}
                  >
                    <ClayButton type="button" variant="gold">
                      <ExternalLink size={15} /> Pay ₹{status.priceInr} in UPI App
                    </ClayButton>
                  </a>
                )}
              </div>

              <form onSubmit={handleUpiSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  After paying ₹{status?.priceInr ?? 99} to <strong>{status?.upiId}</strong>, enter your 12-digit UTR / Transaction ID below:
                </div>
                <input
                  className="clay-input mono"
                  required
                  minLength={8}
                  maxLength={30}
                  placeholder="UTR / UPI Ref No. (e.g. 434512890123)"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                />
                <input
                  className="clay-input"
                  placeholder="Your UPI ID (optional, e.g. name@okaxis)"
                  value={payerUpi}
                  onChange={(e) => setPayerUpi(e.target.value)}
                />
                <ClayButton type="submit" variant="mint" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Payment for Verification'}
                </ClayButton>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Protected by server-side UTR verification. Read our{' '}
                  <Link to="/privacy" style={{ color: 'var(--accent-violet)' }}>
                    Privacy Policy &amp; Refund Terms
                  </Link>
                  .
                </div>
              </form>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <ClayButton variant="ghost" onClick={() => void handleRestore()}>
            <RefreshCw size={15} /> Restore Purchase
          </ClayButton>
        </div>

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

      <div
        onClick={handleVersionTap}
        style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-muted)', cursor: 'default', userSelect: 'none', paddingTop: 6 }}
      >
        JEE Tracker v1.0.0
      </div>
    </div>
  );
}
