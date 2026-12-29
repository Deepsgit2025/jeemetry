import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, LogOut, Shield, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayBadge } from '../components/ui/ClayBadge';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';

interface SessionItem {
  id: string;
  device_name: string;
  platform: string;
  created_at: string;
  expires_at: string;
}

export function ProfilePage() {
  const { user, profile, logout, refreshMe } = useAuth();

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [educationStage, setEducationStage] = useState(profile?.educationStage ?? 'CLASS_12');
  const [examTrack, setExamTrack] = useState(profile?.examTrack ?? 'JEE_MAIN_ADVANCED');
  const [targetYear, setTargetYear] = useState(profile?.targetYear ?? 2027);
  const [targetScoreOrPercentile, setTargetScoreOrPercentile] = useState(
    profile?.targetScoreOrPercentile ?? '99+ percentile',
  );
  const [dailyHours, setDailyHours] = useState(profile?.dailyHours ?? 6);
  const [coachingMode, setCoachingMode] = useState(profile?.coachingMode ?? 'SELF_STUDY');
  const [physicsConfidence, setPhysicsConfidence] = useState(profile?.physicsConfidence ?? 3);
  const [chemistryConfidence, setChemistryConfidence] = useState(profile?.chemistryConfidence ?? 3);
  const [mathConfidence, setMathConfidence] = useState(profile?.mathConfidence ?? 3);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState('');

  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiFetch<{ sessions: SessionItem[]; currentSessionId: string }>('/auth/sessions');
      setSessions(res.sessions ?? []);
      setCurrentSessionId(res.currentSessionId ?? '');
    } catch {
      // Static fallback
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      await apiFetch('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          educationStage,
          examTrack,
          targetYear: Number(targetYear),
          targetScoreOrPercentile,
          dailyHours: Number(dailyHours),
          coachingMode,
          physicsConfidence: Number(physicsConfidence),
          chemistryConfidence: Number(chemistryConfidence),
          mathConfidence: Number(mathConfidence),
        }),
      });
      await refreshMe();
      setStatusMsg('Profile and study preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Password change failed');
    }
  };

  const handleVerifyEmail = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await apiFetch('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode }),
      });
      setVerifyCode('');
      await refreshMe();
      setStatusMsg('Email verified successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleResendVerify = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ message: string; devVerificationCode?: string }>(
        '/auth/resend-verification',
        { method: 'POST' },
      );
      setStatusMsg(
        res.devVerificationCode
          ? `${res.message} Dev code: ${res.devVerificationCode}`
          : res.message,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send code');
    }
  };

  const handleSetup2FA = async () => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ secret: string }>('/auth/2fa/setup', { method: 'POST' });
      setTotpSecret(res.secret);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not initialize 2FA');
    }
  };

  const handleEnable2FA = async () => {
    setErrorMsg('');
    try {
      await apiFetch('/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      setTotpSecret('');
      setTotpCode('');
      await refreshMe();
      setStatusMsg('Two-factor authentication enabled.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid 2FA code');
    }
  };

  const handleDisable2FA = async () => {
    await apiFetch('/auth/2fa/disable', { method: 'POST' });
    await refreshMe();
    setStatusMsg('Two-factor authentication disabled.');
  };

  const handleRevokeSession = async (id: string) => {
    await apiFetch(`/auth/sessions/${id}/revoke`, { method: 'POST' });
    await loadSessions();
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      await logout();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Account deletion failed');
    }
  };

  const initials = (profile?.fullName || 'S')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header Summary */}
      <ClayCard>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 12,
                background: '#1A1A1A',
                border: '1px solid #262626',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              {initials}
            </div>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                {profile?.fullName}
              </h1>
              <div style={{ fontSize: 13, color: '#B3B3B3', marginTop: 4 }}>{user?.email}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <ClayBadge tone={user?.emailVerified ? 'mint' : 'terracotta'}>
                  {user?.emailVerified ? 'Email Verified' : 'Email Unverified'}
                </ClayBadge>
                <ClayBadge tone="neutral">
                  Member since {user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
                </ClayBadge>
              </div>
            </div>
          </div>

          <ClayButton variant="secondary" onClick={() => void logout()}>
            <LogOut size={15} /> Logout
          </ClayButton>
        </div>

        {!user?.emailVerified && (
          <div
            style={{
              marginTop: 16,
              padding: 14,
              borderRadius: 10,
              background: 'rgba(216, 174, 112, 0.1)',
              border: '1px solid rgba(216, 174, 112, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13, color: '#D8AE70', fontWeight: 600 }}>
              Verify your email address to secure account recovery.
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="clay-input mono"
                style={{ width: 150, padding: '7px 10px' }}
                placeholder="Verification code"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
              />
              <ClayButton variant="secondary" onClick={() => void handleVerifyEmail()}>
                Verify
              </ClayButton>
              <ClayButton variant="ghost" onClick={() => void handleResendVerify()}>
                Send Code
              </ClayButton>
            </div>
          </div>
        )}
      </ClayCard>

      {statusMsg && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            background: 'rgba(119, 182, 154, 0.12)',
            border: '1px solid rgba(119, 182, 154, 0.35)',
            color: '#77B69A',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            background: 'rgba(215, 123, 123, 0.12)',
            border: '1px solid rgba(215, 123, 123, 0.35)',
            color: '#D77B7B',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Edit Profile & Study Preferences */}
      <ClayCard>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 16 }}>
          Edit Profile &amp; Study Preferences
        </h2>
        <form onSubmit={(e) => void handleSaveProfile(e)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Student Name</label>
            <input className="clay-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Class / Status</label>
            <select className="clay-select" value={educationStage} onChange={(e) => setEducationStage(e.target.value as typeof educationStage)}>
              <option value="CLASS_11">Class 11</option>
              <option value="CLASS_12">Class 12</option>
              <option value="DROPPER">Dropper</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Target Exam</label>
            <select className="clay-select" value={examTrack} onChange={(e) => setExamTrack(e.target.value as typeof examTrack)}>
              <option value="JEE_MAIN">JEE Main</option>
              <option value="JEE_ADVANCED">JEE Advanced</option>
              <option value="JEE_MAIN_ADVANCED">Both (Main &amp; Advanced)</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Exam Year</label>
            <input className="clay-input" type="number" min={2026} max={2032} value={targetYear} onChange={(e) => setTargetYear(Number(e.target.value))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Target Percentile</label>
            <input className="clay-input" value={targetScoreOrPercentile} onChange={(e) => setTargetScoreOrPercentile(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Daily Study Hours</label>
            <input className="clay-input" type="number" min={1} max={16} step={0.5} value={dailyHours} onChange={(e) => setDailyHours(Number(e.target.value))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Coaching Status</label>
            <select className="clay-select" value={coachingMode} onChange={(e) => setCoachingMode(e.target.value as typeof coachingMode)}>
              <option value="COACHING">Coaching</option>
              <option value="SELF_STUDY">Self-study</option>
              <option value="BOTH">Both</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Physics Confidence (1–5)</label>
            <input className="clay-input" type="number" min={1} max={5} value={physicsConfidence} onChange={(e) => setPhysicsConfidence(Number(e.target.value))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Chemistry Confidence (1–5)</label>
            <input className="clay-input" type="number" min={1} max={5} value={chemistryConfidence} onChange={(e) => setChemistryConfidence(Number(e.target.value))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Mathematics Confidence (1–5)</label>
            <input className="clay-input" type="number" min={1} max={5} value={mathConfidence} onChange={(e) => setMathConfidence(Number(e.target.value))} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <ClayButton type="submit" disabled={busy}>
              <CheckCircle2 size={15} /> {busy ? 'Saving...' : 'Save Changes'}
            </ClayButton>
          </div>
        </form>
      </ClayCard>

      {/* Change Password & Security */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <KeyRound size={18} color="#FFFFFF" />
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Change Password</h2>
          </div>
          <form onSubmit={(e) => void handleChangePassword(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              className="clay-input"
              type="password"
              required
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <input
              className="clay-input"
              type="password"
              required
              minLength={8}
              placeholder="New password (min 8 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <ClayButton type="submit" variant="secondary">
              Update Password
            </ClayButton>
          </form>
        </ClayCard>

        <ClayCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Shield size={18} color="#FFFFFF" />
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Security &amp; 2FA</h2>
          </div>
          <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 0 }}>
            Two-factor authentication: <strong style={{ color: '#FFFFFF' }}>{user?.totpEnabled ? 'Enabled' : 'Disabled'}</strong>
          </p>
          {!user?.totpEnabled ? (
            !totpSecret ? (
              <ClayButton variant="secondary" onClick={() => void handleSetup2FA()}>
                Enable 2FA (Authenticator App)
              </ClayButton>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 12, color: '#B3B3B3' }}>
                  Secret Key: <code className="mono" style={{ color: '#FFFFFF' }}>{totpSecret}</code>
                </div>
                <input
                  className="clay-input mono"
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
                <ClayButton onClick={() => void handleEnable2FA()}>Verify &amp; Activate 2FA</ClayButton>
              </div>
            )
          ) : (
            <ClayButton variant="secondary" onClick={() => void handleDisable2FA()}>
              Disable 2FA
            </ClayButton>
          )}

          {sessions.length > 0 && (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #262626' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#B3B3B3', marginBottom: 8 }}>
                ACTIVE SESSIONS
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12,
                    }}
                  >
                    <span>
                      {s.device_name} {s.id === currentSessionId ? '(Current)' : ''}
                    </span>
                    {s.id !== currentSessionId && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#D77B7B',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </ClayCard>
      </div>

      {/* Danger Zone: Account Deletion */}
      <ClayCard>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#D77B7B', margin: 0 }}>
              Delete Account
            </h2>
            <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
              Permanently delete your account and all personal preparation data.
            </p>
          </div>
          {!confirmDeleteOpen ? (
            <ClayButton variant="coral" onClick={() => setConfirmDeleteOpen(true)}>
              <Trash2 size={15} /> Delete Account
            </ClayButton>
          ) : (
            <form onSubmit={(e) => void handleDeleteAccount(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="clay-input"
                type="password"
                required
                placeholder="Confirm password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                style={{ width: 200 }}
              />
              <ClayButton type="submit" variant="coral">
                Confirm Delete
              </ClayButton>
              <ClayButton type="button" variant="ghost" onClick={() => setConfirmDeleteOpen(false)}>
                Cancel
              </ClayButton>
            </form>
          )}
        </div>
      </ClayCard>
    </div>
  );
}
