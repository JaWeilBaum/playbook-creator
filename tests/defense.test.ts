import { describe, expect, test } from 'vitest';
import { formationNames, resolveFormation } from '../src/core/formation';
import { buildDefense, COVERAGES, defenseShape, digitsText, RUSHES, validCall } from '../src/core/defense';
import type { Pt } from '../src/types';

const deuce = resolveFormation('Deuce', 'R');
const build = (rush: Parameters<typeof buildDefense>[0], cov: string, tags: string[] = [], opts: { press?: boolean } = {}) => {
  const r = buildDefense(rush, cov, tags, { players: deuce, press: opts.press });
  if (!r.ok) throw new Error(r.error);
  return r;
};
const at = (r: ReturnType<typeof build>, label: string): Pt => r.call.players.find((p) => p.label === label)!.at;
const pts = (r: ReturnType<typeof build>, job: string) => r.call.players.filter((p) => p.job === job).map((p) => p.at);

describe('rush and coverage table', () => {
  test('digits from the spec', () => {
    expect(defenseShape('Hold', 'Man')).toEqual({ rushers: 0, under: 5, deep: 0 });
    expect(digitsText(defenseShape('Solo', '1')!)).toBe('1-3-1');
    expect(digitsText(defenseShape('Duo', '3')!)).toBe('2-0-3');
    expect(digitsText(defenseShape('Hold', '4')!)).toBe('0-1-4');
    expect(digitsText(defenseShape('Solo', 'Box')!)).toBe('1-2-2');
    expect(digitsText(defenseShape('Duo', 'Tri')!)).toBe('2-2-1');
  });
  test('combinations the table leaves out are invalid', () => {
    expect(validCall('Duo', '4')).toBe(false);
    expect(validCall('Hold', 'Box')).toBe(false);
    expect(validCall('Duo', 'Box')).toBe(false);
    expect(validCall('Hold', 'Tri')).toBe(false);
    expect(validCall('Solo', 'Tri')).toBe(true);
  });
  test('every valid call has five defenders', () => {
    for (const r of RUSHES) for (const c of COVERAGES) {
      const s = defenseShape(r, c);
      if (s) expect(s.rushers + s.under + s.deep).toBe(5);
    }
  });
});

