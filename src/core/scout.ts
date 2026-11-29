import type { ScoutEntry } from '../types';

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
