export const SCREENS = ['designer', 'playbook', 'defense', 'wristband', 'scout', 'settings', 'history'] as const;
export type ScreenId = (typeof SCREENS)[number];

/** Parse `#/name` into a screen id; anything unknown falls back to the designer. */
export function parseRoute(hash: string): ScreenId {
  const name = hash.replace(/^#\/?/, '');
  return (SCREENS as readonly string[]).includes(name) ? (name as ScreenId) : 'designer';
}
