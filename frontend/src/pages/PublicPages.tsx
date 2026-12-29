import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';
import { BRAND } from '../config/brand';

function PublicLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: '#000000', color: '#FFFFFF', padding: '24px 16px' }}>
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <JeemetryLogo size={32} />
          </Link>
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              color: '#FFFFFF',
              textDecoration: 'none',
            }}
          >
            <ArrowLeft size={14} /> Back to home
          </Link>
        </div>

        <div
          style={{
            background: '#111111',
            border: '1px solid #262626',
            borderRadius: 12,
            padding: 32,
          }}
        >
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontSize: 26, fontWeight: 800, color: '#FFFFFF', marginTop: 0 }}>
            {title}
          </h1>
          <div style={{ fontSize: 15, lineHeight: 1.7, color: '#B3B3B3' }}>{children}</div>
        </div>
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <PublicLayout title="About JEEMETRY">
      <p>
        JEEMETRY is a personalised JEE Main &amp; Advanced preparation platform designed to help
        students bring structure, clarity, and measurable progress to their daily study routine.
      </p>
      <p>
        Instead of overwhelming students with cluttered dashboards, JEEMETRY focuses on chapter-wise
        tracking, verified previous-year question mastery (requiring at least two correct PYQs to
        complete a topic), daily study planning, and honest preparation health diagnostics.
      </p>
      <p>
        JEEMETRY is currently <strong>completely free</strong> for all students.
      </p>
    </PublicLayout>
  );
}

export function ContactPage() {
  return (
    <PublicLayout title="Contact JEEMETRY">
      <p>
        Have a question, feedback, or need help with your student account? Reach out to our team
        directly.
      </p>
      <div
        style={{
          marginTop: 20,
          padding: 18,
          borderRadius: 12,
          background: '#0A0A0A',
          border: '1px solid #262626',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Mail size={18} color="#FFFFFF" />
        <a
          href={`mailto:${BRAND.supportEmail}`}
          style={{ color: '#FFFFFF', fontWeight: 700, textDecoration: 'none' }}
        >
          {BRAND.supportEmail}
        </a>
      </div>
    </PublicLayout>
  );
}
