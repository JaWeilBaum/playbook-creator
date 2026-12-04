import { afterEach, describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { setSavedFormations, withSavedFormations } from '../src/core/formation';
import { buildPaths } from '../src/core/geometry';
import { mergePlaybooks } from '../src/core/merge';
import { createPlay, playCall } from '../src/core/play';
import { emptyPlaybook, validatePlaybook } from '../src/core/playbook';
import { renameFormation } from '../src/core/savedFormations';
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

  test('names that differ only in case are one formation: a conflict, and the merged file stays valid', () => {
    const base = withF();
    const r = mergePlaybooks(base, withF(fm('Spread', -12)), withF(fm('spread', -8)));
    expect(names(r.merged)).toEqual(['spread']);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatchObject({ kind: 'formation' });
    expect(validatePlaybook(r.merged)).toBeNull();
    const chosen = mergePlaybooks(base, withF(fm('Spread', -12)), withF(fm('spread', -8)), { [r.conflicts[0]!.key]: 'local' });
    expect(chosen.conflicts).toEqual([]);
    expect(names(chosen.merged)).toEqual(['Spread']);
  });

  test('a formation renamed only in case on one side takes that side', () => {
    const r = mergePlaybooks(withF(fm('Spread')), withF(fm('SPREAD')), withF(fm('Spread')));
    expect(r.conflicts).toEqual([]);
    expect(names(r.merged)).toEqual(['SPREAD']);
  });

  test('keeps unknown top-level keys from remote', () => {
    const remote = { ...emptyPlaybook(), future: { a: 1 } } as Playbook;
    const r = mergePlaybooks(emptyPlaybook(), emptyPlaybook(), remote);
    expect((r.merged as unknown as Record<string, unknown>).future).toEqual({ a: 1 });
  });
});

describe('mergePlaybooks (repairs plays left on a missing formation)', () => {
  const empty: SavedFormation = { name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } };
  const nub: SavedFormation = { name: 'Nub', players: { ...empty.players, X: { x: 9, y: -1 } } };
  afterEach(() => setSavedFormations(undefined));

  /** A generated play from a call, built with `list` registered. */
  const mk = (id: string, text: string, list: SavedFormation[]): Play => withSavedFormations(list, () => {
    const r = parseCall(text);
    if (!r.ok) throw new Error(r.error);
    const p = createPlay(id, r.call);
    return { ...p, name: playCall(p) };
  });
  /** What the play draws with `list` registered. */
  const looks = (p: Play, list: SavedFormation[]) => {
    const g = withSavedFormations(list, () => buildPaths(p, 25));
    return { players: g.players, routes: Object.fromEntries(Object.entries(g.routes).map(([k, r]) => [k, r && { points: r.points, end: r.end }])) };
  };
  const book = (formations: SavedFormation[], ...plays: Play[]): Playbook => ({ ...emptyPlaybook(), formations, plays });

  test('local deletes Empty while remote adds a play on Empty → the play comes back as a drawn play', () => {
    const base = book([empty, nub]);
    const local = book([nub]);
    const added = mk('p001', 'Empty Right – Mesh', [empty, nub]);
    const remote = book([empty, nub], added);
    const r = mergePlaybooks(base, local, remote);
    expect(r.conflicts).toEqual([]);
    expect(r.merged.formations!.map((f) => f.name)).toEqual(['Nub']);
    const out = r.merged.plays.find((p) => p.id === 'p001')!;
    expect(out.source).toEqual({ kind: 'custom' });
    expect(looks(out, [])).toEqual(looks(added, [empty, nub]));
  });

  test('a remote play resolves against remote\'s definition of the formation', () => {
    const remoteEmpty: SavedFormation = { name: 'Empty', players: { ...empty.players, X: { x: -5, y: 0 } } };
    const base = book([empty]);
    const local = book([]);
    // Remote changed Empty and added a play on it; local deleted Empty -> conflict, resolved to local (deleted).
    const added = mk('p001', 'Empty Right – Mesh', [remoteEmpty]);
    const remote = book([remoteEmpty], added);
    const r = mergePlaybooks(base, local, remote, { 'formation:Empty': 'local' });
    expect(r.conflicts).toEqual([]);
    expect(r.merged.formations ?? []).toEqual([]);
    const out = r.merged.plays.find((p) => p.id === 'p001')!;
    expect(out.source).toEqual({ kind: 'custom' });
    expect(looks(out, [])).toEqual(looks(added, [remoteEmpty]));
  });

  test('repairs also while conflicts are still open', () => {
    const base = book([empty], mk('p009', 'Deuce Right – Mesh', []));
    const local = book([], { ...base.plays[0]!, coachingPoints: 'L' });
    const added = mk('p001', 'Empty Right – Mesh', [empty]);
    const remote = book([empty], { ...base.plays[0]!, coachingPoints: 'R' }, added);
    const r = mergePlaybooks(base, local, remote);
    expect(r.conflicts.map((c) => c.key)).toEqual(['p009']);
    expect(r.merged.plays.find((p) => p.id === 'p001')!.source).toEqual({ kind: 'custom' });
  });

  test('local renames Empty to Trips while remote adds a play on Empty → the play comes back as a drawn play that looks like Empty', () => {
    const base = book([empty, nub]);
    const local = renameFormation(base, 'Empty', 'Trips');
    const added = mk('p001', 'Empty Right – Mesh', [empty, nub]);
    const remote = book([empty, nub], added);
    const r = mergePlaybooks(base, local, remote);
    expect(r.conflicts).toEqual([]);
    expect(r.merged.formations!.map((f) => f.name).sort()).toEqual(['Nub', 'Trips']);
    const out = r.merged.plays.find((p) => p.id === 'p001')!;
    expect(out.source).toEqual({ kind: 'custom' });
    expect(looks(out, [])).toEqual(looks(added, [empty, nub]));
  });

  test('a local play on "Empty" survives when remote keeps "EMPTY": it is frozen and the file stays valid', () => {
    const upper: SavedFormation = { ...empty, name: 'EMPTY', players: { ...empty.players, X: { x: -8, y: 0 } } };
    const play = mk('p001', 'Empty Right – Mesh', [empty]);
    const before = looks(play, [empty]);
    const r = mergePlaybooks(book([]), book([empty], play), book([upper]));
    expect(r.merged.formations!.map((f) => f.name)).toEqual(['EMPTY']);
    const merged = r.merged.plays[0]!;
    expect(merged.source.kind).toBe('custom');
    expect(looks(merged, [])).toEqual(before);
    expect(validatePlaybook(r.merged)).toBeNull();
  });

  test('plays on built-in or still-present formations are left alone', () => {
    const base = book([empty]);
    const deuce = mk('p002', 'Deuce Right – Mesh', []);
    const onEmpty = mk('p003', 'Empty Right – Mesh', [empty]);
    const r = mergePlaybooks(base, book([empty], deuce), book([empty], onEmpty));
    expect(r.merged.plays.find((p) => p.id === 'p002')).toEqual(deuce);
    expect(r.merged.plays.find((p) => p.id === 'p003')).toEqual(onEmpty);
  });
});
