import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { counterCopy, deletePlay, duplicatePlay, filterPlays, formationFilterOptions, mirrorCopy } from '../src/core/library';
import { formationNames } from '../src/core/formation';
import { freezePlay } from '../src/core/draw';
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
  test('duplicating a drawn play names the copy "(copy)"', () => {
    const book = { ...pb(), plays: [{ ...freezePlay(pb().plays[0]!), name: 'Banana' }] };
    const r = duplicatePlay(book, 'p001');
    expect(r.playbook.plays.find((p) => p.id === r.id)!.name).toBe('Banana (copy)');
  });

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

describe('formationFilterOptions', () => {
  test('every known formation, then labels only plays use (a deleted "started from"), sorted', () => {
    const drawn = (id: string, formation: string) => ({ ...freezePlay(mk(id, 'Deuce Right – Mesh')), formation });
    const plays = [drawn('p1', 'Zeta'), drawn('p2', 'Alpha'), drawn('p3', 'Zeta'), mk('p4', 'Deuce Right – Mesh')];
    expect(formationFilterOptions(plays)).toEqual([...formationNames(), 'Alpha', 'Zeta']);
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

import { addScoutEntry, removeScoutEntry, scoutSummary } from '../src/core/scout';

describe('self-scout log', () => {
  const base = (): Playbook => ({ ...emptyPlaybook(), plays: [mk('p001', 'Deuce Right – Mesh'), mk('p002', 'Trips Left – Flood')] });
  const entry = (over: Partial<ScoutEntry> = {}): ScoutEntry => ({ playId: 'p001', down: 2, distance: 7, result: 'complete', yards: 9, ...over });

  test('adds an entry at the end of the log without touching the input', () => {
    const pb = base();
    const r = addScoutEntry(pb, entry());
    expect(r.ok && r.playbook.log).toEqual([entry()]);
    expect(pb.log).toEqual([]);
  });
  test.each([
    [{ playId: 'nope' }, /play/i],
    [{ down: 0 }, /down/i],
    [{ down: 5 }, /down/i],
    [{ distance: -1 }, /distance/i],
    [{ yards: 2.5 }, /yards/i],
    [{ result: 'fumble' as never }, /result/i],
    [{ distance: NaN }, /distance/i],
  ])('rejects %j', (over, msg) => {
    const r = addScoutEntry(base(), entry(over));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });
  test('keeps an optional coverage and drops an empty one', () => {
    const a = addScoutEntry(base(), entry({ coverage: '3' }));
    expect(a.ok && a.playbook.log[0]!.coverage).toBe('3');
    const b = addScoutEntry(base(), entry({ coverage: '' }));
    expect(b.ok && 'coverage' in b.playbook.log[0]!).toBe(false);
  });
  test('removes one entry by position', () => {
    let pb = base();
    for (const y of [1, 2, 3]) { const r = addScoutEntry(pb, entry({ yards: y })); if (r.ok) pb = r.playbook; }
    expect(removeScoutEntry(pb, 1).log.map((e) => e.yards)).toEqual([1, 3]);
    expect(removeScoutEntry(pb, 9)).toBe(pb);
  });
  test('summary: one row per play with data, most-called first; plays without data are left out', () => {
    let pb = base();
    for (const e of [entry(), entry({ result: 'incomplete', yards: 0 }), entry({ playId: 'p002', result: 'sack', yards: -4 }), entry({ result: 'complete', yards: 5 })]) {
      const r = addScoutEntry(pb, e); if (r.ok) pb = r.playbook;
    }
    const s = scoutSummary(pb);
    expect(s.map((x) => x.playId)).toEqual(['p001', 'p002']);
    expect(s[0]).toMatchObject({ calls: 3, completions: 2, completionPct: 67, yards: 14 });
    expect(s[1]).toMatchObject({ calls: 1, sacks: 1, yards: -4 });
  });
});
