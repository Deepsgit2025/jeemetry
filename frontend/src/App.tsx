import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { initOfflineAutoSync } from './api/client';
import { ClerkSyncBridge } from './components/auth/ClerkSyncBridge';
import { AppShell } from './components/layout/AppShell';
import { RequirePremiumView } from './components/ui/ProGate';
import { CLERK_PUBLISHABLE_KEY } from './config/clerk';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AdminVaultPage } from './pages/AdminVaultPage';
import { AuthPage } from './pages/AuthPage';
import { BackupExportPage } from './pages/BackupExportPage';
import { CalendarPage } from './pages/CalendarPage';
import { ChallengesPage } from './pages/ChallengesPage';
import { ChapterDetailPage } from './pages/ChapterDetailPage';
import { DashboardPage } from './pages/DashboardPage';
import { DependencyMapPage } from './pages/DependencyMapPage';
import { DoubtsPage } from './pages/DoubtsPage';
import { FocusPage } from './pages/FocusPage';
import { GoalsPage } from './pages/GoalsPage';
import { HelpPage } from './pages/HelpPage';
import { IntelligencePage } from './pages/IntelligencePage';
import { JournalPage } from './pages/JournalPage';
import { LibraryPage } from './pages/LibraryPage';
import { MistakesPage } from './pages/MistakesPage';
import { NotesPage } from './pages/NotesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { ProfilePage } from './pages/ProfilePage';
import { PyqPage } from './pages/PyqPage';
import { RemindersPage } from './pages/RemindersPage';
import { RewardsPage } from './pages/RewardsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SyllabusPage } from './pages/SyllabusPage';
import { TasksPage } from './pages/TasksPage';
import { TestReviewPage } from './pages/TestReviewPage';
import { TopicDetailPage } from './pages/TopicDetailPage';

function AndroidBackHandler() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (location.pathname !== '/' && canGoBack) {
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
    return <AdminVaultPage />;
  }

  if (location.pathname === '/privacy' || location.pathname === '/terms') {
    return <PrivacyPolicyPage />;
  }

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
        }}
      >
        Initializing JEE Tracker...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (profile && !profile.onboardingCompleted) {
    return <OnboardingPage />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <AppShell>
        <AndroidBackHandler />
        <Routes location={location} key={location.pathname}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/syllabus" element={<RequirePremiumView title="Complete JEE Syllabus Explorer"><SyllabusPage /></RequirePremiumView>} />
        <Route path="/syllabus/chapter/:chapterId" element={<RequirePremiumView title="Chapter Progress & Mastery"><ChapterDetailPage /></RequirePremiumView>} />
        <Route path="/syllabus/topic/:topicId" element={<RequirePremiumView title="Topic Mastery & PYQ Challenge"><TopicDetailPage /></RequirePremiumView>} />
        <Route path="/pyq" element={<RequirePremiumView title="Complete PYQ Engine"><PyqPage /></RequirePremiumView>} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/challenges" element={<RequirePremiumView title="Smart Challenges"><ChallengesPage /></RequirePremiumView>} />
        <Route path="/focus" element={<FocusPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/intelligence" element={<RequirePremiumView title="JEEmetry Preparation Intelligence"><IntelligencePage /></RequirePremiumView>} />
        <Route path="/rewards" element={<RequirePremiumView title="Badges & Achievement Showcase"><RewardsPage /></RequirePremiumView>} />
        <Route path="/journey" element={<RequirePremiumView title="JEEmetry Journey & Badges"><RewardsPage /></RequirePremiumView>} />
        <Route path="/journal" element={<JournalPage />} />
        <Route path="/doubts" element={<DoubtsPage />} />
        <Route path="/mistakes" element={<RequirePremiumView title="Intelligent Mistake Notebook"><MistakesPage /></RequirePremiumView>} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/notes" element={<RequirePremiumView title="Topic-Wise Personal Notes"><NotesPage /></RequirePremiumView>} />
        <Route path="/dependencies" element={<RequirePremiumView title="Chapter Dependency Map"><DependencyMapPage /></RequirePremiumView>} />
        <Route path="/test-reviews" element={<RequirePremiumView title="Mock Test Analytics"><TestReviewPage /></RequirePremiumView>} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/reminders" element={<RemindersPage />} />
        <Route path="/backup" element={<BackupExportPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AppShell>
    </MotionConfig>
  );
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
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
            background: '#F7F3E9',
            color: '#292D2A',
            textAlign: 'center',
          }}
        >
          <div style={{ maxWidth: 420 }}>
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>Something went wrong</h2>
            <p style={{ color: '#77796F', fontSize: 13, marginTop: 8 }}>
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: 16,
                padding: '10px 18px',
                borderRadius: 12,
                border: 'none',
                background: '#173F3A',
                color: '#FFFEFA',
                fontWeight: 600,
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
        <BrowserRouter>
          <AuthProvider>
            {hasClerkKey && <ClerkSyncBridge />}
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </AppErrorBoundary>
    </ThemeProvider>
  );
}
