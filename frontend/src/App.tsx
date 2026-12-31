import { Component, Suspense, lazy, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { initOfflineAutoSync } from './api/client';
import { ClerkSyncBridge } from './components/auth/ClerkSyncBridge';
import { AppShell } from './components/layout/AppShell';
import { CLERK_PUBLISHABLE_KEY } from './config/clerk';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FocusTimerProvider } from './context/FocusTimerContext';
import { MoodProvider } from './context/MoodContext';
import { ThemeProvider } from './context/ThemeContext';
import { SimpleFocusModal } from './components/focus/SimpleFocusModal';
import { JeemetryIntro } from './components/ui/JeemetryIntro';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { AboutPage, ContactPage } from './pages/PublicPages';

const reloadFresh = async () => {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore
  }
  window.location.reload();
};

const lazyRetry = <T extends Record<string, unknown>>(
  importer: () => Promise<T>,
  exportName: keyof T,
) =>
  lazy(async () => {
    try {
      const mod = await importer();
      return { default: mod[exportName] as React.ComponentType };
    } catch (err) {
      const key = 'jeemetry_chunk_reloaded';
      if (typeof window !== 'undefined' && !sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        await reloadFresh();
      }
      throw err;
    }
  });

const AnalyticsPage = lazyRetry(() => import('./pages/AnalyticsPage'), 'AnalyticsPage');
const AdminVaultPage = lazyRetry(() => import('./pages/AdminVaultPage'), 'AdminVaultPage');
const BackupExportPage = lazyRetry(() => import('./pages/BackupExportPage'), 'BackupExportPage');
const CalendarPage = lazyRetry(() => import('./pages/CalendarPage'), 'CalendarPage');
const ChallengesPage = lazyRetry(() => import('./pages/ChallengesPage'), 'ChallengesPage');
const ChapterDetailPage = lazyRetry(() => import('./pages/ChapterDetailPage'), 'ChapterDetailPage');
const ChapterFormulasPage = lazyRetry(() => import('./pages/ChapterFormulasPage'), 'ChapterFormulasPage');
const FormulasIndexPage = lazyRetry(() => import('./pages/FormulasIndexPage'), 'FormulasIndexPage');
const ChaptersPage = lazyRetry(() => import('./pages/ChaptersPage'), 'ChaptersPage');
const DependencyMapPage = lazyRetry(() => import('./pages/DependencyMapPage'), 'DependencyMapPage');
const DoubtsPage = lazyRetry(() => import('./pages/DoubtsPage'), 'DoubtsPage');
const FocusPage = lazyRetry(() => import('./pages/FocusPage'), 'FocusPage');
const GoalsPage = lazyRetry(() => import('./pages/GoalsPage'), 'GoalsPage');
const HelpPage = lazyRetry(() => import('./pages/HelpPage'), 'HelpPage');
const IntelligencePage = lazyRetry(() => import('./pages/IntelligencePage'), 'IntelligencePage');
const JournalPage = lazyRetry(() => import('./pages/JournalPage'), 'JournalPage');
const LibraryPage = lazyRetry(() => import('./pages/LibraryPage'), 'LibraryPage');
const MistakesPage = lazyRetry(() => import('./pages/MistakesPage'), 'MistakesPage');
const NotesPage = lazyRetry(() => import('./pages/NotesPage'), 'NotesPage');
const NotificationsPage = lazyRetry(() => import('./pages/NotificationsPage'), 'NotificationsPage');
const PrivacyPolicyPage = lazyRetry(() => import('./pages/PrivacyPolicyPage'), 'PrivacyPolicyPage');
const ProfilePage = lazyRetry(() => import('./pages/ProfilePage'), 'ProfilePage');
const PyqPage = lazyRetry(() => import('./pages/PyqPage'), 'PyqPage');
const RemindersPage = lazyRetry(() => import('./pages/RemindersPage'), 'RemindersPage');
const RewardsPage = lazyRetry(() => import('./pages/RewardsPage'), 'RewardsPage');
const SettingsPage = lazyRetry(() => import('./pages/SettingsPage'), 'SettingsPage');
const StudyPlanPage = lazyRetry(() => import('./pages/StudyPlanPage'), 'StudyPlanPage');
const SyllabusPage = lazyRetry(() => import('./pages/SyllabusPage'), 'SyllabusPage');
const TasksPage = lazyRetry(() => import('./pages/TasksPage'), 'TasksPage');
const TestReviewPage = lazyRetry(() => import('./pages/TestReviewPage'), 'TestReviewPage');
const TopicDetailPage = lazyRetry(() => import('./pages/TopicDetailPage'), 'TopicDetailPage');

