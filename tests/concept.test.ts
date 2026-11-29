import { describe, expect, test } from 'vitest';
import { applyTags, CONCEPTS, resolveConcept, resolveDigits } from '../src/core/concept';
import { formationNames, resolveFormation } from '../src/core/formation';
import type { Assignment, Id, Side } from '../src/types';

const run = (concept: string, formation: string, side: Side = 'R') =>
  resolveConcept(concept, resolveFormation(formation, side), side);
const job = (as: Assignment[], p: Id) => as.find((a) => a.player === p)!;
const summary = (as: Assignment[]) =>
  Object.fromEntries(as.map((a) => [a.player, a.depth ? `${a.routeId}@${a.depth}` : a.routeId]));

describe('resolveConcept: acceptance tests', () => {
  test('1. Deuce Right – Mesh: Z corner, Y drag at 2, X drag at 3, C seam', () => {
    const s = summary(run('mesh', 'Deuce'));
    expect(s).toEqual({ X: 'drag@3', Y: 'drag', Z: 'corner', C: 'seam' });
  });
  test('2. Trips Right – Mesh uses noBackside: Z corner, Y drag, X seam, C drag at 3', () => {
    expect(summary(run('mesh', 'Trips'))).toEqual({ X: 'seam', Y: 'drag', Z: 'corner', C: 'drag@3' });
  });
  test('3. Deuce Right – Stick: C runs flat (toward strength); Trips: X flat, C sits', () => {
    const d = run('stick', 'Deuce');
    expect(summary(d)).toEqual({ X: 'slant', Y: 'stick', Z: 'go', C: 'flat' });
    expect(job(d, 'C').flip).toBe(true);
    expect(summary(run('stick', 'Trips'))).toEqual({ X: 'flat', Y: 'stick', Z: 'go', C: 'sit' });
  });
  test('Drive: C flat goes to the backside (no flip)', () => {
    expect(job(run('drive', 'Deuce'), 'C')).toMatchObject({ routeId: 'flat' });
    expect(job(run('drive', 'Deuce'), 'C').flip).toBeUndefined();
  });
  test('4. Bunch Right – 6-2-9: X dig, Y slant, Z go, C sit', () => {
    expect(summary(resolveDigits(6, 2, 9))).toEqual({ X: 'dig', Y: 'slant', Z: 'go', C: 'sit' });
  });
  test('9. every concept resolves in all 6 formations, both sides, with no player lacking a job', () => {
    for (const c of CONCEPTS) {
      for (const f of formationNames()) {
        for (const side of ['R', 'L'] as Side[]) {
          const as = run(c.id, f, side);
          expect(as.map((a) => a.player).sort()).toEqual(['C', 'X', 'Y', 'Z']);
          for (const a of as) expect(a.routeId, `${c.id} ${f} ${side} ${a.player}`).toBeTruthy();
        }
      }
    }
  });
  test('there are 12 concepts', () => expect(CONCEPTS).toHaveLength(12));
});

describe('resolver rules', () => {
  test('unassigned receivers run hitch (verts has no B1 key problem in Trips)', () => {
    // Slant in Trips: S3 (X) has no key in the concept → hitch
    expect(job(run('slant', 'Trips'), 'X').routeId).toBe('hitch');
  });
  test('two crossers within 0.5 yd in depth are offset by 1 yd', () => {
    const as = applyTags(run('slant', 'Deuce'), [{ player: 'X', routeId: 'drag' }, { player: 'Y', routeId: 'drag' }]);
    expect(job(as, 'X').depth).toBeUndefined();
    expect(job(as, 'Y').depth).toBe(3); // default drag depth 2, moved 1 yd deeper
  });
  test('tags are applied last and replace one player route', () => {
    const base = run('slant', 'Deuce');
    const tagged = applyTags(base, [{ player: 'C', routeId: 'wheel' }]);
    expect(job(tagged, 'C').routeId).toBe('wheel');
    expect(job(tagged, 'Z').routeId).toBe(job(base, 'Z').routeId);
  });
  test('unknown concept throws', () => {
    expect(() => run('nope', 'Deuce')).toThrow();
  });
});
