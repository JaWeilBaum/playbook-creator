import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { assignNumbers, buildBand, nextFreeNumber, setWristband, shuffledNumbers, wristbandWarnings } from '../src/core/wristband';
import type { Playbook } from '../src/types';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};
const pb = (...plays: ReturnType<typeof mk>[]): Playbook => ({ ...emptyPlaybook(), plays });

describe('numbers', () => {
  test('next free number is in the category range', () => {
    const b = pb(mk('p001', 'Deuce Right – Mesh', { category: 'man', wristband: 20 }), mk('p002', 'Deuce Right – Slant', { category: 'man', wristband: 21 }));
    expect(nextFreeNumber(b, 'man')).toBe(22);
    expect(nextFreeNumber(b, 'zone')).toBe(30);
    expect(nextFreeNumber(b, 'hot')).toBe(90);
  });
  test('a full range gives no number', () => {
    const plays = Array.from({ length: 10 }, (_, i) => mk(`p${i + 1}`, 'Deuce Right – Mesh', { category: 'run', wristband: 40 + i }));
    expect(nextFreeNumber(pb(...plays), 'run')).toBeNull();
  });
  test('assignNumbers fills plays that have a category and no number, and reports the rest', () => {
    const b = pb(
      mk('p001', 'Deuce Right – Mesh', { category: 'man' }),
      mk('p002', 'Deuce Right – Slant', { category: 'man' }),
      mk('p003', 'Deuce Right – Smash', {}),
    );
    const r = assignNumbers(b);
    expect(r.playbook.plays.map((p) => p.wristband)).toEqual([20, 21, undefined]);
    expect(r.skipped).toEqual({ noCategory: ['p003'], full: [] });
  });
  test('assignNumbers reports plays that did not fit a full range', () => {
    const plays = Array.from({ length: 10 }, (_, i) => mk(`p${i + 1}`, 'Deuce Right – Mesh', { category: 'run', wristband: 40 + i }));
    const extra = mk('p99', 'Deuce Right – Slant', { category: 'run' });
    expect(assignNumbers(pb(...plays, extra)).skipped.full).toEqual(['p99']);
  });
  test('setWristband changes one play and can clear it', () => {
    const b = pb(mk('p001', 'Deuce Right – Mesh'));
    expect(setWristband(b, 'p001', 33).plays[0]!.wristband).toBe(33);
    expect(setWristband(setWristband(b, 'p001', 33), 'p001', undefined).plays[0]!.wristband).toBeUndefined();
  });
});

describe('wristbandWarnings', () => {
  test('repeats, out-of-range numbers and full ranges', () => {
    const full = Array.from({ length: 10 }, (_, i) => mk(`f${i}`, 'Deuce Right – Mesh', { category: 'run', wristband: 40 + i }));
    const w = wristbandWarnings(pb(
      mk('a', 'Deuce Right – Mesh', { category: 'man', wristband: 21 }),
      mk('b', 'Deuce Right – Slant', { category: 'man', wristband: 21 }),
      mk('c', 'Deuce Right – Smash', { category: 'zone', wristband: 45 }),
      ...full,
    ));
    expect(w.some((x) => /21.*a.*b|21.*repeat/i.test(x))).toBe(true);
    expect(w.some((x) => /c/.test(x) && /30–39/.test(x))).toBe(true);
    expect(w.some((x) => /full/i.test(x) && /Runs/.test(x))).toBe(true);
  });
  test('no warnings for a clean playbook', () => {
    expect(wristbandWarnings(pb(mk('a', 'Deuce Right – Mesh', { category: 'man', wristband: 21 })))).toEqual([]);
  });
});

describe('buildBand', () => {
  const names = ['Mesh', 'Slant', 'Smash', 'Stick', 'Flood'];
  const plays = names.map((n, i) => mk(`p${i}`, `Deuce Right – ${n}`, { category: 'base', wristband: 10 + i }));
  const b = pb(...plays, mk('nonum', 'Deuce Right – Slant'));
  test('QB band lists numbered plays with full calls, filling column by column', () => {
    const band = buildBand(b, { kind: 'qb', columns: 3, rows: 2, colours: false });
    expect(band.columns).toHaveLength(3);
    expect(band.columns[0]!.cells.map((c) => c.number)).toEqual([10, 11]);
    expect(band.columns[2]!.cells.map((c) => c.number)).toEqual([14]);
    expect(band.columns[0]!.cells[0]!.text).toBe('Deuce Right – Mesh');
    expect(band.overflow).toBe(0);
  });
  test('plays beyond the capacity are counted as overflow', () => {
    expect(buildBand(b, { kind: 'qb', columns: 1, rows: 3, colours: false }).overflow).toBe(2);
  });
  test('receiver band shows only that player\'s route', () => {
    const band = buildBand(b, { kind: 'Z', columns: 1, rows: 8, colours: false });
    expect(band.columns[0]!.cells[0]!.text).toBe('corner');
    expect(buildBand(b, { kind: 'X', columns: 1, rows: 8, colours: false }).columns[0]!.cells[0]!.text).toBe('drag @3');
  });
  test('Blue/Red/White columns list the same plays under shuffled numbers', () => {
    const band = buildBand(b, { kind: 'qb', columns: 3, rows: 8, colours: true });
    expect(band.columns.map((c) => c.name)).toEqual(['Blue', 'Red', 'White']);
    const sets = band.columns.map((c) => c.cells.map((x) => x.number).sort());
    expect(sets[0]).toEqual([10, 11, 12, 13, 14]);
    expect(sets[1]).toEqual(sets[0]);
    const order = band.columns.map((c) => c.cells.map((x) => x.text + '|' + x.number).join());
    expect(new Set(order).size).toBe(3);
    for (const c of band.columns) expect(c.cells.map((x) => x.number)).toEqual([...c.cells.map((x) => x.number)].sort((p, q) => p - q));
  });
  test('shuffling is repeatable and a true permutation', () => {
    const a = shuffledNumbers([1, 2, 3, 4, 5, 6], 'Blue');
    expect(shuffledNumbers([1, 2, 3, 4, 5, 6], 'Blue')).toEqual(a);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(shuffledNumbers([1, 2, 3, 4, 5, 6], 'Red')).not.toEqual(a);
  });
});
