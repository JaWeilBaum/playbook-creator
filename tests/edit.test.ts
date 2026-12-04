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

import { movePlayer, setDepth, toggleFlip } from '../src/core/edit';
import { flipPlay } from '../src/core/play';
import { freezePlay } from '../src/core/draw';

const at = (x: number, y: number) => ({ x, y });
const call = (text: string) => { const r = parseCall(text); if (!r.ok) throw new Error(r.error); return createPlay('p001', r.call); };

describe('setDepth', () => {
  test('moves the break of a depth-editable route (dig at 4)', () => {
    const p = call('Deuce Right – Slant'); // X is B1 with hitch... use Z: slant? use tag
    const dig = { ...p, tags: [{ player: 'Y' as const, routeId: 'dig' }] };
    const r = regenerate(dig);
    const set4 = setDepth(r, 'Y', 4);
    expect(buildPaths(set4).routes.Y!.points.slice(1).every((q) => q.y === 4)).toBe(true);
    expect(isCustom(set4)).toBe(true);
  });
  test('ignores routes whose depth is fixed, and clearing restores the generated route', () => {
    const p = call('Deuce Right – Mesh');
    expect(setDepth(p, 'C', 5)).toBe(p); // seam has no depth override
    const d = setDepth(p, 'X', 5);
    expect(buildPaths(d).routes.X!.points[1]!.y).toBe(5);
    expect(setDepth(d, 'X', undefined)).toEqual(p); // back to the generated depth (drag at 3)
  });
  test('does not mutate the play', () => {
    const p = call('Deuce Right – Mesh');
    const copy = JSON.stringify(p);
    setDepth(p, 'X', 6);
    expect(JSON.stringify(p)).toBe(copy);
  });
});

describe('toggleFlip', () => {
  test('flips a seam, and flipping back is not an edit', () => {
    const p = call('Deuce Right – Mesh');
    expect(buildPaths(p).routes.C!.points.at(-1)!.x).toBe(-1);
    const f = toggleFlip(p, 'C');
    expect(buildPaths(f).routes.C!.points.at(-1)!.x).toBe(1);
    expect(isCustom(f)).toBe(true);
    const back = toggleFlip(f, 'C');
    expect(isCustom(back)).toBe(false);
    expect(back).toEqual(p);
  });
});

describe('movePlayer', () => {
  test('moves the set position; the route starts from it', () => {
    const p = call('Deuce Right – Mesh');
    const m = movePlayer(p, 'Z', at(9.04, -1.96));
    expect(m.alignment).toEqual({ Z: at(9, -2) });
    expect(buildPaths(m).players.Z).toEqual(at(9, -2));
    expect(buildPaths(m).routes.Z!.points[0]).toEqual(at(9, -2));
    expect(isCustom(m)).toBe(true);
  });
  test('stays on or behind the line and inside the field; the QB is not movable', () => {
    const p = call('Deuce Right – Mesh');
    expect(movePlayer(p, 'X', at(-40, 5)).alignment!.X).toEqual(at(-12, 0));
    expect(movePlayer(p, 'X', at(0, -40)).alignment!.X!.y).toBe(-8);
    expect(movePlayer(p, 'Q', at(3, -4))).toBe(p);
  });
  test('reset clears it, flip mirrors it (twice = original), formation numbering is untouched', () => {
    const p = movePlayer(call('Deuce Right – Mesh'), 'Z', at(9, -2));
    expect(regenerate(p).alignment).toBeUndefined();
    const f = flipPlay(p);
    expect(f.alignment!.Z).toEqual(at(-9, -2));
    expect(flipPlay(f)).toStrictEqual(p);
    expect(p.assignments).toEqual(call('Deuce Right – Mesh').assignments);
  });
  test('a hand-moved player is not a motion bug: motion starts from the moved spot', () => {
    const base = call('Deuce Right – Slant');
    const p = movePlayer({ ...base, motion: { type: 'Zip', player: 'Y' } }, 'Y', at(7, 0));
    expect(buildPaths(p).motion!.path[0]).toEqual(at(7, 0));
  });
});

describe('drawn plays', () => {
  const drawn = () => freezePlay(call('Deuce Right – Jet'));
  test('isCustom is false for a drawn play', () => {
    expect(isCustom(drawn())).toBe(false);
  });
  test('movePlayer moves the QB of a drawn play, with the same limits', () => {
    const p = drawn();
    expect(movePlayer(p, 'Q', at(3.04, -4.02)).alignment!.Q).toEqual(at(3, -4));
    expect(movePlayer(p, 'Q', at(40, -40)).alignment!.Q).toEqual(at(12, -8));
    expect(movePlayer(p, 'Q', at(0, 5)).alignment!.Q).toEqual(at(0, 0));
    expect(movePlayer(p, 'X', at(-9, -1)).alignment!.X).toEqual(at(-9, -1));
  });
  test('movePlayer still refuses the QB of a generated play', () => {
    const p = call('Deuce Right – Jet');
    expect(movePlayer(p, 'Q', at(3, -4))).toBe(p);
  });
});
