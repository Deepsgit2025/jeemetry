import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ClayButton } from './ClayButton';
import { ClayCard } from './ClayCard';

interface ProGateProps {
  title?: string;
  description?: string;
}

export function ProGate({
  title = 'Unlock your complete JEE preparation system.',
  description = 'Get full Physics, Chemistry & Mathematics syllabus tracking, PYQ diagnostics, smart revisions, mistake notebook, and readiness intelligence.',
}: ProGateProps) {
  return (
    <ClayCard
      padding="28px"
      style={{
        textAlign: 'center',
        border: '1px solid var(--border-highlight)',
        maxWidth: 540,
        margin: '24px auto',
      }}
    >
      <div
        className="clay-inset"
        style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          margin: '0 auto 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--accent-primary)',
        }}
      >
        <Lock size={22} />
      </div>
      <h2 style={{ fontSize: 20, fontWeight: 800 }}>{title}</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 8 }}>{description}</p>
      <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-gold)', marginTop: 12 }}>
        ₹499 one-time &middot; Lifetime access &middot; Single-device protection
      </div>
      <div style={{ marginTop: 18 }}>
        <Link to="/settings" style={{ textDecoration: 'none' }}>
          <ClayButton variant="primary">Unlock Premium</ClayButton>
        </Link>
      </div>
    </ClayCard>
  );
}

export function RequirePremiumView({
  children,
  title,
  description,
}: {
  children: ReactNode;
  title?: string;
  description?: string;
}) {
  const { isPremium } = useAuth();
  if (!isPremium) {
    return <ProGate title={title} description={description} />;
  }
  return <>{children}</>;
}
