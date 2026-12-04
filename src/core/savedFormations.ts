import { freezePlay } from './draw';
import { builtInFormationNames, withSavedFormations } from './formation';
import { isDrawn, playCall } from './play';
import type { Play, Playbook, SavedFormation } from '../types';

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

/** Generated plays that use saved formation `name`. Drawn plays only keep it as a "started from" label. */
export function playsUsingFormation(pb: Playbook, name: string): Play[] {
  return pb.plays.filter((p) => !isDrawn(p) && p.formation === name);
}

/**
 * Freeze the plays in `ids` (resolving formations from `list`, not whatever is registered), so they keep their look.
 * Other plays stay the same objects.
 */
function freezeWith(pb: Playbook, list: SavedFormation[], ids: Set<string>): Play[] {
  if (ids.size === 0) return pb.plays;
  return withSavedFormations(list, () => pb.plays.map((p) => (ids.has(p.id) ? freezePlay(p, 25) : p)));
}

/** Delete saved formation `name`. Plays that use it are frozen first (while it is still known), so they look the same. */
export function deleteFormation(pb: Playbook, name: string): Playbook {
  const ids = new Set(playsUsingFormation(pb, name).map((p) => p.id));
  return {
    ...pb,
    formations: pb.formations?.filter((f) => f.name !== name),
    plays: freezeWith(pb, pb.formations ?? [], ids),
  };
}

/**
 * Freeze every generated play whose formation is neither built-in nor in `pb.formations`, resolving it from `known`
 * (e.g. the formations of the version the playbook came from). Plays whose formation isn't in `known` are left as they are.
 */
export function repairOrphans(pb: Playbook, known: SavedFormation[]): Playbook {
  const builtIn = new Set(builtInFormationNames());
  const own = new Set((pb.formations ?? []).map((f) => f.name));
  const fromKnown = new Set(known.map((f) => f.name));
  const ids = new Set(
    pb.plays
      .filter((p) => !isDrawn(p) && !builtIn.has(p.formation) && !own.has(p.formation) && fromKnown.has(p.formation))
      .map((p) => p.id),
  );
  if (ids.size === 0) return pb;
  return { ...pb, plays: freezeWith(pb, known, ids) };
}
