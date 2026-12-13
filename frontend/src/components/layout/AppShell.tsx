import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CheckSquare,
  Clock,
  FileQuestion,
  HelpCircle,
  LayoutDashboard,
  ListTodo,
  Settings,
  Trophy,
  User,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useAuth } from '../../context/AuthContext';

const DESKTOP_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
  { to: '/syllabus', label: 'Syllabus', icon: BookOpen },
  { to: '/pyq', label: 'PYQ Engine', icon: FileQuestion },
  { to: '/goals', label: 'Goal Planner', icon: CheckSquare },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: '/focus', label: 'Focus Timer', icon: Clock },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/rewards', label: 'Rewards & Badges', icon: Award },
];

const SECONDARY_NAV = [
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings & License', icon: Settings },
  { to: '/privacy', label: 'Privacy & Terms', icon: Award },
  { to: '/help', label: 'Help & Support', icon: HelpCircle },
];

const MOBILE_NAV = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
  { to: '/syllabus', label: 'Syllabus', icon: BookOpen },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, isPremium } = useAuth();

  const linkStyle = ({ isActive }: { isActive: boolean }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 11,
    padding: '10px 13px',
    borderRadius: 14,
    textDecoration: 'none',
    fontSize: 14,
    fontWeight: isActive ? 600 : 500,
    color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
    background: isActive ? 'var(--bg-card)' : 'transparent',
    boxShadow: isActive ? 'var(--clay-shadow-sm)' : 'none',
    border: isActive ? '1px solid var(--border-highlight)' : '1px solid transparent',
    transition: 'all 150ms ease',
  });

  return (
    <div className="app-shell">
      <aside className="sidebar-nav">
        <div style={{ padding: '6px 10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18 }}>
              {BRAND.shortName}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {profile?.examTrack === 'JEE_MAIN' ? 'JEE Main' : 'JEE Main + Adv'} &middot; {profile?.targetYear}
            </div>
          </div>
          {isPremium && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '3px 7px',
                borderRadius: 999,
                background: 'rgba(230, 199, 123, 0.16)',
                color: 'var(--accent-gold)',
                border: '1px solid rgba(230, 199, 123, 0.3)',
              }}
            >
              PRO
            </span>
          )}
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} style={linkStyle}>
                <Icon size={17} />
                {item.label}
              </NavLink>
            );
          })}

          <div style={{ margin: '12px 10px 6px', borderTop: '1px solid var(--border-subtle)', paddingTop: 12, fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Account
          </div>

          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} style={linkStyle}>
                <Icon size={17} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="clay-inset" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>XP &middot; Coins</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-gold)' }}>
              {profile?.xp ?? 0} XP &middot; {profile?.coins ?? 0}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Streak</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-mint)' }}>
              {profile?.streakDays ?? 0}d
            </div>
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
                fontWeight: isActive ? 700 : 500,
                color: isActive ? 'var(--accent-violet)' : 'var(--text-secondary)',
                padding: '4px 10px',
              })}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
