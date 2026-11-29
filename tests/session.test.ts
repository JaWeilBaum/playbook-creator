import { describe, expect, test } from 'vitest';
import { emptyPlaybook, serializePlaybook } from '../src/core/playbook';
import { Session } from '../src/state/session';
import type { Play, Playbook } from '../src/types';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const TOKEN = 'ghp_SECRET123';
const play = (id: string, name = id): Play => ({
  id, name, formation: 'Deuce', strength: 'R', source: { kind: 'custom' },
  tags: [], assignments: [], exchanges: [], launch: 'Quick',
  read: { preSnap: '', progression: [] }, category: '', situations: [], beats: [], weakVs: [], coachingPoints: '',
});
const pbText = (...plays: Play[]): string => serializePlaybook({ ...emptyPlaybook(), plays });

function setup(initial?: string) {
  const gh = new FakeGithub();
  if (initial !== undefined) gh.set(initial);
  const storage = memoryStorage();
  const s = new Session({ fetch: gh.fetch, storage });
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  return { gh, s, storage };
}
const names = (p: Playbook) => p.plays.map((x) => `${x.id}:${x.name}`).sort();

describe('Session', () => {
  test('load → edit → save makes exactly one commit touching only the changed play (acceptance 8)', async () => {
    const { gh, s } = setup(pbText(play('a'), play('b')));
    expect((await s.load()).status).toBe('loaded');
    s.edit((pb) => ({ ...pb, plays: pb.plays.map((p) => (p.id === 'a' ? { ...p, name: 'Changed' } : p)) }));
    expect(s.dirty).toBe(true);
    expect((await s.save('Edit play a')).status).toBe('saved');
    expect(gh.commits).toHaveLength(1);
    expect(gh.commits[0]!.message).toBe('Edit play a');
    const before = pbText(play('a'), play('b')).split('\n');
    const after = gh.commits[0]!.text.split('\n');
    const diff = after.filter((l, i) => l !== before[i]);
    expect(diff).toEqual(['      "name": "Changed",']);
    expect(s.dirty).toBe(false);
  });

  test('saving an unchanged playbook twice yields identical text (acceptance 7)', async () => {
    const { gh, s } = setup(pbText(play('b'), play('a')));
    await s.load();
    await s.save('one');
    const first = gh.text;
    s.edit((pb) => pb);
    await s.save('two');
    expect(gh.text).toBe(first);
  });

  test('if GitHub changed other plays meanwhile, both sides are kept (acceptance 11)', async () => {
    const { gh, s } = setup(pbText(play('a'), play('b')));
    await s.load();
    gh.set(pbText(play('a'), play('b', 'B remote')));
    s.edit((pb) => ({ ...pb, plays: pb.plays.map((p) => (p.id === 'a' ? { ...p, name: 'A local' } : p)) }));
    expect((await s.save('x')).status).toBe('saved');
    expect(names(s.playbook)).toEqual(['a:A local', 'b:B remote']);
    expect(names(JSON.parse(gh.text!))).toEqual(['a:A local', 'b:B remote']);
  });

  test('same-play conflict asks for a choice and writes nothing until resolved', async () => {
    const { gh, s } = setup(pbText(play('a')));
    await s.load();
    gh.set(pbText(play('a', 'R')));
    const remoteText = gh.text;
    s.edit((pb) => ({ ...pb, plays: [play('a', 'L')] }));
    const out = await s.save('x');
    expect(out.status).toBe('needs-resolution');
    expect(gh.text).toBe(remoteText);
    const done = await s.save('x', { a: 'local' });
    expect(done.status).toBe('saved');
    expect(names(JSON.parse(gh.text!))).toEqual(['a:L']);
  });

  test('a merge that deletes a play needs confirmation', async () => {
    const { gh, s } = setup(pbText(play('a'), play('b')));
    await s.load();
    gh.set(pbText(play('a'), play('b'), play('c')));
    s.edit((pb) => ({ ...pb, plays: pb.plays.filter((p) => p.id !== 'b') }));
    const out = await s.save('x');
    expect(out).toMatchObject({ status: 'needs-resolution', deletions: ['b'] });
    expect((await s.save('x', {}, true)).status).toBe('saved');
    expect(names(JSON.parse(gh.text!))).toEqual(['a:a', 'c:c']);
  });

  test('missing file: load reports it and the first save creates it', async () => {
    const { gh, s } = setup();
    expect((await s.load()).status).toBe('missing');
    s.edit((pb) => ({ ...pb, plays: [play('a')] }));
    expect((await s.save('Create playbook')).status).toBe('saved');
    expect(gh.commits).toHaveLength(1);
  });

  test('invalid or newer file opens read-only and refuses to save', async () => {
    const { gh, s } = setup(JSON.stringify({ ...emptyPlaybook(), schemaVersion: 2 }));
    expect((await s.load()).status).toBe('invalid');
    expect(s.readOnly).toBe(true);
    await expect(s.save('x')).rejects.toThrow(/read-only/i);
    expect(gh.commits).toHaveLength(0);
  });

  test('offline: save fails, the draft survives and can be restored', async () => {
    const { gh, s, storage } = setup(pbText(play('a')));
    await s.load();
    s.edit((pb) => ({ ...pb, plays: [play('a', 'Edited')] }));
    gh.forceStatus = 500;
    await expect(s.save('x')).rejects.toThrow();
    const s2 = new Session({ fetch: gh.fetch, storage });
    expect(s2.restoreDraft()).toBe(true);
    expect(names(s2.playbook)).toEqual(['a:Edited']);
    expect(s2.dirty).toBe(true);
  });

  test('the token never appears in the draft, the export or the saved file (acceptance 13)', async () => {
    const { gh, s, storage } = setup(pbText(play('a')));
    await s.load();
    s.edit((pb) => ({ ...pb, plays: [play('a', 'x')] }));
    await s.save('msg');
    s.edit((pb) => ({ ...pb, settings: { ...pb.settings, teamName: 'T' } }));
    const everything = [s.exportText(), gh.text, ...gh.commits.map((c) => c.text + c.message), ...gh.requests.map((r) => r.url + (r.body ?? ''))];
    for (let i = 0; i < storage.length; i++) everything.push(storage.getItem(storage.key(i)!));
    expect(everything.join('\n')).not.toContain(TOKEN);
  });

  test('token is stored only when "remember" is ticked, and disconnect removes it', () => {
    const gh = new FakeGithub();
    const storage = memoryStorage();
    const s = new Session({ fetch: gh.fetch, storage });
    s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
    expect(storage.length).toBe(0);
    s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, true);
    expect(JSON.stringify([...Array(storage.length).keys()].map((i) => storage.getItem(storage.key(i)!)))).toContain(TOKEN);
    const s2 = new Session({ fetch: gh.fetch, storage });
    expect(s2.conn?.token).toBe(TOKEN);
    s2.disconnect();
    expect(storage.length).toBe(0);
    expect(s2.conn).toBeUndefined();
  });

  test('import replaces the playbook and rejects bad files without touching the current one', () => {
    const { s } = setup();
    expect(s.importText(pbText(play('z'))).ok).toBe(true);
    expect(names(s.playbook)).toEqual(['z:z']);
    const bad = s.importText('{nope');
    expect(bad.ok).toBe(false);
    expect(names(s.playbook)).toEqual(['z:z']);
  });
});
