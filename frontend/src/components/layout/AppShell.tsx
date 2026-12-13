import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckSquare,
  Clock,
  FileQuestion,
  HelpCircle,
  LayoutDashboard,
  ListTodo,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  User,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const DESKTOP_NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/tasks', label: 'My Tasks', icon: ListTodo },
  { to: '/syllabus', label: 'Subjects', icon: BookOpen },
  { to: '/pyq', label: 'PYQ Practice', icon: FileQuestion },
  { to: '/goals', label: 'Goals & Plan', icon: CheckSquare },
  { to: '/focus', label: 'Focus Timer', icon: Clock },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: '/rewards', label: 'Achievements', icon: Award },
];

const SECONDARY_NAV = [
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
];

export function AppShell({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const { theme, toggleTheme } = useTheme();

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
                    <span>{item.label}</span>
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
              {theme === 'forest' ? (
                <Moon size={16} strokeWidth={1.75} color="var(--accent-gold)" />
              ) : (
                <Sun size={16} strokeWidth={1.75} color="var(--accent-gold)" />
              )}
              {theme === 'forest' ? 'Midnight Forest' : 'Warm Academic'}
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
      </aside>

      <main className="main-content">{children}</main>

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
