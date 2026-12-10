import { useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';

export function OnboardingPage() {
  const { profile, refreshMe } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [examTrack, setExamTrack] = useState<'JEE_MAIN' | 'JEE_MAIN_ADVANCED'>('JEE_MAIN_ADVANCED');
  const [targetYear, setTargetYear] = useState(2027);
  const [prepLevel, setPrepLevel] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('INTERMEDIATE');
  const [dailyHours, setDailyHours] = useState(6);
  const [targetScoreOrPercentile, setTargetScoreOrPercentile] = useState('99.2 percentile');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/auth/onboarding', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          examTrack,
          targetYear: Number(targetYear),
          prepLevel,
          dailyHours: Number(dailyHours),
          targetScoreOrPercentile,
        }),
      });
      await refreshMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'var(--bg-primary)',
      }}
    >
      <div style={{ width: '100%', maxWidth: 540 }}>
        <div style={{ marginBottom: 22 }}>
          <h1 style={{ fontSize: 26, fontWeight: 800 }}>Personalize Your JEE Workspace</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 6 }}>
            Tell us your target exam and daily schedule so your analytics and syllabus stay calibrated.
          </p>
        </div>

        <ClayCard padding="26px">
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Full Name
              </label>
              <input
                className="clay-input"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Target Exam
                </label>
                <select
                  className="clay-select"
                  value={examTrack}
                  onChange={(e) => setExamTrack(e.target.value as 'JEE_MAIN' | 'JEE_MAIN_ADVANCED')}
                >
                  <option value="JEE_MAIN">JEE Main</option>
                  <option value="JEE_MAIN_ADVANCED">JEE Main + Advanced</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Target Year
                </label>
                <select
                  className="clay-select"
                  value={targetYear}
                  onChange={(e) => setTargetYear(Number(e.target.value))}
                >
                  {[2026, 2027, 2028, 2029].map((yr) => (
                    <option key={yr} value={yr}>
                      JEE {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Current Preparation Level
                </label>
                <select
                  className="clay-select"
                  value={prepLevel}
                  onChange={(e) =>
                    setPrepLevel(e.target.value as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED')
                  }
                >
                  <option value="BEGINNER">Beginner (Foundation)</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced (Revision/Rank Boost)</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Daily Study Hours
                </label>
                <input
                  className="clay-input mono"
                  type="number"
                  min={1}
                  max={16}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Target Score or Percentile
              </label>
              <input
                className="clay-input"
                required
                value={targetScoreOrPercentile}
                onChange={(e) => setTargetScoreOrPercentile(e.target.value)}
                placeholder="e.g. 99.5 percentile or 220/300"
              />
            </div>

            {error && (
              <div style={{ color: 'var(--accent-coral)', fontSize: 13 }}>{error}</div>
            )}

            <ClayButton type="submit" disabled={saving} fullWidth>
              <Sparkles size={16} />
              {saving ? 'Saving workspace...' : 'Launch My JEE Tracker'}
            </ClayButton>
          </form>
        </ClayCard>
      </div>
    </div>
  );
}
