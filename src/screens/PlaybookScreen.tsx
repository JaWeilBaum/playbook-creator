import { memo, useId, useMemo, useState, type ReactNode } from 'react';
import { Copy, ExternalLink, FlipHorizontal2, MoreHorizontal, Printer, Repeat2, Search, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Field } from '@/components/field/Field';
import { PlayCardPrint } from '@/components/print/PlayCardPrint';
import { printView } from '@/components/print/printView';
import { useAppSession, useSessionContext } from '@/components/SessionProvider';
import { buildPaths } from '@/core/geometry';
import { counterCopy, deletePlay, duplicatePlay, filterPlays, formationFilterOptions, mirrorCopy, type Filters } from '@/core/library';
import { playCall } from '@/core/play';
import { CATEGORIES, categoryLabel } from '@/data/categories';
import { t } from '@/i18n/en';
import type { Play, Playbook } from '@/types';
import { openPlay, unsavedDrawing } from '@/state/designer';

const ALL = 'all';
/** Filters are kept between visits to the screen (as before the port). */
let remembered: Filters = {};

const cardName = (p: Play) => `${p.wristband !== undefined ? `${p.wristband} · ` : ''}${playCall(p)}`;

/** The playbook: every saved play as a card with its diagram, filters, per-play actions and printing. */
export function PlaybookScreen() {
  const session = useSessionContext();
  const { playbook } = useAppSession();
  const [filters, setFiltersState] = useState<Filters>(remembered);
  const [status, setStatus] = useState('');
  /** A play waiting for the coach to confirm it may replace an unsaved drawing in the Designer. */
  const [pending, setPending] = useState<Play | null>(null);
  const setFilters = (f: Filters) => { remembered = f; setFiltersState(f); };
  const set = (key: keyof Filters) => (v: string) => setFilters({ ...filters, [key]: v === ALL ? '' : v });

  const beats = useMemo(() => [...new Set(playbook.plays.flatMap((p) => p.beats))].sort(), [playbook.plays]);
  const plays = filterPlays(playbook.plays, filters);
  const filtered = Object.values(filters).some(Boolean);

  const apply = (fn: (pb: Playbook) => Playbook) => {
    if (session.readOnly) { setStatus(t('playbook.readOnly')); return; }
    session.edit(fn);
    setStatus('');
  };
  const openInDesigner = (p: Play) => { openPlay(p); location.hash = '#/designer'; };
  const printCards = (perPage: 1 | 2) => printView(<PlayCardPrint plays={plays} playbook={session.playbook} perPage={perPage} />);
  const actions: PlayActions = {
    open: (p) => { if (unsavedDrawing(session.playbook)) setPending(p); else openInDesigner(p); },
    duplicate: (p) => apply((pb) => duplicatePlay(pb, p.id).playbook),
    mirror: (p) => apply((pb) => mirrorCopy(pb, p.id).playbook),
    counter: (p) => apply((pb) => counterCopy(pb, p.id).playbook),
    remove: (p) => { if (confirm(t('playbook.confirmDelete'))) apply((pb) => deletePlay(pb, p.id)); },
  };

  return (
    <section className="mx-auto grid w-full max-w-7xl gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h2 className="text-2xl font-semibold tracking-tight">{t('playbook.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('playbook.description')}</p>
        </div>
        {playbook.plays.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-10" disabled={plays.length === 0}><Printer />{t('playbook.print')}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{t('playbook.perPage')}</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => printCards(2)}>{t('playbook.print2')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => printCards(1)}>{t('playbook.print1')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {playbook.plays.length === 0
        ? <Card><CardContent><p className="text-sm text-muted-foreground">{t('playbook.empty')}</p></CardContent></Card>
        : (
          <>
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
              <Labelled label={t('playbook.search')} className="sm:col-span-3 lg:col-span-1">
                {(id) => (
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id={id} type="search" placeholder={t('playbook.searchPlaceholder')} value={filters.text ?? ''}
                      onChange={(e) => set('text')(e.target.value)} className="h-10 pl-9" />
                  </div>
                )}
              </Labelled>
              <FilterSelect label={t('playbook.category')} value={filters.category} onChange={set('category')}
                options={CATEGORIES.map((c) => [c.id, c.label])} />
              <FilterSelect label={t('playbook.formation')} value={filters.formation} onChange={set('formation')}
                options={formationFilterOptions(playbook.plays).map((n) => [n, n])} />
              <FilterSelect label={t('playbook.beat')} value={filters.beat} onChange={set('beat')}
                options={beats.map((b) => [b, b])} />
            </div>

            <div className="-mt-2 flex min-h-9 flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground tabular-nums">{`${plays.length} / ${playbook.plays.length} ${t('playbook.shown')}`}</p>
              {filtered && (
                <Button variant="ghost" size="sm" className="h-9 text-muted-foreground" onClick={() => setFilters({})}>
                  <X />{t('playbook.clearFilters')}
                </Button>
              )}
            </div>
            <p role="status" className="-mt-2 text-sm font-medium text-destructive empty:hidden">{status}</p>

            {plays.length === 0
              ? <Card><CardContent><p className="text-sm text-muted-foreground">{t('playbook.noMatch')}</p></CardContent></Card>
              : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {plays.map((p) => <PlayCard key={p.id} play={p} actions={actions} />)}
                </div>
              )}
          </>
        )}
      <DiscardDrawingDialog play={pending} onClose={() => setPending(null)} onConfirm={openInDesigner} />
    </section>
  );
}

