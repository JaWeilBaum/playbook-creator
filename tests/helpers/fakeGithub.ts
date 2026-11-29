const enc = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const dec = (b: string): string => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));

/** In-memory stand-in for the GitHub Contents API (one file). Records every request. */
export class FakeGithub {
  text: string | null = null;
  version = 0;
  requests: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
  commits: { message: string; text: string }[] = [];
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
    if (method === 'GET') {
      if (this.text === null) return new Response('{"message":"Not Found"}', { status: 404 });
      if ((headers.Accept ?? '').includes('raw')) return new Response(this.text, { status: 200 });
      const content = this.inlineContent ? enc(this.text) : '';
      return new Response(JSON.stringify({ sha: this.sha, content, encoding: this.inlineContent ? 'base64' : 'none' }), { status: 200 });
    }
    const req = JSON.parse(body!) as { message: string; content: string; sha?: string };
    if (this.text !== null && req.sha !== this.sha) return new Response('{"message":"does not match"}', { status: 409 });
    if (this.text === null && req.sha) return new Response('{"message":"bad"}', { status: 422 });
    this.set(dec(req.content));
    this.commits.push({ message: req.message, text: this.text! });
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
