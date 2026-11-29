import { describe, expect, test } from 'vitest';
import { ConflictError, GitHubError, loadFile, saveFile, type Conn } from '../src/github/api';
import { FakeGithub } from './helpers/fakeGithub';

const conn: Conn = { owner: 'me', repo: 'data', branch: 'main', token: 'ghp_SECRET123' };

describe('github api', () => {
  test('loadFile returns text and sha, token only in the Authorization header', async () => {
    const gh = new FakeGithub(); gh.set('héllo – world');
    const r = await loadFile(conn, 'playbook.json', gh.fetch);
    expect(r).toEqual({ text: 'héllo – world', sha: 'sha1' });
    const req = gh.requests[0]!;
    expect(req.url).toBe('https://api.github.com/repos/me/data/contents/playbook.json?ref=main');
    expect(req.headers.Authorization).toBe('Bearer ghp_SECRET123');
    expect(req.url).not.toContain('SECRET');
  });

  test('loadFile returns null when the file does not exist', async () => {
    expect(await loadFile(conn, 'playbook.json', new FakeGithub().fetch)).toBeNull();
  });

  test('large files (empty inline content) load through the raw media type', async () => {
    const gh = new FakeGithub(); gh.set('big file'); gh.inlineContent = false;
    expect(await loadFile(conn, 'playbook.json', gh.fetch)).toEqual({ text: 'big file', sha: 'sha1' });
    expect(gh.requests[1]!.headers.Accept).toContain('raw');
  });

  test('saveFile writes UTF-8 with the stored sha and makes one commit', async () => {
    const gh = new FakeGithub(); gh.set('old');
    const r = await saveFile(conn, 'playbook.json', 'Deuce Right – Mesh', 'sha1', 'Add play', gh.fetch);
    expect(r.sha).toBe('sha2');
    expect(gh.commits).toEqual([{ message: 'Add play', text: 'Deuce Right – Mesh' }]);
    expect(JSON.parse(gh.requests[0]!.body!).branch).toBe('main');
  });

  test('saveFile can create the file when there is no sha', async () => {
    const gh = new FakeGithub();
    expect((await saveFile(conn, 'playbook.json', 'new', undefined, 'Create', gh.fetch)).sha).toBe('sha1');
  });

  test('a stale sha raises ConflictError and never overwrites', async () => {
    const gh = new FakeGithub(); gh.set('theirs');
    await expect(saveFile(conn, 'playbook.json', 'mine', 'sha0', 'x', gh.fetch)).rejects.toBeInstanceOf(ConflictError);
    expect(gh.text).toBe('theirs');
  });

  test('auth failures explain the token problem without leaking it', async () => {
    const gh = new FakeGithub(); gh.forceStatus = 401;
    const err = await loadFile(conn, 'playbook.json', gh.fetch).catch((e) => e);
    expect(err).toBeInstanceOf(GitHubError);
    expect(err.status).toBe(401);
    expect(err.message).toMatch(/token/i);
    expect(err.message).not.toContain('SECRET');
  });

  test('rejects owner/repo/branch values that could alter the URL', async () => {
    const bad = { ...conn, repo: '../x?y=1' };
    await expect(loadFile(bad, 'playbook.json', new FakeGithub().fetch)).rejects.toThrow(/repository/i);
  });
});
