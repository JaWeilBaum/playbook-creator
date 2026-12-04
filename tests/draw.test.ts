import { describe, expect, test } from 'vitest';
import { parseCall, type CallFields } from '../src/core/call';
import { freezePlay } from '../src/core/draw';
import { buildPaths } from '../src/core/geometry';
import { createPlay, playCall } from '../src/core/play';
import type { Id, Play } from '../src/types';

const call = (text: string): CallFields => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return r.call;
};
const IDS: Id[] = ['Q', 'C', 'X', 'Y', 'Z'];

function expectLooksIdentical(p: Play) {
  const f = freezePlay(p);
  const a = buildPaths(p);
  const b = buildPaths(f);
  expect(b.players).toEqual(a.players);
  expect(b.motion?.path).toEqual(a.motion?.path);
  for (const id of IDS) {
    const ra = a.routes[id];
    const rb = b.routes[id];
    if (!ra) { expect(rb).toBeUndefined(); continue; }
    expect(rb?.points).toEqual(ra.points);
    expect(rb?.end).toBe(ra.end);
    expect(rb?.carrier).toBe(ra.carrier);
  }
}

describe('freezePlay', () => {
  for (const text of ['Deuce Right – Mesh', 'Trips Left – Jet – Flood – C Wheel', 'Deuce Right – Jet', 'Deuce Right – Mesh – X Choice']) {
    test(`${text}: the frozen play looks identical`, () => {
      const p = createPlay('p001', call(text));
      const f = freezePlay(p);
      expect(f.source).toEqual({ kind: 'custom' });
      expect(f.tags).toEqual([]);
      expect(Object.keys(f.alignment ?? {}).sort()).toEqual([...IDS].sort());
      expectLooksIdentical(p);
    });
  }

  test('choice branches are dropped', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh – X Choice'));
    expect(buildPaths(p).routes.X!.branches).toBeDefined();
    expect(buildPaths(freezePlay(p)).routes.X!.branches).toBeUndefined();
  });

  test('preset motion becomes a Custom drawn path', () => {
    const p = createPlay('p001', call('Trips Left – Jet – Flood – C Wheel'));
    const f = freezePlay(p);
    expect(f.motion).toEqual({ type: 'Custom', player: p.motion!.player, path: buildPaths(p).motion!.path.slice(1) });
  });

  test('name equals the call', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh'));
    expect(freezePlay({ ...p, name: 'My play' }).name).toBe(playCall(p));
  });

  test('carrier kept for the run\'s ball carrier', () => {
    const p = createPlay('p001', call('Deuce Right – Jet'));
    const carriers = Object.entries(buildPaths(p).routes).filter(([, r]) => r!.carrier).map(([id]) => id);
    expect(carriers.length).toBeGreaterThan(0);
    const f = freezePlay(p);
    for (const id of carriers) expect(f.assignments.find((a) => a.player === id)!.carrier).toBe(true);
    for (const a of f.assignments) if (!carriers.includes(a.player)) expect(a).not.toHaveProperty('carrier');
  });

  test('assignments keep routeId and note, get explicit end, drop depth and flip', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh'));
    const withExtras: Play = { ...p, assignments: p.assignments.map((a) => (a.player === 'Z' ? { ...a, depth: 8, flip: true, note: 'sell it' } : a)) };
    const z = freezePlay(withExtras).assignments.find((a) => a.player === 'Z')!;
    expect(z.routeId).toBe(p.assignments.find((a) => a.player === 'Z')!.routeId);
    expect(z.note).toBe('sell it');
    expect(z.end).toBe(buildPaths(withExtras).routes.Z!.end);
    expect(z).not.toHaveProperty('depth');
    expect(z).not.toHaveProperty('flip');
    expect(z.custom).toEqual(buildPaths(withExtras).routes.Z!.points.slice(1));
  });

  test('assignments without a route are kept as just the player', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh'));
    const withBlank: Play = { ...p, assignments: [...p.assignments.filter((a) => a.player !== 'Q'), { player: 'Q', note: 'x' }] };
    expect(freezePlay(withBlank).assignments.find((a) => a.player === 'Q')).toEqual({ player: 'Q', note: 'x' });
  });

  test('a route erased to no points stays erased', () => {
    const p = createPlay('p001', call('Deuce Right – Mesh'));
    const erased: Play = { ...p, assignments: p.assignments.map((a) => (a.player === 'Z' ? { ...a, custom: [] } : a)) };
    expect(buildPaths(erased).routes.Z).toBeUndefined();
    const f = freezePlay(erased);
    expect(f.assignments.find((a) => a.player === 'Z')).toEqual({ player: 'Z' });
    expect(buildPaths(f).routes.Z).toBeUndefined();
  });

  test('other fields are kept', () => {
    const p: Play = { ...createPlay('p001', call('Deuce Right – Mesh'), 3), coachingPoints: 'be quick', launchSide: 'L' };
    const f = freezePlay(p);
    expect(f).toMatchObject({ id: p.id, formation: p.formation, strength: p.strength, launch: p.launch, launchSide: 'L', read: p.read, exchanges: p.exchanges, coachingPoints: 'be quick', beats: p.beats });
    expect(f.qDepth).toBe(p.qDepth);
  });

  test('freezing a drawn play returns it unchanged', () => {
    const f = freezePlay(createPlay('p001', call('Deuce Right – Mesh')));
    expect(freezePlay(f)).toBe(f);
  });

  test('frozen at d 25, shown at d 8, every route point has y ≤ 17.5', () => {
    const f = freezePlay(createPlay('p001', call('Trips Left – Jet – Flood – C Wheel')), 25);
    for (const r of Object.values(buildPaths(f, 8).routes)) for (const q of r!.points) expect(q.y).toBeLessThanOrEqual(17.5);
  });
});
