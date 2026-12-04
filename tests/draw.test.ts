import { describe, expect, test } from 'vitest';
import { parseCall, type CallFields } from '../src/core/call';
import {
  addExchange,
  appendMotionPoint,
  appendRoutePoint,
  clearMotion,
  clearRoute,
  freezePlay,
  moveExchangeOrder,
  moveMotionPoint,
  removeExchange,
  removeMotionPoint,
  removeRoutePoint,
  setCarrier,
  setRouteEnd,
  updateExchange,
} from '../src/core/draw';
import { clampRoutePoint } from '../src/core/edit';
import { buildPaths } from '../src/core/geometry';
import { createPlay, playCall } from '../src/core/play';
import type { Exchange, Id, Play } from '../src/types';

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

const drawn = (text = 'Deuce Right – Jet'): Play => freezePlay(createPlay('p001', call(text)));
const asg = (p: Play, id: Id) => p.assignments.find((a) => a.player === id);
const runCarrier = (p: Play): Id => (Object.entries(buildPaths(p).routes).find(([, r]) => r!.carrier)![0] as Id);

describe('clampRoutePoint', () => {
  test('clamps x to ±12, y to the end zone, rounds to 0.1', () => {
    expect(clampRoutePoint({ x: 20, y: 100 }, 25)).toEqual({ x: 12, y: 34.5 });
    expect(clampRoutePoint({ x: -20.04, y: 3.04 }, 8)).toEqual({ x: -12, y: 3 });
    expect(clampRoutePoint({ x: 1.26, y: -0.04 }, 25)).toEqual({ x: 1.3, y: 0 });
  });
});

describe('appendRoutePoint', () => {
  test('adds a point at the end of the route', () => {
    const p = drawn('Deuce Right – Mesh');
    const before = asg(p, 'Z')!.custom!;
    const q = appendRoutePoint(p, 'Z', { x: 3, y: 9 });
    expect(asg(q, 'Z')!.custom).toEqual([...before, { x: 3, y: 9 }]);
    expect(buildPaths(q).routes.Z!.points.at(-1)).toEqual({ x: 3, y: 9 });
  });

  test('append clamps x to ±12 and y to the end zone', () => {
    const p = drawn('Deuce Right – Mesh');
    expect(asg(appendRoutePoint(p, 'Z', { x: 30.04, y: 99 }), 'Z')!.custom!.at(-1)).toEqual({ x: 12, y: 34.5 });
    expect(asg(appendRoutePoint(p, 'Z', { x: -30, y: 99 }, 8), 'Z')!.custom!.at(-1)).toEqual({ x: -12, y: 17.5 });
    expect(asg(appendRoutePoint(p, 'Z', { x: 1.04, y: 2.06 }), 'Z')!.custom!.at(-1)).toEqual({ x: 1, y: 2.1 });
  });

  test('appending for a player without an assignment creates one', () => {
    const p = drawn('Deuce Right – Mesh');
    const without: Play = { ...p, assignments: p.assignments.filter((a) => a.player !== 'Q') };
    const q = appendRoutePoint(without, 'Q', { x: 2, y: -3 });
    expect(asg(q, 'Q')).toEqual({ player: 'Q', custom: [{ x: 2, y: -3 }], end: 'arrow' });
    expect(buildPaths(q).routes.Q!.points).toEqual([buildPaths(q).players.Q, { x: 2, y: -3 }]);
  });

  test('appending to a cleared route starts a new one', () => {
    const p = clearRoute(drawn('Deuce Right – Mesh'), 'Z');
    expect(asg(appendRoutePoint(p, 'Z', { x: 5, y: 5 }), 'Z')!.custom).toEqual([{ x: 5, y: 5 }]);
  });

  test('keeps the other assignments and does not mutate the play', () => {
    const p = drawn('Deuce Right – Mesh');
    const copy = JSON.parse(JSON.stringify(p));
    const q = appendRoutePoint(p, 'Z', { x: 3, y: 9 });
    expect(p).toEqual(copy);
    for (const a of q.assignments) if (a.player !== 'Z') expect(a).toBe(asg(p, a.player));
  });
});

