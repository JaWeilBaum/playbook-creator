import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { buildPaths } from '../src/core/geometry';
import { isCustom, moveRoutePoint } from '../src/core/edit';
import { createPlay, regenerate } from '../src/core/play';

const play = () => {
  const r = parseCall('Deuce Right – Mesh');
  if (!r.ok) throw new Error(r.error);
  return createPlay('p001', r.call);
};

describe('moveRoutePoint', () => {
  test('marks the play custom and moves only that point', () => {
    const p = play();
    expect(isCustom(p)).toBe(false);
    const before = buildPaths(p).routes.Z!.points;
    const moved = moveRoutePoint(p, 'Z', 2, { x: 9.04, y: 14.96 });
    expect(isCustom(moved)).toBe(true);
    const after = buildPaths(moved).routes.Z!.points;
    expect(after[2]).toEqual({ x: 9, y: 15 }); // rounded to 0.1 yd
    expect(after[1]).toEqual(before[1]);
    expect(after[0]).toEqual(before[0]);
    expect(buildPaths(moved).routes.Y).toEqual(buildPaths(p).routes.Y);
  });
  test('points stay inside x = ±12 and the field', () => {
    const moved = moveRoutePoint(play(), 'Z', 1, { x: 40, y: 99 }, 25);
    const pt = buildPaths(moved).routes.Z!.points[1]!;
    expect(pt.x).toBe(12);
    expect(pt.y).toBe(34.5);
  });
  test('reset restores the generated route', () => {
    const p = play();
    expect(regenerate(moveRoutePoint(p, 'Z', 1, { x: 3, y: 3 }))).toEqual(p);
  });
  test('does not mutate the original play', () => {
    const p = play();
    const copy = JSON.stringify(p);
    moveRoutePoint(p, 'X', 1, { x: 0, y: 5 });
    expect(JSON.stringify(p)).toBe(copy);
  });
  test('an unknown point index is ignored', () => {
    const p = play();
    expect(moveRoutePoint(p, 'Z', 9, { x: 0, y: 0 })).toBe(p);
  });
});
