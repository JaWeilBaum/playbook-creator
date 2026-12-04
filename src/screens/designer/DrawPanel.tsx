import { useEffect, useId, useMemo } from 'react';
import { ArrowDown, ArrowUp, Eraser, Trash2, Undo } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  clearMotion, clearRoute, moveExchangeOrder, removeExchange, removeMotionPoint, removeRoutePoint, setCarrier, setRouteEnd, updateExchange,
} from '@/core/draw';
import { buildPaths } from '@/core/geometry';
import { t, type TextKey } from '@/i18n/en';
import type { Exchange, Id } from '@/types';
import { designer, select, setPlay, useDesigner } from '@/state/designer';
import { GroupHeading, SelectField } from './controls';

const ENDS = ['arrow', 'stop'] as const;
const IDS: Id[] = ['Q', 'C', 'X', 'Y', 'Z'];
const TYPES: Exchange['type'][] = ['handoff', 'fake', 'backward', 'forward'];
const TYPE_OPTIONS = TYPES.map((k) => [k, t(`exchange.${k}`)] as const);
const FROM_OPTIONS = IDS.map((id) => [id, id] as const);
const TO_OPTIONS: (readonly [string, string])[] = [['', t('designer.draw.exchange.none')], ...FROM_OPTIONS];

/** `t()` with the exchange number filled in for `{n}`. */
const tn = (key: TextKey, n: number): string => t(key).replace('{n}', String(n));

/** Delete the selected route point; the player stays selected. */
function deleteSelectedPoint(): void {
  const { selected, spot } = designer();
  if (selected?.index === undefined) return;
  setPlay((p) => removeRoutePoint(p, selected.player, selected.index!, spot));
  select({ player: selected.player });
}

