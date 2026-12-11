import { Link } from 'react-router-dom';
import { Lock, Sparkles } from 'lucide-react';
import { ClayButton } from './ClayButton';
import { ClayCard } from './ClayCard';

interface ProGateProps {
  title: string;
  description: string;
}

export function ProGate({ title, description }: ProGateProps) {
  return (
    <ClayCard
      padding="28px"
      style={{
        textAlign: 'center',
        border: '1px solid rgba(230, 199, 123, 0.3)',
        maxWidth: 560,
        margin: '16px auto',
      }}
    >
      <div
        className="clay-inset"
        style={{
          width: 54,
          height: 54,
          borderRadius: 16,
          margin: '0 auto 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--accent-gold)',
        }}
      >
        <Lock size={24} />
      </div>
      <h2 style={{ fontSize: 20, fontWeight: 800 }}>{title}</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 8 }}>{description}</p>
      <div style={{ marginTop: 18 }}>
        <Link to="/settings" style={{ textDecoration: 'none' }}>
          <ClayButton variant="gold">
            <Sparkles size={16} /> Unlock Pro for ₹99 (UPI)
          </ClayButton>
        </Link>
      </div>
    </ClayCard>
  );
}