describe('alignments', () => {
  test('rushers: Solo at (3, 7.5), Duo at (±6, 7.5), labelled R and B', () => {
    expect(pts(build('Solo', '3'), 'blitz')).toEqual([{ x: 3, y: 7.5 }]);
    const d = build('Duo', '3');
    expect(pts(d, 'blitz')).toEqual([{ x: -6, y: 7.5 }, { x: 6, y: 7.5 }]);
    expect([at(d, 'R'), at(d, 'B')]).toEqual([{ x: -6, y: 7.5 }, { x: 6, y: 7.5 }]);
  });
  test('deep: one, two, three and four', () => {
    expect(pts(build('Solo', '1'), 'zone').filter((p) => p.y === 12)).toEqual([{ x: 0, y: 12 }]);
    expect(pts(build('Hold', '2'), 'zone').filter((p) => p.y === 12)).toEqual([{ x: -6, y: 12 }, { x: 6, y: 12 }]);
    expect(pts(build('Solo', '3'), 'zone').filter((p) => p.y >= 10)).toEqual([{ x: -8.5, y: 10 }, { x: 0, y: 12 }, { x: 8.5, y: 10 }]);
    expect(pts(build('Solo', '4'), 'zone').map((p) => p.x)).toEqual([-9.4, -3.1, 3.1, 9.4]);
    expect(pts(build('Solo', '4'), 'zone').every((p) => p.y === 10)).toBe(true);
  });
  test('underneath: one, two, three and four', () => {
    const under = (r: ReturnType<typeof build>) => pts(r, 'zone').filter((p) => p.y <= 5);
    expect(under(build('Duo', '2'))).toEqual([{ x: 0, y: 5 }]); // 2-1-2
    expect(under(build('Hold', '3'))).toEqual([{ x: -7, y: 5 }, { x: 7, y: 5 }]); // 0-2-3
    expect(under(build('Solo', '1'))).toEqual([{ x: -8, y: 4 }, { x: 0, y: 5 }, { x: 8, y: 4 }]); // 1-3-1
    expect(under(build('Hold', '1')).map((p) => p.x)).toEqual([-9, -3, 3, 9]); // 0-4-1
    expect(under(build('Hold', '1')).every((p) => p.y === 4)).toBe(true);
  });
  test('Box and Tri', () => {
    const box = build('Solo', 'Box');
    expect(pts(box, 'zone')).toEqual([{ x: -6, y: 4 }, { x: 6, y: 4 }, { x: -6, y: 11 }, { x: 6, y: 11 }]);
    const tri = build('Solo', 'Tri');
    expect(pts(tri, 'zone')).toEqual([{ x: -8, y: 4 }, { x: 0, y: 5 }, { x: 8, y: 4 }, { x: 0, y: 13 }]);
  });
  test('Man: five yards off each receiver in the order X, Y, Z, C; press is 1.5 yd; free safety at (0, 12)', () => {
    const m = build('Hold', 'Man');
    expect(m.call.players.filter((p) => p.job === 'man').map((p) => [p.manTarget, p.at])).toEqual([
      ['X', { x: -11, y: 5 }], ['Y', { x: 5, y: 5 }], ['Z', { x: 11, y: 5 }], ['C', { x: 0, y: 5 }],
    ]);
    expect(at(m, 'S')).toEqual({ x: 0, y: 12 });
    expect(m.warnings).toEqual([]);
    expect(build('Solo', 'Man', [], { press: true }).call.players.find((p) => p.manTarget === 'X')!.at).toEqual({ x: -11, y: 1.5 });
  });
  test('Man with fewer than four cover players warns which receiver is open', () => {
    const m = build('Duo', 'Man');
    expect(m.call.players.filter((p) => p.job === 'man').map((p) => p.manTarget)).toEqual(['X', 'Y', 'Z']);
    expect(m.warnings.join()).toMatch(/open.*C/i);
    expect(build('Solo', 'Man').warnings).toEqual([]);
  });
  test('man defenders on a back-field receiver stay on their side of the line', () => {
    const gun = resolveFormation('Gun', 'R');
    const r = buildDefense('Solo', 'Man', [], { players: gun });
    expect(r.ok && r.call.players.find((p) => p.manTarget === 'Y')!.at.y).toBe(1);
  });
});

describe('zones', () => {
  test('under and deep zones tile the width of the field without gaps', () => {
    const r = build('Hold', '3');
    for (const layer of [(y: number) => y <= 5, (y: number) => y >= 10]) {
      const rects = r.call.players.filter((p) => p.zone && layer(p.at.y)).map((p) => p.zone!).sort((a, b) => a[0].x - b[0].x);
      expect(rects[0]![0].x).toBe(-12.5);
      expect(rects.at(-1)![1].x).toBe(12.5);
      for (let i = 1; i < rects.length; i++) expect(rects[i]![0].x).toBe(rects[i - 1]![1].x);
    }
  });
  test('every defender stays inside the field', () => {
    for (const f of formationNames()) for (const r of RUSHES) for (const c of COVERAGES) {
      const res = buildDefense(r, c, [], { players: resolveFormation(f, 'R') });
      if (!res.ok) continue;
      expect(res.call.players).toHaveLength(5);
      for (const p of res.call.players) {
        expect(Math.abs(p.at.x), `${f} ${r} ${c} ${p.label}`).toBeLessThanOrEqual(12.5);
        expect(Number.isFinite(p.at.y)).toBe(true);
      }
    }
  });
});

