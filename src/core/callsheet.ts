import { playCall } from './play';
import type { DefenseCall, Play, Playbook } from '../types';

export interface SheetItem { number?: number; call: string; group?: string }
export interface SheetSection { id: string; title: string; slots: number; items: SheetItem[] }

const byNumber = (a: Play, b: Play) => (a.wristband ?? 9999) - (b.wristband ?? 9999);
const item = (p: Play, group?: string): SheetItem => ({ number: p.wristband, call: playCall(p), ...(group ? { group } : {}) });

export const formatDefenseCall = (d: DefenseCall): string => [d.rush, d.coverage, ...d.tags].join(' ');

/** Sections of the game-day call sheet (spec §14). Printed blank lines are `slots` minus the filled items. */
export function buildCallSheet(pb: Playbook): SheetSection[] {
  const plays = [...pb.plays].sort(byNumber);
  const bySituation = (id: string) => plays.filter((p) => p.situations.includes(id)).map((p) => item(p));
  const byCategory = (id: string) => plays.filter((p) => p.category === id).map((p) => item(p));

  const beats = [...new Set(plays.flatMap((p) => p.beats))].sort();
  const coverage = beats.flatMap((b) => plays.filter((p) => p.beats.includes(b)).map((p) => item(p, b)));

  const defs: [string, string, number, SheetItem[]][] = [
    ['script', 'Script (first 6–8)', 8, bySituation('script')],
    ['own-to-mid', 'Own 5 to midfield', 6, bySituation('own-to-mid')],
    ['fourth-mid', '4th down at midfield', 4, bySituation('fourth-mid')],
    ['score', 'Score phase', 6, bySituation('score')],
    ['redzone', 'No-run zone / 1-pt', 6, byCategory('redzone')],
    ['twopt', '2-pt', 4, byCategory('twopt')],
    ['hurry', 'Hurry-up', 6, byCategory('hurry')],
    ['trick', 'Tricks', 4, byCategory('trick')],
    ['hot', 'Hot sheet', 6, byCategory('hot')],
    ['by-coverage', 'By coverage', 0, coverage],
    ['overtime-series', 'Overtime: 4-play series', 4, bySituation('overtime-series')],
    ['overtime-try', 'Overtime: 3 tries', 3, bySituation('overtime-try')],
    ['defense', 'Defense calls', 6, pb.defense.map((d) => ({ call: formatDefenseCall(d) }))],
  ];
  return defs.map(([id, title, slots, items]) => ({ id, title, slots: Math.max(slots, items.length), items }));
}
