import { describe, expect, test } from 'vitest';
import { allowedModifiers, formationNameError, mirror, resolveFormation } from '../src/core/formation';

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
