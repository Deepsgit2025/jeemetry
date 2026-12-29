import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Laptop, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { BRAND } from '../config/brand';

interface DeviceItem {
  id: string;
  device_id: string;
  device_name: string;
  platform: string;
  last_seen_at: string;
}

export function SettingsPage() {
  const navigate = useNavigate();
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [maxDevices, setMaxDevices] = useState(5);
  const [secretTapCount, setSecretTapCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ devices?: DeviceItem[]; maxDevices?: number }>('/licensing/status');
      setDevices(res.devices ?? []);
      setMaxDevices(res.maxDevices ?? 5);
    } catch {
      // Ignore if running in lightweight local mode
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Settings &amp; Security</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4, marginBottom: 0 }}>
          Workspace appearance, account access status, and active session devices.
        </p>
      </div>

      {/* Free Access Status Card */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={20} color="#77B69A" />
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Free Student Access</h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, marginBottom: 0 }}>
                All JEE Main &amp; Advanced syllabus chapters, PYQ verification, and personalized study planner tools are completely free.
              </p>
            </div>
          </div>
          <ClayBadge tone="mint">
            <CheckCircle2 size={12} /> Full Access Active
          </ClayBadge>
        </div>
      </ClayCard>

      {/* Appearance */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Workspace Appearance</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, marginBottom: 0 }}>
              Academic Dark Mode (#000000) is active across every page for comfortable late-night JEE study.
            </p>
          </div>
          <ClayBadge tone="neutral">Dark Mode</ClayBadge>
        </div>
      </ClayCard>

      {/* Registered Devices */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Registered Devices</h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, marginBottom: 0 }}>
              Up to {maxDevices} devices connected to your student account.
            </p>
          </div>
          <span className="mono" style={{ fontSize: 13, color: 'var(--accent)' }}>
            {devices.length}/{maxDevices} active
          </span>
        </div>

        {devices.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            This browser session is active locally.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {devices.map((d) => (
              <div
                key={d.id}
                className="clay-inset"
                style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {d.platform === 'ANDROID' ? <Smartphone size={18} color="#77B69A" /> : <Laptop size={18} color="#FFFFFF" />}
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
        )}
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
