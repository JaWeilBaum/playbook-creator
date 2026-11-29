import { describe, expect, test } from 'vitest';
import { mergePlaybooks } from '../src/core/merge';
import { emptyPlaybook } from '../src/core/playbook';
import type { Play, Playbook } from '../src/types';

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
