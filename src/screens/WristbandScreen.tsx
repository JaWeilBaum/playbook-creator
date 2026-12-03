import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, Printer, Wand2 } from 'lucide-react';
import { useAppSession } from '@/components/SessionProvider';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { buildCallSheet, type SheetSection } from '@/core/callsheet';
import { playCall } from '@/core/play';
import { assignNumbers, buildBand, setWristband, wristbandWarnings, type Band, type BandOptions } from '@/core/wristband';
import { categoryLabel } from '@/data/categories';
import { t } from '@/i18n/en';
import type { Session } from '@/state/session';
import type { Playbook } from '@/types';
import { printNodes } from '@/ui/print';
import { renderBand, renderSheet } from '@/ui/wristband';

/** Band layout and printed size. */
interface BandSettings { columns: number; rows: number; colours: boolean; receivers: boolean; widthMm: number; heightMm: number }

const DEFAULTS: BandSettings = { columns: 3, rows: 8, colours: false, receivers: false, widthMm: 130, heightMm: 70 };
const PAGE_CSS = '@page { size: A4 portrait; margin: 10mm }';

// Kept outside the component so the choices survive leaving and reopening the screen.
const memory = { settings: { ...DEFAULTS }, order: [] as string[], hidden: new Set<string>() };

/** Back to the default options and call sheet layout (for tests). */
export function resetWristbandScreen(): void {
  memory.settings = { ...DEFAULTS };
  memory.order = [];
  memory.hidden = new Set();
}

const bandKinds = (s: BandSettings): BandOptions['kind'][] => (s.receivers ? ['qb', 'X', 'Y', 'Z', 'C'] : ['qb']);
const buildBands = (pb: Playbook, s: BandSettings): Band[] =>
  bandKinds(s).map((kind) => buildBand(pb, { kind, columns: s.colours ? 3 : s.columns, rows: s.rows, colours: s.colours }));

/** Call sheet sections in the user's order: known ids keep their place, new ones go last. */
function orderSections(all: SheetSection[], order: string[]): { sections: SheetSection[]; order: string[] } {
  const known = new Set(all.map((s) => s.id));
  const next = [...order.filter((id) => known.has(id)), ...all.map((s) => s.id).filter((id) => !order.includes(id))];
  return { sections: next.map((id) => all.find((s) => s.id === id)!), order: next };
}

/**
 * A number input that applies its value on blur or Enter (not on every keystroke),
 * clamped to [min, max]. An empty field gives `undefined` when `optional`.
 */
function NumberInput({ value, min, max, optional, onCommit, ...props }: {
  value: number | undefined; min: number; max: number; optional?: boolean;
  onCommit: (value: number | undefined) => boolean | void;
  id?: string; className?: string; disabled?: boolean; 'aria-label'?: string;
}) {
  const shown = value === undefined ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);

  const commit = () => {
    if (draft === shown) return;
    const n = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(n)) {
      if (optional && draft.trim() === '' && onCommit(undefined) !== false) return;
      setDraft(shown);
      return;
    }
    const v = Math.min(max, Math.max(min, Math.round(n)));
    if (onCommit(v) === false) setDraft(shown);
    else setDraft(String(v));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') commit(); };

  return (
    <Input {...props} type="number" inputMode="numeric" min={min} max={max} value={draft}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKeyDown} />
  );
}

/** On-screen copy of a printed band, at its physical size. */
function BandPreview({ band, settings }: { band: Band; settings: BandSettings }) {
  const style = {
    width: `${settings.widthMm}mm`, height: `${settings.heightMm}mm`,
    '--rows': String(settings.rows), '--h': `${settings.heightMm}mm`,
  } as CSSProperties;
  return (
    <section aria-label={`${t('wristband.band')} ${band.title}`} className="band shrink-0 text-black shadow-sm" style={style}>
      <div className="band-title">{band.title}</div>
      <div className="band-cols" style={{ gridTemplateColumns: `repeat(${band.columns.length}, minmax(0, 1fr))` }}>
        {band.columns.map((c, i) => (
          <div key={i} className="band-col">
            {c.name && <div className={`band-colour ${c.name.toLowerCase()}`}>{c.name}</div>}
            {c.cells.map((cell, j) => <div key={j} className="band-cell"><b>{cell.number}</b> {cell.text}</div>)}
          </div>
        ))}
      </div>
    </section>
  );
}

