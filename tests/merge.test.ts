import { describe, expect, test } from 'vitest';
import { mergePlaybooks } from '../src/core/merge';
import { emptyPlaybook } from '../src/core/playbook';
import type { Play, Playbook, SavedFormation } from '../src/types';

const play = (id: string, name = id): Play => ({
  id, name, formation: 'Deuce', strength: 'R', source: { kind: 'custom' },
  tags: [], assignments: [], exchanges: [], launch: 'Quick',
  read: { preSnap: '', progression: [] }, category: '', situations: [], beats: [], weakVs: [], coachingPoints: '',
});
const pb = (...plays: Play[]): Playbook => ({ ...emptyPlaybook(), plays });
const ids = (p: Playbook) => p.plays.map((x) => x.id).sort();

describe('mergePlaybooks (three-way by play id)', () => {
  const base = pb(play('a'), play('b'));

  test('keeps both sides when different plays changed (acceptance 11)', () => {
    const local = pb(play('a', 'A local'), play('b'));
    const remote = pb(play('a'), play('b', 'B remote'));
    const r = mergePlaybooks(base, local, remote);
    expect(r.conflicts).toEqual([]);
    expect(r.merged.plays.find((p) => p.id === 'a')!.name).toBe('A local');
    expect(r.merged.plays.find((p) => p.id === 'b')!.name).toBe('B remote');
  });

  test('adds from both sides', () => {
    const r = mergePlaybooks(base, pb(play('a'), play('b'), play('c')), pb(play('a'), play('b'), play('d')));
    expect(ids(r.merged)).toEqual(['a', 'b', 'c', 'd']);
    expect(r.conflicts).toEqual([]);
  });

  test('same play changed on both sides is a conflict; remote kept until resolved', () => {
    const r = mergePlaybooks(base, pb(play('a', 'L'), play('b')), pb(play('a', 'R'), play('b')));
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatchObject({ key: 'a', kind: 'play' });
    expect(r.merged.plays.find((p) => p.id === 'a')!.name).toBe('R');
  });

  test('choices resolve conflicts', () => {
    const r = mergePlaybooks(base, pb(play('a', 'L'), play('b')), pb(play('a', 'R'), play('b')), { a: 'local' });
    expect(r.conflicts).toEqual([]);
    expect(r.merged.plays.find((p) => p.id === 'a')!.name).toBe('L');
  });

  test('identical changes on both sides are not a conflict', () => {
    const r = mergePlaybooks(base, pb(play('a', 'S'), play('b')), pb(play('a', 'S'), play('b')));
    expect(r.conflicts).toEqual([]);
  });

  test('a deletion is applied but reported for confirmation', () => {
    const r = mergePlaybooks(base, pb(play('a')), pb(play('a'), play('b')));
    expect(ids(r.merged)).toEqual(['a']);
    expect(r.deletions).toEqual(['b']);
  });

  test('delete on one side vs edit on the other is a conflict that keeps the play', () => {
    const r = mergePlaybooks(base, pb(play('a')), pb(play('a'), play('b', 'edited')));
    expect(r.conflicts.map((c) => c.key)).toEqual(['b']);
    expect(ids(r.merged)).toEqual(['a', 'b']);
  });

  test('settings merge as one unit', () => {
    const local = { ...base, settings: { ...base.settings, teamName: 'Local' } };
    const remote = { ...base, plays: [play('a'), play('b'), play('c')] };
    const r = mergePlaybooks(base, local, remote);
    expect(r.merged.settings.teamName).toBe('Local');
    expect(ids(r.merged)).toEqual(['a', 'b', 'c']);
  });

  test('does not mutate its inputs', () => {
    const local = pb(play('a', 'L'));
    const copy = JSON.stringify(local);
    mergePlaybooks(base, local, pb(play('a', 'R')));
    expect(JSON.stringify(local)).toBe(copy);
  });
});

describe('mergePlaybooks (saved formations by name, unknown fields)', () => {
  const fm = (name: string, x = -10): SavedFormation => ({
    name, players: { Q: { x: 0, y: -5 }, C: { x: 0, y: 0 }, X: { x, y: 0 }, Y: { x: 5, y: 0 }, Z: { x: 10, y: 0 } },
  });
  const withF = (...formations: SavedFormation[]): Playbook => ({ ...emptyPlaybook(), formations });
  const names = (p: Playbook) => (p.formations ?? []).map((f) => f.name);

  test('keeps a formation added locally', () => {
    const base = withF(fm('Empty'));
    const r = mergePlaybooks(base, withF(fm('Empty'), fm('Bunch')), withF(fm('Empty')));
    expect(r.conflicts).toEqual([]);
    expect(names(r.merged)).toEqual(['Empty', 'Bunch']);
  });

  test('takes a formation deleted remotely', () => {
    const base = withF(fm('Empty'), fm('Bunch'));
    const r = mergePlaybooks(base, withF(fm('Empty'), fm('Bunch')), withF(fm('Empty')));
    expect(r.conflicts).toEqual([]);
    expect(names(r.merged)).toEqual(['Empty']);
    expect(r.deletions).toEqual([]);
  });

  test('omits formations when the merged list is empty', () => {
    const base = withF(fm('Empty'));
    const r = mergePlaybooks(base, withF(fm('Empty')), withF());
    expect('formations' in r.merged).toBe(false);
    expect('formations' in mergePlaybooks(emptyPlaybook(), emptyPlaybook(), emptyPlaybook()).merged).toBe(false);
  });

  test('conflicting edits of one formation report kind formation', () => {
    const base = withF(fm('Empty'));
    const r = mergePlaybooks(base, withF(fm('Empty', -12)), withF(fm('Empty', -8)));
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatchObject({ key: 'formation:Empty', kind: 'formation' });
    expect(r.merged.formations?.[0]?.players.X.x).toBe(-8);
  });

  test("choices['formation:Empty'] = 'local' picks local", () => {
    const base = withF(fm('Empty'));
    const r = mergePlaybooks(base, withF(fm('Empty', -12)), withF(fm('Empty', -8)), { 'formation:Empty': 'local' });
    expect(r.conflicts).toEqual([]);
    expect(r.merged.formations?.[0]?.players.X.x).toBe(-12);
  });

  test('keeps unknown top-level keys from remote', () => {
    const remote = { ...emptyPlaybook(), future: { a: 1 } } as Playbook;
    const r = mergePlaybooks(emptyPlaybook(), emptyPlaybook(), remote);
    expect((r.merged as unknown as Record<string, unknown>).future).toEqual({ a: 1 });
  });
});
