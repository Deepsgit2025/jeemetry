import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Flame,
  Layers,
  ListChecks,
  Target,
} from 'lucide-react';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';

const FEATURES = [
  {
    icon: Layers,
    title: 'Student-Aware Evaluation Engine',
    description:
      'Separates self-reported confidence from objectively verified PYQ and mock performance across 10 diagnostic categories.',
  },
  {
    icon: BookOpen,
    title: 'Chapter-Wise & Topic Tracking',
    description:
      'Structured Physics, Chemistry, and Mathematics coverage with granular chapter statuses and confidence tracking.',
  },
  {
    icon: ListChecks,
    title: 'Verified Topic Mastery Rule',
    description:
      'A topic is only marked mastered after answering at least two PYQs correctly — preventing false completion.',
  },
  {
    icon: CheckCircle2,
    title: 'Previous-Year Question Practice',
    description:
      'Practise JEE Main & Advanced MCQs and numericals with step-by-step explanations and accuracy tracking.',
  },
  {
    icon: Target,
    title: 'Rule-Based Recommendations',
    description:
      'Actionable "Your next best action" guidance explaining why each chapter or revision task is prioritized.',
  },
  {
    icon: BarChart3,
    title: 'Subject-Wise Analytics',
    description:
      'Compare Physics, Chemistry, and Mathematics readiness, accuracy, revision consistency, and weak topics.',
  },
  {
    icon: Flame,
    title: 'Goals, Streaks & Study Habits',
    description:
      'Align daily study targets with your realistic availability, mock test frequency, and exam timeline.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create your account',
    desc: 'Register securely to keep your syllabus progress, mock history, and evaluation data private.',
  },
  {
    step: '02',
    title: 'Complete the 7-step diagnostic setup',
    desc: 'Share your education stage, background, targets, mock scores, subject confidence, and study habits.',
  },
  {
    step: '03',
    title: 'Get your preparation evaluation',
    desc: 'See honest, evidence-backed classification and where your self-assessment differs from accuracy.',
  },
  {
    step: '04',
    title: 'Follow your next best action',
    desc: 'Practise PYQs, master topics with verified answers, and track subject-wise readiness.',
  },
];

