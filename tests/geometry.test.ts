import { describe, expect, test } from 'vitest';
import { resolveConcept } from '../src/core/concept';
import { resolveFormation } from '../src/core/formation';
import { buildPaths, setPlayers } from '../src/core/geometry';
import { MOTIONS, motionPath } from '../src/core/motion';
import { isDrawn } from '../src/core/play';
import type { Play } from '../src/types';

const at = (x: number, y: number) => ({ x, y });
type Geo = Pick<Play, 'formation' | 'modifier' | 'strength' | 'motion' | 'assignments' | 'qDepth'>;
const geo = (formation: string, concept: string, extra: Partial<Geo> = {}): Geo => {
  const strength = extra.strength ?? 'R';
  return { formation, strength, assignments: resolveConcept(concept, resolveFormation(formation, strength), strength), ...extra };
};

describe('motionPath', () => {
  test('lists the five motion words', () => expect(MOTIONS).toEqual(['Jet', 'Zip', 'Zoom', 'Orbit', 'Return']));
  test('Jet from Y at (5,0): across at y=-3 to the ball, route continues to the left', () => {
    const m = motionPath('Jet', at(5, 0), 'R');
    expect(m.path).toEqual([at(5, 0), at(5, -3), at(0, -3)]);
    expect(m.routeStart).toEqual(at(0, -3));
    expect(m.side).toBe(-1);
  });
  test('Zip goes 3 yd toward the ball, Zoom 3 yd away, both flat', () => {
    expect(motionPath('Zip', at(5, 0), 'R').routeStart).toEqual(at(2, 0));
    expect(motionPath('Zoom', at(5, 0), 'R').routeStart).toEqual(at(8, 0));
    expect(motionPath('Zip', at(-11, 0), 'R').routeStart).toEqual(at(-8, 0));
  });
  test('Zoom stays inside the field', () => {
    expect(motionPath('Zoom', at(11, 0), 'R').routeStart.x).toBe(12);
  });
  test('Return goes toward the ball and comes back to the set position', () => {
    const m = motionPath('Return', at(5, 0), 'R');
    expect(m.path).toEqual([at(5, 0), at(2, 0), at(5, 0)]);
    expect(m.routeStart).toEqual(at(5, 0));
  });
  test('Orbit loops behind the QB at y = -6', () => {
    const m = motionPath('Orbit', at(5, 0), 'R');
    expect(m.path.some((p) => p.y === -6)).toBe(true);
    expect(m.routeStart.x).toBeGreaterThan(0);
  });
});

describe('buildPaths', () => {
  test('10. Gun Right – Drive: Y shallow crosses 3.5 yd beyond the line, not behind it', () => {
    const g = buildPaths(geo('Gun', 'drive'));
    const y = g.routes.Y!;
    expect(y.points[0]).toEqual(at(2, -4));
    expect(y.points.slice(1).every((p) => p.y === 3.5)).toBe(true);
  });
  test('every receiver has a route; Q has none', () => {
    const g = buildPaths(geo('Deuce', 'mesh'));
    expect(Object.keys(g.routes).sort()).toEqual(['C', 'X', 'Y', 'Z']);
  });
  test('a motion player starts the route at the end of the motion', () => {
    const g = buildPaths(geo('Deuce', 'slant', { motion: { type: 'Jet', player: 'Y' } }));
    expect(g.motion!.path.at(-1)).toEqual(at(0, -3));
    expect(g.routes.Y!.points[0]).toEqual(at(0, -3));
  });
  test('motion does not change the set positions used for numbering', () => {
    const g = buildPaths(geo('Deuce', 'slant', { motion: { type: 'Jet', player: 'Y' } }));
    expect(g.players.Y).toEqual(at(5, 0));
  });
  test('custom points replace the generated route', () => {
    const base = geo('Deuce', 'slant');
    const as = base.assignments.map((a) => (a.player === 'Z' ? { ...a, custom: [at(11, 6), at(8, 9)] } : a));
    const g = buildPaths({ ...base, assignments: as });
    expect(g.routes.Z!.points).toEqual([at(11, 0), at(11, 6), at(8, 9)]);
  });
  test('Left strength mirrors every route', () => {
    const r = buildPaths(geo('Deuce', 'mesh')).routes;
    const l = buildPaths(geo('Deuce', 'mesh', { strength: 'L' })).routes;
    for (const id of ['X', 'Y', 'Z', 'C'] as const) {
      expect(l[id]!.points.map((p) => p.y)).toEqual(r[id]!.points.map((p) => p.y));
      expect(l[id]!.points.map((p) => (p.x === 0 ? 0 : -p.x))).toEqual(r[id]!.points.map((p) => p.x));
    }
  });
});

