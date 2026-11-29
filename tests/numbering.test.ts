import { describe, expect, test } from 'vitest';
import { resolveFormation } from '../src/core/formation';
import { numberReceivers } from '../src/core/numbering';
import type { Players, Side } from '../src/types';

const num = (name: string, s: Side) => numberReceivers(resolveFormation(name, s), s);

describe('numberReceivers', () => {
  test('Deuce Right: Z S1, Y S2, X B1', () => {
    expect(num('Deuce', 'R')).toEqual({ Z: 'S1', Y: 'S2', X: 'B1' });
  });
  test('Deuce Left mirrors Deuce Right: Z S1, Y S2, X B1', () => {
    expect(num('Deuce', 'L')).toEqual({ Z: 'S1', Y: 'S2', X: 'B1' });
  });
  test('Trips Right has no backside', () => {
    expect(num('Trips', 'R')).toEqual({ Z: 'S1', Y: 'S2', X: 'S3' });
  });
  test('Stack Right: Y S1, Z S2, X B1 (tie: on the line first)', () => {
    expect(num('Stack', 'R')).toEqual({ Y: 'S1', Z: 'S2', X: 'B1' });
  });
  test('Gun Right: backfield Y counts on its side', () => {
    expect(num('Gun', 'R')).toEqual({ Z: 'S1', Y: 'S2', X: 'B1' });
  });
  test('Crunch Right: Z S1, X S2, Y S3', () => {
    expect(num('Crunch', 'R')).toEqual({ Z: 'S1', X: 'S2', Y: 'S3' });
  });
  test('Bunch Right: Z S1, Y S2, X B1', () => {
    expect(num('Bunch', 'R')).toEqual({ Z: 'S1', Y: 'S2', X: 'B1' });
  });
  test('a receiver exactly on x=0 joins the strength side', () => {
    const p: Players = { ...resolveFormation('Deuce', 'R'), Y: { x: 0, y: 0 } };
    expect(numberReceivers(p, 'R')).toEqual({ Z: 'S1', Y: 'S2', X: 'B1' });
  });
});
