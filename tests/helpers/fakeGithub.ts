const enc = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const dec = (b: string): string => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));

/** In-memory stand-in for the GitHub Contents API (one file). Records every request. */
export class FakeGithub {
  text: string | null = null;
  version = 0;
  requests: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
  commits: { message: string; text: string; sha: string; date: string }[] = [];
  tags: Record<string, string> = {};
  forceStatus: number | null = null;
  inlineContent = true; // false mimics files over 1 MB (empty content in JSON)

  get sha(): string { return `sha${this.version}`; }
  set(text: string): void { this.text = text; this.version++; }

  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>));
    const body = init?.body as string | undefined;
    this.requests.push({ method, url, headers, body });
    if (this.forceStatus) return new Response('{"message":"forced"}', { status: this.forceStatus });
    if (method === 'GET' && url.includes('/commits?')) {
      const list = [...this.commits].reverse().map((c) => ({ sha: c.sha, commit: { message: c.message, author: { name: 'Coach', date: c.date }, committer: { date: c.date } } }));
      return new Response(JSON.stringify(list), { status: 200 });
    }
    if (method === 'POST' && url.endsWith('/git/refs')) {
      const r = JSON.parse(body!) as { ref: string; sha: string };
      if (this.tags[r.ref]) return new Response('{"message":"Reference already exists"}', { status: 422 });
      this.tags[r.ref] = r.sha;
      return new Response('{}', { status: 201 });
    }
    if (method === 'GET') {
      const ref = new URL(url).searchParams.get('ref') ?? '';
      const old = this.commits.find((c) => c.sha === ref);
      if (old) {
        const content = enc(old.text);
        return new Response(JSON.stringify({ sha: `blob-${old.sha}`, content, encoding: 'base64' }), { status: 200 });
      }
      if (this.text === null) return new Response('{"message":"Not Found"}', { status: 404 });
      if ((headers.Accept ?? '').includes('raw')) return new Response(this.text, { status: 200 });
      const content = this.inlineContent ? enc(this.text) : '';
      return new Response(JSON.stringify({ sha: this.sha, content, encoding: this.inlineContent ? 'base64' : 'none' }), { status: 200 });
    }
    const req = JSON.parse(body!) as { message: string; content: string; sha?: string };
    if (this.text !== null && req.sha !== this.sha) return new Response('{"message":"does not match"}', { status: 409 });
    if (this.text === null && req.sha) return new Response('{"message":"bad"}', { status: 422 });
    this.set(dec(req.content));
    this.commits.push({ message: req.message, text: this.text!, sha: `c000000${String(this.commits.length + 1).padStart(2, "0")}`, date: `2026-11-${String(10 + this.commits.length).padStart(2, '0')}T12:00:00Z` });
    return new Response(JSON.stringify({ content: { sha: this.sha } }), { status: 200 });
  };
}

export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}