describe('removeRoutePoint', () => {
  test('removes the point at index (1 = first point after the start)', () => {
    const p = drawn('Deuce Right – Mesh');
    const c = asg(p, 'Z')!.custom!;
    expect(c.length).toBeGreaterThan(1);
    expect(asg(removeRoutePoint(p, 'Z', 1), 'Z')!.custom).toEqual(c.slice(1));
    expect(asg(removeRoutePoint(p, 'Z', c.length), 'Z')!.custom).toEqual(c.slice(0, -1));
  });

  test('out-of-range index leaves the play unchanged', () => {
    const p = drawn('Deuce Right – Mesh');
    const n = asg(p, 'Z')!.custom!.length;
    expect(removeRoutePoint(p, 'Z', 0)).toBe(p);
    expect(removeRoutePoint(p, 'Z', n + 1)).toBe(p);
    expect(removeRoutePoint(p, 'Z', -1)).toBe(p);
    const without: Play = { ...p, assignments: p.assignments.filter((a) => a.player !== 'Q') };
    expect(removeRoutePoint(without, 'Q', 1)).toBe(without);
  });

  test('removing the last remaining point leaves just the player (and note)', () => {
    const p = appendRoutePoint(clearRoute(drawn('Deuce Right – Mesh'), 'Z'), 'Z', { x: 5, y: 5 });
    const q = removeRoutePoint(p, 'Z', 1);
    expect(asg(q, 'Z')).toEqual({ player: 'Z' });
    expect(buildPaths(q).routes.Z).toBeUndefined();
    const noted: Play = { ...p, assignments: p.assignments.map((a) => (a.player === 'Z' ? { ...a, routeId: 'Slant', note: 'x' } : a)) };
    expect(asg(removeRoutePoint(noted, 'Z', 1), 'Z')).toEqual({ player: 'Z', note: 'x' });
  });
});

describe('clearRoute', () => {
  test('leaves just the player, drops routeId, keeps note; nothing is drawn', () => {
    const p = drawn('Deuce Right – Mesh');
    expect(asg(p, 'Z')!.routeId).toBeDefined();
    const q = clearRoute(p, 'Z');
    expect(asg(q, 'Z')).toEqual({ player: 'Z' });
    expect(buildPaths(q).routes.Z).toBeUndefined();
    const noted: Play = { ...p, assignments: p.assignments.map((a) => (a.player === 'Z' ? { ...a, note: 'x' } : a)) };
    expect(asg(clearRoute(noted, 'Z'), 'Z')).toEqual({ player: 'Z', note: 'x' });
  });

  test('a player without an assignment: unchanged', () => {
    const p = drawn('Deuce Right – Mesh');
    const without: Play = { ...p, assignments: p.assignments.filter((a) => a.player !== 'Q') };
    expect(clearRoute(without, 'Q')).toBe(without);
  });
});

describe('setRouteEnd', () => {
  test('sets the end marker', () => {
    const p = drawn('Deuce Right – Mesh');
    const q = setRouteEnd(p, 'Z', 'stop');
    expect(asg(q, 'Z')!.end).toBe('stop');
    expect(buildPaths(q).routes.Z!.end).toBe('stop');
    expect(buildPaths(setRouteEnd(q, 'Z', 'arrow')).routes.Z!.end).toBe('arrow');
  });

  test('a player without an assignment: unchanged', () => {
    const p = drawn('Deuce Right – Mesh');
    const without: Play = { ...p, assignments: p.assignments.filter((a) => a.player !== 'Q') };
    expect(setRouteEnd(without, 'Q', 'stop')).toBe(without);
  });
});