describe('tags', () => {
  test('Spy: a rusher stays home in the middle and counts as underneath', () => {
    const r = build('Solo', '3', ['Spy']);
    expect(pts(r, 'spy')).toEqual([{ x: 0, y: 7.5 }]);
    expect(pts(r, 'blitz')).toEqual([]);
    expect(r.digits).toBe('0-2-3');
  });
  test('Spy needs a rusher', () => {
    expect(build('Hold', '3', ['Spy']).warnings.join()).toMatch(/spy needs a rusher/i);
  });
  test('Mug: rushers show at the line but drop into coverage', () => {
    const r = build('Solo', '3', ['Mug']);
    expect(pts(r, 'blitz')).toEqual([]);
    const shown = r.call.players.find((p) => p.label === 'R')!;
    expect(shown.at.y).toBe(3);
    expect(shown.job).toBe('zone');
    expect(r.digits).toBe('0-2-3');
  });
  test('Swap shows one coverage and rotates to another; both are drawn', () => {
    const r = build('Solo', '2', ['Swap 3']);
    expect(r.call.players.map((p) => p.at)).toEqual(build('Solo', '2').call.players.map((p) => p.at));
    expect(r.swapTo).toEqual(build('Solo', '3').call.players);
    expect(build('Solo', '2', ['Swap 9']).warnings.join()).toMatch(/swap/i);
  });
  test('tags are kept on the call', () => {
    expect(build('Solo', '3', ['Spy']).call.tags).toEqual(['Spy']);
  });
});

test('an invalid rush/coverage combination is an error, not a guess', () => {
  const r = buildDefense('Duo', '4', [], { players: deuce });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(/Duo 4/);
});

import { DEFENSE_PRESETS, presetById } from '../src/data/defensePresets';

describe('presets', () => {
  test('five pressure presets and the seven situations from the spec', () => {
    expect(DEFENSE_PRESETS.filter((p) => p.group === 'pressure').map((p) => p.label)).toEqual(['Mike', 'Edge', 'Double Dog', 'Green Dog', 'Sim']);
    expect(DEFENSE_PRESETS.filter((p) => p.group === 'situation')).toHaveLength(7);
  });
  test('every preset call is in the table and builds five defenders', () => {
    for (const p of DEFENSE_PRESETS) for (const c of p.calls) {
      expect(validCall(c.rush, c.coverage), `${p.id} ${c.rush} ${c.coverage}`).toBe(true);
      const r = buildDefense(c.rush, c.coverage, c.tags ?? [], { players: deuce });
      expect(r.ok && r.call.players).toHaveLength(5);
    }
  });
  test('Mike rushes the middle, Edge rushes wide', () => {
    expect(at(build('Solo', '3', ['Mike']), 'R')).toEqual({ x: 0, y: 7.5 });
    expect(at(build('Solo', '3', ['Edge']), 'R')).toEqual({ x: 9, y: 7.5 });
    expect(at(build('Solo', '3'), 'R').x).toBe(3);
  });
  test('Green Dog: the defender on C starts 7+ yd deep; others stay 5 yd off', () => {
    const r = build('Solo', 'Man', ['Green Dog']);
    expect(r.call.players.find((p) => p.manTarget === 'C')!.at.y).toBeGreaterThanOrEqual(7);
    expect(r.call.players.find((p) => p.manTarget === 'X')!.at.y).toBe(5);
  });
  test('preset names are tags on the call', () => {
    expect(presetById('mike')!.calls[0]!.tags).toEqual(['Mike']);
    expect(presetById('doubledog')!.calls[0]).toMatchObject({ rush: 'Duo', coverage: 'Man', tags: ['Double Dog'] });
  });
  test('situations offer the spec\'s suggestions', () => {
    const text = (id: string) => presetById(id)!.calls.map((c) => `${c.rush} ${c.coverage}`);
    expect(text('own5')).toEqual(['Solo Man', 'Solo 1']);
    expect(text('short')).toEqual(['Duo Man', 'Duo 2']);
    expect(text('long')).toEqual(['Solo 3', 'Solo Tri']);
    expect(text('endHalf')).toEqual(['Hold 3', 'Hold 4']);
  });
});