export function LandingPage() {
  return (
    <div style={{ minHeight: '100vh', background: '#000000', color: '#FFFFFF' }}>
      {/* Header */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: '#0A0A0A',
          borderBottom: '1px solid #262626',
        }}
      >
        <div
          style={{
            maxWidth: 1140,
            margin: '0 auto',
            padding: '14px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <Link to="/" style={{ textDecoration: 'none' }}>
            <JeemetryLogo size={32} />
          </Link>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <a href="#features" style={{ fontSize: 14, fontWeight: 500, color: '#B3B3B3', textDecoration: 'none', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
              Features
            </a>
            <a href="#for-parents" style={{ fontSize: 14, fontWeight: 500, color: '#B3B3B3', textDecoration: 'none', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
              For Parents
            </a>
            <a href="#how-it-works" style={{ fontSize: 14, fontWeight: 500, color: '#B3B3B3', textDecoration: 'none', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
              How it works
            </a>
            <Link
              to="/login"
              style={{
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
                fontSize: 14,
                fontWeight: 600,
                color: '#FFFFFF',
                textDecoration: 'none',
                padding: '8px 14px',
                borderRadius: 8,
                border: '1px solid #262626',
                background: '#1A1A1A',
              }}
            >
              Login
            </Link>
            <Link
              to="/register"
              style={{
                minHeight: 44,
                fontSize: 14,
                fontWeight: 600,
                color: '#000000',
                textDecoration: 'none',
                padding: '8px 16px',
                borderRadius: 8,
                background: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              Get Started <ArrowRight size={15} />
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section style={{ maxWidth: 1140, margin: '0 auto', padding: '64px 24px 56px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 44,
            alignItems: 'center',
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '5px 12px',
                borderRadius: 6,
                background: '#111111',
                border: '1px solid #262626',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 600,
                marginBottom: 18,
              }}
            >
              JEE Main &amp; Advanced Intelligence Platform — Free
            </div>

            <h1
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                fontSize: 'clamp(32px, 4.2vw, 46px)',
                fontWeight: 800,
                lineHeight: 1.14,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
                margin: 0,
              }}
            >
              Your JEE preparation. Finally, under control.
            </h1>

            <p
              style={{
                fontSize: 16,
                lineHeight: 1.6,
                color: '#B3B3B3',
                marginTop: 18,
                marginBottom: 28,
                maxWidth: 520,
              }}
            >
              Plan your preparation, master important topics, practise previous-year questions and
              get an honest, evidence-based evaluation of what to study next.
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link
                to="/register"
                style={{
                  background: '#FFFFFF',
                  color: '#000000',
                  textDecoration: 'none',
                  fontWeight: 700,
                  fontSize: 14,
                  padding: '11px 22px',
                  borderRadius: 8,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                Get Started <ArrowRight size={16} />
              </Link>
              <Link
                to="/login"
                style={{
                  background: '#111111',
                  color: '#FFFFFF',
                  border: '1px solid #262626',
                  textDecoration: 'none',
                  fontWeight: 600,
                  fontSize: 14,
                  padding: '11px 22px',
                  borderRadius: 8,
                }}
              >
                Login
              </Link>
            </div>
          </motion.div>

          {/* Preview Panel */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            style={{
              background: '#111111',
              border: '1px solid #262626',
              borderRadius: 12,
              padding: 24,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 14,
                borderBottom: '1px solid #262626',
                marginBottom: 18,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#7A7A7A', letterSpacing: '0.05em' }}>
                  STUDENT INTELLIGENCE ENGINE
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF', marginTop: 3 }}>
                  Verified vs. Self-Reported Progress
                </div>
              </div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: 6,
                  background: 'rgba(119, 182, 154, 0.12)',
                  color: '#77B69A',
                  border: '1px solid rgba(119, 182, 154, 0.3)',
                }}
              >
                Evidence-Based
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[
                { subject: 'Physics', pct: 64, color: '#FFFFFF' },
                { subject: 'Chemistry', pct: 58, color: '#77B69A' },
                { subject: 'Mathematics', pct: 51, color: '#D8AE70' },
              ].map((row) => (
                <div key={row.subject}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    <span style={{ color: '#FFFFFF' }}>{row.subject}</span>
                    <span className="mono" style={{ color: '#B3B3B3' }}>{row.pct}%</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: '#1A1A1A', overflow: 'hidden' }}>
                    <div style={{ width: `${row.pct}%`, height: '100%', background: row.color }} />
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                marginTop: 18,
                padding: 14,
                borderRadius: 8,
                background: '#1A1A1A',
                border: '1px solid #262626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>2-PYQ Mastery Rule</div>
                <div style={{ fontSize: 12, color: '#B3B3B3', marginTop: 2 }}>
                  Answer at least two PYQs correctly to mark a topic complete.
                </div>
              </div>
              <CheckCircle2 size={18} color="#77B69A" style={{ flexShrink: 0 }} />
            </div>
          </motion.div>
        </div>
      </section>

      {/* For Parents */}
      <section
        id="for-parents"
        style={{
          padding: '56px 24px',
          borderTop: '1px solid #262626',
          background: '#000000',
        }}
      >
        <div style={{ maxWidth: 1140, margin: '0 auto' }}>
          <div style={{ maxWidth: 640, marginBottom: 28 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#D8AE70', marginBottom: 8 }}>
              For Parents
            </div>
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontSize: 28, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
              Honest visibility into your child&apos;s JEE preparation
            </h2>
            <p style={{ fontSize: 14, color: '#B3B3B3', marginTop: 8, lineHeight: 1.6 }}>
              JEEMetry is a structured study &amp; verification workspace that replaces guesswork with measurable daily progress.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 16 }}>
            <div style={{ background: '#111111', border: '1px solid #262626', borderRadius: 10, padding: 20 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF' }}>What JEEMetry Is</div>
              <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 8, lineHeight: 1.6 }}>
                A unified tracker for Physics, Chemistry, and Mathematics syllabus coverage, PYQ practice, short notes, and mock test analysis.
              </p>
            </div>
            <div style={{ background: '#111111', border: '1px solid #262626', borderRadius: 10, padding: 20 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF' }}>Why It Helps</div>
              <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 8, lineHeight: 1.6 }}>
                Students cannot mark a topic mastered just by ticking a box — they must solve two verified PYQs correctly, surfacing real weak chapters early.
              </p>
            </div>
            <div style={{ background: '#111111', border: '1px solid #262626', borderRadius: 10, padding: 20 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF' }}>How to Start</div>
              <p style={{ fontSize: 13, color: '#B3B3B3', marginTop: 8, lineHeight: 1.6 }}>
                Create a private student account in 60 seconds, complete the 7-step diagnostic setup, and review readiness and weekly habits together.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section
        id="features"
        style={{
          background: '#0A0A0A',
          borderTop: '1px solid #262626',
          borderBottom: '1px solid #262626',
          padding: '60px 24px',
        }}
      >
        <div style={{ maxWidth: 1140, margin: '0 auto' }}>
          <div style={{ maxWidth: 580, marginBottom: 32 }}>
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontSize: 28, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
              Built for disciplined JEE preparation
            </h2>
            <p style={{ fontSize: 14, color: '#B3B3B3', marginTop: 8, lineHeight: 1.6 }}>
              Every component is grounded in your real study activity, accuracy, and syllabus progress.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  style={{
                    background: '#111111',
                    border: '1px solid #262626',
                    borderRadius: 10,
                    padding: 20,
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      background: '#1A1A1A',
                      border: '1px solid #262626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 14,
                    }}
                  >
                    <Icon size={18} color="#FFFFFF" />
                  </div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF', margin: 0 }}>{f.title}</h3>
                  <p style={{ fontSize: 13, color: '#B3B3B3', lineHeight: 1.55, marginTop: 8, marginBottom: 0 }}>
                    {f.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" style={{ maxWidth: 1140, margin: '0 auto', padding: '60px 24px' }}>
        <div style={{ maxWidth: 540, marginBottom: 32 }}>
          <h2 style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontSize: 28, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
            How it works
          </h2>
          <p style={{ fontSize: 14, color: '#B3B3B3', marginTop: 8 }}>
            Structured onboarding, honest evaluation, and clear next steps.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16 }}>
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              style={{
                background: '#111111',
                border: '1px solid #262626',
                borderRadius: 10,
                padding: 20,
              }}
            >
              <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#FFFFFF' }}>
                {item.step}
              </span>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF', marginTop: 8, marginBottom: 6 }}>
                {item.title}
              </h3>
              <p style={{ fontSize: 13, color: '#B3B3B3', lineHeight: 1.55, margin: 0 }}>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section style={{ maxWidth: 1140, margin: '0 auto', padding: '0 24px 64px' }}>
        <div
          style={{
            background: '#111111',
            border: '1px solid #262626',
            borderRadius: 12,
            padding: '36px 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 20,
          }}
        >
          <div>
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontSize: 24, fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
              Ready to evaluate your JEE preparation?
            </h2>
            <p style={{ fontSize: 14, color: '#B3B3B3', marginTop: 8, marginBottom: 0 }}>
              Create your free account and get your personalised study diagnosis.
            </p>
          </div>
          <Link
            to="/register"
            style={{
              background: '#FFFFFF',
              color: '#000000',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: 14,
              padding: '11px 22px',
              borderRadius: 8,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            Create Free Account <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ background: '#0A0A0A', borderTop: '1px solid #262626', padding: '24px' }}>
        <div
          style={{
            maxWidth: 1140,
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <JeemetryLogo size={26} />
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 13 }}>
            <Link to="/about" style={{ color: '#B3B3B3', textDecoration: 'none' }}>About</Link>
            <Link to="/privacy" style={{ color: '#B3B3B3', textDecoration: 'none' }}>Privacy Policy</Link>
            <Link to="/terms" style={{ color: '#B3B3B3', textDecoration: 'none' }}>Terms</Link>
            <Link to="/contact" style={{ color: '#B3B3B3', textDecoration: 'none' }}>Contact</Link>
            <Link to="/login" style={{ color: '#FFFFFF', fontWeight: 600, textDecoration: 'none' }}>Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
