import { describe, expect, test } from 'vitest';
import { buildPaths } from '../src/core/geometry';
import { formationNames, resolveFormation } from '../src/core/formation';
import { RUNS, resolveRun } from '../src/core/runs';
import type { Assignment, Id, Side } from '../src/types';

const at = (x: number, y: number) => ({ x, y });
const run = (id: string, formation: string, side: Side = 'R', motion?: { type: string; player: Id }) =>
  resolveRun(id, resolveFormation(formation, side), side, motion);
const route = (as: Assignment[], p: Id) => as.find((a) => a.player === p)?.routeId;

describe('run family', () => {
  test('has the 7 runs and 5 variants from the spec', () => {
    expect(RUNS.map((r) => r.id).sort()).toEqual([
      'double', 'draw', 'fleaflicker', 'jet', 'jetfake', 'jetpass', 'qbreturn', 'reverse', 'reversepass', 'throwback', 'toss', 'tosspass',
    ]);
  });
  test('jet: Q→Y handoff at (0,-3); Y runs to the edge; others clear out', () => {
    const r = run('jet', 'Deuce', 'R', { type: 'Jet', player: 'Y' });
    expect(r.exchanges).toEqual([{ type: 'handoff', from: 'Q', to: 'Y', at: at(0, -3), order: 1 }]);
    expect(route(r.assignments, 'Y')).toBe('edge');
    expect(route(r.assignments, 'X')).toBe('go');
    expect(route(r.assignments, 'Z')).toBe('go');
    expect(route(r.assignments, 'C')).toBe('sit');
    expect(r.warnings).toEqual([]);
  });
  test('jet adds the Jet motion itself and warns when another motion is set', () => {
    expect(run('jet', 'Deuce').motion).toEqual({ type: 'Jet', player: 'Y' });
    expect(run('jet', 'Deuce', 'R', { type: 'Zip', player: 'Y' }).warnings.join()).toMatch(/jet motion/i);
  });
  test('toss and draw need the Gun formation', () => {
    expect(run('toss', 'Gun').warnings).toEqual([]);
    expect(run('toss', 'Deuce').warnings.join()).toMatch(/gun/i);
    expect(run('draw', 'Bunch').warnings.join()).toMatch(/gun/i);
  });
  test('toss: Q→Y backward pass, Y sweeps toward strength', () => {
    const r = run('toss', 'Gun');
    expect(r.exchanges).toMatchObject([{ type: 'backward', from: 'Q', to: 'Y', order: 1 }]);
    expect(route(r.assignments, 'Y')).toBe('sweep');
  });
  test('draw: Y takes a handoff and runs the middle', () => {
    const r = run('draw', 'Gun');
    expect(r.exchanges).toMatchObject([{ type: 'handoff', from: 'Q', to: 'Y' }]);
    expect(route(r.assignments, 'Y')).toBe('drawrun');
  });
  test('reverse: second handoff goes to the outside receiver on the side Y runs toward', () => {
    const r = run('reverse', 'Deuce', 'R', { type: 'Jet', player: 'Y' });
    expect(r.exchanges.map((e) => [e.type, e.from, e.to, e.order])).toEqual([['handoff', 'Q', 'Y', 1], ['handoff', 'Y', 'X', 2]]);
    expect(r.exchanges[1]!.at).toEqual(at(-5, -3));
    expect(route(r.assignments, 'X')).toBe('reversecarry');
    const l = run('reverse', 'Deuce', 'L', { type: 'Jet', player: 'Y' });
    expect(l.exchanges[1]).toMatchObject({ to: 'X', at: at(5, -3) }); // mirror image
  });
  test('reverse pass: the taker throws forward to the receiver on the original side', () => {
    const r = run('reversepass', 'Deuce', 'R', { type: 'Jet', player: 'Y' });
    expect(r.exchanges.at(-1)).toMatchObject({ type: 'forward', from: 'X', to: 'Z' });
  });
  test('qbreturn: handoff, backward pass back to Q, Q runs; flea flicker: Q throws', () => {
    const r = run('qbreturn', 'Gun');
    expect(r.exchanges.map((e) => [e.type, e.from, e.to])).toEqual([['handoff', 'Q', 'Y'], ['backward', 'Y', 'Q']]);
    expect(route(r.assignments, 'Q')).toBe('qrun');
    const f = run('fleaflicker', 'Gun');
    expect(f.exchanges.map((e) => e.type)).toEqual(['handoff', 'backward', 'forward']);
    expect(f.exchanges[2]).toMatchObject({ from: 'Q' });
    expect(route(f.assignments, 'Q')).toBe('qstay');
  });
  test('throwback: pitch, runner throws forward to the released Q', () => {
    const r = run('throwback', 'Gun');
    expect(r.exchanges.map((e) => [e.type, e.from, e.to])).toEqual([['backward', 'Q', 'Y'], ['forward', 'Y', 'Q']]);
    expect(route(r.assignments, 'Q')).toBe('qrelease');
  });
  test('double: Q pitches to the receiver behind the line, who throws forward', () => {
    const r = run('double', 'Bunch');
    expect(r.exchanges.map((e) => [e.type, e.from, e.to])).toEqual([['backward', 'Q', 'Z'], ['forward', 'Z', 'Y']]);
    expect(run('double', 'Deuce').warnings.join()).toMatch(/behind the line/i);
  });
  test('jet fake follows a concept after the fake; jet pass throws from Y', () => {
    const f = run('jetfake', 'Deuce');
    expect(f.exchanges.map((e) => e.type)).toEqual(['fake']);
    expect(route(f.assignments, 'Z')).toBe('go'); // fake, then the Flood concept
    const p = run('jetpass', 'Deuce');
    expect(p.exchanges.map((e) => [e.type, e.from])).toEqual([['handoff', 'Q'], ['forward', 'Y']]);
  });
  test('unknown run throws', () => {
    expect(() => run('nope', 'Gun')).toThrow();
  });
});

describe('every run, every formation, both sides', () => {
  const motion = { type: 'Jet', player: 'Y' as Id };
  for (const r of RUNS) {
    for (const f of formationNames()) {
      test(`${r.id} in ${f}: every receiver has a job and Left mirrors Right`, () => {
        const mk = (side: Side) => {
          const players = resolveFormation(f, side);
          const res = resolveRun(r.id, players, side, motion);
          const geo = buildPaths({ formation: f, strength: side, motion: res.motion ?? motion, assignments: res.assignments, exchanges: res.exchanges });
          return { res, geo };
        };
        const R = mk('R'), L = mk('L');
        for (const p of ['X', 'Y', 'Z', 'C'] as Id[]) expect(route(R.res.assignments, p), `${r.id} ${f} ${p}`).toBeTruthy();
        for (const id of Object.keys(R.geo.routes) as Id[]) {
          expect(L.geo.routes[id]!.points.map((q) => q.y)).toEqual(R.geo.routes[id]!.points.map((q) => q.y));
          expect(L.geo.routes[id]!.points.map((q) => (q.x === 0 ? 0 : -q.x))).toEqual(R.geo.routes[id]!.points.map((q) => q.x));
        }
        expect(L.res.exchanges.map((e) => (e.at.x === 0 ? 0 : -e.at.x))).toEqual(R.res.exchanges.map((e) => e.at.x));
      });
    }
  }
});
