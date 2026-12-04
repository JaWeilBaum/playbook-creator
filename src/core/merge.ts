import type { Playbook } from './../types';
import { canonical, SCHEMA_VERSION } from './playbook';

export type Choice = 'local' | 'remote';
export interface Conflict {
  key: string; // play id, or 'settings' | 'defense' | 'log'
  kind: 'play' | 'settings' | 'defense' | 'log';
  local: unknown;
  remote: unknown;
}
export interface MergeResult {
  merged: Playbook;
  conflicts: Conflict[];
  /** Play ids the merge removes; the UI must confirm these before saving. */
  deletions: string[];
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/**
 * Three-way merge by play id. `base` is the version that was loaded, `local` the
 * edited copy, `remote` the file now on GitHub. Conflicts take the remote side
 * (or whichever side still has the play) until `choices` says otherwise.
 */
export function mergePlaybooks(base: Playbook, local: Playbook, remote: Playbook, choices: Record<string, Choice> = {}): MergeResult {
  const conflicts: Conflict[] = [];

  function pick<T>(key: string, kind: Conflict['kind'], b: T | undefined, l: T | undefined, r: T | undefined): T | undefined {
    if (same(l, r)) return l;
    if (same(l, b)) return r;
    if (same(r, b)) return l;
    const choice = choices[key];
    if (choice === 'local') return l;
    if (choice === 'remote') return r;
    conflicts.push({ key, kind, local: l, remote: r });
    return r ?? l;
  }

  const byId = (p: Playbook) => new Map(p.plays.map((x) => [x.id, x]));
  const [bm, lm, rm] = [byId(base), byId(local), byId(remote)];
  const allIds = [...new Set([...bm.keys(), ...lm.keys(), ...rm.keys()])].sort();

  const plays = [];
  const deletions: string[] = [];
  for (const id of allIds) {
    const p = pick(id, 'play', bm.get(id), lm.get(id), rm.get(id));
    if (p) plays.push(p);
    else if (lm.has(id) || rm.has(id)) deletions.push(id);
  }

  const merged: Playbook = {
    schemaVersion: SCHEMA_VERSION,
    settings: pick('settings', 'settings', base.settings, local.settings, remote.settings)!,
    plays,
    defense: pick('defense', 'defense', base.defense, local.defense, remote.defense)!,
    log: pick('log', 'log', base.log, local.log, remote.log)!,
  };
  return { merged, conflicts, deletions };
}
