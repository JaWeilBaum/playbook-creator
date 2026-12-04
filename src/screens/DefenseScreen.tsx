import { useId, useState, type ReactNode } from 'react';
import { FolderOpen, Save, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Field } from '@/components/field/Field';
import { useAppSession, useSessionContext } from '@/components/SessionProvider';
import { formatDefenseCall } from '@/core/callsheet';
import { buildDefense, COVERAGES, defenseShape, digitsText, RUSHES, validCall, type Rush } from '@/core/defense';
import { formationNames, resolveFormation } from '@/core/formation';
import { DEFENSE_PRESETS, type DefensePreset, type PresetCall } from '@/data/defensePresets';
import { t, type TextKey } from '@/i18n/en';
import { cn } from '@/lib/utils';
import type { DefenseCall, Side } from '@/types';

interface CallState {
  rush: Rush; coverage: string; tags: string[]; press: boolean;
  formation: string; strength: Side; situations: string[];
}
const INITIAL: CallState = { rush: 'Solo', coverage: '3', tags: [], press: false, formation: 'Deuce', strength: 'R', situations: [] };

// Kept at module level so the call being built survives switching screens.
let remembered: CallState = INITIAL;
/** Back to the default call (tests). */
export function resetDefenseScreen(): void { remembered = INITIAL; }

const NO_SWAP = 'none';
const SWAP_RE = /^swap\s/i;
const SPY_RE = /^spy$/i;
const MUG_RE = /^mug$/i;
const SITUATIONS = DEFENSE_PRESETS.filter((p) => p.group === 'situation');
const PRESSURE = DEFENSE_PRESETS.filter((p) => p.group === 'pressure');
const situationLabel = (id: string) => SITUATIONS.find((p) => p.id === id)?.label ?? id;
const rushLabel = (r: Rush) => t(`defense.rush.${r}` as TextKey);
const callKey = (c: Pick<DefenseCall, 'rush' | 'coverage' | 'tags'>) => formatDefenseCall({ ...c, players: [], situations: [] });
const presetText = (c: PresetCall) => `${callKey({ rush: c.rush, coverage: c.coverage, tags: c.tags ?? [] })}${c.when ? ` (${c.when})` : ''}`;

