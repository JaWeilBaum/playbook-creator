import { useId, useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAppSession, useSessionContext } from '@/components/SessionProvider';
import { COVERAGES } from '@/core/defense';
import { playCall } from '@/core/play';
import { addScoutEntry, removeScoutEntry, RESULTS, scoutSummary } from '@/core/scout';
import { t, type TextKey } from '@/i18n/en';
import type { Playbook, ScoutEntry } from '@/types';

type Result = ScoutEntry['result'];
const NO_COVERAGE = 'none';
const COVERAGE_OPTIONS = [...COVERAGES, 'Blitz'] as const;
const LOG_LIMIT = 100;
const resultLabel = (r: Result) => t(`scout.result.${r}` as TextKey);
const RESULT_BADGE: Record<Result, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  complete: 'default', incomplete: 'outline', int: 'destructive', sack: 'destructive', run: 'secondary',
};

/** "21 Deuce Right – Mesh", or "<id> (deleted)" when the play is gone. */
function playName(pb: Playbook, id: string): string {
  const p = pb.plays.find((x) => x.id === id);
  return p ? `${p.wristband ?? '–'} ${playCall(p)}` : `${id} ${t('scout.deleted')}`;
}

function Labelled({ label, children, className }: { label: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={`grid gap-2 ${className ?? ''}`}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

/** Self-scout: log what happened on each call, totals per play and the log itself. */
export function ScoutScreen() {
  const session = useSessionContext();
  const { playbook } = useAppSession();
  const [status, setStatus] = useState('');

  const refuseReadOnly = () => {
    if (!session.readOnly) return false;
    setStatus(t('scout.readOnly'));
    return true;
  };

  return (
    <section className="mx-auto grid w-full max-w-6xl gap-6 p-4 md:p-6">
      <div className="grid gap-1">
        <h2 className="text-2xl font-semibold tracking-tight">{t('scout.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('scout.description')}</p>
      </div>

      {playbook.plays.length === 0
        ? <Card><CardContent><p className="text-sm text-muted-foreground">{t('scout.noPlays')}</p></CardContent></Card>
        : <EntryForm playbook={playbook} onAdd={(entry) => {
            if (refuseReadOnly()) return;
            const r = addScoutEntry(session.playbook, entry);
            if (!r.ok) { setStatus(r.error); return; }
            session.edit(() => r.playbook);
            setStatus('');
          }} />}

      <p role="status" className="min-h-5 text-sm font-medium text-destructive empty:hidden">{status}</p>

      {playbook.log.length === 0
        ? <Card><CardHeader><CardTitle>{t('scout.totals')}</CardTitle></CardHeader><CardContent><p className="text-sm text-muted-foreground">{t('scout.empty')}</p></CardContent></Card>
        : (
          <div className="grid items-start gap-6 2xl:grid-cols-[3fr_2fr]">
            <Totals playbook={playbook} />
            <Log playbook={playbook} onDelete={(index) => {
              if (refuseReadOnly()) return;
              session.edit((pb) => removeScoutEntry(pb, index));
            }} />
          </div>
        )}
    </section>
  );
}

function EntryForm({ playbook, onAdd }: { playbook: Playbook; onAdd: (entry: ScoutEntry) => void }) {
  const plays = [...playbook.plays].sort((a, b) => (a.wristband ?? 9999) - (b.wristband ?? 9999));
  const [chosen, setChosen] = useState(plays[0]!.id);
  const playId = plays.some((p) => p.id === chosen) ? chosen : plays[0]!.id;
  const [down, setDown] = useState('1');
  const [distance, setDistance] = useState('10');
  const [result, setResult] = useState<Result>('complete');
  const [yards, setYards] = useState('0');
  const [coverage, setCoverage] = useState(NO_COVERAGE);

  const submit = () => onAdd({
    playId, down: Number(down), distance: Number(distance), result, yards: Number(yards),
    coverage: coverage === NO_COVERAGE ? '' : coverage,
  });
  const number = (label: string, value: string, set: (v: string) => void, min: number, max?: number) => (
    <Labelled label={label}>
      {(id) => <Input id={id} type="number" inputMode="numeric" step={1} min={min} max={max} value={value} onChange={(e) => set(e.target.value)} className="h-10 tabular-nums" />}
    </Labelled>
  );

  return (
    <Card>
      <CardHeader><CardTitle>{t('scout.logCall')}</CardTitle></CardHeader>
      <CardContent>
        <form noValidate className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Labelled label={t('scout.play')} className="col-span-2 sm:col-span-3 xl:col-span-6">
            {(id) => (
              <Select value={playId} onValueChange={setChosen}>
                <SelectTrigger id={id} className="w-full data-[size=default]:h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {plays.map((p) => <SelectItem key={p.id} value={p.id}>{playName(playbook, p.id)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </Labelled>
          {number(t('scout.down'), down, setDown, 1, 4)}
          {number(t('scout.distance'), distance, setDistance, 0)}
          {number(t('scout.yards'), yards, setYards, -50)}
          <Labelled label={t('scout.result')}>
            {(id) => (
              <Select value={result} onValueChange={(v) => setResult(v as Result)}>
                <SelectTrigger id={id} className="w-full data-[size=default]:h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RESULTS.map((r) => <SelectItem key={r} value={r}>{resultLabel(r)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </Labelled>
          <Labelled label={t('scout.coverage')}>
            {(id) => (
              <Select value={coverage} onValueChange={setCoverage}>
                <SelectTrigger id={id} className="w-full data-[size=default]:h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_COVERAGE}>{t('scout.noCoverage')}</SelectItem>
                  {COVERAGE_OPTIONS.map((c) => <SelectItem key={c} value={c}>{c === 'Blitz' ? t('scout.blitz') : c}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </Labelled>
          <div className="flex items-end">
            <Button type="submit" size="lg" className="h-10 w-full"><Plus />{t('scout.add')}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Totals({ playbook }: { playbook: Playbook }) {
  const rows = scoutSummary(playbook);
  const numeric = 'text-right tabular-nums';
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>{t('scout.totals')}</CardTitle></CardHeader>
      <CardContent>
        <Table aria-label={t('scout.totals')}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('scout.col.play')}</TableHead>
                  {(['calls', 'completionPct', 'avgYards', 'yards', 'ints', 'sacks', 'runs'] as const).map((k) => (
                    <TableHead key={k} className={numeric}>{t(`scout.col.${k}`)}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.playId}>
                    <TableCell className="font-medium">{playName(playbook, r.playId)}</TableCell>
                    <TableCell className={numeric}>{r.calls}</TableCell>
                    <TableCell className={numeric}>{`${r.completionPct}%`}</TableCell>
                    <TableCell className={numeric}>{r.avgYards}</TableCell>
                    <TableCell className={numeric}>{r.yards}</TableCell>
                    <TableCell className={numeric}>{r.ints}</TableCell>
                    <TableCell className={numeric}>{r.sacks}</TableCell>
                    <TableCell className={numeric}>{r.runs}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
      </CardContent>
    </Card>
  );
}

function Log({ playbook, onDelete }: { playbook: Playbook; onDelete: (index: number) => void }) {
  const entries = playbook.log.map((e, i) => ({ e, i })).reverse().slice(0, LOG_LIMIT);
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>{t('scout.log')}</CardTitle></CardHeader>
      <CardContent>
            <ul aria-label={t('scout.log')} className="divide-y">
              {entries.map(({ e, i }) => (
                <li key={i} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                  <div className="grid min-w-0 flex-1 gap-1">
                    <span className="truncate text-sm font-medium">{playName(playbook, e.playId)}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      <span className="tabular-nums">{`${e.down} & ${e.distance}`}</span>
                      <Badge variant={RESULT_BADGE[e.result]}>{resultLabel(e.result)}</Badge>
                      <span className="tabular-nums">{`${e.yards} ${t('scout.yd')}`}</span>
                      {e.coverage && <span>{`${t('scout.vs')} ${e.coverage}`}</span>}
                    </span>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => onDelete(i)}>
                    <Trash2 />
                    <span className="sr-only">{t('scout.delete')}</span>
                  </Button>
                </li>
              ))}
            </ul>
      </CardContent>
    </Card>
  );
}