describe('setCarrier', () => {
  test('on marks the route as the ball carrier', () => {
    const p = drawn('Deuce Right – Mesh');
    const q = setCarrier(p, 'Z', true);
    expect(asg(q, 'Z')!.carrier).toBe(true);
    expect(buildPaths(q).routes.Z!.carrier).toBe(true);
  });

  test('off removes the key when the routeId is not a run route', () => {
    const p = setCarrier(drawn('Deuce Right – Mesh'), 'Z', true);
    const q = setCarrier(p, 'Z', false);
    expect(asg(q, 'Z')).not.toHaveProperty('carrier');
    expect(buildPaths(q).routes.Z!.carrier).toBe(false);
  });

  test('off on a run route\'s carrier writes carrier: false so it stays off', () => {
    const p = drawn('Deuce Right – Jet');
    const id = runCarrier(p);
    const q = setCarrier(p, id, false);
    expect(asg(q, id)!.carrier).toBe(false);
    expect(asg(q, id)!.routeId).toBe(asg(p, id)!.routeId);
    expect(buildPaths(q).routes[id]!.carrier).toBe(false);
  });

  test('a player without an assignment: unchanged', () => {
    const p = drawn('Deuce Right – Mesh');
    const without: Play = { ...p, assignments: p.assignments.filter((a) => a.player !== 'Q') };
    expect(setCarrier(without, 'Q', true)).toBe(without);
  });
});

/** A drawn play with no motion. */
const still = (): Play => {
  const { motion: _m, ...p } = drawn('Deuce Right – Mesh');
  return p;
};

describe('appendMotionPoint', () => {
  test('starts a Custom motion for the player; the route starts at the last motion point', () => {
    const p = still();
    const q = appendMotionPoint(p, 'Z', { x: 2, y: -1 });
    expect(q.motion).toEqual({ type: 'Custom', player: 'Z', path: [{ x: 2, y: -1 }] });
    const g = buildPaths(q);
    expect(g.motion!.path).toEqual([g.players.Z, { x: 2, y: -1 }]);
    expect(g.routes.Z!.points[0]).toEqual({ x: 2, y: -1 });
  });

  test('the same player: appends to the path', () => {
    const p = appendMotionPoint(appendMotionPoint(still(), 'Z', { x: 2, y: -1 }), 'Z', { x: -3, y: -2 });
    expect(p.motion).toEqual({ type: 'Custom', player: 'Z', path: [{ x: 2, y: -1 }, { x: -3, y: -2 }] });
    expect(buildPaths(p).routes.Z!.points[0]).toEqual({ x: -3, y: -2 });
  });

  test('motion for a second player replaces the first', () => {
    const p = appendMotionPoint(appendMotionPoint(still(), 'Z', { x: 2, y: -1 }), 'Z', { x: 1, y: -1 });
    const q = appendMotionPoint(p, 'X', { x: 4, y: -2 });
    expect(q.motion).toEqual({ type: 'Custom', player: 'X', path: [{ x: 4, y: -2 }] });
  });

  test('C cannot be put in motion', () => {
    const p = still();
    expect(appendMotionPoint(p, 'C', { x: 1, y: -1 })).toBe(p);
    const m = appendMotionPoint(p, 'Z', { x: 2, y: -1 });
    expect(appendMotionPoint(m, 'C', { x: 1, y: -1 })).toBe(m);
  });

  test('motion points stay behind the line (x within ±12, −8 ≤ y ≤ 0), rounded to 0.1', () => {
    const p = still();
    expect(appendMotionPoint(p, 'Z', { x: 30, y: 5 }).motion!.path).toEqual([{ x: 12, y: 0 }]);
    expect(appendMotionPoint(p, 'Z', { x: -30, y: -20 }).motion!.path).toEqual([{ x: -12, y: -8 }]);
    expect(appendMotionPoint(p, 'Z', { x: 1.04, y: -2.06 }).motion!.path).toEqual([{ x: 1, y: -2.1 }]);
    expect(appendMotionPoint(p, 'Z', { x: -0.01, y: -0.01 }).motion!.path).toEqual([{ x: 0, y: 0 }]);
    expect(Object.is(appendMotionPoint(p, 'Z', { x: -0.01, y: -0.01 }).motion!.path![0]!.x, 0)).toBe(true);
  });

  test('a preset motion is replaced by a Custom motion from scratch', () => {
    const p = createPlay('p001', call('Trips Left – Jet – Flood – C Wheel'));
    expect(p.motion!.path).toBeUndefined();
    const q = appendMotionPoint(p, p.motion!.player, { x: 1, y: -1 });
    expect(q.motion).toEqual({ type: 'Custom', player: p.motion!.player, path: [{ x: 1, y: -1 }] });
  });

  test('does not mutate the play', () => {
    const p = appendMotionPoint(still(), 'Z', { x: 2, y: -1 });
    const copy = JSON.parse(JSON.stringify(p));
    appendMotionPoint(p, 'Z', { x: 3, y: -1 });
    appendMotionPoint(p, 'X', { x: 3, y: -1 });
    expect(p).toEqual(copy);
  });
});

