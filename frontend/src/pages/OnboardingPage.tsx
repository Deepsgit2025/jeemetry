import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import syllabusData from '../../../data/syllabus/jee-syllabus.json';
import { apiFetch } from '../api/client';
import { ClayButton } from '../components/ui/ClayButton';
import { JeemetryLogo } from '../components/ui/JeemetryLogo';
import { useAuth } from '../context/AuthContext';

type ChapterStatusChoice =
  | 'NOT_STARTED'
  | 'STUDYING'
  | 'THEORY_COMPLETED'
  | 'PYQ_STARTED'
  | 'REVISION_COMPLETED'
  | 'FULLY_MASTERED';

interface ChapterAssessmentInput {
  chapterId: string;
  status: ChapterStatusChoice;
  confidence: number;
  approxPyqAccuracy: string;
  questionsPractised: string;
  lastRevisionDate: string;
  struggleType: 'NONE' | 'CONCEPTS' | 'CALCULATIONS' | 'BOTH';
}

const STEP_LABELS = [
  'A. Basic Education',
  'B. Preparation Background',
  'C. Targets',
  'D. Mock Test Performance',
  'E. Subject Assessment',
  'F. Chapter-Wise Status',
  'G. Study Habits',
];

const PHYSICS_AREAS = [
  'Mechanics',
  'Thermodynamics',
  'Waves',
  'Electrostatics',
  'Current electricity',
  'Magnetism',
  'Optics',
  'Modern physics',
];

const CHEMISTRY_AREAS = ['Physical chemistry', 'Organic chemistry', 'Inorganic chemistry'];

const MATH_AREAS = [
  'Algebra',
  'Calculus',
  'Coordinate geometry',
  'Trigonometry',
  'Vectors',
  'Three-dimensional geometry',
  'Probability',
  'Statistics',
];

