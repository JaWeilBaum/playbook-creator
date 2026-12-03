import { useCallback, useSyncExternalStore } from 'react';
import type { Session } from '@/state/session';
import type { Playbook } from '@/types';

/** An immutable view of a Session; a new object after every session change. */
export interface SessionSnapshot {
  session: Session;
  /** Counts session changes; handy as an effect dependency. */
  version: number;
  playbook: Playbook;
  dirty: boolean;
  readOnly: boolean;
  readOnlyReason?: string;
  connected: boolean;
}

const take = (session: Session, version: number): SessionSnapshot => ({
  session, version,
  playbook: session.playbook,
  dirty: session.dirty,
  readOnly: session.readOnly,
  readOnlyReason: session.readOnlyReason,
  connected: !!session.conn,
});

// One cached snapshot per session. The refresh listener is added the first time
// a session is seen (during render), so it runs before React's own listeners.
const snapshots = new WeakMap<Session, { current: SessionSnapshot }>();
function storeFor(session: Session): { current: SessionSnapshot } {
  let store = snapshots.get(session);
  if (!store) {
    const s = { current: take(session, 0) };
    session.subscribe(() => { s.current = take(session, s.current.version + 1); });
    snapshots.set(session, s);
    store = s;
  }
  return store;
}

/** Subscribes a component to a Session; it re-renders whenever the session emits. */
export function useSession(session: Session): SessionSnapshot {
  const subscribe = useCallback((onChange: () => void) => session.subscribe(onChange), [session]);
  const getSnapshot = useCallback(() => storeFor(session).current, [session]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