/** Opening a play replaces the Designer's play: ask first when that is a drawing with unsaved changes. */
function DiscardDrawingDialog({ play, onClose, onConfirm }: { play: Play | null; onClose: () => void; onConfirm: (p: Play) => void }) {
  return (
    <Dialog open={play !== null} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('playbook.discardDrawing.title')}</DialogTitle>
          <DialogDescription>{t('playbook.discardDrawing.body')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline">{t('playbook.discardDrawing.cancel')}</Button></DialogClose>
          <Button type="button" onClick={() => { if (play) onConfirm(play); onClose(); }}>{t('playbook.discardDrawing.confirm')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface PlayActions { open: (p: Play) => void; duplicate: (p: Play) => void; mirror: (p: Play) => void; counter: (p: Play) => void; remove: (p: Play) => void }

function PlayCard({ play, actions }: { play: Play; actions: PlayActions }) {
  const name = cardName(play);
  const category = categoryLabel(play.category);
  return (
    <Card role="article" aria-label={name} className="gap-3 overflow-hidden py-0">
      {/* A click on the diagram opens the play too; keyboard users have the Open button. */}
      <div className="cursor-pointer border-b" onClick={() => actions.open(play)}>
        <Thumbnail play={play} />
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <div className="flex items-start gap-2">
          {play.wristband !== undefined && (
            <Badge className="mt-0.5 h-6 min-w-8 rounded-md font-mono tabular-nums">{play.wristband}</Badge>
          )}
          <h3 className="min-w-0 flex-1 text-sm leading-snug font-semibold break-words">{playCall(play)}</h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="-mt-1 -mr-2 size-9 shrink-0 text-muted-foreground">
                <MoreHorizontal />
                <span className="sr-only">{t('playbook.moreActions')}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => actions.open(play)}><ExternalLink />{t('playbook.openInDesigner')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => actions.duplicate(play)}><Copy />{t('playbook.duplicate')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.mirror(play)}><FlipHorizontal2 />{t('playbook.mirror')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.counter(play)}><Repeat2 />{t('playbook.counter')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(play)}><Trash2 />{t('playbook.delete')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {category && <Badge variant="secondary">{category}</Badge>}
          {play.beats.map((b) => <Badge key={b} variant="outline">{b}</Badge>)}
        </div>
        <Button variant="outline" size="sm" className="mt-auto h-9 self-start" onClick={() => actions.open(play)}>{t('playbook.open')}</Button>
      </div>
    </Card>
  );
}

/** Read-only diagram; memoised so filtering or editing other plays does not redraw it. */
const Thumbnail = memo(function Thumbnail({ play }: { play: Play }) {
  const geo = useMemo(() => buildPaths(play), [play]);
  return <Field players={geo.players} d={25} geometry={geo} progression={play.read.progression} readOnly label={playCall(play)} className="h-auto w-full" />;
});

function Labelled({ label, children, className }: { label: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={`grid gap-2 ${className ?? ''}`}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value?: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <Labelled label={label}>
      {(id) => (
        <Select value={value || ALL} onValueChange={onChange}>
          <SelectTrigger id={id} className="w-full data-[size=default]:h-10"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('playbook.all')}</SelectItem>
            {options.map(([v, text]) => <SelectItem key={v} value={v!}>{text}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </Labelled>
  );
}
