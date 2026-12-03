import { AppShell } from '@/components/AppShell';
import { SessionProvider } from '@/components/SessionProvider';
import { ThemeProvider, useThemeContext } from '@/components/ThemeProvider';
import { Toaster } from '@/components/ui/sonner';
import { useRoute } from '@/hooks/useRoute';
import { SCREEN_VIEWS } from '@/screens';
import type { Session } from '@/state/session';

/** The app's single toast area (sonner); follows the app theme. */
function AppToaster() {
  const { resolvedTheme } = useThemeContext();
  return <Toaster theme={resolvedTheme} />;
}

/** Root of the UI: session and theme providers, the app shell and the screen for the current route. */
export function App({ session }: { session: Session }) {
  const route = useRoute();
  const Screen = SCREEN_VIEWS[route];
  return (
    <SessionProvider session={session}>
      <ThemeProvider>
        <AppShell route={route}>
          <Screen />
        </AppShell>
        <AppToaster />
      </ThemeProvider>
    </SessionProvider>
  );
}
