import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';
import { useAuth } from '../context/AuthContext';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';

type Mode = 'LOGIN' | 'REGISTER' | 'FORGOT' | 'RESET';

export function AuthPage({ initialMode = 'LOGIN' }: { initialMode?: Mode }) {
  const { login, register, googleLogin } = useAuth();
  const navigate = useNavigate();
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !googleBtnRef.current) return;
    if (mode !== 'LOGIN' && mode !== 'REGISTER') return;

    const render = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp) => {
          if (!resp.credential) {
            setError('Google sign-in did not return a credential.');
            return;
          }
          setError('');
          setBusy(true);
          try {
            await googleLogin(resp.credential);
            navigate('/dashboard');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Google sign-in failed');
          } finally {
            setBusy(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        width: 280,
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      render();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = render;
    document.head.appendChild(script);
  }, [mode, googleLogin, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'LOGIN') {
        await login(email.trim(), password, needsTotp ? totpCode.trim() : undefined);
        navigate('/dashboard');
      } else if (mode === 'REGISTER') {
        const res = await register(email.trim(), password, fullName.trim());
        if (res?.devVerificationCode) {
          setNotice(`Verification code (dev): ${res.devVerificationCode}`);
        }
        navigate('/dashboard');
      } else if (mode === 'FORGOT') {
        const res = await apiFetch<{ message: string; devResetCode?: string }>(
          '/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email: email.trim() }),
          },
        );
        setNotice(
          res.devResetCode
            ? `${res.message} Dev code: ${res.devResetCode}`
            : res.message,
        );
        setMode('RESET');
      } else if (mode === 'RESET') {
        const res = await apiFetch<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            resetCode: resetCode.trim(),
            newPassword,
          }),
        });
        setNotice(res.message);
        setMode('LOGIN');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.toLowerCase().includes('two-factor')) {
        setNeedsTotp(true);
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#000000',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '28px 16px',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: 460 }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 22,
          }}
        >
          <Link to="/" style={{ textDecoration: 'none' }}>
            <JeemetryLogo size={34} />
          </Link>
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              color: '#B3B3B3',
              textDecoration: 'none',
            }}
          >
            <ArrowLeft size={14} /> Back to home
          </Link>
        </div>

        <motion.div
          layout
          transition={{ duration: 0.25 }}
          style={{
            background: '#111111',
            border: '1px solid #262626',
            borderRadius: 14,
            padding: 28,
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
          }}
        >
          {/* Mode Tabs */}
          {(mode === 'LOGIN' || mode === 'REGISTER') && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
                background: '#0A0A0A',
                padding: 4,
                borderRadius: 10,
                border: '1px solid #262626',
                marginBottom: 22,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMode('LOGIN');
                  setError('');
                }}
                style={{
                  minHeight: 44,
                  padding: '9px 12px',
                  borderRadius: 7,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 14,
                  fontWeight: 600,
                  background: mode === 'LOGIN' ? '#1A1A1A' : 'transparent',
                  color: mode === 'LOGIN' ? '#FFFFFF' : '#B3B3B3',
                }}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('REGISTER');
                  setError('');
                }}
                style={{
                  minHeight: 44,
                  padding: '9px 12px',
                  borderRadius: 7,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 14,
                  fontWeight: 600,
                  background: mode === 'REGISTER' ? '#1A1A1A' : 'transparent',
                  color: mode === 'REGISTER' ? '#FFFFFF' : '#B3B3B3',
                }}
              >
                Create Account
              </button>
            </div>
          )}

          <h1
            style={{
              fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
              fontSize: 22,
              fontWeight: 800,
              color: '#FFFFFF',
              margin: 0,
            }}
          >
            {mode === 'LOGIN'
              ? 'Welcome back'
              : mode === 'REGISTER'
                ? 'Start your JEE workspace'
                : mode === 'FORGOT'
                  ? 'Reset your password'
                  : 'Enter reset code'}
          </h1>
          <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 6, marginBottom: 20 }}>
            {mode === 'LOGIN'
              ? 'Sign in to access your personalised study plan and evaluation.'
              : mode === 'REGISTER'
                ? 'Free for all JEE Main & Advanced students.'
                : 'Enter your registered email to receive a reset code.'}
          </p>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                key="auth-error"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'rgba(215, 123, 123, 0.12)',
                  border: '1px solid rgba(215, 123, 123, 0.35)',
                  color: '#D77B7B',
                  fontSize: 13,
                  fontWeight: 500,
                  marginBottom: 16,
                }}
              >
                {error}
              </motion.div>
            )}

            {notice && (
              <motion.div
                key="auth-notice"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'rgba(119, 182, 154, 0.12)',
                  border: '1px solid rgba(119, 182, 154, 0.35)',
                  color: '#77B69A',
                  fontSize: 13,
                  fontWeight: 500,
                  marginBottom: 16,
                }}
              >
                {notice}
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mode === 'REGISTER' && (
              <div>
                <label htmlFor="auth-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#FFFFFF', marginBottom: 6 }}>
                  Full Name
                </label>
                <div style={{ position: 'relative' }}>
                  <User size={16} color="#7A7A7A" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    id="auth-name"
                    className="clay-input"
                    style={{ paddingLeft: 38 }}
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g., Aarav Sharma"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#FFFFFF', marginBottom: 6 }}>
                Email Address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="#7A7A7A" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  id="auth-email"
                  className="clay-input"
                  style={{ paddingLeft: 38 }}
                  type="email"
                  required
                  placeholder="student@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {(mode === 'LOGIN' || mode === 'REGISTER') && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label htmlFor="auth-password" style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>
                    Password
                  </label>
                  {mode === 'LOGIN' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('FORGOT');
                        setError('');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#FFFFFF',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} color="#7A7A7A" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    id="auth-password"
                    className="clay-input"
                    style={{ paddingLeft: 38 }}
                    type="password"
                    required
                    minLength={mode === 'REGISTER' ? 8 : 1}
                    placeholder={mode === 'REGISTER' ? 'Minimum 8 characters' : 'Enter your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>
            )}

            {mode === 'LOGIN' && needsTotp && (
              <div>
                <label htmlFor="auth-totp" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#FFFFFF', marginBottom: 6 }}>
                  2FA Authenticator Code
                </label>
                <input
                  id="auth-totp"
                  className="clay-input mono"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                />
              </div>
            )}

            {mode === 'RESET' && (
              <>
                <div>
                  <label htmlFor="reset-code" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#FFFFFF', marginBottom: 6 }}>
                    Reset Code
                  </label>
                  <input
                    id="reset-code"
                    className="clay-input mono"
                    required
                    placeholder="8-character code"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-pw" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#FFFFFF', marginBottom: 6 }}>
                    New Password
                  </label>
                  <input
                    id="reset-new-pw"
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

            <ClayButton type="submit" magnetic disabled={busy} style={{ width: '100%', padding: '12px 18px', marginTop: 4 }}>
              {busy
                ? 'Please wait...'
                : mode === 'LOGIN'
                  ? 'Sign In'
                  : mode === 'REGISTER'
                    ? 'Create Free Account'
                    : mode === 'FORGOT'
                      ? 'Send Reset Code'
                      : 'Update Password'}
              {!busy && <ArrowRight size={16} />}
            </ClayButton>

            {(mode === 'FORGOT' || mode === 'RESET') && (
              <button
                type="button"
                onClick={() => {
                  setMode('LOGIN');
                  setError('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#FFFFFF',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  marginTop: 4,
                }}
              >
                Back to Sign In
              </button>
            )}
          </form>

          {/* Direct Google Account Sign-In (No Clerk) */}
          {(mode === 'LOGIN' || mode === 'REGISTER') && (
            <div style={{ marginTop: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <div style={{ flex: 1, height: 1, background: '#262626' }} />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#7A7A7A', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Or
                </span>
                <div style={{ flex: 1, height: 1, background: '#262626' }} />
              </div>

              {GOOGLE_CLIENT_ID ? (
                <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center', minHeight: 44 }} />
              ) : (
                <div style={{ textAlign: 'center', fontSize: 12, color: '#888888', padding: '8px 10px', borderRadius: 10, border: '1px solid #262626', background: '#0A0A0A' }}>
                  Google Sign-In ready — add <strong style={{ color: '#FFFFFF' }}>VITE_GOOGLE_CLIENT_ID</strong> in your environment to enable your Google account picker.
                </div>
              )}
            </div>
          )}

          <div
            style={{
              marginTop: 20,
              paddingTop: 16,
              borderTop: '1px solid #262626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontSize: 12,
              color: '#B3B3B3',
            }}
          >
            <ShieldCheck size={14} color="#77B69A" />
            <span>Encrypted sessions &amp; private student data</span>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
