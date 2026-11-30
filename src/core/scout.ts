import type { Playbook, ScoutEntry } from '../types';

export interface ScoutTotals { calls: number; completions: number; ints: number; sacks: number; runs: number; yards: number; completionPct: number; avgYards: number }

/** Totals from the self-scout log for one play. Percentages are over pass attempts (calls that were not runs). */
export function scoutTotals(log: ScoutEntry[], playId: string): ScoutTotals {
  const rows = log.filter((e) => e.playId === playId);
  const count = (r: ScoutEntry['result']) => rows.filter((e) => e.result === r).length;
  const passes = rows.filter((e) => e.result !== 'run').length;
  const yards = rows.reduce((s, e) => s + e.yards, 0);
  return {
    calls: rows.length, completions: count('complete'), ints: count('int'), sacks: count('sack'), runs: count('run'), yards,
    completionPct: passes ? Math.round((count('complete') / passes) * 100) : 0,
    avgYards: rows.length ? Math.round((yards / rows.length) * 10) / 10 : 0,
  };
}

export const RESULTS: ScoutEntry['result'][] = ['complete', 'incomplete', 'int', 'sack', 'run'];

/** Validate and append an entry; the playbook passed in is not changed. */
export function addScoutEntry(pb: Playbook, e: ScoutEntry): { ok: true; playbook: Playbook } | { ok: false; error: string } {
  if (!pb.plays.some((p) => p.id === e.playId)) return { ok: false, error: 'Pick a play from the playbook.' };
  if (!Number.isInteger(e.down) || e.down < 1 || e.down > 4) return { ok: false, error: 'Down must be 1 to 4.' };
  if (!Number.isFinite(e.distance) || e.distance < 0) return { ok: false, error: 'Distance must be 0 or more.' };
  if (!Number.isInteger(e.yards)) return { ok: false, error: 'Yards must be a whole number (negative for a loss).' };
  if (!RESULTS.includes(e.result)) return { ok: false, error: 'Pick a result.' };
  const entry: ScoutEntry = { playId: e.playId, down: e.down, distance: e.distance, result: e.result, yards: e.yards };
  if (e.coverage?.trim()) entry.coverage = e.coverage.trim();
  return { ok: true, playbook: { ...pb, log: [...pb.log, entry] } };
}

export function removeScoutEntry(pb: Playbook, index: number): Playbook {
  if (index < 0 || index >= pb.log.length) return pb;
  return { ...pb, log: pb.log.filter((_, i) => i !== index) };
}

/** One row per play that has log data, most-called first. */
export function scoutSummary(pb: Playbook): (ScoutTotals & { playId: string })[] {
  const ids = [...new Set(pb.log.map((e) => e.playId))];
  return ids
    .map((playId) => ({ playId, ...scoutTotals(pb.log, playId) }))
    .sort((a, b) => b.calls - a.calls || (a.playId < b.playId ? -1 : 1));
}
