import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { counterCopy, deletePlay, duplicatePlay, filterPlays, mirrorCopy } from '../src/core/library';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { scoutTotals } from '../src/core/scout';
import type { Playbook, ScoutEntry } from '../src/types';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};
const pb = (): Playbook => ({
  ...emptyPlaybook(),
  plays: [
    mk('p001', 'Deuce Right – Mesh', { wristband: 21, category: 'man' }),
    mk('p002', 'Trips Left – Flood', { category: 'zone' }),
  ],
});

describe('duplicate / mirror / counter', () => {
  test('duplicate: new id, no wristband number, original untouched', () => {
    const r = duplicatePlay(pb(), 'p001');
    expect(r.id).toBe('p003');
    const copy = r.playbook.plays.find((p) => p.id === 'p003')!;
    expect(copy.wristband).toBeUndefined();
    expect(copy.name).toBe('Deuce Right – Mesh');
    expect(r.playbook.plays.find((p) => p.id === 'p001')!.wristband).toBe(21);
  });
  test('mirror: a flipped copy', () => {
    const r = mirrorCopy(pb(), 'p001');
    const copy = r.playbook.plays.find((p) => p.id === r.id)!;
    expect(copy.strength).toBe('L');
    expect(copy.name).toBe('Deuce Left – Mesh');
  });
  test('counter: a flipped copy, linked both ways', () => {
    const r = counterCopy(pb(), 'p001');
    const orig = r.playbook.plays.find((p) => p.id === 'p001')!;
    const counter = r.playbook.plays.find((p) => p.id === r.id)!;
    expect(orig.counterId).toBe(r.id);
    expect(counter.counterId).toBe('p001');
    expect(counter.strength).toBe('L');
  });
  test('delete removes the play and dangling links', () => {
    const r = counterCopy(pb(), 'p001');
    const after = deletePlay(r.playbook, r.id);
    expect(after.plays.map((p) => p.id)).toEqual(['p001', 'p002']);
    expect(after.plays[0]!.counterId).toBeUndefined();
  });
  test('unknown id throws', () => {
    expect(() => duplicatePlay(pb(), 'nope')).toThrow();
  });
});

describe('filterPlays', () => {
  test('by category, formation and coverage beaten', () => {
    const plays = pb().plays;
    expect(filterPlays(plays, { category: 'man' }).map((p) => p.id)).toEqual(['p001']);
    expect(filterPlays(plays, { formation: 'Trips' }).map((p) => p.id)).toEqual(['p002']);
    expect(filterPlays(plays, { beat: 'c3' }).map((p) => p.id)).toEqual(['p002']);
    expect(filterPlays(plays, {}).length).toBe(2);
  });
  test('text matches the call, case-insensitive', () => {
    expect(filterPlays(pb().plays, { text: 'FLOOD' }).map((p) => p.id)).toEqual(['p002']);
  });
});

describe('scoutTotals', () => {
  const e = (result: ScoutEntry['result'], yards: number, playId = 'p001'): ScoutEntry => ({ playId, down: 1, distance: 10, result, yards });
  test('counts results for one play', () => {
    const t = scoutTotals([e('complete', 8), e('incomplete', 0), e('complete', 4), e('sack', -3), e('complete', 9, 'other')], 'p001');
    expect(t).toMatchObject({ calls: 4, completions: 2, yards: 9 });
    expect(t.completionPct).toBe(50);
  });
  test('no data gives zeros, not NaN', () => {
    expect(scoutTotals([], 'p001')).toMatchObject({ calls: 0, completionPct: 0, avgYards: 0 });
  });
});
