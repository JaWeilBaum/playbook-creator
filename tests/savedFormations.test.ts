import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay, playCall } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { renameFormation } from '../src/core/savedFormations';
import { setSavedFormations } from '../src/core/formation';
import type { Play, Playbook, SavedFormation } from '../src/types';

const empty: SavedFormation = { name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } };
const nub: SavedFormation = { name: 'Nub', players: { ...empty.players, X: { x: 9, y: -1 } } };

function mk(id: string, text: string): Play {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  const p = createPlay(id, r.call);
  return { ...p, name: playCall(p) };
}

function book(): Playbook {
  setSavedFormations([empty, nub]);
  try {
    return {
      ...emptyPlaybook(),
      formations: [empty, nub],
      plays: [
        mk('p001', 'Empty Right – Mesh'),
        mk('p002', 'Empty Left – 6-2-9'),
        mk('p003', 'Empty Right – Jet'),
        { ...mk('p004', 'Empty Right – Flood'), source: { kind: 'custom' }, name: 'My special' },
        mk('p005', 'Deuce Right – Mesh'),
        mk('p006', 'Nub Right – Mesh'),
      ],
    };
  } finally { setSavedFormations(undefined); }
}

describe('renameFormation', () => {
  test('renames the formation and the plays using it', () => {
    const pb = book();
    const out = renameFormation(pb, 'Empty', 'Spread');
    expect(out.formations!.map((f) => f.name)).toEqual(['Spread', 'Nub']);
    expect(out.formations![0]!.players).toEqual(empty.players);
    expect(out.plays.slice(0, 4).map((p) => p.formation)).toEqual(['Spread', 'Spread', 'Spread', 'Spread']);
    // Generated call names follow the new name; a name the coach typed stays.
    expect(out.plays.slice(0, 3).map((p) => p.name)).toEqual(['Spread Right – Mesh', 'Spread Left – 6-2-9', 'Spread Right – Jet']);
    expect(out.plays[3]!.name).toBe('My special');
    // The input is not changed.
    expect(pb.formations![0]!.name).toBe('Empty');
    expect(pb.plays[0]!.formation).toBe('Empty');
  });

  test('leaves other plays alone', () => {
    const pb = book();
    const out = renameFormation(pb, 'Empty', 'Spread');
    expect(out.plays[4]).toBe(pb.plays[4]);
    expect(out.plays[5]).toBe(pb.plays[5]);
    expect(out.formations![1]).toBe(pb.formations![1]);
  });

  test('a case change of the same name works', () => {
    const out = renameFormation(book(), 'Empty', 'EMPTY');
    expect(out.formations!.map((f) => f.name)).toEqual(['EMPTY', 'Nub']);
    expect(out.plays[0]!.name).toBe('EMPTY Right – Mesh');
  });
});
