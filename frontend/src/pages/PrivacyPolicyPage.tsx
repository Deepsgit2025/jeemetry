import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { ClayCard } from '../components/ui/ClayCard';
import { BRAND } from '../config/brand';

export function PrivacyPolicyPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', padding: '28px 20px' }}>
      <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: 'var(--text-secondary)',
            textDecoration: 'none',
            fontSize: 14,
          }}
        >
          <ArrowLeft size={16} /> Back to {BRAND.appName}
        </Link>

        <ClayCard padding="26px">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <ShieldCheck size={24} color="var(--accent-mint)" />
            <h1 style={{ fontSize: 26, fontWeight: 800 }}>Privacy Policy &amp; Terms</h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Effective Date: December 2026 &middot; {BRAND.appName}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 18, fontSize: 14, color: 'var(--text-secondary)' }}>
            <section>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                1. Information We Collect
              </h2>
              <p>
                When you create an account on {BRAND.appName}, we store your email address, name, JEE preparation preferences (target exam, target year, daily study hours), study tasks, focus sessions, syllabus progress, and question attempts. If you sign in with Google, we verify your Google ID token and store only your verified email, display name, and Google subject identifier.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                2. Private Per-Student Isolation
              </h2>
              <p>
                Your study logs, analytics, goals, and attempts are strictly isolated to your authenticated account. We do not sell, rent, or share student data with third-party advertisers or coaching institutes.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                3. Secure Payments &amp; UPI Verification
              </h2>
              <p>
                Pro license purchases (₹{BRAND.priceInr}) are processed over HTTPS/TLS via Razorpay or verified Direct UPI ({`9644570828@fam`}). We never collect or store bank passwords, UPI PINs, or credit/debit card numbers. For Direct UPI transfers, we store only your submitted UTR reference number and optional payer UPI ID solely to verify and activate your account entitlement.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                4. Device Security &amp; Data Control
              </h2>
              <p>
                Active sessions and registered devices (up to {BRAND.maxDevicesPerAccount} concurrent devices) can be viewed and revoked anytime from Settings &amp; License. You can export your personal study data as JSON from your Profile page or request account deletion at {BRAND.supportEmail}.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                5. Refund &amp; Cancellation Policy
              </h2>
              <p>
                Because Pro is a one-time ₹{BRAND.priceInr} digital unlock, duplicate or failed-activation payments are refunded within 5–7 business days upon verification of your UTR / payment ID via {BRAND.supportEmail}.
              </p>
            </section>
          </div>

          <div
            className="clay-inset"
            style={{ marginTop: 20, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--accent-mint)' }}
          >
            <Lock size={16} />
            <span>All authentication tokens and API requests are transmitted over encrypted TLS/HTTPS.</span>
          </div>
        </ClayCard>
      </div>
    </div>
  );
}
