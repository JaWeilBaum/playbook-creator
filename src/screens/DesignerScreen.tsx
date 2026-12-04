import { useEffect, useId, useMemo, type ReactNode } from 'react';
import { FilePlus2, FlipHorizontal2, Goal, PanelLeft, PanelRight, Redo2, RotateCcw, Save, Undo2 } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { toast } from 'sonner';
import { Field } from '@/components/field/Field';
import { useSessionContext } from '@/components/SessionProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { addExchange, appendMotionPoint, appendRoutePoint, moveMotionPoint, updateExchange } from '@/core/draw';
import { isCustom, movePlayer, moveRoutePoint } from '@/core/edit';
import { fieldView } from '@/core/fieldDraw';
import { buildPaths } from '@/core/geometry';
import { isDrawn } from '@/core/play';
import { applyHotRule } from '@/core/hot';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { t, type TextKey } from '@/i18n/en';
import type { Id, Pt } from '@/types';
import {
  beginEdit, designer, endEdit, flip, newPlay, redo, resetRoutes, savePlay, select, setBlitz, setPlay, setSpot, setTool, undo, useDesigner,
  type Blitz, type Tool,
} from '@/state/designer';
import { CallBox } from './designer/CallBox';
import { NameBox } from './designer/NameBox';
import { NumberInput } from './designer/controls';
import { DetailsPanel } from './designer/DetailsPanel';
import { DrawPanel, useDeletePointShortcut } from './designer/DrawPanel';
import { SetupPanel } from './designer/SetupPanel';

const BLITZ: Blitz[] = ['off', 'L', 'R', 'both'];
const TOOLS: Tool[] = ['move', 'route', 'motion', 'exchange'];
/** The hint under the field for each tool. */
const HINTS: Record<Tool, TextKey> = {
  move: 'designer.dragHint', route: 'designer.routeHint', motion: 'designer.motionHint', exchange: 'designer.exchangeHint',
};
/** Below this width the side panels move into sheets, so the field gets the room. */
const WIDE = '(min-width: 1024px)';

