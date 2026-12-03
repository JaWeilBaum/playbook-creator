import { useLayoutEffect, useRef } from 'react';
import { useSessionContext } from '@/components/SessionProvider';
import { useHashChangeCount } from '@/hooks/useRoute';
import type { Session } from '@/state/session';

/** An old imperative screen (src/ui/*): builds its DOM from the session. */
export type RenderScreen = (session: Session) => HTMLElement;

/**
 * Bridge to the old screens: mounts `render(session)` in a `.legacy-ui` box and
 * builds it again on every hashchange, as the old src/main.ts did. Delete it once
 * every screen is a React component.
 */
export function ImperativeScreen({ render }: { render: RenderScreen }) {
  const session = useSessionContext();
  const hashChanges = useHashChangeCount();
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    box.current?.replaceChildren(render(session));
  }, [render, session, hashChanges]);

  return <div ref={box} className="legacy-ui flex-1" data-slot="legacy-screen" />;
}
