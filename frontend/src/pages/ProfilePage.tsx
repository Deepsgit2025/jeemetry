import { useState, type FormEvent } from 'react';
import { Download, LogOut, Save } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { ClayCard } from '../components/ui/ClayCard';
import { useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user, profile, refreshMe, logout } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [examTrack, setExamTrack] = useState<'JEE_MAIN' | 'JEE_MAIN_ADVANCED'>(
    profile?.examTrack ?? 'JEE_MAIN_ADVANCED',
  );
  const [targetYear, setTargetYear] = useState(profile?.targetYear ?? 2027);
  const [prepLevel, setPrepLevel] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>(
    profile?.prepLevel ?? 'INTERMEDIATE',
  );
  const [dailyHours, setDailyHours] = useState(profile?.dailyHours ?? 6);
  const [targetScoreOrPercentile, setTargetScoreOrPercentile] = useState(
    profile?.targetScoreOrPercentile ?? '',
  );
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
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
    setSavedMsg('Profile updated.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 640 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>Student Profile</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Signed in as {user?.email}
        </p>
      </div>

      <ClayCard>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Full Name
            </label>
            <input className="clay-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Exam Track
              </label>
              <select className="clay-select" value={examTrack} onChange={(e) => setExamTrack(e.target.value as typeof examTrack)}>
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_MAIN_ADVANCED">JEE Main + Advanced</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Target Year
              </label>
              <select className="clay-select" value={targetYear} onChange={(e) => setTargetYear(Number(e.target.value))}>
                {[2026, 2027, 2028, 2029].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Preparation Level
              </label>
              <select className="clay-select" value={prepLevel} onChange={(e) => setPrepLevel(e.target.value as typeof prepLevel)}>
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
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
              Target Score / Percentile
            </label>
            <input
              className="clay-input"
              required
              value={targetScoreOrPercentile}
              onChange={(e) => setTargetScoreOrPercentile(e.target.value)}
            />
          </div>

          {savedMsg && <div style={{ color: 'var(--accent-mint)', fontSize: 13 }}>{savedMsg}</div>}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <ClayButton type="submit" variant="primary">
                <Save size={16} /> Save Profile
              </ClayButton>
              <ClayButton
                type="button"
                variant="ghost"
                onClick={() => {
                  const payload = { exportedAt: new Date().toISOString(), user, profile };
                  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `jee-tracker-profile-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download size={16} /> Export Data
              </ClayButton>
            </div>
            <ClayButton type="button" variant="ghost" onClick={() => void logout()} style={{ color: 'var(--accent-coral)' }}>
              <LogOut size={16} /> Sign Out
            </ClayButton>
          </div>
        </form>
      </ClayCard>
    </div>
  );
}
