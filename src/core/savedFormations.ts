import { playCall } from './play';
import type { Play, Playbook } from '../types';

/**
 * The play switched from formation `from` to `to` (same object when it doesn't use `from`).
 * A name that is the generated call follows the new formation name; a name the coach typed stays.
 */
export function renamePlayFormation(p: Play, from: string, to: string): Play {
  if (p.formation !== from) return p;
  const next: Play = { ...p, formation: to };
  if (p.name === playCall(p)) next.name = playCall(next);
  return next;
}

/** Rename saved formation `from` to `to`, and every play that uses it. The caller checks `to` with `formationNameError`. */
export function renameFormation(pb: Playbook, from: string, to: string): Playbook {
  return {
    ...pb,
    formations: pb.formations?.map((f) => (f.name === from ? { ...f, name: to } : f)),
    plays: pb.plays.map((p) => renamePlayFormation(p, from, to)),
  };
}
