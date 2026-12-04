import { describe, expect, test } from 'vitest';
import { parseCall, formatCall, type CallFields } from '../src/core/call';
import { buildPaths } from '../src/core/geometry';
import { applyHotRule } from '../src/core/hot';
import { emptyPlaybook } from '../src/core/playbook';
import { freezePlay } from '../src/core/draw';
import { createPlay, flipPlay, nextPlayId, playCall, playWarnings, regenerate } from '../src/core/play';
import type { Play } from '../src/types';

const call = (text: string): CallFields => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return r.call;
};
const routes = (p: Play) => Object.fromEntries(p.assignments.map((a) => [a.player, a.routeId]));

describe('createPlay', () => {
  test('builds assignments, launch, read and beats from the concept', () => {
    const p = createPlay('p001', call('Trips Right – Flood'));
    expect(p).toMatchObject({ id: 'p001', formation: 'Trips', strength: 'R', launch: 'Sprint', source: { kind: 'concept', id: 'flood' } });
    expect(p.read.preSnap).toBe('High, mid, low');
    expect(p.beats).toEqual(['c3', '1-3-1', 'zone']);
    expect(routes(p)).toEqual({ X: 'flat', Y: 'out', Z: 'go', C: 'sit' });
  });
  test('tags replace a route and the name is the call', () => {
    const p = createPlay('p002', call('Deuce Right – Mesh – C Wheel'));
    expect(routes(p).C).toBe('wheel');
    expect(p.name).toBe('Deuce Right – Mesh – C Wheel');
    expect(playCall(p)).toBe(p.name);
  });
  test('digits call', () => {
    expect(routes(createPlay('p003', call('Bunch Right – 6-2-9')))).toEqual({ X: 'dig', Y: 'slant', Z: 'go', C: 'sit' });
  });
});

describe('regenerate', () => {
  test('drops manual edits and restores generated routes', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh'));
    const edited = { ...p, assignments: p.assignments.map((a) => (a.player === 'Z' ? { ...a, custom: [{ x: 11, y: 5 }] } : a)) };
    expect(regenerate(edited)).toEqual(p);
  });
});

describe('flipPlay', () => {
  test('6. flipping twice returns the original play, with custom points', () => {
    let p = createPlay('p001', { ...call('Deuce Right – Mesh'), motion: { type: 'Jet', player: 'Y' } });
    p = { ...p, launchSide: 'R', assignments: p.assignments.map((a) => (a.player === 'Z' ? { ...a, custom: [{ x: 11, y: 5 }, { x: 0, y: 9 }] } : a)) };
    const f = flipPlay(p);
    expect(f.strength).toBe('L');
    expect(f.launchSide).toBe('L');
    expect(flipPlay(f)).toStrictEqual(p);
  });
  test('the flipped diagram is the mirror image', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh'));
    const a = buildPaths(p).routes;
    const b = buildPaths(flipPlay(p)).routes;
    for (const id of ['X', 'Y', 'Z', 'C'] as const) {
      expect(b[id]!.points.map((q) => q.y)).toEqual(a[id]!.points.map((q) => q.y));
      expect(b[id]!.points.map((q) => (q.x === 0 ? 0 : -q.x))).toEqual(a[id]!.points.map((q) => q.x));
    }
  });
  test('flip keeps the call readable: Right ↔ Left', () => {
    expect(playCall(flipPlay(createPlay('p001', call('Deuce Right – Mesh'))))).toBe('Deuce Left – Mesh');
  });
});

describe('nextPlayId', () => {
  test('continues from the highest pNNN', () => {
    expect(nextPlayId(emptyPlaybook())).toBe('p001');
    const pb = { ...emptyPlaybook(), plays: [createPlay('p009', call('Deuce Right – Mesh')), createPlay('custom-x', call('Deuce Right – Mesh'))] };
    expect(nextPlayId(pb)).toBe('p010');
  });
});