function AndroidBackHandler() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (location.pathname !== '/dashboard' && canGoBack) {
        navigate(-1);
      } else {
        void CapApp.exitApp();
      }
    });
    return () => {
      void listenerPromise.then((l) => l.remove());
    };
  }, [location.pathname, navigate]);

  return null;
}

function AppRoutes() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    return initOfflineAutoSync();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigate('/__admin-vault');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  if (location.pathname === '/__admin-vault') {
    return (
      <Suspense fallback={<div style={{ padding: '40px 0', color: '#667085', textAlign: 'center' }}>Loading...</div>}>
        <AdminVaultPage />
      </Suspense>
    );
  }

  if (location.pathname === '/privacy' || location.pathname === '/terms') {
    return (
      <Suspense fallback={<div style={{ padding: '40px 0', color: '#667085', textAlign: 'center' }}>Loading...</div>}>
        <PrivacyPolicyPage />
      </Suspense>
    );
  }

  if (location.pathname === '/about') return <AboutPage />;
  if (location.pathname === '/contact') return <ContactPage />;

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-primary)',
          color: 'var(--text-secondary)',
          fontWeight: 600,
        }}
      >
        Loading JEEMETRY...
      </div>
    );
  }

  // Mandatory Authentication: logged-out visitors see Landing or Auth only
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage initialMode="LOGIN" />} />
        <Route path="/register" element={<AuthPage initialMode="REGISTER" />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (profile && !profile.onboardingCompleted) {
    return <OnboardingPage />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <AppShell>
        <AndroidBackHandler />
        <Suspense fallback={<div style={{ padding: '40px 0', color: 'var(--text-secondary)', textAlign: 'center' }}>Loading...</div>}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={<Navigate to="/dashboard" replace />} />
            <Route path="/register" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/subjects" element={<SyllabusPage />} />
            <Route path="/syllabus" element={<SyllabusPage />} />
            <Route path="/chapters" element={<ChaptersPage />} />
            <Route path="/syllabus/chapter/:chapterId" element={<ChapterDetailPage />} />
            <Route path="/formulas" element={<FormulasIndexPage />} />
            <Route path="/formulas/:chapterId" element={<ChapterFormulasPage />} />
            <Route path="/syllabus/topic/:topicId" element={<TopicDetailPage />} />
            <Route path="/topics/:topicId" element={<TopicDetailPage />} />
            <Route path="/topic/:topicId" element={<TopicDetailPage />} />
            <Route path="/study-plan" element={<StudyPlanPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/pyq" element={<PyqPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/progress" element={<AnalyticsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/intelligence" element={<IntelligencePage />} />
            <Route path="/challenges" element={<ChallengesPage />} />
            <Route path="/focus" element={<FocusPage />} />
            <Route path="/rewards" element={<RewardsPage />} />
            <Route path="/journey" element={<RewardsPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/doubts" element={<DoubtsPage />} />
            <Route path="/mistakes" element={<MistakesPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/dependencies" element={<DependencyMapPage />} />
            <Route path="/test-reviews" element={<TestReviewPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/reminders" element={<RemindersPage />} />
            <Route path="/backup" element={<BackupExportPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/diagnostics" element={<OnboardingPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
      <SimpleFocusModal />
    </MotionConfig>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary]', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: '#000000',
            color: '#FFFFFF',
            textAlign: 'center',
          }}
        >
          <div style={{ maxWidth: 420 }}>
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>Something went wrong</h2>
            <p style={{ color: '#B3B3B3', fontSize: 13, marginTop: 8 }}>
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => void reloadFresh()}
              style={{
                marginTop: 16,
                padding: '10px 18px',
                borderRadius: 10,
                border: 'none',
                background: '#FFFFFF',
                color: '#000000',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const hasClerkKey = Boolean(CLERK_PUBLISHABLE_KEY);

export function App() {
  return (
    <ThemeProvider>
      <AppErrorBoundary>
        <JeemetryIntro />
        <BrowserRouter>
          <AuthProvider>
            <MoodProvider>
              <FocusTimerProvider>
                {hasClerkKey && <ClerkSyncBridge />}
                <AppRoutes />
              </FocusTimerProvider>
            </MoodProvider>
          </AuthProvider>
        </BrowserRouter>
      </AppErrorBoundary>
    </ThemeProvider>
  );
}
