import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';

export type AppTheme = 'forest' | 'warm';

const THEME_STORAGE_KEY = 'jee_ui_theme';

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyDomTheme(theme: AppTheme) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = theme === 'forest' ? '#17221E' : '#F7F3E9';
  if (meta) meta.setAttribute('content', bg);

  if (Capacitor.isNativePlatform()) {
    void StatusBar.setStyle({ style: theme === 'forest' ? Style.Dark : Style.Light });
    void StatusBar.setBackgroundColor({ color: bg });
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'warm' ? 'warm' : 'forest';
  });

  useEffect(() => {
    applyDomTheme(theme);
    if (Capacitor.isNativePlatform()) {
      void Preferences.get({ key: THEME_STORAGE_KEY }).then(({ value }) => {
        if (value === 'forest' || value === 'warm') {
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
    setTheme(theme === 'forest' ? 'warm' : 'forest');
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
