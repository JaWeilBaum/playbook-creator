import { expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { assignmentLines, familyOf, sortForPrint } from '../src/core/card';
import { freezePlay } from '../src/core/draw';
import { createPlay } from '../src/core/play';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};

test('the family of a play is its concept, run or digits', () => {
  expect(familyOf(mk('p1', 'Deuce Right – Mesh'))).toBe('mesh');
  expect(familyOf({ ...mk('p2', 'Deuce Right – Mesh'), source: { kind: 'digits', x: 1, y: 2, z: 3 } })).toBe('1-2-3');
  expect(familyOf({ ...mk('p3', 'Deuce Right – Mesh'), source: { kind: 'custom' } })).toBe('custom');
});

test('assignment lines name the player, the receiver number and the route with its depth', () => {
  const lines = assignmentLines(mk('p1', 'Deuce Right – Mesh'));
  expect(lines).toContain('Z (S1): corner');
  expect(lines).toContain('X (B1): drag @3');
  expect(lines).toContain('C: seam');
});

test('cards print in wristband order, plays without a number last', () => {
  const plays = [mk('a', 'Deuce Right – Mesh'), mk('b', 'Trips Left – Flood', { wristband: 31 }), mk('c', 'Deuce Right – Smash', { wristband: 11 })];
  expect(sortForPrint(plays).map((p) => p.id)).toEqual(['c', 'b', 'a']);
  expect(plays.map((p) => p.id)).toEqual(['a', 'b', 'c']);
});

test('a drawn play numbers its receivers from its drawn alignment, even when its formation label is unknown', () => {
  const frozen = freezePlay(mk('p1', 'Deuce Right – Mesh'));
  // Z moved to the far left: it is now the widest backside receiver.
  const drawn = { ...frozen, formation: 'Long Gone', alignment: { ...frozen.alignment!, Z: { x: -15, y: 0 } } };
  const lines = assignmentLines(drawn);
  expect(lines.find((l) => l.startsWith('Z'))).toMatch(/^Z \(B1\)/);
  expect(lines.find((l) => l.startsWith('X'))).toMatch(/^X \(B2\)/);
});
