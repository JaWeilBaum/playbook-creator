import { createContext, useContext, type ReactNode } from 'react';
import { useTheme, type ResolvedTheme, type Theme } from '@/hooks/useTheme';

interface ThemeValue { theme: Theme; resolvedTheme: ResolvedTheme; setTheme: (t: Theme) => void }

const ThemeContext = createContext<ThemeValue | null>(null);

/** Owns the app's single useTheme() state; read it anywhere with useThemeContext(). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={useTheme()}>{children}</ThemeContext.Provider>;
}

/** The shared theme state. Throws outside a ThemeProvider. */
export function useThemeContext(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useThemeContext must be used within a ThemeProvider.');
  return value;
}
