import { afterEach, describe, expect, test } from 'vitest';
import {
  allowedModifiers, builtInFormationNames, formationNameError, formationNames, formationQDepth, isSavedFormation,
  mirror, resolveFormation, setSavedFormations, withSavedFormations,
} from '../src/core/formation';
import { createPlay } from '../src/core/play';
import type { SavedFormation } from '../src/types';

describe('resolveFormation', () => {
  test('Deuce Right matches the table', () => {
    expect(resolveFormation('Deuce', 'R')).toEqual({
      Q: { x: 0, y: -4 }, C: { x: 0, y: 0 },
      X: { x: -11, y: 0 }, Y: { x: 5, y: 0 }, Z: { x: 11, y: 0 },
    });
  });

  test('Left negates every x and keeps y', () => {
    const r = resolveFormation('Trips', 'R');
    const l = resolveFormation('Trips', 'L');
    expect(l.Z).toEqual({ x: -11, y: 0 });
    expect(l.Y).toEqual({ x: -7, y: 0 });
    expect(l.Q).toEqual({ x: 0, y: -4 });
    expect(l.X.y).toBe(r.X.y);
  });

  test('mirroring twice returns the original, with no -0', () => {
    const p = resolveFormation('Gun', 'R');
    const twice = mirror(mirror(p));
    expect(twice).toStrictEqual(p);
    expect(Object.is(mirror(p).Q.x, -0)).toBe(false);
  });

  test('Tight moves Deuce Y and Trips X to x=2', () => {
    expect(resolveFormation('Deuce', 'R', 'Tight').Y.x).toBe(2);
    expect(resolveFormation('Trips', 'R', 'Tight').X.x).toBe(2);
    expect(resolveFormation('Deuce', 'L', 'Tight').Y.x).toBe(-2);
  });

  test('Wide moves players at |x|=11 to 11.75, others stay', () => {
    const p = resolveFormation('Deuce', 'R', 'Wide');
    expect(p.X.x).toBe(-11.75);
    expect(p.Z.x).toBe(11.75);
    expect(p.Y.x).toBe(5);
    expect(resolveFormation('Stack', 'R', 'Wide').X.x).toBe(-11.75);
  });

  test('a modifier not allowed on the formation throws', () => {
    expect(() => resolveFormation('Bunch', 'R', 'Tight')).toThrow();
    expect(() => resolveFormation('Gun', 'R', 'Wide')).toThrow();
    expect(() => resolveFormation('Stack', 'R', 'Tight')).toThrow();
  });

  test('unknown formation throws', () => {
    expect(() => resolveFormation('Nope', 'R')).toThrow();
  });

  test('Q depth is editable and clamped to 3..5 yd', () => {
    expect(resolveFormation('Deuce', 'R', undefined, 5).Q.y).toBe(-5);
    expect(resolveFormation('Deuce', 'R', undefined, 9).Q.y).toBe(-5);
    expect(resolveFormation('Deuce', 'R', undefined, 1).Q.y).toBe(-3);
  });
});

describe('allowedModifiers', () => {
  test('per the spec table', () => {
    expect(allowedModifiers('Deuce')).toEqual(['Tight', 'Wide']);
    expect(allowedModifiers('Trips')).toEqual(['Tight', 'Wide']);
    expect(allowedModifiers('Stack')).toEqual(['Wide']);
    expect(allowedModifiers('Bunch')).toEqual([]);
  });
});

