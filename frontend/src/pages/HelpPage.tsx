import { ClayCard } from '../components/ui/ClayCard';
import { BRAND } from '../config/brand';

export function HelpPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Help & Support</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          How {BRAND.appName} works and how to import your own verified PYQ banks.
        </p>
      </div>

      <ClayCard>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>How Topic Verification Works</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Every syllabus topic includes a study checklist and a 2-question verification challenge. Answering both questions correctly unlocks the topic mastery badge and XP/coin reward. If you miss a question, the explanation is shown immediately and you can retry with a fresh pair of questions.
        </p>
      </ClayCard>

      <ClayCard>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>Importing Official PYQs</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Open the PYQ Engine tab and click <strong>Import PYQ Dataset</strong>. You can paste structured JSON or CSV rows with verified exam years, options, correct answers, and explanations.
        </p>
      </ClayCard>

      <ClayCard>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>Account & Device Licensing</h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Purchases are bound to your student account, not the APK file. You can manage or revoke active devices anytime under Settings &amp; License, or contact {BRAND.supportEmail}.
        </p>
      </ClayCard>
    </div>
  );
}
