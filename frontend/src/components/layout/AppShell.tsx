import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  Award,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Brain,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Cloud,
  Download,
  FileEdit,
  FileQuestion,
  FolderOpen,
  GitBranch,
  HelpCircle,
  LayoutDashboard,
  ListTodo,
  Lock,
  Menu,
  MessageSquareWarning,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  User,
  WifiOff,
} from 'lucide-react';
import { getOfflineQueue } from '../../api/offlineSync';
import { BRAND } from '../../config/brand';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AnimatedPage, ResponsiveModal } from '../ui/MotionPrimitives';

const DESKTOP_NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/tasks', label: 'My Tasks', icon: ListTodo },
  { to: '/syllabus', label: 'Subjects', icon: BookOpen },
  { to: '/pyq', label: 'PYQ Practice', icon: FileQuestion },
  { to: '/goals', label: 'Goals & Plan', icon: CheckSquare },
  { to: '/focus', label: 'Focus Timer', icon: Clock },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/intelligence', label: 'Intelligence', icon: Brain },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: '/rewards', label: 'My JEE Journey', icon: Award },
  { to: '/journal', label: 'Study Journal', icon: BookMarked },
  { to: '/doubts', label: 'Doubt Tracker', icon: MessageSquareWarning },
  { to: '/mistakes', label: 'Mistake Notebook', icon: FileQuestion },
  { to: '/library', label: 'Material Library', icon: FolderOpen },
  { to: '/notes', label: 'My Notes', icon: FileEdit },
  { to: '/dependencies', label: 'Chapter Map', icon: GitBranch },
  { to: '/test-reviews', label: 'Test Reviews', icon: ClipboardCheck },
  { to: '/calendar', label: 'Exam Calendar', icon: Calendar },
  { to: '/reminders', label: 'Reminders', icon: Bell },
];

const SECONDARY_NAV = [
  { to: '/backup', label: 'Export & Backup', icon: Download },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/privacy', label: 'Privacy & Terms', icon: ShieldCheck },
  { to: '/help', label: 'Help', icon: HelpCircle },
];

const MOBILE_NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
  { to: '/syllabus', label: 'Subjects', icon: BookOpen },
  { to: '/focus', label: 'Focus', icon: Clock },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/intelligence', label: 'Intelligence', icon: Brain },
];

