export interface Conn { owner: string; repo: string; branch: string; token: string }

export class GitHubError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
/** The file changed on GitHub since it was loaded. */
export class ConflictError extends GitHubError {
  constructor() { super('The file changed on GitHub since it was loaded.', 409); }
}

type Fetch = typeof fetch;
const NAME = /^[A-Za-z0-9._-]+$/;
const BRANCH = /^[A-Za-z0-9._\/-]+$/;

function endpoint(c: Conn, path: string): string {
  if (!NAME.test(c.owner)) throw new GitHubError('Invalid owner name.', 0);
  if (!NAME.test(c.repo) || c.repo === '.' || c.repo === '..') throw new GitHubError('Invalid repository name.', 0);
  if (!BRANCH.test(c.branch)) throw new GitHubError('Invalid branch name.', 0);
  return `https://api.github.com/repos/${c.owner}/${c.repo}/contents/${path}?ref=${encodeURIComponent(c.branch).replace(/%2F/g, '/')}`;
}

function headers(c: Conn, accept = 'application/vnd.github+json'): Record<string, string> {
  return { Authorization: `Bearer ${c.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
}

function fail(status: number): GitHubError {
  if (status === 401) return new GitHubError('GitHub rejected the token. It may be wrong or expired.', status);
  if (status === 403) return new GitHubError('Access denied. Check that the token has Contents read and write for this repository.', status);
  if (status === 404) return new GitHubError('Repository or branch not found.', status);
  return new GitHubError(`GitHub request failed (HTTP ${status}).`, status);
}

const utf8ToBase64 = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const base64ToUtf8 = (b64: string): string => {
  const bin = atob(b64.replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
};

/** Returns the file text and its sha, or null when the file does not exist yet. */
export async function loadFile(c: Conn, path: string, f: Fetch = fetch): Promise<{ text: string; sha: string } | null> {
  const url = endpoint(c, path);
  const res = await f(url, { headers: headers(c) });
  if (res.status === 404) {
    // 404 on a missing file in an existing repo; a bad repo/branch also lands here and is reported on save.
    return null;
  }
  if (!res.ok) throw fail(res.status);
  const meta = (await res.json()) as { sha: string; content?: string; encoding?: string };
  if (meta.content && meta.encoding === 'base64') return { text: base64ToUtf8(meta.content), sha: meta.sha };
  // Files over 1 MB come back without content: fetch them through the raw media type.
  const raw = await f(url, { headers: headers(c, 'application/vnd.github.raw+json') });
  if (!raw.ok) throw fail(raw.status);
  return { text: await raw.text(), sha: meta.sha };
}

/** Writes the file as one commit. Throws ConflictError when `sha` is stale. */
export async function saveFile(c: Conn, path: string, text: string, sha: string | undefined, message: string, f: Fetch = fetch): Promise<{ sha: string }> {
  const body = JSON.stringify({ message, content: utf8ToBase64(text), branch: c.branch, ...(sha ? { sha } : {}) });
  const res = await f(endpoint(c, path), { method: 'PUT', headers: { ...headers(c), 'Content-Type': 'application/json' }, body });
  if (res.status === 409 || res.status === 422) throw new ConflictError();
  if (!res.ok) throw fail(res.status);
  const out = (await res.json()) as { content: { sha: string } };
  return { sha: out.content.sha };
}
