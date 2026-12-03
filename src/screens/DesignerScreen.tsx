import { useId, useMemo } from 'react';
import { FilePlus2, FlipHorizontal2, PanelLeft, PanelRight, RotateCcw, Save } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { toast } from 'sonner';
import { Field } from '@/components/field/Field';
import { useSessionContext } from '@/components/SessionProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { isCustom, movePlayer, moveRoutePoint } from '@/core/edit';
import { buildPaths } from '@/core/geometry';
import { applyHotRule } from '@/core/hot';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { t, type TextKey } from '@/i18n/en';
import {
  flip, newPlay, resetRoutes, savePlay, setBlitz, setPlay, setSpot, useDesigner, type Blitz,
} from '@/state/designer';
import { CallBox } from './designer/CallBox';
import { NumberInput } from './designer/controls';
import { DetailsPanel } from './designer/DetailsPanel';
import { SetupPanel } from './designer/SetupPanel';

const BLITZ: Blitz[] = ['off', 'L', 'R', 'both'];
/** Below this width the side panels move into sheets, so the field gets the room. */
const WIDE = '(min-width: 1024px)';

function BlitzToggle() {
  const { blitz } = useDesigner();
  const labelId = useId();
  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="hidden text-xs text-muted-foreground sm:inline">{t('designer.blitz')}</span>
      <RadioGroupPrimitive.Root
        aria-labelledby={labelId} orientation="horizontal" value={blitz} onValueChange={(v) => setBlitz(v as Blitz)}
        className="inline-flex h-8 items-center rounded-md border bg-muted/50 p-0.5"
      >
        {BLITZ.map((b) => (
          <RadioGroupPrimitive.Item
            key={b} value={b}
            className="h-full rounded-[5px] px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-sm"
          >
            {t(`designer.blitz.${b}` as TextKey)}
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
    </div>
  );
}

function BallSpot() {
  const { spot } = useDesigner();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">{t('designer.ballSpot')}</label>
      <NumberInput id={id} min={1} max={49} step={0.5} value={spot} onCommit={(v) => setSpot(v!)} className="w-18" />
    </div>
  );
}

function PanelSheet({ side, title, description, icon, children }: { side: 'left' | 'right'; title: string; description: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" size="sm">{icon}{title}</Button>
      </SheetTrigger>
      <SheetContent side={side} className="w-[22rem] gap-0 sm:max-w-sm">
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto px-4 py-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

/** The field with the current play (or its blitz preview); drag players and route points to edit. */
function Stage() {
  const { play, spot, blitz } = useDesigner();
  const geometry = useMemo(() => {
    const shown = blitz === 'off' ? play : { ...play, assignments: applyHotRule(play, blitz) };
    return buildPaths(shown, spot);
  }, [play, spot, blitz]);
  const editable = blitz === 'off'; // dragging only edits the real play, never the blitz preview
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-2 px-3 pb-3">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <Field
          players={geometry.players} d={spot} geometry={geometry} progression={play.read.progression}
          onPointMove={editable ? (player, index, to) => setPlay((p) => moveRoutePoint(p, player, index, to, spot)) : undefined}
          onPlayerMove={editable ? (player, to) => setPlay((p) => movePlayer(p, player, to)) : undefined}
          className="h-full max-h-full w-full max-w-3xl overflow-hidden rounded-lg border shadow-sm"
        />
      </div>
      <p className="text-center text-xs text-muted-foreground">{t('designer.dragHint')}</p>
    </div>
  );
}

/** Designer (spec §2): play setup on the left, the field in the centre, details and advice on the right. */
export function DesignerScreen() {
  const session = useSessionContext();
  const { play } = useDesigner();
  const wide = useMediaQuery(WIDE);
  const custom = isCustom(play);

  const save = () => {
    const r = savePlay(session);
    if (r.ok) toast.success(`${t('designer.saved')} (${r.id})`);
    else toast.error(t('designer.readOnly'));
  };

  return (
    <section className="flex h-[calc(100svh-3rem)] min-h-[36rem] w-full min-w-0">
      {wide && (
        <aside aria-label={t('designer.setup')} className="w-72 shrink-0 overflow-y-auto border-r bg-muted/20 p-4 xl:w-80">
          <SetupPanel />
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start gap-2 px-3 pt-3">
          <CallBox />
          <div className="flex gap-2">
            <Button type="button" onClick={save} className="h-10"><Save />{t('designer.save')}</Button>
            <Button type="button" variant="outline" onClick={newPlay} className="h-10"><FilePlus2 />{t('designer.new')}</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
          {!wide && (
            <PanelSheet side="left" title={t('designer.setup')} description={t('designer.setupDescription')} icon={<PanelLeft />}>
              <SetupPanel />
            </PanelSheet>
          )}
          <Button type="button" variant="outline" size="sm" onClick={flip}><FlipHorizontal2 />{t('designer.flip')}</Button>
          <Button type="button" variant="outline" size="sm" onClick={resetRoutes}><RotateCcw />{t('designer.reset')}</Button>
          <BlitzToggle />
          <BallSpot />
          {custom && <Badge variant="secondary">{t('designer.custom')}</Badge>}
          {!wide && (
            <div className="ml-auto">
              <PanelSheet side="right" title={t('designer.details')} description={t('designer.detailsDescription')} icon={<PanelRight />}>
                <DetailsPanel />
              </PanelSheet>
            </div>
          )}
        </div>
        <Stage />
      </div>

      {wide && (
        <aside aria-label={t('designer.details')} className="w-80 shrink-0 overflow-y-auto border-l px-4 xl:w-96">
          <DetailsPanel />
        </aside>
      )}
    </section>
  );
}
