import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';

export type AppTheme = 'graphite' | 'cloud' | 'forest' | 'warm';

const THEME_STORAGE_KEY = 'jee_ui_theme_v3';

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_BG: Record<AppTheme, string> = {
  graphite: '#202321',
  cloud: '#F7F7F6',
  forest: '#17221E',
  warm: '#F7F3E9',
};

function applyDomTheme(theme: AppTheme) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = THEME_BG[theme];
  if (meta) meta.setAttribute('content', bg);

  if (Capacitor.isNativePlatform()) {
    const isDark = theme === 'graphite' || theme === 'forest';
    void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    void StatusBar.setBackgroundColor({ color: bg });
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'graphite' || attr === 'forest' || attr === 'warm' || attr === 'cloud') return attr;
    return 'graphite';
  });

  useEffect(() => {
    applyDomTheme(theme);
    if (Capacitor.isNativePlatform()) {
      void Preferences.get({ key: THEME_STORAGE_KEY }).then(({ value }) => {
        if (value === 'graphite' || value === 'cloud' || value === 'forest' || value === 'warm') {
          setThemeState(value);
          applyDomTheme(value);
        }
      });
    }
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    applyDomTheme(next);
    if (Capacitor.isNativePlatform()) {
      void Preferences.set({ key: THEME_STORAGE_KEY, value: next });
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const order: AppTheme[] = ['graphite', 'cloud', 'forest', 'warm'];
    const idx = order.indexOf(theme);
    setTheme(order[(idx + 1) % order.length]);
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
