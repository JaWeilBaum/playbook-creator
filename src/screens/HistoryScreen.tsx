import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, History, Loader2, RefreshCw, RotateCcw, Settings, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { useAppSession, useSessionContext } from '@/components/SessionProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { playCall } from '@/core/play';
import type { CommitInfo } from '@/github/api';
import { t, type TextKey } from '@/i18n/en';
import type { Playbook } from '@/types';

/** `t()` with `{name}` placeholders filled in. */
const fmt = (key: TextKey, vars: Record<string, string>): string =>
  t(key).replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
const short = (sha: string) => sha.slice(0, 7);
const errorText = (e: unknown) => (e instanceof Error ? e.message : t('history.error'));
const when = (date: string) => (date ? new Date(date).toLocaleString() : '');

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; commits: CommitInfo[] };

type Selected =
  | { commit: CommitInfo; kind: 'loading' }
  | { commit: CommitInfo; kind: 'error'; message: string }
  | { commit: CommitInfo; kind: 'ready'; playbook: Playbook };

/** Saved versions on GitHub: view one, restore it as a new commit, tag the latest. */
export function HistoryScreen() {
  const session = useSessionContext();
  const { connected } = useAppSession();
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [selected, setSelected] = useState<Selected | null>(null);
  const loads = useRef(0);

  const load = useCallback(async () => {
    const id = ++loads.current;
    setList({ kind: 'loading' });
    setSelected(null);
    try {
      const commits = await session.history();
      if (id === loads.current) setList({ kind: 'ready', commits });
    } catch (e) {
      if (id === loads.current) setList({ kind: 'error', message: errorText(e) });
    }
  }, [session]);

  useEffect(() => {
    if (connected) void load();
  }, [connected, load]);

  const view = async (commit: CommitInfo) => {
    setSelected({ commit, kind: 'loading' });
    try {
      const v = await session.versionAt(commit.sha);
      setSelected((cur) => (cur?.commit.sha !== commit.sha ? cur
        : v.ok ? { commit, kind: 'ready', playbook: v.playbook } : { commit, kind: 'error', message: v.error }));
    } catch (e) {
      setSelected((cur) => (cur?.commit.sha !== commit.sha ? cur : { commit, kind: 'error', message: errorText(e) }));
    }
  };

  if (!connected) {
    return (
      <ScreenFrame>
        <Card>
          <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p role="status" className="text-sm text-muted-foreground">{t('history.notConnected')}</p>
            <Button asChild variant="outline" size="sm">
              <a href="#/settings"><Settings />{t('history.openSettings')}</a>
            </Button>
          </CardContent>
        </Card>
      </ScreenFrame>
    );
  }

  const commits = list.kind === 'ready' ? list.commits : [];
  return (
    <ScreenFrame>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{t('history.versions')}</CardTitle>
            <CardAction>
              <Button variant="outline" size="sm" onClick={() => void load()} disabled={list.kind === 'loading'}>
                <RefreshCw className={list.kind === 'loading' ? 'animate-spin' : undefined} />
                {t('history.load')}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {list.kind === 'loading' && <ListSkeleton />}
            {list.kind === 'error' && (
              <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {list.message}
              </p>
            )}
            {list.kind === 'ready' && commits.length === 0 && (
              <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t('history.empty')}</p>
            )}
            {commits.length > 0 && (
              <VersionTable commits={commits} selectedSha={selected?.commit.sha} onView={(c) => void view(c)} />
            )}
          </CardContent>
        </Card>
        <div className="flex min-w-0 flex-col gap-6">
          {selected && <VersionDetail selected={selected} onRestored={load} />}
          <TagCard />
        </div>
      </div>
    </ScreenFrame>
  );
}

function ScreenFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted/50">
          <History className="size-4" aria-hidden />
        </div>
        <p className="text-sm text-muted-foreground">{t('history.description')}</p>
      </div>
      {children}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <p role="status" className="sr-only">{t('history.loading')}</p>
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}
    </div>
  );
}

