import { useSyncExternalStore } from 'react';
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
