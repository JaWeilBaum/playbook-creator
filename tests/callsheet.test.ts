import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { buildCallSheet } from '../src/core/callsheet';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import type { Playbook } from '../src/types';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};
const pb = (...plays: ReturnType<typeof mk>[]): Playbook => ({ ...emptyPlaybook(), plays });
const section = (b: Playbook, id: string) => buildCallSheet(b).find((s) => s.id === id)!;

describe('buildCallSheet', () => {
  test('has every section from the spec, in order', () => {
    expect(buildCallSheet(pb()).map((s) => s.id)).toEqual([
      'script', 'own-to-mid', 'fourth-mid', 'score', 'redzone', 'twopt', 'hurry', 'trick', 'hot', 'by-coverage',
      'overtime-series', 'overtime-try', 'defense',
    ]);
  });
  test('situations pick plays, sorted by wristband number', () => {
    const b = pb(
      mk('a', 'Deuce Right – Mesh', { situations: ['script'], wristband: 22 }),
      mk('b', 'Deuce Right – Slant', { situations: ['script'], wristband: 11 }),
      mk('c', 'Deuce Right – Smash', { situations: ['score'] }),
    );
    expect(section(b, 'script').items.map((i) => i.number)).toEqual([11, 22]);
    expect(section(b, 'score').items.map((i) => i.call)).toEqual(['Deuce Right – Smash']);
  });
  test('categories pick plays for no-run zone, 2-pt, hurry-up, tricks and hot', () => {
    const b = pb(
      mk('a', 'Deuce Right – Mesh', { category: 'redzone' }),
      mk('b', 'Deuce Right – Slant', { category: 'twopt' }),
      mk('c', 'Deuce Right – Smash', { category: 'hurry' }),
      mk('d', 'Deuce Right – Stick', { category: 'trick' }),
      mk('e', 'Deuce Right – Flood', { category: 'hot' }),
    );
    expect(['redzone', 'twopt', 'hurry', 'trick', 'hot'].map((id) => section(b, id).items.length)).toEqual([1, 1, 1, 1, 1]);
  });
  test('blank lines are kept for handwriting; slots follow the spec (script 6–8, overtime 4 + 3)', () => {
    const s = buildCallSheet(pb());
    expect(s.find((x) => x.id === 'script')!.slots).toBe(8);
    expect(s.find((x) => x.id === 'overtime-series')!.slots).toBe(4);
    expect(s.find((x) => x.id === 'overtime-try')!.slots).toBe(3);
  });
  test('slots grow when there are more plays than lines', () => {
    const many = Array.from({ length: 10 }, (_, i) => mk(`p${i}`, 'Deuce Right – Mesh', { situations: ['script'] }));
    expect(section(pb(...many), 'script').slots).toBe(10);
  });
  test('by coverage groups plays under each coverage they beat', () => {
    const b = pb(mk('a', 'Deuce Right – Mesh', { beats: ['man', 'c1'], wristband: 21 }), mk('b', 'Deuce Right – Slant', { beats: ['man'], wristband: 20 }));
    const items = section(b, 'by-coverage').items;
    expect(items.filter((i) => i.group === 'man').map((i) => i.number)).toEqual([20, 21]);
    expect(items.filter((i) => i.group === 'c1').map((i) => i.number)).toEqual([21]);
  });
  test('defense calls are listed', () => {
    const b = { ...pb(), defense: [{ rush: 'Solo' as const, coverage: '3', tags: ['Spy'], players: [], situations: [] }] };
    expect(section(b, 'defense').items.map((i) => i.call)).toEqual(['Solo 3 Spy']);
  });
});
