import { describe, expect, test } from 'vitest';
import { resolveConcept } from '../src/core/concept';
import { resolveFormation } from '../src/core/formation';
import { buildPaths } from '../src/core/geometry';
import { MOTIONS, motionPath } from '../src/core/motion';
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
