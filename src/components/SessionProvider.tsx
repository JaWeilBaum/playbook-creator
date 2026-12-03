import { createContext, useContext, type ReactNode } from 'react';
import { useSession, type SessionSnapshot } from '@/hooks/useSession';
import type { Session } from '@/state/session';

const SessionContext = createContext<Session | null>(null);

/** Makes the app's Session available to every component below it. */
export function SessionProvider({ session, children }: { session: Session; children: ReactNode }) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** The Session itself, for calling its methods. Throws outside a SessionProvider. */
export function useSessionContext(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSessionContext must be used within a SessionProvider.');
  return session;
}

/** A snapshot of the provided Session; the component re-renders on every session change. */
export function useAppSession(): SessionSnapshot {
  return useSession(useSessionContext());
}