describe('choice route branches', () => {
  const choice = (extra: Partial<Geo> = {}) => {
    const base = geo('Deuce', 'slant', extra);
    return { ...base, assignments: base.assignments.map((a) => (a.player === 'Z' ? { player: 'Z' as const, routeId: 'choice', ...(extra.assignments?.[0] ?? {}) } : a)) };
  };
  test('draws a man branch (break away from leverage) and a zone branch (stop)', () => {
    const z = buildPaths(choice()).routes.Z!;
    expect(z.branches!.map((b) => b.label)).toEqual(['man', 'zone']);
    const stem = z.points.at(-1)!;
    const man = z.branches![0]!.points;
    expect(man[0]).toEqual(stem);
    expect(man[1]!.y).toBeGreaterThan(stem.y);
    expect(z.branches![1]!.points[1]!.y).toBeLessThan(stem.y + 1e-9);
  });
  test('the man branch breaks inside by default and outside when flipped', () => {
    const stem = (g: ReturnType<typeof buildPaths>) => g.routes.Z!.points.at(-1)!;
    const inside = buildPaths(choice());
    expect(inside.routes.Z!.branches![0]!.points[1]!.x).toBeLessThan(stem(inside).x); // Z is on the right: inside = toward the middle
    const base = choice();
    const flipped = buildPaths({ ...base, assignments: base.assignments.map((a) => (a.player === 'Z' ? { ...a, flip: true } : a)) });
    expect(flipped.routes.Z!.branches![0]!.points[1]!.x).toBeGreaterThan(stem(flipped).x - 1e-9);
  });
  test('other routes have no branches', () => {
    expect(buildPaths(geo('Deuce', 'mesh')).routes.Z!.branches).toBeUndefined();
  });
});

describe('drawn plays', () => {
  const alignment = { Q: at(0, -5), C: at(0, 0), X: at(-10, 0), Y: at(4, -1), Z: at(10, 0) };
  const drawn = (extra: Partial<Play> = {}) => ({
    formation: 'No Such Formation', strength: 'R' as const, source: { kind: 'custom' as const },
    alignment, assignments: [] as Play['assignments'], ...extra,
  });

  test('isDrawn is true only for custom-source plays', () => {
    expect(isDrawn({ source: { kind: 'custom' } })).toBe(true);
    expect(isDrawn({ source: { kind: 'concept', id: 'mesh' } })).toBe(false);
  });
  test('drawn play draws from alignment even with an unknown formation', () => {
    const g = buildPaths(drawn());
    expect(g.players).toEqual(alignment);
  });
  test('drawn play with a missing alignment id does not throw; the player sits at the ball', () => {
    const { Z: _z, ...partial } = alignment;
    const g = buildPaths(drawn({ alignment: partial }));
    expect(g.players.Z).toEqual(at(0, 0));
  });
  test('motion path: dashed path from set position, route starts at its end', () => {
    const g = buildPaths(drawn({
      motion: { type: 'Custom', player: 'Y', path: [at(4, -3), at(-2, -3)] },
      assignments: [{ player: 'Y', custom: [at(-2, 5)] }],
    }));
    expect(g.motion).toEqual({ player: 'Y', path: [at(4, -1), at(4, -3), at(-2, -3)] });
    expect(g.routes.Y!.points).toEqual([at(-2, -3), at(-2, 5)]);
    expect(g.players.Y).toEqual(at(4, -1));
  });
  test('motion with an empty path draws no motion', () => {
    const g = buildPaths(drawn({
      motion: { type: 'Custom', player: 'Y', path: [] },
      assignments: [{ player: 'Y', custom: [at(4, 5)] }],
    }));
    expect(g.motion).toBeUndefined();
    expect(g.routes.Y!.points[0]).toEqual(at(4, -1));
  });
  test('a non-preset motion type without a path draws no motion instead of crashing', () => {
    const g = buildPaths(drawn({
      motion: { type: 'Custom', player: 'Y' },
      assignments: [{ player: 'Y', custom: [at(4, 5)] }],
    }));
    expect(g.motion).toBeUndefined();
    expect(g.routes.Y!.points[0]).toEqual(at(4, -1));
  });
  test('custom route uses assignment end and carrier', () => {
    const g = buildPaths(drawn({
      assignments: [
        { player: 'X', custom: [at(-10, 5)], end: 'stop', carrier: true },
        { player: 'Z', custom: [at(10, 5)] },
      ],
    }));
    expect(g.routes.X).toMatchObject({ end: 'stop', carrier: true, custom: true });
    expect(g.routes.Z).toMatchObject({ end: 'arrow', carrier: false });
  });
  test('an assignment with no custom points draws no route', () => {
    const g = buildPaths(drawn({ assignments: [{ player: 'X', custom: [] }] }));
    expect(g.routes.X).toBeUndefined();
  });
  test('custom points are clipped to the end zone for the given d', () => {
    const g = buildPaths(drawn({ assignments: [{ player: 'X', custom: [at(-10, 30)] }] }), 8);
    expect(g.routes.X!.points.at(-1)).toEqual(at(-10, 17.5));
  });
  test('custom points on generated plays are clipped too', () => {
    const base = geo('Deuce', 'slant');
    const as = base.assignments.map((a) => (a.player === 'Z' ? { ...a, custom: [at(11, 40)] } : a));
    expect(buildPaths({ ...base, assignments: as }, 8).routes.Z!.points.at(-1)).toEqual(at(11, 17.5));
  });
});

describe('setPlayers', () => {
  test('a generated play resolves its formation with modifier and qDepth', () => {
    const p = { formation: 'Deuce', strength: 'R' as const, qDepth: 4, source: { kind: 'concept' as const, id: 'mesh' } };
    expect(setPlayers(p)).toEqual(resolveFormation('Deuce', 'R', undefined, 4));
  });
  test('a drawn play uses its alignment and never resolves its formation label', () => {
    const alignment = { Q: at(0, -4), C: at(0, 0), X: at(-10, 0), Y: at(3, -1), Z: at(11, 0) };
    expect(setPlayers({ formation: 'Gone', strength: 'R', source: { kind: 'custom' }, alignment })).toEqual(alignment);
  });
});