/** On-screen copy of the printed call sheet. */
function SheetPreview({ sections }: { sections: SheetSection[] }) {
  return (
    <section aria-label={t('wristband.sheetPreview')} className="overflow-x-auto rounded-md border bg-white p-6 text-black shadow-sm">
      <div className="sheet min-w-[36rem]">
        {sections.map((s) => {
          let lastGroup: string | undefined;
          return (
            <section key={s.id} aria-label={s.title} className="sheet-section">
              <h3 className="font-semibold">{s.title}</h3>
              <ul>
                {s.items.flatMap((it, i) => {
                  const rows = [];
                  if (it.group && it.group !== lastGroup) {
                    rows.push(<li key={`g${i}`} className="sheet-group">{it.group.toUpperCase()}</li>);
                    lastGroup = it.group;
                  }
                  rows.push(<li key={i}>{`${it.number !== undefined ? it.number + '  ' : ''}${it.call}`}</li>);
                  return rows;
                })}
                {Array.from({ length: Math.max(0, s.slots - s.items.length) }, (_, i) => <li key={`b${i}`} className="blank">{' '}</li>)}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function NumbersCard({ session, playbook }: { session: Session; playbook: Playbook }) {
  const [status, setStatus] = useState('');
  const edit = (fn: (pb: Playbook) => Playbook): boolean => {
    if (session.readOnly) { setStatus(t('wristband.readOnly')); return false; }
    session.edit(fn);
    return true;
  };
  const assign = () => {
    const r = assignNumbers(session.playbook);
    if (!edit(() => r.playbook)) return;
    setStatus([
      r.skipped.noCategory.length ? `${t('band.skippedNoCategory')} ${r.skipped.noCategory.join(', ')}` : '',
      r.skipped.full.length ? `${t('band.skippedFull')} ${r.skipped.full.join(', ')}` : '',
    ].filter(Boolean).join(' '));
  };
  const plays = [...playbook.plays].sort((a, b) => (a.wristband ?? 9999) - (b.wristband ?? 9999));
  const warnings = wristbandWarnings(playbook);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('band.numbers')}</CardTitle>
        <CardDescription>{t('wristband.numbersDescription')}</CardDescription>
        <CardAction>
          <Button size="sm" onClick={assign}><Wand2 />{t('band.assign')}</Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p role="status" className="text-sm text-muted-foreground empty:hidden">{status}</p>
        {warnings.length > 0 && (
          <ul aria-label={t('wristband.warnings')} className="grid gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
        {plays.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('band.noPlays')}</p>
        ) : (
          <div className="max-h-[28rem] overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">{t('band.number')}</TableHead>
                  <TableHead>{t('wristband.call')}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t('playbook.category')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plays.map((p) => {
                  const call = playCall(p);
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <NumberInput aria-label={`${t('wristband.numberFor')} ${call}`} className="h-8 w-20"
                          value={p.wristband} min={0} max={99} optional
                          onCommit={(v) => edit((b) => setWristband(b, p.id, v))} />
                      </TableCell>
                      <TableCell className="font-medium whitespace-normal">{call}</TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{categoryLabel(p.category)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BandCard({ playbook }: { playbook: Playbook }) {
  const [settings, setSettingsState] = useState(memory.settings);
  const setSettings = (patch: Partial<BandSettings>) => {
    memory.settings = { ...memory.settings, ...patch };
    setSettingsState(memory.settings);
  };
  const ids = { columns: useId(), rows: useId(), width: useId(), height: useId(), style: useId(), receivers: useId() };
  const bands = buildBands(playbook, settings);
  const overflow = bands[0]!.overflow;
  const print = () => printNodes(
    buildBands(playbook, settings).map((b) => renderBand(b, settings.widthMm, settings.heightMm, settings.rows)),
    PAGE_CSS,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('band.options')}</CardTitle>
        <CardDescription>{t('wristband.optionsDescription')}</CardDescription>
        <CardAction>
          <Button size="sm" variant="outline" onClick={print}><Printer />{t('band.print')}</Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="grid gap-2">
            <Label htmlFor={ids.columns}>{t('band.columns')}</Label>
            <NumberInput id={ids.columns} value={settings.colours ? 3 : settings.columns} min={1} max={6}
              disabled={settings.colours} onCommit={(v) => setSettings({ columns: v! })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={ids.rows}>{t('band.rows')}</Label>
            <NumberInput id={ids.rows} value={settings.rows} min={1} max={20} onCommit={(v) => setSettings({ rows: v! })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={ids.width}>{t('band.width')}</Label>
            <NumberInput id={ids.width} value={settings.widthMm} min={30} max={300} onCommit={(v) => setSettings({ widthMm: v! })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={ids.height}>{t('band.height')}</Label>
            <NumberInput id={ids.height} value={settings.heightMm} min={20} max={200} onCommit={(v) => setSettings({ heightMm: v! })} />
          </div>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-8">
          <div className="grid gap-2">
            <Label htmlFor={ids.style}>{t('wristband.columnStyle')}</Label>
            <Select value={settings.colours ? 'colours' : 'plain'} onValueChange={(v) => setSettings({ colours: v === 'colours' })}>
              <SelectTrigger id={ids.style} className="w-full sm:w-80"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="plain">{t('wristband.style.plain')}</SelectItem>
                <SelectItem value="colours">{t('wristband.style.colours')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex h-9 items-center gap-2">
            <Checkbox id={ids.receivers} checked={settings.receivers} onCheckedChange={(c) => setSettings({ receivers: c === true })} />
            <Label htmlFor={ids.receivers} className="font-normal">{t('band.receivers')}</Label>
          </div>
        </div>
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-medium">{t('wristband.preview')}</h3>
            <span className="text-xs text-muted-foreground">{t('wristband.previewDescription')}</span>
          </div>
          <div className="flex flex-wrap gap-4 overflow-x-auto rounded-md border bg-muted/40 p-4">
            {bands.map((b) => <BandPreview key={b.title} band={b} settings={settings} />)}
          </div>
          {overflow > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">{overflow} {t('band.overflow')}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function CallSheetTab({ playbook }: { playbook: Playbook }) {
  const [order, setOrderState] = useState(memory.order);
  const [hidden, setHiddenState] = useState(memory.hidden);
  const { sections } = orderSections(buildCallSheet(playbook), order);
  const visible = sections.filter((s) => !hidden.has(s.id));

  const toggle = (id: string, on: boolean) => {
    const next = new Set(hidden);
    if (on) next.delete(id); else next.add(id);
    memory.hidden = next;
    setHiddenState(next);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = sections.map((s) => s.id);
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    memory.order = next;
    setOrderState(next);
  };
  const print = () => printNodes([renderSheet(visible)], PAGE_CSS);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(16rem,22rem)_1fr] lg:items-start">
      <Card>
        <CardHeader>
          <CardTitle>{t('wristband.sections')}</CardTitle>
          <CardDescription>{t('wristband.sectionsDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-1">
            {sections.map((s, i) => {
              const id = `sheet-include-${s.id}`;
              return (
                <li key={s.id} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-muted/60">
                  <Checkbox id={id} checked={!hidden.has(s.id)} onCheckedChange={(c) => toggle(s.id, c === true)} />
                  <Label htmlFor={id} className="flex-1 font-normal">{s.title}</Label>
                  <Button size="icon" variant="ghost" className="size-7" disabled={i === 0}
                    aria-label={`${t('sheet.up')}: ${s.title}`} onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button size="icon" variant="ghost" className="size-7" disabled={i === sections.length - 1}
                    aria-label={`${t('sheet.down')}: ${s.title}`} onClick={() => move(i, 1)}><ArrowDown /></Button>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      <div className="grid min-w-0 gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">{t('wristband.preview')}</h3>
          <Button size="sm" variant="outline" onClick={print}><Printer />{t('sheet.print')}</Button>
        </div>
        <SheetPreview sections={visible} />
      </div>
    </div>
  );
}

/** Wristband numbers, band layout and the game-day call sheet. */
export function WristbandScreen() {
  const { session, playbook } = useAppSession();
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 p-4 md:p-6">
      <Tabs defaultValue="wristband" className="gap-6">
        <TabsList>
          <TabsTrigger value="wristband">{t('band.options')}</TabsTrigger>
          <TabsTrigger value="sheet">{t('sheet.title')}</TabsTrigger>
        </TabsList>
        <TabsContent value="wristband" className="grid gap-6">
          <NumbersCard session={session} playbook={playbook} />
          <BandCard playbook={playbook} />
        </TabsContent>
        <TabsContent value="sheet">
          <CallSheetTab playbook={playbook} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
