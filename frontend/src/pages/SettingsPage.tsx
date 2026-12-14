import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  CreditCard,
  Laptop,
  Loader2,
  Lock,
  Moon,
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
import { ResponsiveModal } from '../components/ui/MotionPrimitives';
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
  hasAccountEntitlement: boolean;
  deviceConflict: boolean;
  currentDeviceId: string | null;
  activeDevice: {
    device_id: string;
    device_name: string;
    platform: string;
    last_seen_at: string;
  } | null;
  priceInr: number;
  currency: string;
  upiId: string;
  maxDevices: number;
  activeDeviceCount: number;
  activeYoupiOrder: {
    order_id: string;
    amount_paise: number;
    currency: string;
    checkout_url: string | null;
    upi_uri: string;
    expires_at: string;
    reconciliation_status: string;
    submitted_utr?: string | null;
  } | null;
  pendingVerification: {
    id: string;
    order_id: string;
    utr_number: string;
    amount_inr: number;
    status: string;
    purchased_at: string;
  } | null;
  rejectedPayment: {
    id: string;
    order_id: string;
    utr_number: string;
    amount_inr: number;
    status: string;
    failure_reason: string;
  } | null;
  youpiConfigured: boolean;
  paymentGatewayConfigured: boolean;
  merchantConfigNotice: string | null;
  entitlement: {
    id: string;
    order_id: string;
    payment_id: string;
    amount_inr: number;
    status: string;
    purchased_at: string;
    activated_at?: string;
  } | null;
  transactions: Array<{
    id: string;
    order_id: string;
    payment_id: string;
    amount_inr: number;
    status: string;
    purchased_at: string;
    refunded_at?: string | null;
    failure_reason?: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    device_id: string | null;
    details: string;
    created_at: string;
  }>;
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
  const [paymentState, setPaymentState] = useState<'IDLE' | 'PENDING' | 'SUCCESS' | 'FAILED'>('IDLE');
  const [transferModal, setTransferModal] = useState(false);
  const [youpiModal, setYoupiModal] = useState(false);
  const [youpiModalState, setYoupiModalState] = useState<'LOADING' | 'READY' | 'PENDING' | 'SUCCESS' | 'ERROR'>('LOADING');
  const [youpiOrder, setYoupiOrder] = useState<LicensingStatus['activeYoupiOrder']>(null);
  const [youpiError, setYoupiError] = useState('');
  const [youpiQr, setYoupiQr] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [payerUpiInput, setPayerUpiInput] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [transferReason, setTransferReason] = useState('Switched to new browser/device');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [secretTapCount, setSecretTapCount] = useState(0);

  const load = useCallback(async () => {
    const res = await apiFetch<LicensingStatus>('/licensing/status');
    setStatus(res);
    if (res.activeYoupiOrder?.upi_uri) {
      setYoupiOrder(res.activeYoupiOrder);
      const qr = await QRCode.toDataURL(res.activeYoupiOrder.upi_uri, { width: 200, margin: 1 });
      setYoupiQr(qr);
    }
  }, []);

  const handleOpenYoupiCheckout = async () => {
    setError('');
    setMessage('');
    setYoupiError('');
    setYoupiModalState('LOADING');
    setYoupiModal(true);
    setSubmitting(true);
    try {
      const order = await apiFetch<NonNullable<LicensingStatus['activeYoupiOrder']>>(
        '/licensing/youpi/create-order',
        { method: 'POST' },
      );
      if (!order?.order_id || !order?.upi_uri) {
        throw new Error('Payment server returned an incomplete checkout payload.');
      }
      const qr = await QRCode.toDataURL(order.upi_uri, { width: 200, margin: 1 });
      setYoupiQr(qr);
      setYoupiOrder(order);
      setYoupiModalState('READY');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start YouPI-PG checkout';
      setYoupiError(msg);
      setYoupiModalState('ERROR');
      if (msg.toLowerCase().includes('already active')) {
        void load();
        void refreshMe();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitYoupiUtr = async (e: FormEvent) => {
    e.preventDefault();
    const targetOrderId = youpiOrder?.order_id || status?.activeYoupiOrder?.order_id;
    if (!targetOrderId) return;
    setYoupiError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/licensing/youpi/submit-utr', {
        method: 'POST',
        body: JSON.stringify({
          orderId: targetOrderId,
          utrNumber: utrInput,
          payerUpi: payerUpiInput,
        }),
      });
      setUtrInput('');
      setPayerUpiInput('');
      setMessage(res.message);
      setYoupiModalState('PENDING');
      await load();
    } catch (err) {
      setYoupiError(err instanceof Error ? err.message : 'UTR submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelYoupi = async () => {
    const targetOrderId = youpiOrder?.order_id || status?.activeYoupiOrder?.order_id;
    if (targetOrderId) {
      await apiFetch('/licensing/youpi/cancel', {
        method: 'POST',
        body: JSON.stringify({ orderId: targetOrderId }),
      }).catch(() => {});
    }
    setYoupiModal(false);
    setYoupiOrder(null);
    setMessage('Checkout cancelled.');
    await load();
  };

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
        description: 'JEEmetry Premium — Lifetime Access (₹399)',
        order_id: order.orderId,
        prefill: {
          name: profile?.fullName || '',
          email: user?.email || '',
        },
        modal: {
          ondismiss: () => {
            setPaymentState('IDLE');
            setMessage('Checkout closed before payment completion.');
          },
        },
        theme: { color: '#91A394' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setPaymentState('PENDING');
          try {
            await apiFetch('/licensing/verify-purchase', {
              method: 'POST',
              body: JSON.stringify({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            setPaymentState('SUCCESS');
            setMessage('Payment verified! JEEmetry Premium is now active on your account.');
            await refreshMe();
            await load();
          } catch (err) {
            setPaymentState('FAILED');
            setError(err instanceof Error ? err.message : 'Payment verification failed');
          }
        },
      });
      setPaymentState('PENDING');
      rzp.open();
    } catch (err) {
      setPaymentState('FAILED');
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeviceTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const dev = await getOrCreateDeviceId();
      await apiFetch('/licensing/device-transfer', {
        method: 'POST',
        body: JSON.stringify({
          confirmEmail,
          reason: transferReason,
          ...dev,
        }),
      });
      setTransferModal(false);
      setConfirmEmail('');
      setMessage('Device transferred securely. Previous session has been revoked.');
      await refreshMe();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Device transfer failed');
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
              Switch between Dark Graphite, Cloud Grey, Midnight Forest, and Warm Academic.
            </p>
          </div>
          <ClayBadge tone="sage">
            {theme === 'graphite'
              ? 'Dark Graphite'
              : theme === 'cloud'
                ? 'Cloud Grey'
                : theme === 'forest'
                  ? 'Midnight Forest'
                  : 'Warm Academic'}
          </ClayBadge>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <button
            type="button"
            onClick={() => setTheme('graphite')}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: 14,
              border: theme === 'graphite' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
              background: theme === 'graphite' ? 'var(--bg-elevated)' : 'var(--bg-inset)',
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
                background: '#202321',
                border: '1px solid #3A423C',
                color: '#91A394',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Moon size={18} />
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Dark Graphite</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Charcoal & muted sage
              </div>
            </div>
          </button>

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
              <ShieldCheck size={20} color="var(--accent-primary)" />
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>My Premium Account</h2>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              One-time ₹{status?.priceInr ?? 399} purchase · Lifetime access · Strict 1 active device per account.
            </p>
          </div>
          <ClayBadge tone={status?.isPremium ? 'mint' : status?.deviceConflict ? 'coral' : 'neutral'}>
            {status?.isPremium
              ? 'PREMIUM ACTIVE'
              : status?.deviceConflict
                ? 'DEVICE CONFLICT'
                : `FREE TIER · ₹${status?.priceInr ?? 399}`}
          </ClayBadge>
        </div>

        {status?.deviceConflict ? (
          <div className="clay-inset" style={{ marginTop: 16, padding: 16, border: '1px solid var(--status-error-border)', background: 'var(--status-error-bg)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--status-error-fg)', fontWeight: 700, fontSize: 14 }}>
              <AlertTriangle size={18} /> Your premium account is already active on another device.
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
              Active device: <strong>{status.activeDevice?.device_name}</strong> ({status.activeDevice?.platform}). Log out from that device or request a secure device transfer below.
            </p>
            <div style={{ marginTop: 12 }}>
              <ClayButton onClick={() => setTransferModal(true)}>
                Request Device Transfer
              </ClayButton>
            </div>
          </div>
        ) : status?.isPremium ? (
          <div className="clay-inset" style={{ marginTop: 16, padding: 14, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--accent-mint)' }}>
            <CheckCircle2 size={18} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>
              JEEmetry Premium is active on this device. Order: {status.entitlement?.order_id}
            </span>
          </div>
        ) : status?.pendingVerification ? (
          <div className="clay-inset" style={{ marginTop: 16, padding: 16, border: '1px solid var(--border-highlight)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-gold)', fontWeight: 700, fontSize: 15 }}>
              <Clock size={18} /> Payment Pending Bank Reconciliation
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
              Order <span className="mono">{status.pendingVerification.order_id}</span> &middot; UTR{' '}
              <span className="mono">{status.pendingVerification.utr_number}</span> &middot; ₹{status.pendingVerification.amount_inr}.
              Premium activates after admin verifies the receiving bank transaction.
            </p>
          </div>
        ) : (
          <div className="clay-inset" style={{ marginTop: 16, padding: 18 }}>
            {status?.rejectedPayment && (
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--status-error-bg)', color: 'var(--status-error-fg)', fontSize: 13, marginBottom: 12 }}>
                Previous submission ({status.rejectedPayment.utr_number}) was rejected: {status.rejectedPayment.failure_reason}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              <span style={{ fontWeight: 700, fontSize: 16 }}>
                Upgrade to JEEmetry Premium — ₹{status?.priceInr ?? 399}
              </span>
              <ClayBadge tone="mint">
                <Lock size={11} /> Server-Verified Checkout
              </ClayBadge>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 14, fontSize: 13 }}>
              <div className="clay-card" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Free Account</div>
                <div style={{ color: 'var(--text-secondary)' }}>Up to 5 tasks, 3 goals, focus timer, and personal journal.</div>
              </div>
              <div className="clay-card" style={{ padding: 12, borderColor: 'var(--accent-primary)' }}>
                <div style={{ fontWeight: 700, color: 'var(--accent-primary)', marginBottom: 4 }}>₹{status?.priceInr ?? 399} Lifetime Premium</div>
                <div style={{ color: 'var(--text-secondary)' }}>Full syllabus, PYQ diagnostics, smart revisions, mistake notebook, and intelligence.</div>
              </div>
            </div>

            {paymentState === 'PENDING' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-gold)', fontSize: 13, marginBottom: 12 }}>
                <Clock size={15} /> Verifying payment with Razorpay...
              </div>
            )}

            {status?.paymentGatewayConfigured && (
              <ClayButton
                type="button"
                variant="primary"
                disabled={submitting}
                onClick={() => void handleRazorpayCheckout()}
                fullWidth
                style={{ marginBottom: 10 }}
              >
                <CreditCard size={16} /> Purchase Premium for ₹{status.priceInr} (Razorpay)
              </ClayButton>
            )}

            <ClayButton
              type="button"
              variant={status?.paymentGatewayConfigured ? 'ghost' : 'primary'}
              disabled={submitting}
              onClick={() => void handleOpenYoupiCheckout()}
              fullWidth
            >
              <CreditCard size={16} /> Pay ₹{status?.priceInr ?? 399} via YouPI-PG (UPI QR + Reconciliation)
            </ClayButton>

            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
              Payments are verified exclusively on the server via Razorpay signatures and webhooks. Read our{' '}
              <Link to="/privacy" style={{ color: 'var(--accent-primary)' }}>
                Privacy Policy &amp; Refund Terms
              </Link>.
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <ClayButton variant="ghost" onClick={() => void handleRestore()}>
            <RefreshCw size={15} /> Restore Purchase
          </ClayButton>
          {status?.hasAccountEntitlement && !status?.deviceConflict && (
            <ClayButton variant="ghost" onClick={() => setTransferModal(true)}>
              Transfer Active Device
            </ClayButton>
          )}
        </div>

        {message && <div style={{ color: 'var(--accent-mint)', fontSize: 13, marginTop: 10 }}>{message}</div>}
        {error && <div style={{ color: 'var(--accent-coral)', fontSize: 13, marginTop: 10 }}>{error}</div>}
      </ClayCard>

      {/* Transaction History */}
      {(status?.transactions?.length ?? 0) > 0 && (
        <ClayCard>
          <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Transaction History</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {status!.transactions.map((tx) => (
              <div key={tx.id} className="clay-inset" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
                    ₹{tx.amount_inr} · {tx.order_id}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {new Date(tx.purchased_at).toLocaleString()} {tx.failure_reason ? `· ${tx.failure_reason}` : ''}
                  </div>
                </div>
                <ClayBadge tone={tx.status === 'ACTIVE' ? 'mint' : tx.status === 'FAILED' || tx.status === 'REFUNDED' ? 'coral' : 'gold'}>
                  {tx.status}
                </ClayBadge>
              </div>
            ))}
          </div>
        </ClayCard>
      )}

      <ResponsiveModal open={youpiModal} onClose={() => setYoupiModal(false)} title={`YouPI-PG ₹${status?.priceInr ?? 399} UPI Checkout`} maxWidth={460}>
        {youpiModalState === 'LOADING' ? (
          <div style={{ textAlign: 'center', padding: '28px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Loader2 size={28} color="var(--accent-primary)" className="animate-spin" />
            <div style={{ fontSize: 15, fontWeight: 600 }}>Preparing secure payment...</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Creating your unique ₹399 order on the server.</div>
          </div>
        ) : youpiModalState === 'ERROR' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '8px 0' }}>
            <div style={{ padding: 14, borderRadius: 12, background: 'var(--status-error-bg)', border: '1px solid var(--status-error-border)', color: 'var(--status-error-fg)', fontSize: 13 }}>
              <strong>Checkout Unavailable:</strong> {youpiError || 'Unable to initialize payment session.'}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <ClayButton type="button" variant="ghost" onClick={() => setYoupiModal(false)}>Close</ClayButton>
              <ClayButton type="button" onClick={() => void handleOpenYoupiCheckout()}>Retry</ClayButton>
            </div>
          </div>
        ) : youpiModalState === 'PENDING' ? (
          <div style={{ textAlign: 'center', padding: '20px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Clock size={30} color="var(--accent-gold)" />
            <div style={{ fontSize: 16, fontWeight: 700 }}>Waiting for payment confirmation...</div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Your UTR has been recorded for ₹{status?.priceInr ?? 399}. Premium unlocks as soon as the receiving bank transaction is reconciled.
            </p>
            <ClayButton type="button" onClick={() => setYoupiModal(false)}>Done</ClayButton>
          </div>
        ) : youpiOrder ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ textAlign: 'center' }}>
              {youpiQr ? (
                <img
                  src={youpiQr}
                  alt="YouPI-PG UPI QR"
                  style={{ width: 184, height: 184, borderRadius: 14, padding: 8, background: '#FFFFFF', border: '1px solid var(--border-subtle)' }}
                />
              ) : (
                <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-inset)', fontSize: 12, color: 'var(--text-secondary)' }}>
                  QR image unavailable; use the UPI app link below.
                </div>
              )}
              <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginTop: 10 }}>
                ₹399 INR &middot; Merchant: {status?.upiId ?? '9644570828@fam'}
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                Order: {youpiOrder.order_id}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                Expires: {new Date(youpiOrder.expires_at).toLocaleTimeString()}
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10, flexWrap: 'wrap' }}>
                <a href={youpiOrder.upi_uri} style={{ textDecoration: 'none' }}>
                  <ClayButton type="button" variant="ghost" style={{ fontSize: 12, padding: '7px 12px' }}>
                    Open UPI App
                  </ClayButton>
                </a>
                <ClayButton
                  type="button"
                  variant="ghost"
                  style={{ fontSize: 12, padding: '7px 12px' }}
                  onClick={() => {
                    const id = status?.upiId ?? '9644570828@fam';
                    void navigator.clipboard?.writeText(id);
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 2000);
                  }}
                >
                  {copiedUpi ? 'Copied UPI ID!' : `Copy ${status?.upiId ?? '9644570828@fam'}`}
                </ClayButton>
                {youpiOrder.checkout_url && (
                  <a href={youpiOrder.checkout_url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                    <ClayButton type="button" variant="ghost" style={{ fontSize: 12, padding: '7px 12px' }}>
                      YouPI Checkout Page
                    </ClayButton>
                  </a>
                )}
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.45 }}>
                If your UPI app warns &ldquo;Receiver not verified&rdquo; or blocks browser intent links on personal UPI handles, copy{' '}
                <span className="mono">{status?.upiId ?? '9644570828@fam'}</span> and pay ₹{status?.priceInr ?? 399} directly in your UPI app, then submit the 12-digit UTR below.
              </p>
            </div>

            {youpiError && (
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--status-error-bg)', color: 'var(--status-error-fg)', fontSize: 12 }}>
                {youpiError}
              </div>
            )}

            <form onSubmit={handleSubmitYoupiUtr} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="clay-input mono"
                required
                minLength={10}
                maxLength={24}
                placeholder="Enter 12-digit UPI UTR / Reference No."
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
              />
              <input
                className="clay-input"
                placeholder="Your UPI ID (optional)"
                value={payerUpiInput}
                onChange={(e) => setPayerUpiInput(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <ClayButton type="button" variant="ghost" onClick={() => void handleCancelYoupi()}>
                  Cancel
                </ClayButton>
                <ClayButton type="submit" disabled={submitting} fullWidth>
                  {submitting ? 'Submitting...' : 'Submit UTR for Verification'}
                </ClayButton>
              </div>
            </form>
          </div>
        ) : (
          <div style={{ padding: 16, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
            No active checkout session found. Click Retry to create a new ₹399 order.
            <div style={{ marginTop: 12 }}>
              <ClayButton type="button" onClick={() => void handleOpenYoupiCheckout()}>Retry</ClayButton>
            </div>
          </div>
        )}
      </ResponsiveModal>

      <ResponsiveModal open={transferModal} onClose={() => setTransferModal(false)} title="Secure Device Transfer" maxWidth={440}>
        <form onSubmit={handleDeviceTransfer} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Confirm your account email to revoke the previous device and bind JEEmetry Premium to this device. Limited to 3 resets per 30 days.
          </p>
          <input
            type="email"
            required
            className="clay-input"
            placeholder="Confirm your account email"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
          />
          <input
            className="clay-input"
            placeholder="Reason (e.g. Lost phone / new laptop)"
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
          />
          <ClayButton type="submit" disabled={submitting}>
            {submitting ? 'Transferring...' : 'Revoke Old Device & Activate Here'}
          </ClayButton>
        </form>
      </ResponsiveModal>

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
        className="mono"
        style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-muted)', cursor: 'default', userSelect: 'none', paddingTop: 6 }}
      >
        {BRAND.appName} v{__APP_VERSION__} &middot; Commit {__BUILD_COMMIT_SHA__} &middot; Built {new Date(__BUILD_TIMESTAMP__).toLocaleString()}
      </div>
    </div>
  );
}
