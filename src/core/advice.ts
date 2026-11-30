import { ADVICE, type AdviceRow } from '../data/advice';
import type { DefenseCall, Play, Playbook } from '../types';

const ROW_FOR_COVERAGE: Record<string, string> = { Man: 'man', '1': 'cover1', '2': 'cover2', '3': 'cover3', '4': 'cover4', Box: 'box', Tri: 'tri' };

export const adviceRow = (id: string): AdviceRow | undefined => ADVICE.find((a) => a.id === id);

/** Advice rows that fit a defense call: its coverage, plus two blitzers, plus the "no rush" row for Hold. */
export function adviceFor(call: Pick<DefenseCall, 'rush' | 'coverage'>): string[] {
  const rows: string[] = [];
  const own = ROW_FOR_COVERAGE[call.coverage];
  if (own) rows.push(own);
  if (call.rush === 'Duo') rows.push('blitz2');
  if (call.rush === 'Hold' && !rows.includes('cover3')) rows.push('cover3');
  return rows;
}

/** The team's own plays whose "built to beat" tags answer this look, in wristband order. */
export function playsThatBeat(pb: Playbook, rowId: string): Play[] {
  const row = adviceRow(rowId);
  if (!row) return [];
  return pb.plays.filter((p) => p.beats.some((b) => row.beats.includes(b))).sort((a, b) => (a.wristband ?? 9999) - (b.wristband ?? 9999));
}
