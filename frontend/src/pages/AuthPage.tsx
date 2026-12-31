import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';
import { GOOGLE_CLIENT_ID } from '../config/google';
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

export function AuthPage(_props: { initialMode?: 'LOGIN' | 'REGISTER' | 'FORGOT' | 'RESET' }) {
  const { googleLogin } = useAuth();
  const navigate = useNavigate();
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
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
        shape: 'pill',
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
  }, [googleLogin, navigate]);

  return (
    <div
      style={{
        minHeight: '100svh',
        background: '#000000',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '24px 16px',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: 380 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 22 }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <JeemetryLogo size={42} />
          </Link>
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: '#888888',
              fontSize: 13,
              textDecoration: 'none',
              marginTop: 12,
            }}
          >
            <ArrowLeft size={14} /> Back to home
          </Link>
        </div>

        <div
          style={{
            background: '#111111',
            border: '1px solid #262626',
            borderRadius: 16,
            padding: '28px 22px',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
            textAlign: 'center',
          }}
        >
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Sign in to Jeemetry</h1>
            <p style={{ fontSize: 13, color: '#B3B3B3', margin: '6px 0 0' }}>
              Continue with your Google account.
            </p>
          </div>

          <div
            ref={googleBtnRef}
            style={{
              minHeight: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
            }}
          />

          {busy && (
            <div style={{ fontSize: 12, color: '#B3B3B3' }}>Signing you in...</div>
          )}

          {error && (
            <div style={{ fontSize: 12, color: '#F87171', fontWeight: 600 }}>{error}</div>
          )}

          <div
            style={{
              width: '100%',
              paddingTop: 14,
              borderTop: '1px solid #262626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              fontSize: 11,
              color: '#888888',
            }}
          >
            <ShieldCheck size={14} color="#77B69A" />
            <span>One active device per Google account</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