const PREMIUM_ROUTES = new Set([
  '/syllabus',
  '/pyq',
  '/analytics',
  '/intelligence',
  '/challenges',
  '/rewards',
  '/mistakes',
  '/notes',
  '/dependencies',
  '/test-reviews',
]);

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, isPremium } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingSync, setPendingSync] = useState(() => getOfflineQueue().length);

  useEffect(() => {
    const syncState = () => {
      setIsOnline(navigator.onLine);
      setPendingSync(getOfflineQueue().length);
    };
    window.addEventListener('online', syncState);
    window.addEventListener('offline', syncState);
    window.addEventListener('jee-offline-queue-change', syncState);
    return () => {
      window.removeEventListener('online', syncState);
      window.removeEventListener('offline', syncState);
      window.removeEventListener('jee-offline-queue-change', syncState);
    };
  }, []);

  const themeLabel =
    theme === 'graphite'
      ? 'Dark Graphite'
      : theme === 'cloud'
        ? 'Cloud Grey'
        : theme === 'forest'
          ? 'Midnight Forest'
          : 'Warm Academic';
  const ThemeIcon = theme === 'graphite' || theme === 'forest' ? Moon : theme === 'cloud' ? Cloud : Sun;

  const linkStyle = ({ isActive }: { isActive: boolean }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '9px 12px',
    borderRadius: 10,
    textDecoration: 'none',
    fontSize: 14,
    fontWeight: isActive ? 600 : 500,
    color: isActive ? 'var(--nav-active-text)' : 'var(--nav-text)',
    background: isActive ? 'var(--nav-active-bg)' : 'transparent',
    borderLeft: isActive ? '3px solid var(--accent-sage)' : '3px solid transparent',
    transition: 'background-color 150ms ease, color 150ms ease',
  });

  return (
    <div className="app-shell">
      <aside className="sidebar-nav">
        <div
          style={{
            padding: '4px 8px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            marginBottom: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'var(--bg-secondary-card)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--accent-sage)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <BookOpen size={17} strokeWidth={1.8} />
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
              {BRAND.shortName}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Your JEE Journey
            </div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} style={linkStyle}>
                {({ isActive }) => (
                  <>
                    <Icon
                      size={17}
                      strokeWidth={1.75}
                      color={isActive ? 'var(--nav-active-icon)' : 'var(--nav-icon)'}
                    />
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {!isPremium && PREMIUM_ROUTES.has(item.to) && (
                      <Lock size={12} color="var(--text-muted)" />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} style={linkStyle}>
                {({ isActive }) => (
                  <>
                    <Icon
                      size={16}
                      strokeWidth={1.75}
                      color={isActive ? 'var(--nav-active-icon)' : 'var(--nav-icon)'}
                    />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '9px 12px',
              borderRadius: 10,
              border: 'none',
              background: 'transparent',
              color: 'var(--nav-text)',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
              width: '100%',
              marginTop: 2,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <ThemeIcon size={16} strokeWidth={1.75} color="var(--accent-gold)" />
              {themeLabel}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Switch</span>
          </button>
        </div>

        <div
          className="clay-inset"
          style={{
            marginTop: 8,
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Streak &amp; XP</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-sage)' }}>
              {profile?.streakDays ?? 0}d &middot; {profile?.xp ?? 0} XP
            </div>
          </div>
          <div className="mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-gold)' }}>
            {profile?.coins ?? 0} C
          </div>
        </div>

        {(!isOnline || pendingSync > 0) && (
          <div
            className="clay-inset"
            style={{
              marginTop: 6,
              padding: '8px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11,
              color: !isOnline ? 'var(--accent-coral)' : 'var(--accent-primary)',
            }}
          >
            <WifiOff size={13} />
            <span>
              {!isOnline
                ? `Offline${pendingSync > 0 ? ` · ${pendingSync} queued` : ''}`
                : `${pendingSync} pending sync`}
            </span>
          </div>
        )}
      </aside>

      {/* Mobile Top Header */}
      <header className="mobile-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              background: 'var(--bg-sage-soft)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--accent-teal)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BookOpen size={15} strokeWidth={1.8} />
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, lineHeight: 1.2 }}>
              {BRAND.shortName}
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {profile?.streakDays ?? 0}d streak &middot; {profile?.xp ?? 0} XP
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Menu size={18} />
        </button>
      </header>

      <main className="main-content">
        <AnimatePresence mode="wait">
          <AnimatedPage key={location.pathname}>{children}</AnimatedPage>
        </AnimatePresence>
      </main>

      <ResponsiveModal
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Navigation & Tools"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {[...DESKTOP_NAV, ...SECONDARY_NAV].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                style={linkStyle}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      size={17}
                      strokeWidth={1.75}
                      color={isActive ? 'var(--nav-active-icon)' : 'var(--nav-icon)'}
                    />
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {!isPremium && PREMIUM_ROUTES.has(item.to) && (
                      <Lock size={12} color="var(--text-muted)" />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={toggleTheme}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 12px',
              marginTop: 8,
              borderRadius: 10,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-inset)',
              color: 'var(--text-primary)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <ThemeIcon size={16} color="var(--accent-gold)" />
              Theme: {themeLabel}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Switch</span>
          </button>
        </div>
      </ResponsiveModal>

      <nav className="mobile-bottom-nav" aria-label="Primary Mobile Navigation">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              style={({ isActive }) => ({
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 3,
                textDecoration: 'none',
                fontSize: 11,
                fontWeight: isActive ? 600 : 500,
                color: isActive ? 'var(--nav-active-text)' : 'var(--nav-text)',
                padding: '4px 10px',
                borderRadius: 10,
                background: isActive ? 'var(--nav-active-bg)' : 'transparent',
              })}
            >
              <Icon size={18} strokeWidth={1.75} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
