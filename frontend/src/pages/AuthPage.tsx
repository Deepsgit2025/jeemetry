import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ClerkLoaded, ClerkLoading, SignIn } from '@clerk/react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { BRAND } from '../config/brand';
import { CLERK_PUBLISHABLE_KEY } from '../config/clerk';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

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
  const { theme } = useTheme();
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
        width: Math.min(320, Math.max(240, window.innerWidth - 64)),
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
        padding: '24px 16px',
        background: 'transparent',
      }}
    >
      <div style={{ width: '100%', maxWidth: 400, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              margin: '0 auto 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--bg-secondary-card)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--accent-sage)',
            }}
          >
            <ShieldCheck size={22} strokeWidth={1.8} />
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            {BRAND.appName}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            Your JEE Journey
          </p>
        </div>

        {clerkKey && !clerkTimedOut ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <ClerkLoading>
              <ClayCard padding="24px" style={{ width: '100%', textAlign: 'center' }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Loading sign-in...
                </div>
              </ClayCard>
            </ClerkLoading>
            <ClerkLoaded>
              <SignIn
                routing="hash"
                appearance={{
                  variables:
                    theme === 'graphite'
                      ? {
                          colorPrimary: '#91A394',
                          colorBackground: '#2C322E',
                          colorForeground: '#E3E6E1',
                          colorMutedForeground: '#AEB5AD',
                          colorInput: '#272C29',
                          colorInputForeground: '#E3E6E1',
                          borderRadius: '12px',
                        }
                      : theme === 'forest'
                        ? {
                            colorPrimary: '#829A83',
                            colorBackground: '#24372F',
                            colorForeground: '#F0EBDD',
                            colorMutedForeground: '#B5B9AD',
                            colorInput: '#1D2B24',
                            colorInputForeground: '#F0EBDD',
                            borderRadius: '12px',
                          }
                        : theme === 'cloud'
                          ? {
                              colorPrimary: '#7D9185',
                              colorBackground: '#FFFFFF',
                              colorForeground: '#343936',
                              colorMutedForeground: '#737974',
                              colorInput: '#F4F5F3',
                              colorInputForeground: '#343936',
                              borderRadius: '12px',
                            }
                          : {
                              colorPrimary: '#173F3A',
                              colorBackground: '#FFFEFA',
                              colorForeground: '#292D2A',
                              colorMutedForeground: '#77796F',
                              colorInput: '#F7F3E9',
                              colorInputForeground: '#292D2A',
                              borderRadius: '12px',
                            },
                  elements: {
                    card: {
                      border:
                        theme === 'graphite'
                          ? '1px solid #3A423C'
                          : theme === 'forest'
                            ? '1px solid #35473C'
                            : theme === 'cloud'
                              ? '1px solid #E3E5E2'
                              : '1px solid #E6DDCB',
                      boxShadow: '0 4px 16px rgba(10, 12, 11, 0.16)',
                    },
                  },
                }}
              />
            </ClerkLoaded>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
              <button
                type="button"
                onClick={() => setClerkTimedOut(true)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  fontSize: 12,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Use email &amp; password
              </button>
              <span>&middot;</span>
              <Link to="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
                Privacy &amp; Terms
              </Link>
            </div>
          </div>
        ) : (
          <ClayCard padding="24px" style={{ width: '100%' }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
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
                Sign Up
              </ClayButton>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {mode === 'REGISTER' && (
                <input
                  className="clay-input"
                  type="text"
                  required
                  placeholder="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              )}

              <input
                className="clay-input"
                type="email"
                required
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              {(mode === 'LOGIN' || mode === 'REGISTER') && (
                <input
                  className="clay-input"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Password (8+ characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}

              {mode === 'RESET' && (
                <>
                  <input
                    className="clay-input mono"
                    type="text"
                    required
                    placeholder="8-character reset code"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                  />
                  <input
                    className="clay-input"
                    type="password"
                    required
                    minLength={8}
                    placeholder="New password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </>
              )}

              {error && (
                <div style={{ color: 'var(--accent-coral)', fontSize: 13 }}>{error}</div>
              )}

              {notice && (
                <div style={{ color: 'var(--accent-mint)', fontSize: 13 }}>{notice}</div>
              )}

              <ClayButton type="submit" disabled={busy} fullWidth>
                {busy
                  ? 'Please wait...'
                  : mode === 'LOGIN'
                    ? 'Sign In'
                    : mode === 'REGISTER'
                      ? 'Create Account'
                      : mode === 'FORGOT'
                        ? 'Send Reset Code'
                        : 'Update Password'}
                <ArrowRight size={15} />
              </ClayButton>
            </form>

            {(mode === 'LOGIN' || mode === 'REGISTER') && (clerkKey || googleClientId) && (
              <div style={{ marginTop: 12 }}>
                {googleClientId ? (
                  <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }} />
                ) : (
                  <ClayButton
                    type="button"
                    variant="ghost"
                    fullWidth
                    onClick={() => setClerkTimedOut(false)}
                  >
                    Continue with Google
                  </ClayButton>
                )}
              </div>
            )}

            <div
              style={{
                marginTop: 16,
                paddingTop: 12,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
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
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Forgot password?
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
              <Link to="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
                Privacy &amp; Terms
              </Link>
            </div>
          </ClayCard>
        )}
      </div>
    </div>
  );
}