describe('moveMotionPoint', () => {
  const twoPoints = () => appendMotionPoint(appendMotionPoint(still(), 'Z', { x: 2, y: -1 }), 'Z', { x: -3, y: -2 });

  test('moves the point at index (1 = first point after the set position), clamped', () => {
    const p = twoPoints();
    expect(moveMotionPoint(p, 1, { x: 5, y: -4 }).motion!.path).toEqual([{ x: 5, y: -4 }, { x: -3, y: -2 }]);
    expect(moveMotionPoint(p, 2, { x: 40, y: 3 }).motion!.path).toEqual([{ x: 2, y: -1 }, { x: 12, y: 0 }]);
    expect(buildPaths(moveMotionPoint(p, 2, { x: 6, y: -5 })).routes.Z!.points[0]).toEqual({ x: 6, y: -5 });
  });

  test('out-of-range index or no drawn motion: unchanged', () => {
    const p = twoPoints();
    expect(moveMotionPoint(p, 0, { x: 1, y: -1 })).toBe(p);
    expect(moveMotionPoint(p, 3, { x: 1, y: -1 })).toBe(p);
    expect(moveMotionPoint(p, 1.5, { x: 1, y: -1 })).toBe(p);
    const s = still();
    expect(moveMotionPoint(s, 1, { x: 1, y: -1 })).toBe(s);
    const preset = createPlay('p001', call('Trips Left – Jet – Flood – C Wheel'));
    expect(moveMotionPoint(preset, 1, { x: 1, y: -1 })).toBe(preset);
  });

  test('does not mutate the play', () => {
    const p = twoPoints();
    const copy = JSON.parse(JSON.stringify(p));
    moveMotionPoint(p, 1, { x: 5, y: -4 });
    expect(p).toEqual(copy);
  });
});

describe('removeMotionPoint', () => {
  const twoPoints = () => appendMotionPoint(appendMotionPoint(still(), 'Z', { x: 2, y: -1 }), 'Z', { x: -3, y: -2 });

  test('removes the point at index', () => {
    const p = twoPoints();
    expect(removeMotionPoint(p, 1).motion!.path).toEqual([{ x: -3, y: -2 }]);
    const q = removeMotionPoint(p, 2);
    expect(q.motion!.path).toEqual([{ x: 2, y: -1 }]);
    expect(buildPaths(q).routes.Z!.points[0]).toEqual({ x: 2, y: -1 });
  });

  test('removing the last point deletes the motion', () => {
    const p = removeMotionPoint(removeMotionPoint(twoPoints(), 2), 1);
    expect(p).not.toHaveProperty('motion');
    expect(buildPaths(p).motion).toBeUndefined();
  });

  test('out-of-range index or no drawn motion: unchanged', () => {
    const p = twoPoints();
    expect(removeMotionPoint(p, 0)).toBe(p);
    expect(removeMotionPoint(p, 3)).toBe(p);
    expect(removeMotionPoint(p, -1)).toBe(p);
    const s = still();
    expect(removeMotionPoint(s, 1)).toBe(s);
    const preset = createPlay('p001', call('Trips Left – Jet – Flood – C Wheel'));
    expect(removeMotionPoint(preset, 1)).toBe(preset);
  });
});