/** Delete/Backspace deletes the selected route point of a drawn play; typing fields keep their keys. */
export function useDeletePointShortcut(drawn: boolean): void {
  useEffect(() => {
    if (!drawn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as Element | null;
      if (el?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (designer().selected?.index === undefined) return;
      e.preventDefault();
      deleteSelectedPoint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawn]);
}

/** Draw mode: the selected player's route, and the play's exchanges. */
export function DrawPanel() {
  return (
    <>
      <SelectedPanel />
      <ExchangesPanel />
    </>
  );
}

/** Every exchange in order: type, passer, receiver; move up or down; delete. Edits are one undo step each. */
function ExchangesPanel() {
  const { play, spot } = useDesigner();
  const headingId = useId();
  const list = useMemo(() => [...play.exchanges].sort((a, b) => a.order - b.order), [play.exchanges]);
  const edit = (order: number, patch: Parameters<typeof updateExchange>[2]) => setPlay((p) => updateExchange(p, order, patch, spot));
  return (
    <section aria-labelledby={headingId} className="grid gap-3 border-b py-4">
      <GroupHeading><span id={headingId}>{t('designer.exchanges')}</span></GroupHeading>
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('designer.draw.noExchanges')}</p>
      ) : (
        <ol className="grid gap-3">
          {list.map((e, i) => (
            <li key={e.order} className="grid gap-2 rounded-md border p-2">
              <div className="flex items-center gap-1">
                <span className="mr-auto text-sm font-medium">{e.order}.</span>
                <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === 0}
                  aria-label={tn('designer.draw.exchange.up', e.order)} title={tn('designer.draw.exchange.up', e.order)}
                  onClick={() => setPlay((p) => moveExchangeOrder(p, e.order, e.order - 1))}>
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === list.length - 1}
                  aria-label={tn('designer.draw.exchange.down', e.order)} title={tn('designer.draw.exchange.down', e.order)}
                  onClick={() => setPlay((p) => moveExchangeOrder(p, e.order, e.order + 1))}>
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="size-8"
                  aria-label={tn('designer.draw.exchange.delete', e.order)} title={tn('designer.draw.exchange.delete', e.order)}
                  onClick={() => setPlay((p) => removeExchange(p, e.order))}>
                  <Trash2 />
                </Button>
              </div>
              <SelectField
                label={t('designer.draw.exchange.type')} ariaLabel={tn('designer.draw.exchange.typeLabel', e.order)}
                value={e.type} options={TYPE_OPTIONS} onChange={(v) => edit(e.order, { type: v as Exchange['type'] })}
              />
              <div className="grid grid-cols-2 gap-2">
                <SelectField
                  label={t('designer.draw.exchange.from')} ariaLabel={tn('designer.draw.exchange.fromLabel', e.order)}
                  value={e.from} options={FROM_OPTIONS} onChange={(v) => edit(e.order, { from: v as Id })}
                />
                <SelectField
                  label={t('designer.draw.exchange.to')} ariaLabel={tn('designer.draw.exchange.toLabel', e.order)}
                  value={e.to ?? ''} options={TO_OPTIONS} onChange={(v) => edit(e.order, { to: v === '' ? null : v as Id })}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Draw mode: edit the selected player's route (end, ball carrier, points). */
function SelectedPanel() {
  const { play, spot, selected } = useDesigner();
  const headingId = useId();
  const carrierId = useId();
  const endId = useId();
  const route = useMemo(() => (selected ? buildPaths(play, spot).routes[selected.player] : undefined), [play, spot, selected]);
  const player = selected?.player;
  const points = route ? route.points.length - 1 : 0;
  const inMotion = !!player && play.motion?.player === player;
  const motionPoints = inMotion ? play.motion!.path?.length ?? 0 : 0;

  return (
    <section aria-labelledby={headingId} className="grid gap-3 border-b py-4">
      <GroupHeading><span id={headingId}>{t('designer.draw.selected')}</span></GroupHeading>
      {!player ? (
        <p className="text-sm text-muted-foreground">{t('designer.draw.hint')}</p>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: `var(--player-${player.toLowerCase()})` }} aria-hidden />
            {player}
          </div>
          <div className="flex items-center gap-2">
            <span id={endId} className="text-xs font-medium text-muted-foreground">{t('designer.draw.end')}</span>
            <ToggleGroup
              type="single" variant="outline" size="sm" aria-labelledby={endId} disabled={!route}
              value={route?.end ?? ''} onValueChange={(v) => { if (v) setPlay((p) => setRouteEnd(p, player, v as 'arrow' | 'stop')); }}
            >
              {ENDS.map((e) => (
                <ToggleGroupItem key={e} value={e} className="px-2.5 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                  {t(`designer.draw.end.${e}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={carrierId} checked={!!route?.carrier} disabled={!route}
              onCheckedChange={(on) => setPlay((p) => setCarrier(p, player, on === true))}
            />
            <Label htmlFor={carrierId} className="text-sm font-normal">{t('designer.draw.carrier')}</Label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={points === 0}
              onClick={() => {
                setPlay((p) => removeRoutePoint(p, player, points, spot));
                if (selected?.index === points) select({ player }); // its point is gone
              }}>
              <Undo />{t('designer.draw.removeLast')}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={selected?.index === undefined || selected.index > points} onClick={deleteSelectedPoint}>
              <Trash2 />{t('designer.draw.deletePoint')}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={points === 0}
              onClick={() => { setPlay((p) => clearRoute(p, player)); select({ player }); }}>
              <Eraser />{t('designer.draw.clearRoute')}
            </Button>
          </div>
          {inMotion && (
            <div className="grid gap-2">
              <GroupHeading>{t('designer.draw.motion')}</GroupHeading>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={motionPoints === 0}
                  onClick={() => setPlay((p) => removeMotionPoint(p, motionPoints))}>
                  <Undo />{t('designer.draw.removeLastMotion')}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setPlay(clearMotion)}>
                  <Eraser />{t('designer.draw.clearMotion')}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
