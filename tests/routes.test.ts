import { describe, expect, test } from 'vitest';
import { buildRoutePoints, parseRouteRef, ROUTES } from '../src/core/routes';

const at = (x: number, y: number) => ({ x, y });

describe('buildRoutePoints', () => {
  test('inside is toward the middle: right-side slant', () => {
    const p = buildRoutePoints(at(11, 0), ROUTES.slant!, { strength: 'R' });
    expect(p).toEqual([at(11, 0), at(11, 2.5), at(6, 7.5)]);
  });
  test('left side mirrors: slant from x=-11 goes right', () => {
    const p = buildRoutePoints(at(-11, 0), ROUTES.slant!, { strength: 'R' });
    expect(p).toEqual([at(-11, 0), at(-11, 2.5), at(-6, 7.5)]);
  });
  test('depth is from the line of scrimmage, not from the player', () => {
    const p = buildRoutePoints(at(5, -1.5), ROUTES.dig!, { strength: 'R' });
    expect(p[1]).toEqual(at(5, 8));
  });
  test('depth override scales the break (dig at 4)', () => {
    const p = buildRoutePoints(at(5, 0), ROUTES.dig!, { strength: 'R', depth: 4 });
    expect(p).toEqual([at(5, 0), at(5, 4), at(-2, 4)]);
  });
  test('depth override is ignored on routes that are not depth-editable', () => {
    const a = buildRoutePoints(at(5, 0), ROUTES.go!, { strength: 'R', depth: 4 });
    expect(a[1]).toEqual(at(5, 18));
  });
  test('C (x=0): inside points to strength; flip reverses it', () => {
    const r = buildRoutePoints(at(0, 0), ROUTES.drag!, { strength: 'R' });
    expect(r[1]!.x).toBeGreaterThan(0);
    const l = buildRoutePoints(at(0, 0), ROUTES.drag!, { strength: 'L' });
    expect(l[1]!.x).toBeLessThan(0);
    const f = buildRoutePoints(at(0, 0), ROUTES.drag!, { strength: 'R', flip: true });
    expect(f[1]!.x).toBeLessThan(0);
  });
  test('points are clipped to x = ±12 and inside the end zone', () => {
    const flat = buildRoutePoints(at(11, 0), ROUTES.flat!, { strength: 'R' });
    expect(Math.max(...flat.map((q) => Math.abs(q.x)))).toBe(12);
    const go = buildRoutePoints(at(0, 0), ROUTES.go!, { strength: 'R', d: 8 });
    expect(go.at(-1)!.y).toBe(17.5); // goal line at 8 + 10 yd end zone - 0.5
  });
  test('an explicit side overrides the start position (motion)', () => {
    const p = buildRoutePoints(at(0, -3), ROUTES.out!, { strength: 'R', side: -1 });
    expect(p[2]!.x).toBe(-5); // out toward the left sideline
  });
});

describe('parseRouteRef', () => {
  test('splits route and depth', () => {
    expect(parseRouteRef('out@9')).toEqual({ routeId: 'out', depth: 9 });
    expect(parseRouteRef('slant')).toEqual({ routeId: 'slant' });
  });
});

test('every route has a path and a valid end', () => {
  expect(Object.keys(ROUTES).length).toBe(30);
  for (const r of Object.values(ROUTES)) {
    expect(r.path.length).toBeGreaterThan(0);
    expect(['arrow', 'stop']).toContain(r.end);
  }
});
