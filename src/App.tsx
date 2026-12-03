import { AppShell } from '@/components/AppShell';
import { SessionProvider } from '@/components/SessionProvider';
import { ThemeProvider } from '@/components/ThemeProvider';
import { useRoute } from '@/hooks/useRoute';
import { SCREEN_VIEWS } from '@/screens';
import type { Session } from '@/state/session';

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
      </ThemeProvider>
    </SessionProvider>
  );
}
