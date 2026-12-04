import { afterEach, describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay, playCall } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { deleteFormation, playsUsingFormation, renameFormation, repairOrphans } from '../src/core/savedFormations';
import { formationNames, isSavedFormation, setSavedFormations, withSavedFormations } from '../src/core/formation';
import { buildPaths } from '../src/core/geometry';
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

afterEach(() => setSavedFormations(undefined));

/** What the play draws (its saved formations registered), for before/after comparisons. */
const looks = (p: Play, list: SavedFormation[]) => {
  const g = withSavedFormations(list, () => buildPaths(p, 25));
  return {
    players: g.players,
    motion: g.motion?.path,
    routes: Object.fromEntries(Object.entries(g.routes).map(([id, r]) => [id, r && { points: r.points, end: r.end, carrier: r.carrier }])),
  };
};

describe('playsUsingFormation', () => {
  test('lists generated plays only, not drawn ones', () => {
    expect(playsUsingFormation(book(), 'Empty').map((p) => p.id)).toEqual(['p001', 'p002', 'p003']);
    expect(playsUsingFormation(book(), 'Nub').map((p) => p.id)).toEqual(['p006']);
    expect(playsUsingFormation(book(), 'Unused')).toEqual([]);
  });
});

describe('deleteFormation', () => {
  test('deleteFormation freezes plays that use it and they look identical', () => {
    const pb = book();
    const out = deleteFormation(pb, 'Empty');
    expect(out.formations!.map((f) => f.name)).toEqual(['Nub']);
    for (const i of [0, 1, 2]) {
      const before = pb.plays[i]!;
      const after = out.plays[i]!;
      expect(after.source).toEqual({ kind: 'custom' });
      expect(after.id).toBe(before.id);
      // Drawn plays don't resolve their formation, so the registry after the delete doesn't matter.
      expect(looks(after, out.formations!)).toEqual(looks(before, pb.formations!));
    }
    // The input is not changed.
    expect(pb.formations!.map((f) => f.name)).toEqual(['Empty', 'Nub']);
    expect(pb.plays[0]!.source.kind).toBe('concept');
  });

  test('drawn plays and plays using other formations are untouched', () => {
    const pb = book();
    const out = deleteFormation(pb, 'Empty');
    expect(out.plays[3]).toBe(pb.plays[3]);
    expect(out.plays[4]).toBe(pb.plays[4]);
    expect(out.plays[5]).toBe(pb.plays[5]);
  });

  test('unused formation deletes without touching plays', () => {
    const pb = { ...book(), formations: [empty, nub, { name: 'Spare', players: empty.players }] };
    const out = deleteFormation(pb, 'Spare');
    expect(out.formations!.map((f) => f.name)).toEqual(['Empty', 'Nub']);
    out.plays.forEach((p, i) => expect(p).toBe(pb.plays[i]));
  });

  test('freezes with the playbook\'s formations, whatever the registry holds, and leaves the registry as it was', () => {
    const pb = book();
    const other: SavedFormation = { name: 'Empty', players: { ...empty.players, X: { x: -5, y: 0 } } };
    setSavedFormations([other]);
    const out = deleteFormation(pb, 'Empty');
    expect(looks(out.plays[0]!, [])).toEqual(looks(pb.plays[0]!, pb.formations!));
    expect(formationNames().filter((n) => isSavedFormation(n))).toEqual(['Empty']);
    expect(withSavedFormations([], () => isSavedFormation('Empty'))).toBe(false);
    expect(isSavedFormation('Empty')).toBe(true);
  });
});

describe('repairOrphans', () => {
  test('repairOrphans freezes a play whose formation only exists in known', () => {
    const pb = book();
    const orphaned: Playbook = { ...pb, formations: [nub] }; // 'Empty' is gone, its plays still use it
    const out = repairOrphans(orphaned, [empty, nub]);
    for (const i of [0, 1, 2]) {
      expect(out.plays[i]!.source).toEqual({ kind: 'custom' });
      expect(looks(out.plays[i]!, [])).toEqual(looks(pb.plays[i]!, [empty, nub]));
    }
    expect(out.plays[3]).toBe(pb.plays[3]); // drawn
    expect(out.plays[4]).toBe(pb.plays[4]); // built-in
    expect(out.plays[5]).toBe(pb.plays[5]); // still in the playbook
    expect(out.formations).toEqual([nub]);
  });

  test('a play whose formation is nowhere in known is left as it is', () => {
    const pb = book();
    const orphaned: Playbook = { ...pb, formations: [] };
    const out = repairOrphans(orphaned, [empty]);
    expect(out.plays[0]!.source.kind).toBe('custom');
    expect(out.plays[5]).toBe(pb.plays[5]); // Nub: not in known
  });

  test('nothing orphaned returns the same plays', () => {
    const pb = book();
    const out = repairOrphans(pb, [empty, nub]);
    out.plays.forEach((p, i) => expect(p).toBe(pb.plays[i]));
  });
});
