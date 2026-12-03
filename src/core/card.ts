import { resolveFormation } from './formation';
import { numberReceivers } from './numbering';
import type { Play } from '../types';

/** Concept or run id, the digits as "x-y-z", or "custom". */
export function familyOf(p: Play): string {
  const s = p.source;
  return s.kind === 'concept' || s.kind === 'run' ? s.id : s.kind === 'digits' ? `${s.x}-${s.y}-${s.z}` : 'custom';
}

/** One line per assignment: "Z (S1): corner", "X (B1): drag @3", "C: seam". */
export function assignmentLines(p: Play): string[] {
  const labels = numberReceivers(resolveFormation(p.formation, p.strength, p.modifier, p.qDepth), p.strength);
  return p.assignments.map((a) => {
    const tag = labels[a.player as 'X'] ? ` (${labels[a.player as 'X']})` : '';
    return `${a.player}${tag}: ${a.custom ? 'custom route' : `${a.routeId}${a.depth ? ' @' + a.depth : ''}`}`;
  });
}

/** Play cards print in wristband order; plays without a number go last. Returns a new array. */
export const sortForPrint = (plays: Play[]): Play[] => [...plays].sort((a, b) => (a.wristband ?? 999) - (b.wristband ?? 999));
