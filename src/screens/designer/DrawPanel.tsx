import { useEffect, useId, useMemo } from 'react';
import { Eraser, Trash2, Undo } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { clearMotion, clearRoute, removeMotionPoint, removeRoutePoint, setCarrier, setRouteEnd } from '@/core/draw';
import { buildPaths } from '@/core/geometry';
import { t } from '@/i18n/en';
import { designer, select, setPlay, useDesigner } from '@/state/designer';
import { GroupHeading } from './controls';

const ENDS = ['arrow', 'stop'] as const;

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

/** Draw mode: edit the selected player's route (end, ball carrier, points). */
export function DrawPanel() {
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
              <span className="text-xs font-medium text-muted-foreground">{t('designer.draw.motion')}</span>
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