describe('applyHotRule', () => {
  const mesh = createPlay('p001', call('Deuce Right – Mesh'));
  test('blitz on the right: deep right routes become slants, C sits', () => {
    const r = Object.fromEntries(applyHotRule(mesh, 'R').map((a) => [a.player, a.routeId]));
    expect(r).toEqual({ X: 'drag', Y: 'drag', Z: 'slant', C: 'sit' }); // Z corner (13 yd) converts; Y drag (2 yd) stays
  });
  test('blitz on the left: only the backside receiver is checked', () => {
    const r = Object.fromEntries(applyHotRule(createPlay('p', call('Deuce Right – Smash')), 'L').map((a) => [a.player, a.routeId]));
    expect(r).toMatchObject({ X: 'slant', Z: 'hitch', Y: 'corner' }); // X dig (8 yd) converts
  });
  test('both sides', () => {
    const r = Object.fromEntries(applyHotRule(createPlay('p', call('Deuce Right – Smash')), 'both').map((a) => [a.player, a.routeId]));
    expect(r).toMatchObject({ X: 'slant', Y: 'slant', Z: 'hitch' }); // hitch is 5 yd, not deeper than 5
  });
  test('does not mutate the play', () => {
    const copy = JSON.stringify(mesh);
    applyHotRule(mesh, 'both');
    expect(JSON.stringify(mesh)).toBe(copy);
  });
});

test('formatCall of a created play matches its fields', () => {
  expect(formatCall({ ...call('Go – Deuce Tight Right – X Zip – Smash'), source: { kind: 'concept', id: 'smash' } })).toBe('Go – Deuce Tight Right – X Zip – Smash');
});

describe('run plays', () => {
  test('createPlay builds exchanges and adds the Jet motion the run needs', () => {
    const p = createPlay('p001', call('Deuce Right – Jet'));
    expect(p.motion).toEqual({ type: 'Jet', player: 'Y' });
    expect(p.exchanges).toMatchObject([{ type: 'handoff', from: 'Q', to: 'Y', at: { x: 0, y: -3 }, order: 1 }]);
    expect(p.name).toBe('Deuce Right – Jet');
  });
  test('6. flipping a run twice returns the original, exchanges included', () => {
    const p = createPlay('p001', call('Deuce Right – Jet – Reverse'));
    const f = flipPlay(p);
    expect(f.exchanges[1]!.at.x).toBe(5);
    expect(flipPlay(f)).toStrictEqual(p);
  });
  test('regenerate rebuilds exchanges', () => {
    const p = createPlay('p001', call('Gun Right – Toss'));
    expect(regenerate({ ...p, exchanges: [] })).toEqual(p);
  });
  test('playWarnings names a missing prerequisite', async () => {
    const { playWarnings } = await import('../src/core/play');
    expect(playWarnings(createPlay('p', call('Deuce Right – Toss')))).toEqual([expect.stringMatching(/Gun/)]);
    expect(playWarnings(createPlay('p', call('Gun Right – Toss')))).toEqual([]);
  });
});

describe('drawn plays', () => {
  const drawn = (text = 'Deuce Right – Jet') => freezePlay(createPlay('p001', call(text)));
  const mirror = (q: { x: number; y: number }) => ({ x: q.x === 0 ? 0 : -q.x, y: q.y });

  test('playCall is the play name', () => {
    const p = { ...drawn(), name: 'My Trick Play' };
    expect(playCall(p)).toBe('My Trick Play');
  });
  test('playWarnings is empty', () => {
    // A Toss outside the Gun warns when generated; the drawn copy (any formation name) does not.
    const p = drawn('Deuce Right – Toss');
    expect(playWarnings(p)).toEqual([]);
    expect(playWarnings({ ...p, formation: 'No Such Formation' })).toEqual([]);
  });
  test('regenerate returns the same object', () => {
    const p = drawn();
    expect(regenerate(p)).toBe(p);
  });
  test('flipping a drawn play mirrors alignment, custom points, motion path and exchanges', () => {
    const p = { ...drawn(), exchanges: [{ type: 'handoff', from: 'Q', to: 'Y', at: { x: 2, y: -3 }, order: 1 }] as Play['exchanges'] };
    const f = flipPlay(p);
    expect(f.alignment).toEqual(Object.fromEntries(Object.entries(p.alignment!).map(([id, q]) => [id, mirror(q)])));
    for (const a of p.assignments) {
      const b = f.assignments.find((x) => x.player === a.player)!;
      expect(b.custom).toEqual(a.custom?.map(mirror));
    }
    expect(p.motion!.path!.length).toBeGreaterThan(0);
    expect(f.motion).toEqual({ ...p.motion, path: p.motion!.path!.map(mirror) });
    expect(f.exchanges[0]!.at).toEqual({ x: -2, y: -3 });
    expect(f.name).toBe(p.name);
    expect(flipPlay(f)).toStrictEqual(p);
  });
  test('flipping a drawn play keeps a custom name', () => {
    const p = { ...drawn(), name: 'Trick' };
    expect(flipPlay(p).name).toBe('Trick');
  });
});
