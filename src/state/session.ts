import { mergePlaybooks, type Choice, type Conflict } from '../core/merge';
import { setSavedFormations } from '../core/formation';
import { emptyPlaybook, parsePlaybook, serializePlaybook } from '../core/playbook';
import { ConflictError, createTag, listCommits, loadFile, saveFile, type CommitInfo, type Conn } from '../github/api';
import type { Playbook, SavedFormation } from '../types';

export const FILE_PATH = 'playbook.json';
const DRAFT_KEY = 'playbook.draft';
const CONN_KEY = 'playbook.connection';

export type LoadOutcome = { status: 'loaded' } | { status: 'missing' } | { status: 'invalid'; error: string };
export type SaveOutcome =
  | { status: 'saved' }
  | { status: 'needs-resolution'; conflicts: Conflict[]; deletions: string[] };

interface Deps { fetch: typeof fetch; storage: Storage }

type FormationsListener = (before: SavedFormation[], after: SavedFormation[]) => void;
const formationsListeners = new Set<FormationsListener>();
/**
 * Called whenever a Session's playbook is replaced (edit, load, import, draft, merge, restore), with the saved formations
 * before and after. The designer store uses it to keep its draft drawable. Returns an unsubscribe function.
 */
export function onFormationsReplaced(fn: FormationsListener): () => void {
  formationsListeners.add(fn);
  return () => formationsListeners.delete(fn);
}

/**
 * The open playbook plus its link to GitHub. `base` is the last version known
 * to match GitHub; it is the common ancestor when a save needs a merge.
 */
export class Session {
  conn?: Conn;
  private _playbook!: Playbook;
  base: Playbook = emptyPlaybook();
  sha?: string;
  readOnly = false;
  readOnlyReason?: string;
  private listeners = new Set<() => void>();

  constructor(private deps: Deps) {
    this.playbook = emptyPlaybook();
    try {
      const saved = deps.storage.getItem(CONN_KEY);
      if (saved) this.conn = JSON.parse(saved) as Conn;
    } catch { /* ignore a corrupt entry */ }
  }

  /** The open playbook. Setting it also registers its saved formations with the formation module. */
  get playbook(): Playbook { return this._playbook; }
  private set playbook(pb: Playbook) {
    const before = this._playbook?.formations ?? [];
    this._playbook = pb;
    setSavedFormations(pb.formations);
    const after = pb.formations ?? [];
    if (before !== after) formationsListeners.forEach((fn) => fn(before, after));
  }