describe('formationNameError', () => {
  test('accepts a new letter-first alphanumeric name', () => {
    expect(formationNameError('Empty', [])).toBeNull();
    expect(formationNameError('Spread2', ['Other'])).toBeNull();
  });
  test('empty or whitespace-only is empty', () => {
    expect(formationNameError('', [])).toBe('empty');
    expect(formationNameError('   ', [])).toBe('empty');
  });
  test('spaces, leading digits and symbols are format errors', () => {
    expect(formationNameError('empty wide', [])).toBe('format');
    expect(formationNameError('2x2', [])).toBe('format');
    expect(formationNameError('Go-Go', [])).toBe('format');
  });
  test('built-in names and call words are reserved, case-insensitive', () => {
    for (const n of ['wide', 'deuce', 'go', 'TRIPS', 'Gun', 'Tight', 'Right', 'left', 'R', 'l', 'Normal', 'freeze']) {
      expect(formationNameError(n, [])).toBe('reserved');
    }
  });
  test('a saved name is taken, case-insensitive', () => {
    expect(formationNameError('Empty', ['empty'])).toBe('taken');
  });
  test('checks run in order: empty, format, reserved, taken', () => {
    expect(formationNameError('deuce x', ['deuce x'])).toBe('format');
    expect(formationNameError('Deuce', ['Deuce'])).toBe('reserved');
  });
});

const EMPTY: SavedFormation = {
  name: 'Empty',
  players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } },
};
const DEEP: SavedFormation = {
  name: 'Deep',
  players: { Q: { x: 0, y: -7 }, C: { x: 0, y: 0 }, X: { x: -10, y: 0 }, Y: { x: 3, y: -1 }, Z: { x: 10, y: 0 } },
};

describe('saved formations', () => {
  afterEach(() => setSavedFormations(undefined));

  test('resolveFormation finds a saved formation and mirrors it Left', () => {
    setSavedFormations([EMPTY]);
    expect(resolveFormation('Empty', 'R')).toEqual(EMPTY.players);
    expect(resolveFormation('Empty', 'L')).toEqual({
      Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: 12, y: 0 }, Y: { x: -6, y: 0 }, Z: { x: -12, y: 0 },
    });
    expect(() => resolveFormation('Empty', 'R', 'Wide')).toThrow();
  });

  test('formationNames lists saved after built-ins', () => {
    setSavedFormations([EMPTY, DEEP]);
    expect(formationNames()).toEqual([...builtInFormationNames(), 'Empty', 'Deep']);
    expect(isSavedFormation('Empty')).toBe(true);
    expect(isSavedFormation('Deuce')).toBe(false);
    expect(allowedModifiers('Empty')).toEqual([]);
    setSavedFormations(undefined);
    expect(formationNames()).toEqual(builtInFormationNames());
    expect(isSavedFormation('Empty')).toBe(false);
    expect(() => resolveFormation('Empty', 'R')).toThrow();
  });

  test('saved Q depth is the default and qDepth overrides it', () => {
    setSavedFormations([EMPTY, DEEP]);
    expect(formationQDepth('Deuce')).toBe(4);
    expect(formationQDepth('Empty')).toBe(3);
    expect(formationQDepth('Deep')).toBe(5); // clamped to 3..5
    expect(resolveFormation('Deep', 'R').Q.y).toBe(-5);
    expect(resolveFormation('Empty', 'R', undefined, 4.5).Q.y).toBe(-4.5);
    expect(resolveFormation('Deuce', 'R').Q.y).toBe(-4);
  });

  test('createPlay keeps a Q depth that differs from the saved default and drops one that matches', () => {
    setSavedFormations([EMPTY]);
    const call = { formation: 'Empty', strength: 'R' as const, source: { kind: 'concept' as const, id: 'mesh' }, tags: [] };
    expect(createPlay('p', call, 4).qDepth).toBe(4);
    expect(createPlay('p', call, 3).qDepth).toBeUndefined();
  });

  test('withSavedFormations swaps the registry and restores it afterwards', () => {
    setSavedFormations([EMPTY]);
    const inside = withSavedFormations([DEEP], () => formationNames());
    expect(inside).toContain('Deep');
    expect(inside).not.toContain('Empty');
    expect(formationNames()).toContain('Empty');
    expect(() => withSavedFormations([DEEP], () => { throw new Error('x'); })).toThrow('x');
    expect(formationNames()).toContain('Empty');
    expect(formationNames()).not.toContain('Deep');
  });
});
