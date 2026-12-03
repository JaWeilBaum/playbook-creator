import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/useSession';
import { useTheme } from '@/hooks/useTheme';
import { t } from '@/i18n/en';
import type { Session } from '@/state/session';

// TODO(#48): move these into src/i18n/en.ts when the app shell lands (i18n was out of scope for #47).
const THEME_LABEL = { toDark: 'Switch to dark theme', toLight: 'Switch to light theme' } as const;

/**
 * Root of the React UI. Phase 0: not mounted yet; src/main.ts still renders the
 * imperative screens. The app shell and the bridge to the old screens follow in #48.
 */
export function App({ session }: { session: Session }) {
  const { dirty, readOnly } = useSession(session);
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const status = readOnly ? t('status.readOnly') : dirty ? t('status.unsaved') : '';

  return (
    <header className="flex items-center gap-3 border-b px-4 py-2">
      <h1 className="text-base font-semibold">{t('appName')}</h1>
      <span data-testid="session-status" className="ml-auto text-sm text-muted-foreground">{status}</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={dark ? THEME_LABEL.toLight : THEME_LABEL.toDark}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>
    </header>
  );
}
