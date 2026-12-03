import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/** localStorage key; public/theme-init.js reads the same key before first paint. */
export const THEME_KEY = 'theme';
const QUERY = '(prefers-color-scheme: dark)';

function readStored(): Theme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
}

const systemDark = (): boolean => typeof matchMedia === 'function' && matchMedia(QUERY).matches;

/**
 * Light / dark / system theme. Persists the choice, follows the OS preference
 * in system mode and keeps the `dark` class on <html> in sync.
 */
export function useTheme(): { theme: Theme; resolvedTheme: ResolvedTheme; setTheme: (t: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>(readStored);
  const [osDark, setOsDark] = useState<boolean>(systemDark);

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mql = matchMedia(QUERY);
    const onChange = (e: MediaQueryListEvent): void => setOsDark(e.matches);
    setOsDark(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme = theme === 'system' ? (osDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  const setTheme = useCallback((t: Theme) => {
    try { localStorage.setItem(THEME_KEY, t); } catch { /* storage unavailable: keep it in memory */ }
    setThemeState(t);
  }, []);

  return { theme, resolvedTheme, setTheme };
}