describe('clearMotion', () => {
  test('removes the motion; the route starts at the set position again', () => {
    const p = appendMotionPoint(still(), 'Z', { x: 2, y: -1 });
    const q = clearMotion(p);
    expect(q).not.toHaveProperty('motion');
    const g = buildPaths(q);
    expect(g.routes.Z!.points[0]).toEqual(g.players.Z);
  });

  test('no motion: unchanged', () => {
    const s = still();
    expect(clearMotion(s)).toBe(s);
  });

  test('clears a preset motion too', () => {
    const p = createPlay('p001', call('Trips Left – Jet – Flood – C Wheel'));
    expect(clearMotion(p)).not.toHaveProperty('motion');
  });
});

/** A drawn play with no exchanges. */
const bare = (): Play => ({ ...drawn('Deuce Right – Mesh'), exchanges: [] });
/** A drawn play with three handoffs: #1 Q at (0,-1), #2 X at (1,-2), #3 Y at (2,-3). */
const three = (): Play =>
  addExchange(addExchange(addExchange(bare(), { x: 0, y: -1 }, 'Q'), { x: 1, y: -2 }, 'X'), { x: 2, y: -3 }, 'Y');
const seq = (p: Play) => p.exchanges.map((e) => [e.order, e.from]);

describe('addExchange', () => {
  test('adds a handoff with no receiver and the next order', () => {
    const p = addExchange(bare(), { x: 1, y: -2 }, 'Q');
    expect(p.exchanges).toEqual([{ type: 'handoff', from: 'Q', to: null, at: { x: 1, y: -2 }, order: 1 }]);
    const q = addExchange(p, { x: 3, y: -1 }, 'X');
    expect(q.exchanges[1]).toEqual({ type: 'handoff', from: 'X', to: null, at: { x: 3, y: -1 }, order: 2 });
    expect(buildPaths(q).exchanges).toHaveLength(2);
  });

  test('order is the highest order + 1', () => {
    const p: Play = { ...bare(), exchanges: [{ type: 'fake', from: 'Q', to: 'X', at: { x: 0, y: -1 }, order: 4 }] };
    expect(addExchange(p, { x: 0, y: -2 }, 'Q').exchanges[1]!.order).toBe(5);
  });

  test('the point is clamped like a route point, rounded to 0.1, no −0', () => {
    const p = bare();
    expect(addExchange(p, { x: 30, y: 100 }, 'Q').exchanges[0]!.at).toEqual(clampRoutePoint({ x: 30, y: 100 }));
    expect(addExchange(p, { x: 1.04, y: -2.06 }, 'Q').exchanges[0]!.at).toEqual({ x: 1, y: -2.1 });
    const z = addExchange(p, { x: -0.01, y: -0.01 }, 'Q').exchanges[0]!.at;
    expect(Object.is(z.x, 0) && Object.is(z.y, 0)).toBe(true);
  });

  test('does not mutate the play', () => {
    const p = three();
    const copy = JSON.parse(JSON.stringify(p));
    addExchange(p, { x: 0, y: -1 }, 'Z');
    expect(p).toEqual(copy);
  });
});

describe('updateExchange', () => {
  test('patches type, from, to and at of the exchange with that order', () => {
    const p = three();
    const q = updateExchange(p, 2, { type: 'backward', from: 'Q', to: 'Z', at: { x: -4, y: -3 } });
    expect(q.exchanges[1]).toEqual({ type: 'backward', from: 'Q', to: 'Z', at: { x: -4, y: -3 }, order: 2 });
    expect(q.exchanges[0]).toEqual(p.exchanges[0]);
    expect(q.exchanges[2]).toEqual(p.exchanges[2]);
  });

  test('to can be set back to null; only the patched keys change', () => {
    const p = updateExchange(three(), 1, { to: 'X' });
    expect(p.exchanges[0]).toEqual({ type: 'handoff', from: 'Q', to: 'X', at: { x: 0, y: -1 }, order: 1 });
    expect(updateExchange(p, 1, { to: null }).exchanges[0]!.to).toBeNull();
  });

  test('a new point is clamped like a route point', () => {
    expect(updateExchange(three(), 3, { at: { x: -40, y: 2.04 } }).exchanges[2]!.at).toEqual({ x: -12, y: 2 });
  });

  test('unknown order or no change: unchanged', () => {
    const p = three();
    expect(updateExchange(p, 0, { type: 'fake' })).toBe(p);
    expect(updateExchange(p, 4, { type: 'fake' })).toBe(p);
    expect(updateExchange(p, 1, {})).toBe(p);
    expect(updateExchange(p, 1, { type: 'handoff', from: 'Q', to: null, at: { x: 0, y: -1 } })).toBe(p);
  });

  test('does not mutate the play', () => {
    const p = three();
    const copy = JSON.parse(JSON.stringify(p));
    updateExchange(p, 2, { type: 'forward', to: 'Z', at: { x: 5, y: 5 } });
    expect(p).toEqual(copy);
  });
});