function BlitzToggle() {
  const { blitz } = useDesigner();
  const labelId = useId();
  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="hidden text-xs whitespace-nowrap text-muted-foreground @3xl:inline">{t('designer.blitz')}</span>
      <ToggleGroup
        type="single" variant="outline" size="sm" aria-labelledby={labelId} title={t('designer.blitz')}
        value={blitz} onValueChange={(v) => { if (v) setBlitz(v as Blitz); }}
      >
        {BLITZ.map((b) => (
          <ToggleGroupItem key={b} value={b} className="px-2.5 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
            {t(`designer.blitz.${b}` as TextKey)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** Draw mode: what a tap or drag on the field does. */
function ToolToggle() {
  const { tool } = useDesigner();
  const labelId = useId();
  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="hidden text-xs whitespace-nowrap text-muted-foreground @3xl:inline">{t('designer.tool')}</span>
      <ToggleGroup
        type="single" variant="outline" size="sm" aria-labelledby={labelId} title={t('designer.tool')}
        value={tool} onValueChange={(v) => { if (v) setTool(v as Tool); }}
      >
        {TOOLS.map((k) => (
          <ToggleGroupItem key={k} value={k} className="px-2.5 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
            {t(`designer.tool.${k}` as TextKey)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes; typing fields keep their own undo. */
function useUndoShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const el = e.target as Element | null;
      if (el?.closest?.('input, textarea, [contenteditable]:not([contenteditable="false"])')) return;
      if (e.key.toLowerCase() !== 'z') return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function BallSpot() {
  const { spot } = useDesigner();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs whitespace-nowrap text-muted-foreground">
        <Goal className="size-4 @3xl:hidden" aria-hidden />
        <span className="hidden @3xl:inline">{t('designer.ballSpot')}</span>
      </label>
      <NumberInput
        id={id} min={1} max={49} step={0.5} value={spot} onCommit={(v) => setSpot(v!)} className="w-18"
        aria-label={t('designer.ballSpot')} title={t('designer.ballSpot')}
      />
    </div>
  );
}

function PanelSheet({ side, title, description, icon, children }: { side: 'left' | 'right'; title: string; description: string; icon: ReactNode; children: ReactNode }) {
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
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

/** The field with the current play (or its blitz preview); drag players and route points to edit. A drawn play can move its QB too. */
function Stage({ custom, drawn }: { custom: boolean; drawn: boolean }) {
  const { play, spot, blitz, tool: chosen, selected } = useDesigner();
  const geometry = useMemo(() => {
    const shown = blitz === 'off' ? play : { ...play, assignments: applyHotRule(play, blitz) };
    return buildPaths(shown, spot);
  }, [play, spot, blitz]);
  const view = fieldView(spot);
  const editable = drawn || blitz === 'off'; // dragging only edits the real play, never the blitz preview; a drawn play has none
  const tool: Tool = drawn ? chosen : 'move'; // tools only apply to drawn plays
  const move = editable && tool === 'move';
  const route = editable && tool === 'route';
  const motion = editable && tool === 'motion';
  const exchange = editable && tool === 'exchange';
  // Exchange tool: a tap on the field adds an exchange there, from the selected player (Q when none is selected).
  const addExchangeAt = (at: Pt) => setPlay((p) => addExchange(p, at, designer().selected?.player ?? 'Q', spot));
  const appendPoint = (to: Pt) => {
    const sel = designer().selected;
    if (sel) setPlay((p) => appendRoutePoint(p, sel.player, to, spot));
  };
  // Handles sit above the field: a tap on the selected route's handle adds a point there; another route's handle picks its player.
  const routePointTap = (player: Id, _index: number, to: Pt) => {
    if (designer().selected?.player === player) appendPoint(to);
    else select({ player });
  };
  // Motion tool: C cannot go in motion, so a tap on C changes nothing.
  const motionPlayerTap = (player: Id) => { if (player !== 'C') select({ player }); };
  const appendMotion = (to: Pt) => {
    const sel = designer().selected;
    if (sel) setPlay((p) => appendMotionPoint(p, sel.player, to));
  };
  // A tap on a motion handle extends the selected motion there; otherwise it picks the player in motion.
  const motionPointTap = (_index: number, at: Pt) => {
    const mover = designer().play.motion?.player;
    if (!mover) return;
    if (designer().selected?.player === mover) appendMotion(at);
    else select({ player: mover });
  };
  const hint = HINTS[tool];
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-2 px-3 pb-3">
      {/* As large as fits, keeping the field's aspect ratio. */}
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div className="relative" style={{ width: `min(100cqw, calc(100cqh * ${view.width / view.height}))` }}>
          <Field
            players={geometry.players} d={spot} geometry={geometry} progression={play.read.progression}
            onPointMove={move || route ? (player, index, to) => setPlay((p) => moveRoutePoint(p, player, index, to, spot)) : undefined}
            onMotionPointMove={(move && drawn) || motion ? (index, to) => setPlay((p) => moveMotionPoint(p, index, to)) : undefined}
            onMotionPointTap={motion ? motionPointTap : undefined}
            onExchangeMove={(move && drawn) || exchange ? (order, at) => setPlay((p) => updateExchange(p, order, { at }, spot)) : undefined}
            onPlayerMove={move ? (player, to) => setPlay((p) => movePlayer(p, player, to)) : undefined}
            onPointTap={move && drawn ? (player, index) => select({ player, index }) : route ? routePointTap : undefined}
            onPlayerTap={route || exchange ? (player) => select({ player }) : motion ? motionPlayerTap : undefined}
            onFieldTap={route ? appendPoint : motion ? appendMotion : exchange ? addExchangeAt : move && drawn ? () => select(undefined) : undefined}
            selected={drawn ? selected : undefined}
            onDragStart={beginEdit} onDragEnd={endEdit} lockQ={!drawn}
            className="h-auto w-full rounded-lg border shadow-sm"
          />
          {(custom || drawn) && (
            <Badge variant="outline" className="absolute top-2 left-2 bg-background/90 shadow-sm backdrop-blur">{t(drawn ? 'designer.drawn' : 'designer.custom')}</Badge>
          )}
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground">{t(hint)}</p>
    </div>
  );
}

/** Designer (spec §2): play setup on the left, the field in the centre, details and advice on the right. */
export function DesignerScreen() {
  const session = useSessionContext();
  const { play, canUndo, canRedo } = useDesigner();
  const wide = useMediaQuery(WIDE);
  const drawn = isDrawn(play);
  useUndoShortcuts();
  useDeletePointShortcut(drawn);

  const save = () => {
    const r = savePlay(session);
    if (r.ok) toast.success(`${t('designer.saved')} (${r.id})`);
    else toast.error(t('designer.readOnly'));
  };

  return (
    <section className="flex h-[calc(100svh-3rem)] min-h-[36rem] w-full min-w-0">
      {wide && (
        <aside aria-label={t('designer.setup')} className="w-64 shrink-0 overflow-y-auto border-r bg-muted/20 p-4 xl:w-72">
          <SetupPanel />
        </aside>
      )}

      <div className="@container flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-2 px-3 pt-3">
          {drawn ? <NameBox /> : <CallBox />}
          <Button type="button" onClick={save} className="h-10" aria-label={t('designer.save')} title={t('designer.save')}>
            <Save /><span className="hidden @2xl:inline">{t('designer.save')}</span>
          </Button>
          <Button type="button" variant="outline" onClick={newPlay} className="h-10" aria-label={t('designer.new')} title={t('designer.new')}>
            <FilePlus2 /><span className="hidden @2xl:inline">{t('designer.new')}</span>
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-3 pb-2">
          {!wide && (
            <PanelSheet side="left" title={t('designer.setup')} description={t('designer.setupDescription')} icon={<PanelLeft />}>
              <SetupPanel />
            </PanelSheet>
          )}
          <Button type="button" variant="outline" size="sm" onClick={flip} aria-label={t('designer.flip')} title={t('designer.flip')}>
            <FlipHorizontal2 /><span className="hidden @xl:inline">{t('designer.flip')}</span>
          </Button>
          {!drawn && (
            <Button type="button" variant="outline" size="sm" onClick={resetRoutes} aria-label={t('designer.reset')} title={t('designer.reset')}>
              <RotateCcw /><span className="hidden @xl:inline">{t('designer.reset')}</span>
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={undo} disabled={!canUndo} aria-label={t('designer.undo')} title={t('designer.undo')}>
            <Undo2 />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={redo} disabled={!canRedo} aria-label={t('designer.redo')} title={t('designer.redo')}>
            <Redo2 />
          </Button>
          {drawn ? <ToolToggle /> : <BlitzToggle />}
          <BallSpot />
          {!wide && (
            <div className="ml-auto">
              <PanelSheet side="right" title={t('designer.details')} description={t('designer.detailsDescription')} icon={<PanelRight />}>
                {drawn && <DrawPanel />}
                <DetailsPanel />
              </PanelSheet>
            </div>
          )}
        </div>
        <Stage custom={isCustom(play)} drawn={drawn} />
      </div>

      {wide && (
        <aside aria-label={t('designer.details')} className="w-72 shrink-0 overflow-y-auto border-l px-4 xl:w-80 2xl:w-96">
          {drawn && <DrawPanel />}
          <DetailsPanel />
        </aside>
      )}
    </section>
  );
}