function VersionTable({ commits, selectedSha, onView }: {
  commits: CommitInfo[]; selectedSha?: string; onView: (c: CommitInfo) => void;
}) {
  const captionId = useId();
  return (
    <Table aria-labelledby={captionId}>
      <caption id={captionId} className="sr-only">{t('history.versions')}</caption>
      <TableHeader>
        <TableRow>
          <TableHead className="hidden md:table-cell">{t('history.colDate')}</TableHead>
          <TableHead>{t('history.colMessage')}</TableHead>
          <TableHead>{t('history.colVersion')}</TableHead>
          <TableHead className="text-right"><span className="sr-only">{t('history.colActions')}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {commits.map((c, i) => (
          <TableRow key={c.sha} data-state={c.sha === selectedSha ? 'selected' : undefined}>
            <TableCell className="hidden text-muted-foreground md:table-cell">{when(c.date)}</TableCell>
            <TableCell className="max-w-0 w-full whitespace-normal">
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-words font-medium">{c.message}</span>
                {i === 0 && <Badge variant="secondary">{t('history.current')}</Badge>}
              </div>
              <div className="text-xs text-muted-foreground md:hidden">{when(c.date)}</div>
            </TableCell>
            <TableCell><code className="font-mono text-xs text-muted-foreground">{short(c.sha)}</code></TableCell>
            <TableCell className="text-right">
              <Button variant="ghost" size="sm" onClick={() => onView(c)} aria-label={fmt('history.viewVersion', { sha: short(c.sha) })}>
                <Eye />
                <span className="hidden sm:inline">{t('history.view')}</span>
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function VersionDetail({ selected, onRestored }: { selected: Selected; onRestored: () => Promise<void> }) {
  const session = useSessionContext();
  const headingId = useId();
  const [confirming, setConfirming] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const sha = short(selected.commit.sha);

  const restore = async () => {
    setRestoring(true);
    try {
      const r = await session.restore(selected.commit.sha);
      setConfirming(false);
      toast.success(r.status === 'restored' ? fmt('history.restored', { sha }) : t('history.unchanged'));
      await onRestored();
    } catch (e) {
      setConfirming(false);
      toast.error(errorText(e));
    } finally {
      setRestoring(false);
    }
  };

  const plays = selected.kind === 'ready' ? selected.playbook.plays : [];
  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader>
        <h2 id={headingId} className="leading-none font-semibold">
          {fmt('history.versionTitle', { sha })}
          {selected.kind === 'ready' && ` – ${plays.length} ${t('history.plays')}`}
        </h2>
        <CardDescription>{selected.commit.message} · {when(selected.commit.date)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {selected.kind === 'loading' && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />{t('history.loadingVersion')}
          </p>
        )}
        {selected.kind === 'error' && <p role="alert" className="text-sm text-destructive">{selected.message}</p>}
        {selected.kind === 'ready' && (
          <>
            {plays.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('history.noPlays')}</p>
            ) : (
              <ul className="max-h-72 divide-y overflow-auto rounded-md border text-sm">
                {plays.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="w-8 shrink-0 text-right font-mono text-xs text-muted-foreground">{p.wristband ?? '–'}</span>
                    <span className="truncate">{playCall(p)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Dialog open={confirming} onOpenChange={(open) => { if (!restoring) setConfirming(open); }}>
              <Button className="self-start" onClick={() => setConfirming(true)}>
                <RotateCcw />{t('history.restore')}
              </Button>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{fmt('history.confirmTitle', { sha })}</DialogTitle>
                  <DialogDescription>{t('history.confirmDetail')}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline" disabled={restoring}>{t('history.cancel')}</Button>
                  </DialogClose>
                  <Button onClick={() => void restore()} disabled={restoring}>
                    {restoring && <Loader2 className="animate-spin" />}
                    {t('history.confirm')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function TagCard() {
  const session = useSessionContext();
  const inputId = useId();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const tag = name.trim();
    if (!tag) return;
    setBusy(true);
    try {
      await session.tagLatest(tag);
      toast.success(fmt('history.tagged', { tag }));
      setName('');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('history.tagTitle')}</CardTitle>
        <CardDescription>{t('history.tagDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
          <div className="flex flex-col gap-2">
            <Label htmlFor={inputId}>{t('history.tagLabel')}</Label>
            <Input id={inputId} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('history.tagName')} autoComplete="off" />
          </div>
          <Button type="submit" variant="secondary" className="self-start" disabled={busy || !name.trim()}>
            {busy ? <Loader2 className="animate-spin" /> : <Tag />}
            {t('history.tag')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