export function OnboardingPage() {
  const { profile, refreshMe } = useAuth();
  const [step, setStep] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Step A — Basic Education
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [currentClass, setCurrentClass] = useState<'CLASS_11' | 'CLASS_12' | 'DROPPER'>(
    profile?.educationStage ?? 'CLASS_12',
  );
  const [board, setBoard] = useState('CBSE');
  const [targetYear, setTargetYear] = useState<number>(profile?.targetYear ?? 2027);
  const [targetExam, setTargetExam] = useState<'JEE_MAIN' | 'JEE_ADVANCED' | 'JEE_MAIN_ADVANCED'>(
    profile?.examTrack ?? 'JEE_MAIN_ADVANCED',
  );
  const [previousAttempts, setPreviousAttempts] = useState<number>(0);
  const [attendingSchool, setAttendingSchool] = useState<'YES' | 'NO'>('YES');

  // Step B — Preparation Background
  const [prepStartDate, setPrepStartDate] = useState('');
  const [monthsPrepared, setMonthsPrepared] = useState<number>(6);
  const [enrolledCoaching, setEnrolledCoaching] = useState<'YES' | 'NO'>('NO');
  const [coachingInstitute, setCoachingInstitute] = useState('');
  const [coachingDelivery, setCoachingDelivery] = useState<'ONLINE' | 'OFFLINE' | 'NONE'>('NONE');
  const [selfStudyHours, setSelfStudyHours] = useState<number>(profile?.dailyHours ?? 5);
  const [prepMethod, setPrepMethod] = useState('Books + PYQs');
  const [completedChaptersDeclared, setCompletedChaptersDeclared] = useState<number>(0);

  // Step C — Targets
  const [desiredPercentile, setDesiredPercentile] = useState(
    profile?.targetScoreOrPercentile ?? '99+ percentile',
  );
  const [desiredMainRank, setDesiredMainRank] = useState('');
  const [desiredAdvRank, setDesiredAdvRank] = useState('');
  const [personalGoals, setPersonalGoals] = useState('');

  // Step D — Mock Test Performance
  const [hasTakenMock, setHasTakenMock] = useState<boolean>(false);
  const [latestScore, setLatestScore] = useState('');
  const [maxMarks, setMaxMarks] = useState('300');
  const [physicsScore, setPhysicsScore] = useState('');
  const [chemistryScore, setChemistryScore] = useState('');
  const [mathScore, setMathScore] = useState('');
  const [testDate, setTestDate] = useState('');
  const [attempted, setAttempted] = useState('');
  const [correct, setCorrect] = useState('');
  const [incorrect, setIncorrect] = useState('');
  const [unattempted, setUnattempted] = useState('');

  // Step E — Subject Assessment
  const [phyConf, setPhyConf] = useState<Record<string, number>>(() =>
    Object.fromEntries(PHYSICS_AREAS.map((a) => [a, 3])),
  );
  const [chemConf, setChemConf] = useState<Record<string, number>>(() =>
    Object.fromEntries(CHEMISTRY_AREAS.map((a) => [a, 3])),
  );
  const [mathConf, setMathConf] = useState<Record<string, number>>(() =>
    Object.fromEntries(MATH_AREAS.map((a) => [a, 3])),
  );

  // Step F — Chapter-wise status
  const [activeSubCode, setActiveSubCode] = useState<'PHY' | 'CHE' | 'MAT'>('PHY');
  const [chapterAssessments, setChapterAssessments] = useState<
    Record<string, ChapterAssessmentInput>
  >({});

  // Step G — Study Habits
  const [dailyStudyHours, setDailyStudyHours] = useState<number>(profile?.dailyHours ?? 6);
  const [sessionDurationMin, setSessionDurationMin] = useState<number>(50);
  const [weeklyStudyDays, setWeeklyStudyDays] = useState<number>(6);
  const [revisionFrequency, setRevisionFrequency] = useState('Every 7 days');
  const [sleepSchedule, setSleepSchedule] = useState('');
  const [mainDistractions, setMainDistractions] = useState('');
  const [preferredStudyTime, setPreferredStudyTime] = useState('Evening / Night');
  const [weeklyMockFrequency, setWeeklyMockFrequency] = useState('1 per week');

  useEffect(() => {
    apiFetch<{
      education?: Record<string, unknown>;
      background?: Record<string, unknown>;
      targets?: Record<string, unknown>;
      mock?: Record<string, unknown>;
      subjectAssessment?: Record<string, Record<string, number>>;
      habits?: Record<string, unknown>;
      chapterAssessments?: Array<Record<string, unknown>>;
    }>('/intelligence/diagnostics')
      .then((res) => {
        if (res.education?.fullName) setFullName(String(res.education.fullName));
        if (res.education?.currentClass) setCurrentClass(res.education.currentClass as typeof currentClass);
        if (res.education?.board) setBoard(String(res.education.board));
        if (res.education?.targetYear) setTargetYear(Number(res.education.targetYear));
        if (res.education?.targetExam) setTargetExam(res.education.targetExam as typeof targetExam);
        if (res.background?.monthsPrepared !== undefined) setMonthsPrepared(Number(res.background.monthsPrepared));
        if (res.targets?.desiredPercentile) setDesiredPercentile(String(res.targets.desiredPercentile));
        if (res.mock?.hasTakenMock) setHasTakenMock(Boolean(res.mock.hasTakenMock));
        if (res.subjectAssessment?.phy) setPhyConf(res.subjectAssessment.phy);
        if (res.subjectAssessment?.chem) setChemConf(res.subjectAssessment.chem);
        if (res.subjectAssessment?.math) setMathConf(res.subjectAssessment.math);
        if (res.habits?.dailyStudyHours) setDailyStudyHours(Number(res.habits.dailyStudyHours));
      })
      .catch(() => {
        // Ignore initial load errors
      });
  }, []);

  const buildPayload = (completeOnboarding: boolean) => ({
    completeOnboarding,
    education: {
      fullName: fullName.trim() || profile?.fullName || 'Student',
      currentClass,
      board,
      targetYear,
      targetExam,
      previousAttempts,
      attendingSchool,
    },
    background: {
      prepStartDate,
      monthsPrepared,
      enrolledCoaching,
      coachingInstitute,
      coachingDelivery,
      selfStudyHours,
      prepMethod,
      completedChaptersDeclared,
    },
    targets: {
      desiredPercentile,
      desiredMainRank: desiredMainRank ? Number(desiredMainRank) : null,
      desiredAdvRank: desiredAdvRank ? Number(desiredAdvRank) : null,
      targetExam,
      personalGoals,
    },
    mock: {
      hasTakenMock,
      latestScore: hasTakenMock && latestScore ? Number(latestScore) : null,
      maxMarks: Number(maxMarks || 300),
      physicsScore: physicsScore ? Number(physicsScore) : null,
      chemistryScore: chemistryScore ? Number(chemistryScore) : null,
      mathScore: mathScore ? Number(mathScore) : null,
      testDate,
      attempted: attempted ? Number(attempted) : null,
      correct: correct ? Number(correct) : null,
      incorrect: incorrect ? Number(incorrect) : null,
      unattempted: unattempted ? Number(unattempted) : null,
    },
    subjectAssessment: {
      phy: phyConf,
      chem: chemConf,
      math: mathConf,
    },
    chapterAssessments: Object.values(chapterAssessments),
    habits: {
      dailyStudyHours,
      sessionDurationMin,
      weeklyStudyDays,
      revisionFrequency,
      sleepSchedule,
      mainDistractions,
      preferredStudyTime,
      weeklyMockFrequency,
    },
  });

  const handleNext = async () => {
    setError('');
    const next = Math.min(7, step + 1);
    setStep(next);
    try {
      await apiFetch('/intelligence/diagnostics', {
        method: 'PUT',
        body: JSON.stringify(buildPayload(false)),
      });
    } catch {
      // Non-blocking step save
    }
  };

  const handleFinish = async () => {
    setError('');
    setBusy(true);
    try {
      await apiFetch('/intelligence/diagnostics', {
        method: 'PUT',
        body: JSON.stringify(buildPayload(true)),
      });
      await refreshMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save diagnostic profile');
    } finally {
      setBusy(false);
    }
  };

  const subjects = (
    syllabusData as {
      subjects: Array<{ id: string; code: string; name: string; chapters: Array<{ id: string; name: string }> }>;
    }
  ).subjects;
  const activeSubject = subjects.find((s) => s.code === activeSubCode) ?? subjects[0];

  const getChapterEntry = (chapterId: string): ChapterAssessmentInput =>
    chapterAssessments[chapterId] ?? {
      chapterId,
      status: 'NOT_STARTED',
      confidence: 3,
      approxPyqAccuracy: '',
      questionsPractised: '',
      lastRevisionDate: '',
      struggleType: 'NONE',
    };

  const updateChapterEntry = (chapterId: string, patch: Partial<ChapterAssessmentInput>) => {
    setChapterAssessments((prev) => ({
      ...prev,
      [chapterId]: { ...getChapterEntry(chapterId), ...patch },
    }));
  };

  const pct = Math.round((step / 7) * 100);

  return (
    <div style={{ minHeight: '100vh', background: '#000000', color: '#FFFFFF', padding: '28px 16px' }}>
      <div style={{ maxWidth: 740, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <JeemetryLogo size={32} />
          <span className="mono" style={{ fontSize: 12, color: '#B3B3B3' }}>
            {STEP_LABELS[step - 1]} ({step}/7)
          </span>
        </div>

        <div style={{ height: 5, borderRadius: 999, background: '#1A1A1A', overflow: 'hidden', marginBottom: 22 }}>
          <div style={{ width: `${pct}%`, height: '100%', background: '#FFFFFF' }} />
        </div>

        <div style={{ background: '#111111', border: '1px solid #262626', borderRadius: 12, padding: 26 }}>
          {error && (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(215,123,123,0.12)', border: '1px solid rgba(215,123,123,0.32)', color: '#D77B7B', fontSize: 13, marginBottom: 16 }}>
              {error}
            </div>
          )}

          {step === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step A — Basic Education</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  Helps Jeemetry calibrate syllabus scope and exam timeline.
                </p>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Student Name</label>
                <input className="clay-input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Current Class</label>
                <select className="clay-select" value={currentClass} onChange={(e) => setCurrentClass(e.target.value as typeof currentClass)}>
                  <option value="CLASS_11">11th</option>
                  <option value="CLASS_12">12th</option>
                  <option value="DROPPER">Dropper</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Academic Board</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['CBSE', 'ICSE', 'State Board', 'NIOS'].map((b) => (
                    <ClayButton key={b} type="button" variant={board === b ? 'primary' : 'secondary'} style={{ padding: '7px 12px', fontSize: 12 }} onClick={() => setBoard(b)}>
                      {b}
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Target JEE Year</label>
                <select className="clay-select" value={targetYear} onChange={(e) => setTargetYear(Number(e.target.value))}>
                  {[2026, 2027, 2028, 2029].map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Target Exam</label>
                <select className="clay-select" value={targetExam} onChange={(e) => setTargetExam(e.target.value as typeof targetExam)}>
                  <option value="JEE_MAIN">JEE Main</option>
                  <option value="JEE_ADVANCED">JEE Advanced</option>
                  <option value="JEE_MAIN_ADVANCED">Both (Main &amp; Advanced)</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Previous JEE Attempts</label>
                <input className="clay-input" type="number" min={0} max={6} value={previousAttempts} onChange={(e) => setPreviousAttempts(Number(e.target.value))} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Attending School / College?</label>
                <select className="clay-select" value={attendingSchool} onChange={(e) => setAttendingSchool(e.target.value as typeof attendingSchool)}>
                  <option value="YES">Yes</option>
                  <option value="NO">No (Full-time JEE prep)</option>
                </select>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step B — Preparation Background</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  Tell us how long and how you have been preparing so far.
                </p>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Preparation Start Date</label>
                <input className="clay-input" type="date" value={prepStartDate} onChange={(e) => setPrepStartDate(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Months Prepared</label>
                <input className="clay-input" type="number" min={0} max={48} value={monthsPrepared} onChange={(e) => setMonthsPrepared(Number(e.target.value))} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Enrolled in Coaching?</label>
                <select className="clay-select" value={enrolledCoaching} onChange={(e) => setEnrolledCoaching(e.target.value as typeof enrolledCoaching)}>
                  <option value="NO">No</option>
                  <option value="YES">Yes</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Coaching Institute (Optional)</label>
                <input className="clay-input" value={coachingInstitute} onChange={(e) => setCoachingInstitute(e.target.value)} placeholder="Optional" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Coaching Mode</label>
                <select className="clay-select" value={coachingDelivery} onChange={(e) => setCoachingDelivery(e.target.value as typeof coachingDelivery)}>
                  <option value="NONE">Self-study only</option>
                  <option value="ONLINE">Online coaching</option>
                  <option value="OFFLINE">Offline coaching</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Self-study Hours / Day</label>
                <input className="clay-input" type="number" min={1} max={16} step={0.5} value={selfStudyHours} onChange={(e) => setSelfStudyHours(Number(e.target.value))} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Current Preparation Method</label>
                <input className="clay-input" value={prepMethod} onChange={(e) => setPrepMethod(e.target.value)} placeholder="Lectures + Coaching sheets + PYQs" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Chapters Completed (Approx.)</label>
                <input className="clay-input" type="number" min={0} max={90} value={completedChaptersDeclared} onChange={(e) => setCompletedChaptersDeclared(Number(e.target.value))} />
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step C — Targets</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  Targets guide your readiness gap — Jeemetry never makes unrealistic score promises.
                </p>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Desired JEE Main Percentile (Tap to select)</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {['95+ percentile', '98+ percentile', '99+ percentile', '99.5+ percentile', '99.9+ percentile'].map((p) => (
                    <ClayButton key={p} type="button" variant={desiredPercentile === p ? 'primary' : 'secondary'} style={{ padding: '8px 12px', fontSize: 12 }} onClick={() => setDesiredPercentile(p)}>
                      {p}
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Desired JEE Main Rank (Optional)</label>
                <input className="clay-input" type="number" min={1} value={desiredMainRank} onChange={(e) => setDesiredMainRank(e.target.value)} placeholder="Optional" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Desired JEE Advanced Rank (Optional)</label>
                <input className="clay-input" type="number" min={1} value={desiredAdvRank} onChange={(e) => setDesiredAdvRank(e.target.value)} placeholder="Optional" />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Personal Preparation Goals (Optional)</label>
                <textarea className="clay-textarea" rows={3} value={personalGoals} onChange={(e) => setPersonalGoals(e.target.value)} placeholder="e.g., Finish Mechanics & Electrostatics PYQs before October" />
              </div>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step D — Mock Test Performance</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  If you have not taken a mock test yet, leave this unchecked — we will mark mock data as unavailable.
                </p>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                <input type="checkbox" checked={hasTakenMock} onChange={(e) => setHasTakenMock(e.target.checked)} />
                I have taken at least one JEE mock test
              </label>

              {hasTakenMock && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Latest Score</label>
                    <input className="clay-input" type="number" value={latestScore} onChange={(e) => setLatestScore(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Max Marks</label>
                    <input className="clay-input" type="number" value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Test Date</label>
                    <input className="clay-input" type="date" value={testDate} onChange={(e) => setTestDate(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Physics Score</label>
                    <input className="clay-input" type="number" value={physicsScore} onChange={(e) => setPhysicsScore(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Chemistry Score</label>
                    <input className="clay-input" type="number" value={chemistryScore} onChange={(e) => setChemistryScore(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Math Score</label>
                    <input className="clay-input" type="number" value={mathScore} onChange={(e) => setMathScore(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Attempted</label>
                    <input className="clay-input" type="number" value={attempted} onChange={(e) => setAttempted(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Correct</label>
                    <input className="clay-input" type="number" value={correct} onChange={(e) => setCorrect(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Incorrect</label>
                    <input className="clay-input" type="number" value={incorrect} onChange={(e) => setIncorrect(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Unattempted</label>
                    <input className="clay-input" type="number" value={unattempted} onChange={(e) => setUnattempted(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step E — Subject Assessment</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  Rate your confidence (1 = Very weak, 5 = Strong). Jeemetry compares this against your actual PYQ accuracy.
                </p>
              </div>

              {[
                { title: 'Physics', areas: PHYSICS_AREAS, state: phyConf, setter: setPhyConf },
                { title: 'Chemistry', areas: CHEMISTRY_AREAS, state: chemConf, setter: setChemConf },
                { title: 'Mathematics', areas: MATH_AREAS, state: mathConf, setter: setMathConf },
              ].map((block) => (
                <div key={block.title} style={{ background: '#0A0A0A', border: '1px solid #262626', borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#FFFFFF', marginBottom: 10 }}>{block.title}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                    {block.areas.map((area) => (
                      <div key={area} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13 }}>{area}</span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => block.setter((p) => ({ ...p, [area]: n }))}
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: 6,
                                border: '1px solid #262626',
                                background: block.state[area] === n ? '#FFFFFF' : '#1A1A1A',
                                color: block.state[area] === n ? '#000000' : '#B3B3B3',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 6 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step F — Chapter-Wise Status</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  Self-declared status helps plan revisions, but verified mastery still requires 2+ correct PYQs per topic.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {subjects.map((s) => (
                  <ClayButton
                    key={s.id}
                    variant={activeSubCode === s.code ? 'primary' : 'secondary'}
                    onClick={() => setActiveSubCode(s.code as 'PHY' | 'CHE' | 'MAT')}
                  >
                    {s.name}
                  </ClayButton>
                ))}
              </div>
              <div style={{ maxHeight: 340, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeSubject?.chapters.map((ch) => {
                  const entry = getChapterEntry(ch.id);
                  return (
                    <div key={ch.id} style={{ background: '#0A0A0A', border: '1px solid #262626', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{ch.name}</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                        <select
                          className="clay-select"
                          value={entry.status}
                          onChange={(e) => updateChapterEntry(ch.id, { status: e.target.value as ChapterStatusChoice })}
                        >
                          <option value="NOT_STARTED">Not started</option>
                          <option value="STUDYING">Currently studying</option>
                          <option value="THEORY_COMPLETED">Theory completed</option>
                          <option value="PYQ_STARTED">PYQ practice started</option>
                          <option value="REVISION_COMPLETED">Revision completed</option>
                          <option value="FULLY_MASTERED">Fully mastered (self)</option>
                        </select>
                        <select
                          className="clay-select"
                          value={entry.confidence}
                          onChange={(e) => updateChapterEntry(ch.id, { confidence: Number(e.target.value) })}
                        >
                          {[1, 2, 3, 4, 5].map((c) => (
                            <option key={c} value={c}>Confidence: {c}/5</option>
                          ))}
                        </select>
                        <select
                          className="clay-select"
                          value={entry.struggleType}
                          onChange={(e) => updateChapterEntry(ch.id, { struggleType: e.target.value as ChapterAssessmentInput['struggleType'] })}
                        >
                          <option value="NONE">No major struggle</option>
                          <option value="CONCEPTS">Struggle: Concepts</option>
                          <option value="CALCULATIONS">Struggle: Calculations</option>
                          <option value="BOTH">Struggle: Both</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 7 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Step G — Study Habits (Optional)</h1>
                <p style={{ fontSize: 13, color: '#B3B3B3', margin: '4px 0 0' }}>
                  Helps tailor your daily study plan and pacing recommendations.
                </p>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Daily Study Hours: <span className="mono" style={{ color: '#FFFFFF' }}>{dailyStudyHours}h</span></label>
                <input type="range" min={1} max={14} step={0.5} value={dailyStudyHours} onChange={(e) => setDailyStudyHours(Number(e.target.value))} style={{ width: '100%', accentColor: '#FFFFFF' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Session Duration</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[30, 45, 50, 60, 90].map((m) => (
                    <ClayButton key={m} type="button" variant={sessionDurationMin === m ? 'primary' : 'secondary'} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setSessionDurationMin(m)}>
                      {m}m
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Weekly Study Days</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[4, 5, 6, 7].map((d) => (
                    <ClayButton key={d} type="button" variant={weeklyStudyDays === d ? 'primary' : 'secondary'} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setWeeklyStudyDays(d)}>
                      {d}d
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Revision Frequency</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['Daily', 'Every 3 days', 'Every 7 days'].map((rf) => (
                    <ClayButton key={rf} type="button" variant={revisionFrequency === rf ? 'primary' : 'secondary'} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setRevisionFrequency(rf)}>
                      {rf}
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Preferred Study Time</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['Early Morning', 'Afternoon', 'Evening / Night'].map((pt) => (
                    <ClayButton key={pt} type="button" variant={preferredStudyTime === pt ? 'primary' : 'secondary'} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setPreferredStudyTime(pt)}>
                      {pt}
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Weekly Mock Frequency</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {['1 per week', '2 per week', 'Bi-weekly'].map((mf) => (
                    <ClayButton key={mf} type="button" variant={weeklyMockFrequency === mf ? 'primary' : 'secondary'} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setWeeklyMockFrequency(mf)}>
                      {mf}
                    </ClayButton>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Sleep Schedule (Optional)</label>
                <input className="clay-input" value={sleepSchedule} onChange={(e) => setSleepSchedule(e.target.value)} placeholder="e.g., 11:30 PM - 6:30 AM" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Main Distractions (Optional)</label>
                <input className="clay-input" value={mainDistractions} onChange={(e) => setMainDistractions(e.target.value)} placeholder="e.g., Phone, social media" />
              </div>
            </div>
          )}

          {/* Controls */}
          <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #262626', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              {step > 1 && (
                <ClayButton type="button" variant="secondary" onClick={() => setStep((s) => Math.max(1, s - 1))}>
                  <ArrowLeft size={15} /> Back
                </ClayButton>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              {step < 7 ? (
                <ClayButton type="button" onClick={() => void handleNext()}>
                  Save &amp; Continue <ArrowRight size={15} />
                </ClayButton>
              ) : (
                <ClayButton type="button" disabled={busy} onClick={() => void handleFinish()}>
                  {busy ? 'Generating Evaluation...' : 'Complete Setup'} <CheckCircle2 size={15} />
                </ClayButton>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