  get dirty(): boolean {
    return serializePlaybook(this.playbook) !== serializePlaybook(this.base);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(): void { this.listeners.forEach((fn) => fn()); }

  // ---- connection (the token lives here and in the Authorization header only) ----
  connect(conn: Conn, remember: boolean): void {
    this.conn = conn;
    if (remember) this.deps.storage.setItem(CONN_KEY, JSON.stringify(conn));
    else this.deps.storage.removeItem(CONN_KEY);
    this.emit();
  }
  disconnect(): void {
    this.conn = undefined;
    this.deps.storage.removeItem(CONN_KEY);
    this.emit();
  }
  private needConn(): Conn {
    if (!this.conn) throw new Error('Not connected to GitHub.');
    return this.conn;
  }

  // ---- editing and draft ----
  edit(fn: (pb: Playbook) => Playbook): void {
    if (this.readOnly) throw new Error('This playbook is read-only.');
    this.playbook = fn(this.playbook);
    this.saveDraft();
    this.emit();
  }
  private saveDraft(): void {
    if (!this.dirty) { this.deps.storage.removeItem(DRAFT_KEY); return; }
    this.deps.storage.setItem(DRAFT_KEY, JSON.stringify({
      playbook: serializePlaybook(this.playbook), base: serializePlaybook(this.base), sha: this.sha ?? null,
    }));
  }
  restoreDraft(): boolean {
    const raw = this.deps.storage.getItem(DRAFT_KEY);
    if (!raw) return false;
    try {
      const d = JSON.parse(raw) as { playbook: string; base: string; sha: string | null };
      const pb = parsePlaybook(d.playbook);
      const base = parsePlaybook(d.base);
      if (!pb.ok || !base.ok) return false;
      this.playbook = pb.playbook;
      this.base = base.playbook;
      this.sha = d.sha ?? undefined;
      this.emit();
      return true;
    } catch { return false; }
  }

  // ---- import / export ----
  exportText(): string { return serializePlaybook(this.playbook); }
  importText(text: string): { ok: true } | { ok: false; error: string } {
    const r = parsePlaybook(text);
    if (!r.ok) return { ok: false, error: r.error };
    this.readOnly = false;
    this.readOnlyReason = undefined;
    this.playbook = r.playbook;
    this.saveDraft();
    this.emit();
    return { ok: true };
  }

  // ---- GitHub ----
  async load(): Promise<LoadOutcome> {
    const file = await loadFile(this.needConn(), FILE_PATH, this.deps.fetch);
    if (!file) {
      this.playbook = emptyPlaybook();
      this.base = emptyPlaybook();
      this.sha = undefined;
      this.readOnly = false;
      this.deps.storage.removeItem(DRAFT_KEY);
      this.emit();
      return { status: 'missing' };
    }
    const r = parsePlaybook(file.text);
    if (!r.ok) {
      this.readOnly = true;
      this.readOnlyReason = r.error;
      this.emit();
      return { status: 'invalid', error: r.error };
    }
    this.readOnly = false;
    this.readOnlyReason = undefined;
    this.playbook = r.playbook;
    this.base = r.playbook;
    this.sha = file.sha;
    this.deps.storage.removeItem(DRAFT_KEY);
    this.emit();
    return { status: 'loaded' };
  }

  /**
   * Save as one commit. If the file changed on GitHub since loading, nothing is
   * overwritten: the remote is merged by play id; conflicts and deletions come
   * back as 'needs-resolution' and the caller saves again with `choices` / `confirmDeletions`.
   */
  async save(message: string, choices: Record<string, Choice> = {}, confirmDeletions = false): Promise<SaveOutcome> {
    if (this.readOnly) throw new Error('This playbook is read-only and cannot be saved.');
    const conn = this.needConn();
    if (!this.dirty && this.sha) return { status: 'saved' }; // nothing to commit
    const f = this.deps.fetch;
    let toWrite = this.playbook;
    let sha = this.sha;
    try {
      const out = await saveFile(conn, FILE_PATH, serializePlaybook(toWrite), sha, message, f);
      sha = out.sha;
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      const remoteFile = await loadFile(conn, FILE_PATH, f);
      const remote = remoteFile ? parsePlaybook(remoteFile.text) : { ok: true as const, playbook: emptyPlaybook() };
      if (!remote.ok) throw new Error(`The file on GitHub cannot be merged: ${remote.error}`);
      const result = mergePlaybooks(this.base, this.playbook, remote.playbook, choices);
      if (result.conflicts.length > 0 || (result.deletions.length > 0 && !confirmDeletions)) {
        return { status: 'needs-resolution', conflicts: result.conflicts, deletions: result.deletions };
      }
      toWrite = result.merged;
      const out = await saveFile(conn, FILE_PATH, serializePlaybook(toWrite), remoteFile?.sha, message, f);
      sha = out.sha;
    }
    this.playbook = toWrite;
    this.base = toWrite;
    this.sha = sha;
    this.deps.storage.removeItem(DRAFT_KEY);
    this.emit();
    return { status: 'saved' };
  }

  // ---- history ----
  history(): Promise<CommitInfo[]> {
    return listCommits(this.needConn(), FILE_PATH, this.deps.fetch);
  }

  /** Read an old version without touching the open playbook. */
  async versionAt(sha: string): Promise<{ ok: true; playbook: Playbook } | { ok: false; error: string }> {
    const file = await loadFile(this.needConn(), FILE_PATH, this.deps.fetch, sha);
    if (!file) return { ok: false, error: 'That version has no playbook file.' };
    const r = parsePlaybook(file.text);
    return r.ok ? { ok: true, playbook: r.playbook } : { ok: false, error: r.error };
  }

  /**
   * Restore an old version as a new commit; earlier history stays untouched.
   * Needs a clean state so no unsaved work is overwritten.
   */
  async restore(sha: string): Promise<{ status: 'restored' | 'unchanged' }> {
    if (this.dirty) throw new Error('You have unsaved changes. Save or discard them before restoring a version.');
    const old = await this.versionAt(sha);
    if (!old.ok) throw new Error(old.error);
    const loaded = await this.load(); // start from what is on GitHub now
    if (loaded.status === 'invalid') throw new Error(loaded.error);
    if (serializePlaybook(old.playbook) === serializePlaybook(this.playbook)) return { status: 'unchanged' };
    this.playbook = old.playbook;
    this.saveDraft();
    this.emit();
    await this.save(`Restore version ${sha.slice(0, 7)}`);
    return { status: 'restored' };
  }

  /** Tag the latest saved version, e.g. `game-2027-05-08`. */
  async tagLatest(tag: string): Promise<void> {
    const [latest] = await listCommits(this.needConn(), FILE_PATH, this.deps.fetch, 1);
    if (!latest) throw new Error('There is no saved version to tag yet.');
    await createTag(this.needConn(), tag, latest.sha, this.deps.fetch);
  }
}
