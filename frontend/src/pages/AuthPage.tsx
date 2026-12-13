import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ClerkLoaded, ClerkLoading, SignIn } from '@clerk/clerk-react';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { BRAND } from '../config/brand';
import { CLERK_PUBLISHABLE_KEY } from '../config/clerk';
import { useAuth } from '../context/AuthContext';

type Mode = 'LOGIN' | 'REGISTER' | 'FORGOT' | 'RESET';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function AuthPage() {
  const clerkKey = CLERK_PUBLISHABLE_KEY;
  const { login, register, googleLogin } = useAuth();
  const [mode, setMode] = useState<Mode>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [clerkTimedOut, setClerkTimedOut] = useState(false);

  useEffect(() => {
    if (!clerkKey) return;
    const t = window.setTimeout(() => setClerkTimedOut(true), 3500);
    return () => window.clearTimeout(t);
  }, [clerkKey]);

  const [googleClientId, setGoogleClientId] = useState<string>(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
  );
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (googleClientId) return;
    apiFetch<{ googleClientId?: string | null }>('/config')
      .then((cfg) => {
        if (cfg.googleClientId) setGoogleClientId(cfg.googleClientId);
      })
      .catch(() => {
        // Static mode or config unavailable
      });
  }, [googleClientId]);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initGis = () => {
      const gis = window.google?.accounts?.id;
      if (!gis || !googleBtnRef.current) return;
      gis.initialize({
        client_id: googleClientId,
        callback: (resp) => {
          if (!resp.credential) return;
          setError('');
          setBusy(true);
          void googleLogin(resp.credential)
            .catch((err) => setError(err instanceof Error ? err.message : 'Google Sign-In failed'))
            .finally(() => setBusy(false));
        },
      });
      googleBtnRef.current.innerHTML = '';
      gis.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        width: 340,
      });
    };

    if (window.google?.accounts?.id) {
      initGis();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGis;
    document.head.appendChild(script);
  }, [googleClientId, googleLogin]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'LOGIN') {
        await login(email, password);
      } else if (mode === 'REGISTER') {
        await register(email, password, fullName);
      } else if (mode === 'FORGOT') {
        const res = await apiFetch<{ message: string; devResetCode?: string }>(
          '/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          },
        );
        setNotice(
          res.devResetCode
            ? `${res.message} Local reset code: ${res.devResetCode}`
            : res.message,
        );
        setMode('RESET');
      } else if (mode === 'RESET') {
        const res = await apiFetch<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, resetCode, newPassword }),
        });
        setNotice(res.message);
        setMode('LOGIN');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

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
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            className="clay-card"
            style={{
              width: 56,
              height: 56,
              borderRadius: 18,
              margin: '0 auto 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-violet)',
            }}
          >
            <ShieldCheck size={28} />
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>{BRAND.appName}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6 }}>
            {BRAND.tagline}
          </p>
        </div>

        <ClayCard padding="26px">
          {clerkKey && !clerkTimedOut ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <ClerkLoading>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '16px 0' }}>
                  Loading Clerk Sign-In...
                </div>
              </ClerkLoading>
              <ClerkLoaded>
                <SignIn
                  routing="hash"
                  appearance={{
                    variables: {
                      colorPrimary: '#FF8A3D',
                      colorBackground: 'rgba(10, 10, 14, 0.88)',
                      colorText: '#F7F5F3',
                      colorTextSecondary: '#A6A3AE',
                      colorInputBackground: 'rgba(6, 6, 9, 0.78)',
                      colorInputText: '#F7F5F3',
                      borderRadius: '13px',
                    },
                  }}
                />
              </ClerkLoaded>
              <button
                type="button"
                onClick={() => setClerkTimedOut(true)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent-orange)',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                Use Email &amp; Password instead
              </button>
              <Link to="/privacy" style={{ color: 'var(--text-muted)', fontSize: 12, textDecoration: 'none' }}>
                Privacy &amp; Terms
              </Link>
            </div>
          ) : (
            <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            <ClayButton
              type="button"
              variant={mode === 'LOGIN' ? 'primary' : 'ghost'}
              fullWidth
              onClick={() => {
                setMode('LOGIN');
                setError('');
              }}
            >
              Sign In
            </ClayButton>
            <ClayButton
              type="button"
              variant={mode === 'REGISTER' ? 'primary' : 'ghost'}
              fullWidth
              onClick={() => {
                setMode('REGISTER');
                setError('');
              }}
            >
              Create Account
            </ClayButton>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mode === 'REGISTER' && (
              <div>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Student Name
                </label>
                <input
                  className="clay-input"
                  type="text"
                  required
                  placeholder="Aarav Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Email Address
              </label>
              <input
                className="clay-input"
                type="email"
                required
                placeholder="aspirant@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {(mode === 'LOGIN' || mode === 'REGISTER') && (
              <div>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Password
                </label>
                <input
                  className="clay-input"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}

            {mode === 'RESET' && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Reset Code
                  </label>
                  <input
                    className="clay-input mono"
                    type="text"
                    required
                    placeholder="8-character code"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    New Password
                  </label>
                  <input
                    className="clay-input"
                    type="password"
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
              </>
            )}

            {error && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(229, 140, 138, 0.12)',
                  border: '1px solid rgba(229, 140, 138, 0.3)',
                  color: 'var(--accent-coral)',
                  fontSize: 13,
                }}
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(155, 215, 180, 0.12)',
                  border: '1px solid rgba(155, 215, 180, 0.3)',
                  color: 'var(--accent-mint)',
                  fontSize: 13,
                }}
              >
                {notice}
              </div>
            )}

            <ClayButton type="submit" disabled={busy} fullWidth>
              {busy
                ? 'Please wait...'
                : mode === 'LOGIN'
                  ? 'Sign In'
                  : mode === 'REGISTER'
                    ? 'Create Private Account'
                    : mode === 'FORGOT'
                      ? 'Send Reset Code'
                      : 'Update Password'}
              <ArrowRight size={16} />
            </ClayButton>
          </form>

          {(mode === 'LOGIN' || mode === 'REGISTER') && (
            <div style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '10px 0 12px', color: 'var(--text-muted)', fontSize: 12 }}>
                <div style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
                <span>OR</span>
                <div style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
              </div>
              {googleClientId ? (
                <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }} />
              ) : (
                <ClayButton
                  type="button"
                  variant="ghost"
                  fullWidth
                  onClick={() =>
                    setNotice(
                      'To open the Google account picker on workers.dev, add your Clerk Development key (pk_test_...) as VITE_CLERK_PUBLISHABLE_KEY in Cloudflare Build Environment Variables.',
                    )
                  }
                >
                  Continue with Google
                </ClayButton>
              )}
            </div>
          )}

          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13,
            }}
          >
            {mode === 'LOGIN' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('FORGOT');
                  setError('');
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent-violet)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: 0,
                }}
              >
                <KeyRound size={14} /> Forgot password?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('LOGIN');
                  setError('');
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Back to Sign In
              </button>
            )}
            <Link to="/privacy" style={{ color: 'var(--text-muted)', fontSize: 12, textDecoration: 'none' }}>
              Privacy &amp; Terms
            </Link>
          </div>
            </>
          )}
        </ClayCard>
      </div>
    </div>
  );
}
