import { CloudDownload, Pencil, Trash2, CloudUpload, Download, FolderGit2, Monitor, Moon, Plug, Sun, Unplug, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAppSession, useSessionContext } from '@/components/SessionProvider';
import { useThemeContext } from '@/components/ThemeProvider';
import { Field as FieldDiagram } from '@/components/field/Field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { formationNameError, resolveFormation } from '@/core/formation';
import { playCall } from '@/core/play';
import type { Choice, Conflict } from '@/core/merge';
import { deleteFormation, playsUsingFormation, renameFormation } from '@/core/savedFormations';
import type { Theme } from '@/hooks/useTheme';
import { t, type TextKey } from '@/i18n/en';
import { cn } from '@/lib/utils';
import { formationRenamed } from '@/state/designer';
import type { SavedFormation } from '@/types';

type Tone = 'success' | 'error' | 'info';
interface Pending { conflicts: Conflict[]; deletions: string[] }

/** A label above its control, with an optional hint below. */
function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** "Rename" button and its name dialog for one saved formation (same rules as "Save as formation"). */
function RenameFormationDialog({ from }: { from: string }) {
  const session = useSessionContext();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(from);
  const [error, setError] = useState<TextKey | null>(null);
  const inputId = useId();
  const errorId = useId();

  const openChange = (next: boolean) => {
    setOpen(next);
    if (next) { setName(from); setError(null); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const to = name.trim();
    const taken = (session.playbook.formations ?? []).map((f) => f.name).filter((n) => n !== from);
    const err = formationNameError(to, taken);
    if (err) { setError(`formation.error.${err}`); return; }
    if (to !== from) {
      // The designer follows the new name first, so the session's "formation gone" repair leaves its draft alone.
      formationRenamed(from, to);
      session.edit((pb) => renameFormation(pb, from, to));
    }
    setOpen(false);
    toast.success(t('formation.renamed'));
  };

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`${t('formation.rename')} ${from}`}>
          <Pencil aria-hidden />{t('formation.rename')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t('formation.renameTitle')}</DialogTitle>
            <DialogDescription>{t('formation.renameDetail')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor={inputId}>{t('formation.name')}</Label>
            <Input
              id={inputId} value={name} autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}
              onChange={(e) => { setName(e.target.value); setError(null); }}
            />
            {error && <p id={errorId} role="alert" className="text-sm text-destructive">{t(error)}</p>}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t('formation.cancel')}</Button></DialogClose>
            <Button type="submit">{t('formation.rename')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Delete" button and its confirm dialog for one saved formation. When plays use it, the dialog lists them (by call):
 * they are frozen into drawn plays that look the same.
 */
function DeleteFormationDialog({ name, onDeleted }: { name: string; onDeleted: () => void }) {
  const session = useSessionContext();
  const { playbook } = useAppSession();
  const using = playsUsingFormation(playbook, name);
  const count = using.length === 1 ? t('formation.deleteUsedOne') : t('formation.deleteUsedOther').replace('{n}', String(using.length));

  const confirm = () => {
    // The session's playbook change also freezes a designer draft on this formation (see `formationsReplaced`).
    session.edit((pb) => deleteFormation(pb, name));
    toast.success(t('formation.deleted'));
    onDeleted();
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`${t('formation.delete')} ${name}`}>
          <Trash2 aria-hidden />{t('formation.delete')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('formation.deleteTitle').replace('{name}', name)}</DialogTitle>
          <DialogDescription>
            {using.length === 0 ? t('formation.deleteUnused') : `${count} ${t('formation.deleteUsedDetail')}`}
          </DialogDescription>
        </DialogHeader>
        {using.length > 0 && (
          <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-sm">
            {using.map((p) => <li key={p.id}>{playCall(p)}</li>)}
          </ul>
        )}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline">{t('formation.cancel')}</Button></DialogClose>
          <DialogClose asChild>
            <Button type="button" variant="destructive" onClick={confirm}>{t('formation.delete')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The playbook's saved formations, each with a small diagram and Rename and Delete buttons (not when read-only). */
function FormationsCard({ formations, readOnly }: { formations: SavedFormation[]; readOnly: boolean }) {
  const titleRef = useRef<HTMLDivElement>(null);
  const [deleted, setDeleted] = useState(0);
  // A deleted formation takes its Delete button with it: focus the card title (after the dialog has closed).
  useEffect(() => { if (deleted) titleRef.current?.focus(); }, [deleted]);
  return (
    <Card>
      <CardHeader>
        <CardTitle ref={titleRef} tabIndex={-1} className="outline-none">{t('settings.formationsTitle')}</CardTitle>
        <CardDescription>{t('settings.formationsHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        {formations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('settings.formationsEmpty')}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {formations.map((f) => (
              <li key={f.name} className="flex items-center gap-3 rounded-md border p-2">
                <FieldDiagram players={resolveFormation(f.name, 'R')} d={25} readOnly label={f.name} className="h-16 w-24 shrink-0" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.name}</span>
                {!readOnly && <RenameFormationDialog from={f.name} />}
                {!readOnly && <DeleteFormationDialog name={f.name} onDeleted={() => setDeleted((n) => n + 1)} />}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

const THEMES = [
  { value: 'light', label: 'theme.light', Icon: Sun },
  { value: 'dark', label: 'theme.dark', Icon: Moon },
  { value: 'system', label: 'theme.system', Icon: Monitor },
] as const;

/**
 * Settings: GitHub connection (the token stays in the Session and, only when
 * "Remember" is on, in this browser's storage), load / save with conflict
 * resolution, JSON import / export and the theme.
 */
export function SettingsScreen() {
  const session = useSessionContext();
  const { connected, playbook, readOnly } = useAppSession();
  const { theme, setTheme } = useThemeContext();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  // The form starts from the current connection, read once like the old screen did.
  const [initial] = useState(() => session.conn);
  const [owner, setOwner] = useState(initial?.owner ?? '');
  const [repo, setRepo] = useState(initial?.repo ?? '');
  const [branch, setBranch] = useState(initial?.branch ?? 'main');
  const [token, setToken] = useState(initial?.token ?? '');
  const [remember, setRemember] = useState(!!initial);
  const [message, setMessage] = useState(t('settings.defaultMessage'));
  const [status, setStatus] = useState<{ text: string; tone: Tone }>({ text: '', tone: 'info' });
  const [pending, setPending] = useState<Pending | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);

  const say = (text: string, tone: Tone = 'info') => {
    setStatus({ text, tone });
    if (!text) return;
    if (tone === 'success') toast.success(text);
    else if (tone === 'error') toast.error(text);
    else toast(text);
  };

  /** Runs an async action; errors become a message instead of being thrown. */
  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { say(e instanceof Error ? e.message : t('settings.failed'), 'error'); } finally { setBusy(false); }
  };

  const connect = () => {
    session.connect(
      { owner: owner.trim(), repo: repo.trim(), branch: branch.trim() || 'main', token: token.trim() },
      remember,
    );
    setStatus({ text: '', tone: 'info' });
    toast.success(t('settings.connected'));
  };

  const disconnect = () => {
    session.disconnect();
    setToken('');
    setStatus({ text: '', tone: 'info' });
  };

  const load = () => guard(async () => {
    const r = await session.load();
    setPending(null);
    if (r.status === 'loaded') say(t('status.saved'), 'success');
    else if (r.status === 'missing') say(t('settings.missing'), 'info');
    else say(r.error, 'error');
  });

  const save = (picked: Record<string, Choice> = {}, confirm = false) => guard(async () => {
    const out = await session.save(message || t('settings.defaultMessage'), picked, confirm);
    if (out.status === 'saved') {
      setPending(null);
      setChoices({});
      say(t('status.saved'), 'success');
      return;
    }
    setPending({ conflicts: out.conflicts, deletions: out.deletions });
    setChoices({});
  });

  const resolve = () => {
    if (!pending) return;
    if (pending.conflicts.some((k) => !choices[k.key])) { say(t('settings.conflicts'), 'error'); return; }
    void save(choices, true);
  };

  const exportJson = () => {
    const url = URL.createObjectURL(new Blob([session.exportText()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'playbook.json' });
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file: File | undefined) => {
    if (!file) return;
    const r = session.importText(await file.text());
    if (r.ok) say(t('status.unsaved'), 'success');
    else say(r.error, 'error');
    if (fileRef.current) fileRef.current.value = '';
  };

  const f = (name: string) => `${id}-${name}`;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
      <p
        role="status"
        className={cn(
          'rounded-md border px-3 py-2 text-sm empty:hidden',
          status.tone === 'error' && 'border-destructive/30 bg-destructive/10 text-destructive',
          status.tone === 'success' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
          status.tone === 'info' && 'bg-muted text-muted-foreground',
        )}
      >
        {status.text}
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FolderGit2 className="size-4" aria-hidden />{t('settings.github')}</CardTitle>
          <CardDescription>{t('settings.githubHint')}</CardDescription>
          <CardAction>
            <Badge
              variant="outline"
              className={cn(connected && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400')}
            >
              {connected ? t('settings.connected') : t('settings.notConnected')}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field id={f('owner')} label={t('settings.owner')}>
            <Input id={f('owner')} value={owner} onChange={(e) => setOwner(e.target.value)} autoCapitalize="off" spellCheck={false} />
          </Field>
          <Field id={f('repo')} label={t('settings.repo')}>
            <Input id={f('repo')} value={repo} onChange={(e) => setRepo(e.target.value)} autoCapitalize="off" spellCheck={false} />
          </Field>
          <Field id={f('branch')} label={t('settings.branch')}>
            <Input id={f('branch')} value={branch} onChange={(e) => setBranch(e.target.value)} autoCapitalize="off" spellCheck={false} />
          </Field>
          <div className="sm:col-span-2">
            <Field id={f('token')} label={t('settings.token')} hint={t('settings.tokenHint')}>
              <Input
                id={f('token')}
                type="password"
                autoComplete="off"
                aria-describedby={`${f('token')}-hint`}
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex items-start gap-3 sm:col-span-2">
            <Checkbox
              id={f('remember')}
              checked={remember}
              onCheckedChange={(v) => setRemember(v === true)}
              aria-describedby={`${f('remember')}-hint`}
              className="mt-0.5"
            />
            <div className="grid gap-1.5">
              <Label htmlFor={f('remember')}>{t('settings.remember')}</Label>
              <p id={`${f('remember')}-hint`} className="text-xs text-muted-foreground">{t('settings.rememberHint')}</p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2 border-t">
          <Button type="button" onClick={connect}><Plug aria-hidden />{t('settings.connect')}</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void load()}>
            <CloudDownload aria-hidden />{t('settings.load')}
          </Button>
          <Button type="button" variant="ghost" className="sm:ml-auto" onClick={disconnect}>
            <Unplug aria-hidden />{t('settings.disconnect')}
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.saveTitle')}</CardTitle>
          <CardDescription>{t('settings.saveHint')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Field id={f('message')} label={t('settings.commitMessage')}>
            <Input id={f('message')} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          {pending && (
            <div className="grid gap-4 rounded-md border border-amber-500/30 bg-amber-500/5 p-4">
              {pending.conflicts.length > 0 && (
                <>
                  <p className="text-sm font-medium">{t('settings.conflicts')}</p>
                  {pending.conflicts.map((k) => {
                    const name = k.kind === 'play' ? `${t('settings.play')} ${k.key}`
                      : k.kind === 'formation' ? `${t('settings.formation')} ${k.key.slice('formation:'.length)}`
                      : k.kind;
                    return (
                      <div key={k.key} className="grid gap-2">
                        <p className="text-sm text-muted-foreground">{name}</p>
                        <RadioGroup
                          aria-label={name}
                          value={choices[k.key] ?? ''}
                          onValueChange={(v) => setChoices((c) => ({ ...c, [k.key]: v as Choice }))}
                          className="flex flex-wrap gap-4"
                        >
                          {(['local', 'remote'] as const).map((v) => (
                            <div key={v} className="flex items-center gap-2">
                              <RadioGroupItem id={f(`${k.key}-${v}`)} value={v} />
                              <Label htmlFor={f(`${k.key}-${v}`)} className="font-normal">
                                {v === 'local' ? t('settings.keepLocal') : t('settings.keepRemote')}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </div>
                    );
                  })}
                </>
              )}
              {pending.deletions.length > 0 && (
                <p className="text-sm">{t('settings.deletions')} {pending.deletions.join(', ')}</p>
              )}
              <div>
                <Button
                  type="button"
                  variant={pending.deletions.length && !pending.conflicts.length ? 'destructive' : 'default'}
                  disabled={busy}
                  onClick={resolve}
                >
                  {pending.deletions.length && !pending.conflicts.length ? t('settings.confirmDelete') : t('settings.resolve')}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
        <CardFooter className="border-t">
          <Button type="button" disabled={busy} onClick={() => void save()}>
            <CloudUpload aria-hidden />{t('settings.save')}
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.fileTitle')}</CardTitle>
          <CardDescription>{t('settings.fileHint')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={exportJson}>
            <Download aria-hidden />{t('settings.export')}
          </Button>
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload aria-hidden />{t('settings.import')}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            aria-label={t('settings.import')}
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => void importJson(e.target.files?.[0])}
          />
        </CardContent>
      </Card>

      <FormationsCard formations={playbook.formations ?? []} readOnly={readOnly} />

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.appearance')}</CardTitle>
          <CardDescription>{t('settings.appearanceHint')}</CardDescription>
        </CardHeader>
        <CardContent>
          <RadioGroup
            aria-label={t('theme.label')}
            value={theme}
            onValueChange={(v) => setTheme(v as Theme)}
            className="grid grid-cols-3 gap-2 sm:max-w-md"
          >
            {THEMES.map(({ value, label, Icon }) => (
              <Label
                key={value}
                htmlFor={f(`theme-${value}`)}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-md border p-3 font-normal hover:bg-accent has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
              >
                <RadioGroupItem id={f(`theme-${value}`)} value={value} className="sr-only" />
                <Icon className="size-5" aria-hidden />
                {t(label)}
              </Label>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>
    </div>
  );
}
