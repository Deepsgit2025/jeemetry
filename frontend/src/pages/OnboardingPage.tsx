import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';
import { useAuth } from '../context/AuthContext';

const MATH_CONF_OPTIONS = [
  { value: 1, label: '1 · Low' },
  { value: 2, label: '2 · Basic' },
  { value: 3, label: '3 · Okay' },
  { value: 4, label: '4 · Good' },
  { value: 5, label: '5 · Strong' },
];

export function OnboardingPage() {
  const { profile, refreshMe } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [examTrack, setExamTrack] = useState<'JEE_MAIN' | 'JEE_MAIN_ADVANCED'>(
    profile?.examTrack === 'JEE_MAIN' ? 'JEE_MAIN' : 'JEE_MAIN_ADVANCED',
  );
  const [targetYear, setTargetYear] = useState<number>(profile?.targetYear ?? 2027);
  const [dailyHours, setDailyHours] = useState<number>(profile?.dailyHours ?? 6);
  const [mathConfidence, setMathConfidence] = useState<number>(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Please enter your name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiFetch('/auth/onboarding', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          examTrack,
          targetYear,
          prepLevel: mathConfidence >= 4 ? 'ADVANCED' : mathConfidence <= 2 ? 'BEGINNER' : 'INTERMEDIATE',
          dailyHours,
          targetScoreOrPercentile: '99+ percentile',
        }),
      });

      // Save overall Mathematics confidence only (no chapter-wise confidence or status requested)
      await apiFetch('/intelligence/diagnostics', {
        method: 'POST',
        body: JSON.stringify({
          subjectAssessment: {
            mathematics: { overall: mathConfidence },
          },
          chapterAssessments: [],
        }),
      }).catch(() => {});

      await refreshMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save setup');
    } finally {
      setBusy(false);
    }
  };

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
        padding: '20px 16px',
      }}
    >
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
          <JeemetryLogo size={32} />
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            background: '#111111',
            border: '1px solid #262626',
            borderRadius: 16,
            padding: '22px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Quick Setup</h1>
            <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
              Just a few details to personalize your dashboard.
            </p>
          </div>

          <label style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3', display: 'flex', flexDirection: 'column', gap: 5 }}>
            Your Name
            <input
              className="clay-input"
              required
              placeholder="Enter your name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3', display: 'flex', flexDirection: 'column', gap: 5 }}>
              Target Exam
              <select
                className="clay-select"
                value={examTrack}
                onChange={(e) => setExamTrack(e.target.value as 'JEE_MAIN' | 'JEE_MAIN_ADVANCED')}
              >
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_MAIN_ADVANCED">Main + Advanced</option>
              </select>
            </label>

            <label style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3', display: 'flex', flexDirection: 'column', gap: 5 }}>
              Target Year
              <select
                className="clay-select"
                value={targetYear}
                onChange={(e) => setTargetYear(Number(e.target.value))}
              >
                {[2026, 2027, 2028, 2029].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>

          <label style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3', display: 'flex', flexDirection: 'column', gap: 5 }}>
            Daily Study Hours
            <input
              type="number"
              min={1}
              max={16}
              step={0.5}
              className="clay-input mono"
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
            />
          </label>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#B3B3B3', marginBottom: 8 }}>
              Overall Mathematics Confidence
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
              {MATH_CONF_OPTIONS.map((opt) => {
                const active = mathConfidence === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMathConfidence(opt.value)}
                    style={{
                      minHeight: 44,
                      padding: '6px 2px',
                      borderRadius: 10,
                      border: active ? '1px solid #FFFFFF' : '1px solid #262626',
                      background: active ? '#FFFFFF' : '#1A1A1A',
                      color: active ? '#000000' : '#B3B3B3',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.value}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 11, color: '#7A7A7A', marginTop: 6, textAlign: 'center' }}>
              {MATH_CONF_OPTIONS.find((o) => o.value === mathConfidence)?.label}
            </div>
          </div>

          {error && <div style={{ fontSize: 12, color: '#D77B7B' }}>{error}</div>}

          <ClayButton type="submit" fullWidth disabled={busy} style={{ minHeight: 46, marginTop: 4 }}>
            {busy ? 'Saving...' : 'Enter Dashboard'} {!busy && <ArrowRight size={16} />}
          </ClayButton>
        </form>
      </div>
    </div>
  );
}
