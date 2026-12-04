import { useId, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAppSession } from '@/components/SessionProvider';
import { setDepth, toggleFlip } from '@/core/edit';
import { exchangeText } from '@/core/fieldDraw';
import { resolveFormation } from '@/core/formation';
import { buildPaths } from '@/core/geometry';
import { numberReceivers } from '@/core/numbering';
import { isDrawn } from '@/core/play';
import { routeDef } from '@/core/runs';
import { CATEGORIES, SITUATIONS } from '@/data/categories';
import { t } from '@/i18n/en';
import { setPlay, useDesigner } from '@/state/designer';
import type { Id } from '@/types';
import { AdvicePanel } from './AdvicePanel';
import { CommitInput, Labelled, NumberInput, SelectField } from './controls';

const READ_IDS: Id[] = ['X', 'Y', 'Z', 'C'];
const csv = (text: string) => text.split(',').map((x) => x.trim()).filter(Boolean);
const playerDot = (id: Id) => ({ backgroundColor: `var(--player-${id.toLowerCase()})` });

function Assignments() {
  const { play } = useDesigner();
  // A drawn play's alignment is the whole truth: its formation is only a label and may no longer exist.
  const players = isDrawn(play) ? buildPaths(play).players : resolveFormation(play.formation, play.strength, play.modifier, play.qDepth);
  const labels = numberReceivers(players, play.strength) as Partial<Record<Id, string>>;
  const exchangesId = useId();
  return (
    <div className="grid gap-4">
      <ul aria-label={t('designer.assignments')} className="grid gap-1">
        {play.assignments.map((a) => {
          const route = a.routeId ? routeDef(a.routeId) : undefined;
          const label = labels[a.player] ? ` (${labels[a.player]})` : '';
          const depthEditable = route?.depthEditable && !a.custom;
          return (
            <li key={a.player} data-player={a.player} className="flex min-h-9 items-center gap-2 rounded-md px-1.5 hover:bg-muted/50">
              <span className="size-2.5 shrink-0 rounded-full" style={playerDot(a.player)} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className="font-medium">{a.player}{label}</span>: {a.custom ? 'custom route' : a.routeId ?? ''}{a.flip ? ' ⇄' : ''}
              </span>
              {depthEditable && (
                <NumberInput
                  min={1} max={20} step={0.5} allowEmpty className="h-7 w-16"
                  value={a.depth ?? route.path[0]![1]}
                  aria-label={`${a.player}: ${t('designer.depth')}`} title={t('designer.depth')}
                  onCommit={(v) => setPlay((p) => setDepth(p, a.player, v))}
                />
              )}
              {a.routeId && !a.custom && a.player !== 'Q' && (
                <Button
                  type="button" variant={a.flip ? 'secondary' : 'ghost'} size="icon" className="size-7"
                  aria-label={`${a.player}: ${t('designer.flipRoute')}`} title={t('designer.flipRoute')} aria-pressed={!!a.flip}
                  onClick={() => setPlay((p) => toggleFlip(p, a.player))}
                >
                  <ArrowLeftRight className="size-3.5" />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {play.exchanges.length > 0 && (
        <div className="grid gap-1.5">
          <h4 id={exchangesId} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t('designer.exchanges')}</h4>
          <ol aria-labelledby={exchangesId} className="ml-5 grid list-decimal gap-0.5 text-sm">
            {play.exchanges.map((e) => <li key={e.order}>{exchangeText(e).replace(/^\d+\. /, '')}</li>)}
          </ol>
        </div>
      )}
    </div>
  );
}

function QbRead() {
  const { play } = useDesigner();
  const { playbook } = useAppSession();
  return (
    <div className="grid gap-3">
      <Labelled label={t('designer.read')}>
        {(id) => <Textarea id={id} rows={3} value={play.read.preSnap} onChange={(e) => { const v = e.target.value; setPlay((p) => ({ ...p, read: { ...p.read, preSnap: v } })); }} />}
      </Labelled>
      <Labelled label={t('designer.progression')}>
        {(id) => (
          <CommitInput
            id={id} value={play.read.progression.join(' ')}
            onCommit={(text) => {
              const ids = text.toUpperCase().split(/[\s,]+/).filter((x): x is Id => READ_IDS.includes(x as Id));
              setPlay((p) => ({ ...p, read: { ...p.read, progression: ids } }));
            }}
          />
        )}
      </Labelled>
      <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{t('designer.hotRule').replace('{n}', String(playbook.settings.hotAt))}</p>
    </div>
  );
}

function PlayDetails() {
  const { play } = useDesigner();
  return (
    <div className="grid gap-3">
      <SelectField
        label={t('designer.category')} value={play.category}
        options={[['', t('designer.noCategory')], ...CATEGORIES.map((c) => [c.id, c.label] as const)]}
        onChange={(v) => setPlay((p) => ({ ...p, category: v }))}
      />
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">{t('designer.situations')}</legend>
        {SITUATIONS.map((s) => (
          <div key={s.id} className="flex items-center gap-2">
            <Checkbox
              id={`designer-situation-${s.id}`} checked={play.situations.includes(s.id)}
              onCheckedChange={(on) => setPlay((p) => ({ ...p, situations: on === true ? [...p.situations, s.id] : p.situations.filter((x) => x !== s.id) }))}
            />
            <Label htmlFor={`designer-situation-${s.id}`} className="text-sm font-normal">{s.label}</Label>
          </div>
        ))}
      </fieldset>
      <Labelled label={t('designer.beats')}>
        {(id) => <CommitInput id={id} value={play.beats.join(', ')} onCommit={(v) => setPlay((p) => ({ ...p, beats: csv(v) }))} />}
      </Labelled>
      <Labelled label={t('designer.weakVs')}>
        {(id) => <CommitInput id={id} value={play.weakVs.join(', ')} onCommit={(v) => setPlay((p) => ({ ...p, weakVs: csv(v) }))} />}
      </Labelled>
      <Labelled label={t('designer.coaching')}>
        {(id) => <Textarea id={id} rows={3} value={play.coachingPoints} onChange={(e) => { const v = e.target.value; setPlay((p) => ({ ...p, coachingPoints: v })); }} />}
      </Labelled>
    </div>
  );
}

const SECTIONS = ['assignments', 'read', 'details', 'advice'];

/** Right panel: assignments and exchanges, QB read and hot rule, play details, advice. */
export function DetailsPanel() {
  const [open, setOpen] = useState(SECTIONS);
  return (
    <Accordion type="multiple" value={open} onValueChange={setOpen}>
      <AccordionItem value="assignments">
        <AccordionTrigger>{t('designer.assignments')}</AccordionTrigger>
        <AccordionContent><Assignments /></AccordionContent>
      </AccordionItem>
      <AccordionItem value="read">
        <AccordionTrigger>{t('designer.qbRead')}</AccordionTrigger>
        <AccordionContent><QbRead /></AccordionContent>
      </AccordionItem>
      <AccordionItem value="details">
        <AccordionTrigger>{t('designer.playDetails')}</AccordionTrigger>
        <AccordionContent><PlayDetails /></AccordionContent>
      </AccordionItem>
      <AccordionItem value="advice">
        <AccordionTrigger>{t('advice.title')}</AccordionTrigger>
        <AccordionContent><AdvicePanel /></AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
