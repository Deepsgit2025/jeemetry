import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Clock,
  Cloud,
  FileQuestion,
  LayoutDashboard,
  ListTodo,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { getOfflineQueue } from '../../api/offlineSync';
import { useAuth } from '../../context/AuthContext';
import { useSimpleFocus } from '../../context/FocusTimerContext';
import { JeemetryLogo } from '../ui/JeemetryLogo';
import { MoodMaker } from '../ui/MoodMaker';
import { AnimatedPage } from '../ui/MotionPrimitives';
import { SponsoredAdCard } from '../ui/SponsoredAdCard';

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/study-plan', label: 'Study Plan', icon: Calendar },
  { to: '/tasks', label: 'Daily Tasks', icon: ListTodo },
  { to: '/subjects', label: 'Subjects', icon: BookOpen },
  { to: '/chapters', label: 'Chapters', icon: BookMarked },
  { to: '/pyq', label: 'PYQ', icon: FileQuestion },
  { to: '/test-reviews', label: 'Mock Tests', icon: ClipboardCheck },
  { to: '/progress', label: 'My Progress', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: User },
];

const MOBILE_BOTTOM_NAV = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard, center: false },
  { to: '/chapters', label: 'Chapters', icon: BookMarked, center: false },
  { to: '/study-plan', label: 'Study Plan', icon: Calendar, center: true },
  { to: '/pyq', label: 'PYQ', icon: FileQuestion, center: false },
  { to: '/profile', label: 'Profile', icon: User, center: false },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const { openModal, session } = useSimpleFocus();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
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

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const initials = (profile?.fullName || 'S')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside
        className={`sidebar-nav ${collapsed ? 'collapsed' : ''}`}
        aria-label="Main navigation"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            padding: '2px 4px 14px',
            gap: 8,
          }}
        >
          <NavLink to="/dashboard" style={{ textDecoration: 'none' }}>
            <JeemetryLogo size={32} showWordmark={!collapsed} />
          </NavLink>
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <MoodMaker align="left" />
              <button
                type="button"
                aria-label="Collapse sidebar"
                onClick={() => setCollapsed(true)}
                style={{
                  background: 'transparent',
                  border: '1px solid transparent',
                  borderRadius: 8,
                  padding: 6,
                  color: '#888888',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <PanelLeftClose size={17} />
              </button>
            </div>
          )}
        </div>

        {!collapsed && (
          <button
            type="button"
            onClick={openModal}
            style={{
              width: '100%',
              minHeight: 40,
              marginBottom: 10,
              padding: '8px 12px',
              borderRadius: 10,
              background: session?.status === 'ACTIVE' ? 'var(--bg-sage-soft)' : '#1A1A1A',
              border: session?.status === 'ACTIVE' ? '1px solid var(--accent-primary)' : '1px solid #262626',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Clock size={15} />
              {session?.status === 'ACTIVE' ? 'Focus Active' : 'Focus'}
            </span>
            {session?.status === 'ACTIVE' && (
              <span className="mono" style={{ fontSize: 12, color: '#77B69A' }}>
                {Math.floor(session.remainingSeconds / 60)}:{String(session.remainingSeconds % 60).padStart(2, '0')}
              </span>
            )}
          </button>
        )}

        {collapsed && (
          <button
            type="button"
            aria-label="Expand sidebar"
            onClick={() => setCollapsed(false)}
            style={{
              background: '#1A1A1A',
              border: '1px solid #262626',
              borderRadius: 8,
              padding: 8,
              color: '#B3B3B3',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 6,
            }}
          >
            <PanelLeftOpen size={17} />
          </button>
        )}

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} style={{ flexShrink: 0 }} />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* Sponsored Card hidden when sidebar is collapsed */}
          {!collapsed && <SponsoredAdCard placement="DASHBOARD_CARD" variant="sidebar" />}

          <div
            style={{
              paddingTop: 12,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                gap: 10,
                padding: '2px 4px',
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: '#1A1A1A',
                  border: '1px solid #262626',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {initials}
              </div>
              {!collapsed && (
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {profile?.fullName || 'Student'}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    JEE {profile?.targetYear ?? 2027}
                  </div>
                </div>
              )}
            </div>

            {!collapsed && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0 4px',
                  fontSize: 11,
                  color: isOnline ? 'var(--status-success-fg)' : 'var(--accent-amber)',
                }}
              >
                {isOnline ? <Cloud size={13} /> : <WifiOff size={13} />}
                <span>
                  {isOnline
                    ? pendingSync > 0
                      ? `Syncing (${pendingSync})`
                      : 'All changes saved'
                    : 'Offline mode'}
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar (hidden on desktop > 900px via .mobile-top-bar) */}
      <header className="mobile-top-bar">
        <NavLink to="/dashboard" style={{ textDecoration: 'none', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
          <JeemetryLogo size={28} />
        </NavLink>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={openModal}
            aria-label="Open Focus timer"
            style={{
              minHeight: 44,
              padding: '0 10px',
              borderRadius: 8,
              background: session?.status === 'ACTIVE' ? 'var(--bg-sage-soft)' : '#1A1A1A',
              border: '1px solid #262626',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Clock size={15} />
            <span>
              {session?.status === 'ACTIVE'
                ? `${Math.floor(session.remainingSeconds / 60)}:${String(session.remainingSeconds % 60).padStart(2, '0')}`
                : 'Focus'}
            </span>
          </button>
          <MoodMaker align="right" />
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            style={{
              background: '#1A1A1A',
              border: '1px solid #262626',
              borderRadius: 8,
              minWidth: 44,
              minHeight: 44,
              padding: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#FFFFFF',
            }}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            style={{
              background: '#0A0A0A',
              borderBottom: '1px solid #262626',
              padding: '12px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              zIndex: 49,
            }}
          >
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="main-content">
        <AnimatePresence mode="wait">
          <AnimatedPage key={location.pathname}>{children}</AnimatedPage>
        </AnimatePresence>
      </main>

      {/* Floating Mobile Bottom Navigation (Study Plan centered) */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {MOBILE_BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `mobile-nav-item ${isActive ? 'active' : ''} ${item.center ? 'mobile-nav-center' : ''}`
              }
            >
              <span className={item.center ? 'mobile-nav-center-pill' : undefined}>
                <Icon size={item.center ? 20 : 18} />
              </span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