function Labelled({ label, children, className }: { label: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn('grid gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

/** Defense: build a call from the rush/coverage table, see it on the field, save it to the playbook. */
export function DefenseScreen() {
  const session = useSessionContext();
  const { playbook } = useAppSession();
  const [state, setState] = useState<CallState>(remembered);
  const [status, setStatus] = useState<{ text: string; error: boolean }>({ text: '', error: false });

  const update = (patch: Partial<CallState>) => setState((prev) => {
    const next = { ...prev, ...patch };
    remembered = next;
    return next;
  });
  const apply = (c: Pick<CallState, 'rush' | 'coverage' | 'tags'>) => update({ rush: c.rush, coverage: c.coverage, tags: [...c.tags] });

  // A saved formation picked earlier may have been deleted (or dropped by a load): fall back to Deuce.
  const formation = formationNames().includes(state.formation) ? state.formation : 'Deuce';
  const players = resolveFormation(formation, state.strength);
  const result = buildDefense(state.rush, state.coverage, state.tags, { players, press: state.press });
  const key = callKey(state);

  const refuseReadOnly = () => {
    if (!session.readOnly) return false;
    setStatus({ text: t('defense.readOnly'), error: true });
    return true;
  };
  const save = () => {
    if (!result.ok) { setStatus({ text: result.error, error: true }); return; }
    if (refuseReadOnly()) return;
    const call: DefenseCall = { ...result.call, situations: [...state.situations] };
    const k = callKey(call);
    session.edit((pb) => ({ ...pb, defense: [...pb.defense.filter((d) => callKey(d) !== k), call] }));
    setStatus({ text: `${t('defense.saved')}: ${k}`, error: false });
  };
  const remove = (d: DefenseCall) => {
    if (refuseReadOnly()) return;
    const k = callKey(d);
    session.edit((pb) => ({ ...pb, defense: pb.defense.filter((x) => callKey(x) !== k) }));
  };

  return (
    <section className="mx-auto grid w-full max-w-7xl gap-6 p-4 md:p-6">
      <div className="grid gap-1">
        <h2 className="text-2xl font-semibold tracking-tight">{t('defense.heading')}</h2>
        <p className="text-sm text-muted-foreground">{t('defense.description')}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <Builder state={formation === state.formation ? state : { ...state, formation }} update={update} onSave={save} status={status} />

        <Card role="region" aria-label={t('defense.diagram')} className="min-w-0">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-mono text-xl font-semibold tracking-tight">{key}</h3>
            {result.ok && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>{t('defense.digits')}:</span>
                <Badge variant="secondary" className="font-mono text-sm tabular-nums">{result.digits}</Badge>
              </div>
            )}
          </CardHeader>
          <CardContent className="grid gap-4">
            {result.ok
              ? <Field
                  players={players} d={25} readOnly
                  defense={{ players: result.call.players, swap: result.swapTo }}
                  label={`${key} – ${formation} ${t(`designer.strength.${state.strength}` as TextKey)}`}
                  className="mx-auto block h-auto w-full max-w-[min(42rem,56vh)] rounded-lg border"
                />
              : <p className="text-sm font-medium text-destructive">{result.error}</p>}
            {result.ok && result.warnings.length > 0 && (
              <ul aria-label={t('defense.warnings')} className="grid gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
                {result.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <CoverageTable state={state} onPick={(rush, coverage) => apply({ rush, coverage, tags: state.tags })} />
        <SavedCalls
          calls={playbook.defense}
          onOpen={(d) => update({ rush: d.rush as Rush, coverage: d.coverage, tags: [...d.tags], situations: [...d.situations] })}
          onDelete={remove}
        />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <PresetTable title={t('defense.presets')} first={t('defense.col.preset')} presets={PRESSURE} onPick={(c) => apply({ ...c, tags: c.tags ?? [] })} />
        <PresetTable title={t('defense.situationTable')} first={t('defense.col.situation')} presets={SITUATIONS} onPick={(c) => apply({ ...c, tags: c.tags ?? [] })} />
      </div>
    </section>
  );
}

interface BuilderProps {
  state: CallState;
  update: (patch: Partial<CallState>) => void;
  onSave: () => void;
  status: { text: string; error: boolean };
}

function Builder({ state, update, onSave, status }: BuilderProps) {
  const pressId = useId();
  const hasTag = (re: RegExp) => state.tags.some((x) => re.test(x));
  const swapTo = state.tags.find((x) => SWAP_RE.test(x))?.split(/\s+/)[1] ?? NO_SWAP;
  const onTags = ['Spy', 'Mug'].filter((w) => hasTag(w === 'Spy' ? SPY_RE : MUG_RE));
  const heading = 'text-sm font-medium';

  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>{t('defense.title')}</CardTitle></CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-2">
          <span className={heading}>{t('defense.rush')}</span>
          <ToggleGroup
            type="single" variant="outline" aria-label={t('defense.rush')} className="w-full"
            value={state.rush}
            onValueChange={(v) => {
              if (!v) return;
              const rush = v as Rush;
              update({ rush, coverage: validCall(rush, state.coverage) ? state.coverage : COVERAGES.find((c) => validCall(rush, c))! });
            }}
          >
            {RUSHES.map((r) => <ToggleGroupItem key={r} value={r} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-10 flex-1">{rushLabel(r)}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>

        <div className="grid gap-2">
          <span className={heading}>{t('defense.coverage')}</span>
          <ToggleGroup
            type="single" variant="outline" aria-label={t('defense.coverage')} className="w-full"
            value={state.coverage}
            onValueChange={(v) => { if (v) update({ coverage: v }); }}
          >
            {COVERAGES.map((c) => (
              <ToggleGroupItem key={c} value={c} disabled={!validCall(state.rush, c)} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-10 flex-1 px-1 font-mono">{c}</ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-4">
          <div className="grid gap-2">
            <span className={heading}>{t('defense.tags')}</span>
            <ToggleGroup
              type="multiple" variant="outline" aria-label={t('defense.tags')}
              value={onTags}
              onValueChange={(on) => update({
                tags: [...state.tags.filter((x) => !SPY_RE.test(x) && !MUG_RE.test(x)), ...['Spy', 'Mug'].filter((w) => on.includes(w))],
              })}
            >
              <ToggleGroupItem value="Spy" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-10 px-3">Spy</ToggleGroupItem>
              <ToggleGroupItem value="Mug" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-10 px-3">Mug</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <Labelled label={t('defense.swap')}>
            {(id) => (
              <Select
                value={swapTo}
                onValueChange={(v) => update({ tags: [...state.tags.filter((x) => !SWAP_RE.test(x)), ...(v === NO_SWAP ? [] : [`Swap ${v}`])] })}
              >
                <SelectTrigger id={id} className="w-full data-[size=default]:h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_SWAP}>{t('defense.swap.none')}</SelectItem>
                  {COVERAGES.filter((c) => c !== state.coverage).map((c) => (
                    <SelectItem key={c} value={c} disabled={!validCall(state.rush, c)}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Labelled>
        </div>

        <Separator />

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
          <Labelled label={t('defense.vs')}>
            {(id) => (
              <Select value={state.formation} onValueChange={(v) => update({ formation: v })}>
                <SelectTrigger id={id} className="w-full data-[size=default]:h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {formationNames().map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </Labelled>
          <ToggleGroup
            type="single" variant="outline" aria-label={t('designer.strength')}
            value={state.strength}
            onValueChange={(v) => { if (v) update({ strength: v as Side }); }}
          >
            {(['L', 'R'] as const).map((s) => <ToggleGroupItem key={s} value={s} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground h-10 px-3">{t(`designer.strength.${s}`)}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id={pressId} checked={state.press} onCheckedChange={(v) => update({ press: v === true })} />
          <Label htmlFor={pressId} className="font-normal">{t('defense.press')}</Label>
        </div>

        <Separator />

        <div role="group" aria-label={t('defense.situations')} className="grid gap-3">
          <span className={heading}>{t('defense.situations')}</span>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {SITUATIONS.map((p) => <SituationCheck key={p.id} preset={p} state={state} update={update} />)}
          </div>
        </div>

        <div className="grid gap-2">
          <Button type="button" size="lg" className="h-10 w-full" onClick={onSave}><Save />{t('defense.save')}</Button>
          <p role="status" className={cn('min-h-5 text-sm font-medium empty:hidden', status.error ? 'text-destructive' : 'text-muted-foreground')}>{status.text}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function SituationCheck({ preset, state, update }: { preset: DefensePreset; state: CallState; update: (patch: Partial<CallState>) => void }) {
  const id = useId();
  const on = state.situations.includes(preset.id);
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id} checked={on}
        onCheckedChange={(v) => update({ situations: v === true ? [...state.situations, preset.id] : state.situations.filter((x) => x !== preset.id) })}
      />
      <Label htmlFor={id} className="font-normal">{preset.label}</Label>
    </div>
  );
}

/** The rush/coverage table from spec §12: digits per allowed pair, a click builds that call. */
function CoverageTable({ state, onPick }: { state: CallState; onPick: (rush: Rush, coverage: string) => void }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{t('defense.table')}</CardTitle>
        <CardDescription>{t('defense.tableHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table aria-label={t('defense.table')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('defense.col.coverage')}</TableHead>
              {RUSHES.map((r) => <TableHead key={r} className="text-center">{rushLabel(r)}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {COVERAGES.map((c) => (
              <TableRow key={c}>
                <TableHead scope="row" className="font-mono font-medium text-foreground">{c}</TableHead>
                {RUSHES.map((r) => {
                  const shape = defenseShape(r, c);
                  const current = state.rush === r && state.coverage === c;
                  return (
                    <TableCell key={r} className="p-1 text-center">
                      {shape
                        ? (
                          <Button
                            type="button" size="sm" variant={current ? 'default' : 'ghost'}
                            aria-pressed={current} aria-label={`${r} ${c} (${digitsText(shape)})`}
                            className="h-9 w-full font-mono tabular-nums"
                            onClick={() => onPick(r, c)}
                          >
                            {digitsText(shape)}
                          </Button>
                        )
                        : <span className="text-muted-foreground" title={t('defense.notAllowed')}>–</span>}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function SavedCalls({ calls, onOpen, onDelete }: { calls: DefenseCall[]; onOpen: (d: DefenseCall) => void; onDelete: (d: DefenseCall) => void }) {
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>{t('defense.saved')}</CardTitle></CardHeader>
      <CardContent>
        {calls.length === 0
          ? <p className="text-sm text-muted-foreground">{t('defense.none')}</p>
          : (
            <Table aria-label={t('defense.saved')}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('defense.col.call')}</TableHead>
                  <TableHead>{t('defense.situations')}</TableHead>
                  <TableHead className="text-right"><span className="sr-only">{t('defense.col.actions')}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calls.map((d) => {
                  const k = callKey(d);
                  return (
                    <TableRow key={k}>
                      <TableCell className="font-mono font-medium">{k}</TableCell>
                      <TableCell className="whitespace-normal">
                        <div className="flex flex-wrap gap-1">
                          {d.situations.map((s) => <Badge key={s} variant="outline">{situationLabel(s)}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => onOpen(d)}>
                            <FolderOpen />{t('defense.load')}<span className="sr-only">{` ${k}`}</span>
                          </Button>
                          <Button type="button" variant="ghost" size="icon" className="size-9 text-muted-foreground hover:text-destructive" onClick={() => onDelete(d)}>
                            <Trash2 /><span className="sr-only">{`${t('defense.delete')} ${k}`}</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
      </CardContent>
    </Card>
  );
}

function PresetTable({ title, first, presets, onPick }: { title: string; first: string; presets: DefensePreset[]; onPick: (c: PresetCall) => void }) {
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        <Table aria-label={title}>
          <TableHeader>
            <TableRow>
              <TableHead>{first}</TableHead>
              <TableHead>{t('defense.col.note')}</TableHead>
              <TableHead>{t('defense.col.calls')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {presets.map((p) => (
              <TableRow key={p.id} data-preset={p.id}>
                <TableCell className="min-w-28 font-medium whitespace-normal">{p.label}</TableCell>
                <TableCell className="min-w-40 whitespace-normal text-muted-foreground">{p.note}</TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-1">
                    {p.calls.map((c) => (
                      <Button key={presetText(c)} type="button" variant="outline" size="sm" className="h-9 font-mono" onClick={() => onPick(c)}>
                        {presetText(c)}
                      </Button>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