describe('removeExchange', () => {
  test('removing #1 of three renumbers to 1, 2', () => {
    const p = removeExchange(three(), 1);
    expect(seq(p)).toEqual([[1, 'X'], [2, 'Y']]);
  });

  test('removing the middle or last keeps the sequence', () => {
    expect(seq(removeExchange(three(), 2))).toEqual([[1, 'Q'], [2, 'Y']]);
    expect(seq(removeExchange(three(), 3))).toEqual([[1, 'Q'], [2, 'X']]);
    expect(removeExchange(addExchange(bare(), { x: 0, y: -1 }, 'Q'), 1).exchanges).toEqual([]);
  });

  test('the remaining exchanges are kept sorted by order', () => {
    const ex = (from: Id, order: number): Exchange => ({ type: 'handoff', from, to: null, at: { x: 0, y: -1 }, order });
    const p: Play = { ...bare(), exchanges: [ex('Y', 3), ex('Q', 1), ex('X', 2)] };
    expect(seq(removeExchange(p, 2))).toEqual([[1, 'Q'], [2, 'Y']]);
  });

  test('unknown order: unchanged', () => {
    const p = three();
    expect(removeExchange(p, 0)).toBe(p);
    expect(removeExchange(p, 4)).toBe(p);
    const b = bare();
    expect(removeExchange(b, 1)).toBe(b);
  });

  test('does not mutate the play', () => {
    const p = three();
    const copy = JSON.parse(JSON.stringify(p));
    removeExchange(p, 1);
    expect(p).toEqual(copy);
  });
});

describe('moveExchangeOrder', () => {
  test('moves an exchange later; the ones in between move up', () => {
    expect(seq(moveExchangeOrder(three(), 1, 3))).toEqual([[1, 'X'], [2, 'Y'], [3, 'Q']]);
    expect(seq(moveExchangeOrder(three(), 1, 2))).toEqual([[1, 'X'], [2, 'Q'], [3, 'Y']]);
  });

  test('moves an exchange earlier; the ones in between move down', () => {
    expect(seq(moveExchangeOrder(three(), 3, 1))).toEqual([[1, 'Y'], [2, 'Q'], [3, 'X']]);
    expect(seq(moveExchangeOrder(three(), 3, 2))).toEqual([[1, 'Q'], [2, 'Y'], [3, 'X']]);
  });

  test('only the order changes', () => {
    const p = three();
    const q = moveExchangeOrder(p, 1, 3);
    expect(q.exchanges[2]).toEqual({ ...p.exchanges[0], order: 3 });
  });

  test('same position, unknown order or target out of 1..n: unchanged', () => {
    const p = three();
    expect(moveExchangeOrder(p, 2, 2)).toBe(p);
    expect(moveExchangeOrder(p, 4, 1)).toBe(p);
    expect(moveExchangeOrder(p, 1, 0)).toBe(p);
    expect(moveExchangeOrder(p, 1, 4)).toBe(p);
    expect(moveExchangeOrder(p, 1, 1.5)).toBe(p);
  });

  test('does not mutate the play', () => {
    const p = three();
    const copy = JSON.parse(JSON.stringify(p));
    moveExchangeOrder(p, 1, 3);
    expect(p).toEqual(copy);
  });
});
