import { useEffect, useState, useSyncExternalStore } from 'react';
import { parseRoute, type ScreenId } from '@/router';

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};
const getRoute = (): ScreenId => parseRoute(location.hash);

/** The current screen, from `location.hash` (`#/<screen>`); unknown hashes mean the designer. */
export function useRoute(): ScreenId {
  return useSyncExternalStore(subscribe, getRoute, getRoute);
}

/** Counts hashchange events since mount, including ones that keep the same screen. */
export function useHashChangeCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => subscribe(() => setCount((n) => n + 1)), []);
  return count;
}
