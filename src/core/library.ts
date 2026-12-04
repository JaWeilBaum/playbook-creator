import { formationNames } from './formation';
import { flipPlay, isDrawn, nextPlayId, playCall } from './play';
import type { Play, Playbook } from '../types';

export interface Filters { category?: string; formation?: string; beat?: string; text?: string }

export function filterPlays(plays: Play[], f: Filters): Play[] {
  const text = f.text?.trim().toLowerCase();
  return plays.filter((p) =>
    (!f.category || p.category === f.category) &&
    (!f.formation || p.formation === f.formation) &&
    (!f.beat || p.beats.includes(f.beat)) &&
    (!text || p.name.toLowerCase().includes(text) || playCall(p).toLowerCase().includes(text)));
}

/** Formation filter choices: every known formation, then (sorted) labels only plays use, e.g. a deleted "started from". */
export function formationFilterOptions(plays: Play[]): string[] {
  const known = formationNames();
  const have = new Set(known);
  const extra = [...new Set(plays.map((p) => p.formation))].filter((n) => !have.has(n)).sort((a, b) => a.localeCompare(b));
  return [...known, ...extra];
}

type Result = { playbook: Playbook; id: string };

function find(pb: Playbook, id: string): Play {
  const p = pb.plays.find((x) => x.id === id);
  if (!p) throw new Error(`No play with id ${id}`);
  return p;
}

/** A copy without a wristband number (numbers must stay unique). */
function copyOf(pb: Playbook, p: Play): Play {
  const { wristband: _w, counterId: _c, killPairId: _k, ...rest } = p;
  const id = nextPlayId(pb);
  const copy: Play = { ...structuredClone(rest), id };
  // A generated play named by its call keeps following the call. A drawn play's name is its call, so it gets the suffix.
  copy.name = !isDrawn(p) && p.name === playCall(p) ? playCall(copy) : `${p.name} (copy)`;
  return copy;
}

export function duplicatePlay(pb: Playbook, id: string): Result {
  const copy = copyOf(pb, find(pb, id));
  return { playbook: { ...pb, plays: [...pb.plays, copy] }, id: copy.id };
}

export function mirrorCopy(pb: Playbook, id: string): Result {
  const copy = flipPlay(copyOf(pb, find(pb, id)));
  return { playbook: { ...pb, plays: [...pb.plays, copy] }, id: copy.id };
}

/** A mirrored copy linked to the original as its counter, both ways. */
export function counterCopy(pb: Playbook, id: string): Result {
  const orig = find(pb, id);
  const counter = { ...flipPlay(copyOf(pb, orig)), counterId: id };
  return {
    playbook: { ...pb, plays: [...pb.plays.map((p) => (p.id === id ? { ...p, counterId: counter.id } : p)), counter] },
    id: counter.id,
  };
}

/** Remove a play and any link that pointed at it. */
export function deletePlay(pb: Playbook, id: string): Playbook {
  return {
    ...pb,
    plays: pb.plays.filter((p) => p.id !== id).map((p) => {
      const { counterId, killPairId, ...rest } = p;
      return { ...rest, ...(counterId && counterId !== id ? { counterId } : {}), ...(killPairId && killPairId !== id ? { killPairId } : {}) };
    }),
  };
}
