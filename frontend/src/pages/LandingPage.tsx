import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';

export function LandingPage() {
  return (
    <div
      style={{
        minHeight: '100svh',
        background: '#000000',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '20px 20px 28px',
      }}
    >
      {/* Minimal Top Bar */}
      <header
        style={{
          width: '100%',
          maxWidth: 960,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Link to="/" style={{ textDecoration: 'none', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
          <JeemetryLogo size={30} />
        </Link>

        <Link
          to="/login"
          style={{
            minHeight: 40,
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0 16px',
            borderRadius: 10,
            border: '1px solid #262626',
            background: '#111111',
            color: '#FFFFFF',
            textDecoration: 'none',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          Login
        </Link>
      </header>

      {/* Focused Student-First Center */}
      <main
        style={{
          width: '100%',
          maxWidth: 460,
          margin: '0 auto',
          textAlign: 'center',
          padding: '24px 0',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1
            style={{
              fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
              fontSize: 'clamp(30px, 7vw, 44px)',
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              color: '#FFFFFF',
              margin: 0,
            }}
          >
            Focus on JEE.
            <br />
            Track what matters.
          </h1>

          <p
            style={{
              fontSize: 15,
              lineHeight: 1.55,
              color: '#B3B3B3',
              margin: '16px auto 28px',
              maxWidth: 360,
            }}
          >
            Your clean daily study plan, chapter formulas, and PYQ practice in one place.
          </p>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              maxWidth: 280,
              margin: '0 auto',
            }}
          >
            <Link
              to="/register"
              style={{
                minHeight: 48,
                background: '#FFFFFF',
                color: '#000000',
                textDecoration: 'none',
                borderRadius: 12,
                fontSize: 15,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              Start Studying <ArrowRight size={17} />
            </Link>
            <Link
              to="/login"
              style={{
                minHeight: 44,
                background: 'transparent',
                color: '#B3B3B3',
                textDecoration: 'none',
                borderRadius: 12,
                fontSize: 14,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid #262626',
              }}
            >
              I already have an account
            </Link>
          </div>
        </motion.div>
      </main>

      {/* Clean Branding Footer — no URLs */}
      <footer
        style={{
          width: '100%',
          maxWidth: 960,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            fontSize: 12,
            color: '#888888',
          }}
        >
          <span>Powered by</span>
          <img
            src="/assets/mybooksx-logo.png"
            alt="MyBooksX"
            style={{ width: 15, height: 15, borderRadius: 3, objectFit: 'cover' }}
          />
          <strong style={{ color: '#FFFFFF', fontWeight: 700 }}>MyBooksX</strong>
        </div>

        <div style={{ display: 'flex', gap: 18, fontSize: 12, color: '#666666' }}>
          <Link to="/privacy" style={{ color: 'inherit', textDecoration: 'none' }}>Privacy</Link>
          <Link to="/terms" style={{ color: 'inherit', textDecoration: 'none' }}>Terms</Link>
          <Link to="/contact" style={{ color: 'inherit', textDecoration: 'none' }}>Contact</Link>
        </div>
      </footer>
    </div>
  );
}
