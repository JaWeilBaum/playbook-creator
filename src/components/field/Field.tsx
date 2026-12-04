import { memo, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent, type SVGProps } from 'react';
import { fieldBounds, noRunZones } from '@/core/field';
import {
  defenderTriangle, endZones, exchangeLabel, exchangeText, fieldView, pathD, routeEnd, screenToField, starAt, yardLines, zigzag,
} from '@/core/fieldDraw';
import type { PlayGeometry } from '@/core/geometry';
import { t } from '@/i18n/en';
import { cn } from '@/lib/utils';
import type { DefPlayer, Exchange, Id, Players, Pt } from '@/types';

/**
 * Declarative field diagram (React port of the old imperative `renderField`).
 * The SVG is in yard units; a field y (downfield = +) is drawn at -y. Colours come from the theme tokens.
 */
export interface FieldProps {
  players: Players;
  /** Yards from the ball to the attacked goal line. */
  d: number;
  geometry?: PlayGeometry;
  /** Defense: triangles with labels, zones as dashed boxes, man coverage as dotted lines; swap players drawn as ghosts. */
  defense?: { players: DefPlayer[]; swap?: DefPlayer[] };
  /** QB progression, drawn as numbered stars at the end of each route. */
  progression?: Id[];
  /** Called while a route point handle is dragged; `to` is in field yards. */
  onPointMove?: (player: Id, index: number, to: Pt) => void;
  /** Called while a motion point handle is dragged (handles drawn only when given); `index` counts from 1 (0 is the set position). */
  onMotionPointMove?: (index: number, to: Pt) => void;
  /** A tap on a motion point handle; `at` is where it was tapped, in field yards. */
  onMotionPointTap?: (index: number, at: Pt) => void;
  /** Called while an exchange marker is dragged (markers are draggable only when given); `to` is in field yards. */
  onExchangeMove?: (order: number, to: Pt) => void;
  /** Called while a player circle (C, X, Y, Z; Q only with `lockQ={false}`) is dragged; `to` is in field yards. */
  onPlayerMove?: (player: Id, to: Pt) => void;
  /** Called when a drag of any handle starts (pointer down). */
  onDragStart?: () => void;
  /** Called when that drag ends (pointer up or cancel, or its handle stops being draggable). */
  onDragEnd?: () => void;
  /** A tap (press and release with less than 0.3 yd movement) on the empty field; `to` is in field yards. */
  onFieldTap?: (to: Pt) => void;
  /** A tap on a player circle (any player, Q too). */
  onPlayerTap?: (id: Id) => void;
  /** A tap on a route point handle; `to` is where it was tapped, in field yards. */
  onPointTap?: (player: Id, index: number, to: Pt) => void;
  /** The selected player gets a ring; a selected route point's handle is filled. */
  selected?: { player: Id; index?: number };
  /** The QB circle stays put (default). Drawn plays pass `false`, so the QB can be moved too. */
  lockQ?: boolean;
  /** No handles and no dragging (thumbnails, print, read-only playbooks). */
  readOnly?: boolean;
  /** Classes for the <svg>, e.g. size (`w-full max-w-xl`, `h-24`). */
  className?: string;
  /** Accessible name; defaults to "Field diagram". */
  label?: string;
}

const IDS: Id[] = ['Q', 'C', 'X', 'Y', 'Z'];
const playerColour = (id: Id) => `var(--player-${id.toLowerCase()})`;
const DEF_COLOUR: Record<DefPlayer['job'], string> = {
  blitz: 'var(--defense-blitz)', man: 'var(--defense-man)', zone: 'var(--defense-zone)', spy: 'var(--defense-spy)',
};

const samePoints = (a: Pt[], b: Pt[]) => a === b || (a.length === b.length && a.every((p, i) => p.x === b[i]!.x && p.y === b[i]!.y));

interface RouteProps { id: Id; points: Pt[]; end: 'arrow' | 'stop'; dashed?: boolean; carrier?: boolean }

/** One route line with its end. Memoised by point values, so dragging one route doesn't redraw the others. */
const Route = memo(function Route({ id, points, end, dashed, carrier }: RouteProps) {
  const colour = playerColour(id);
  const d = useMemo(() => pathD(carrier ? zigzag(points) : points), [points, carrier]);
  const tip = dashed ? undefined : routeEnd(points, end);
  return (
    <>
      <path d={d} fill="none" stroke={colour} strokeWidth={0.22} strokeLinejoin="round" strokeDasharray={dashed ? '0.6 0.5' : undefined} data-route={id} />
      {tip?.kind === 'arrow' && <polygon points={tip.points} fill={colour} data-end="arrow" />}
      {tip?.kind === 'stop' && <line x1={tip.x1} y1={tip.y1} x2={tip.x2} y2={tip.y2} stroke={colour} strokeWidth={0.28} data-end="stop" />}
    </>
  );
}, (a, b) => a.id === b.id && a.end === b.end && a.dashed === b.dashed && a.carrier === b.carrier && samePoints(a.points, b.points));

/** Turf, end zones, no-run zones and yard lines: only depends on the ball spot. */
const Turf = memo(function Turf({ d }: { d: number }) {
  const b = fieldBounds(d);
  const z = noRunZones(d);
  const band = (y0: number, y1: number, fill: string, key?: string) =>
    <rect key={key} x={-b.halfWidth} y={-y1} width={b.halfWidth * 2} height={y1 - y0} fill={fill} />;
  const hline = (y: number, stroke: string, w: number, extra?: Record<string, unknown>) =>
    <line key={`${stroke}${y}`} x1={-b.halfWidth} x2={b.halfWidth} y1={-y} y2={-y} stroke={stroke} strokeWidth={w} {...extra} />;
  return (
    <>
      {band(b.yMin, b.yMax, 'var(--field-turf)')}
      {endZones(d).map(([y0, y1]) => band(y0, y1, 'var(--field-endzone)', `ez${y0}`))}
      {band(z.attacked[0], z.attacked[1], 'var(--field-no-run)')}
      {band(z.own[0], z.own[1], 'var(--field-no-run-own)')}
      {yardLines(d).map((l) => hline(l.y, 'var(--field-line)', l.width))}
      {hline(d, 'var(--field-goal-line)', 0.2)}
      {hline(d - 50, 'var(--field-goal-line)', 0.2)}
      {hline(0, 'var(--field-los)', 0.12, { strokeDasharray: '0.5 0.4', 'data-los': '' })}
    </>
  );
});

function Defenders({ defenders, offense, ghost }: { defenders: DefPlayer[]; offense: Players; ghost: boolean }) {
  return defenders.map((d, i) => {
    const colour = DEF_COLOUR[d.job];
    const target = !ghost && d.manTarget ? offense[d.manTarget] : undefined;
    return (
      <g key={`${ghost ? 'g' : 'd'}${i}`}>
        {!ghost && d.zone && (
          <rect
            x={d.zone[0].x} y={-d.zone[1].y} width={d.zone[1].x - d.zone[0].x} height={d.zone[1].y - d.zone[0].y}
            fill={colour} fillOpacity={0.06} stroke={colour} strokeOpacity={0.4} strokeWidth={0.08} strokeDasharray="0.5 0.4" data-zone={d.label}
          />
        )}
        {target && (
          <line x1={d.at.x} y1={-d.at.y} x2={target.x} y2={-target.y} stroke={colour} strokeWidth={0.12} strokeDasharray="0.25 0.35" data-man={d.label} />
        )}
        <g data-defender={d.label} opacity={ghost ? 0.45 : 1}>
          <polygon points={defenderTriangle(d.at)} fill={ghost ? 'none' : colour} stroke={colour} strokeWidth={0.15} strokeDasharray={ghost ? '0.4 0.3' : undefined} />
          <text x={d.at.x} y={-d.at.y - 1.35} textAnchor="middle" fontSize={0.95} fontWeight={700} fill={colour}>{d.label}</text>
        </g>
      </g>
    );
  });
}

/** An exchange: a disc with the type's letter and the exchange text as tooltip. Press handlers make it draggable. */
function ExchangeMarker({ exchange: e, handlers }: { exchange: Exchange; handlers?: SVGProps<SVGGElement> }) {
  return (
    <g data-exchange={e.order} {...handlers}>
      <circle cx={e.at.x} cy={-e.at.y} r={0.75} fill="var(--background)" stroke="var(--foreground)" strokeWidth={0.12} />
      <text x={e.at.x} y={-e.at.y + 0.33} textAnchor="middle" fontSize={0.95} fontWeight={700} fill="var(--foreground)" pointerEvents="none">{exchangeLabel(e.type)}</text>
      <title>{exchangeText(e)}</title>
    </g>
  );
}

/** Moving less than this (yards) between press and release is a tap, not a drag. */
const TAP_SLOP = 0.3;

/**
 * A pressed element: a player (no index), a route point (index), a motion point (motion, index),
 * an exchange marker (exchange = its order), or the empty field (none).
 */
interface Target {
  player?: Id;
  index?: number;
  motion?: boolean;
  exchange?: number;
}
interface Press extends Target {
  pointerId: number;
  /** Where the press started (field yards); unknown without a screen matrix. */
  start?: Pt;
  /** Moved at least TAP_SLOP: a drag, no tap. */
  moved: boolean;
  /** onDragStart was called, so onDragEnd is owed. */
  dragging: boolean;
}

export function Field(props: FieldProps) {
  const { players, d, geometry, defense, progression, readOnly, className, label, selected, lockQ = true } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const press = useRef<Press | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const view = fieldView(d);

  const canMovePoints = !readOnly && !!props.onPointMove;
  const canMovePlayers = !readOnly && !!props.onPlayerMove;
  const canMoveMotion = !readOnly && !!props.onMotionPointMove;
  const canMoveExchanges = !readOnly && !!props.onExchangeMove && !!geometry;
  const fieldTap = !readOnly ? props.onFieldTap : undefined;

  /** Removes the window listeners of the current press. */
  const detach = useRef<(() => void) | null>(null);

  /** Forget the press (never a tap); an open drag gets its onDragEnd. */
  const finish = () => {
    const cur = press.current;
    press.current = null;
    detach.current?.();
    detach.current = null;
    if (cur?.dragging) latest.current.onDragEnd?.();
  };

  // Can the pressed element still be pressed? If not (tool change, blitz preview, undo out of Draw), the press ends,
  // so it can't block later presses. A drag also needs its handle to stay draggable.
  const fieldTapOn = !!fieldTap;
  const playerTapOn = !readOnly && !!props.onPlayerTap;
  // The exchange orders, as one string, so the effect also runs when the pressed marker's exchange goes away.
  const exchangeOrders = geometry?.exchanges.map((e) => e.order).join(',') ?? '';
  useEffect(() => {
    const cur = press.current;
    if (!cur) return;
    const ok = cur.exchange !== undefined ? canMoveExchanges && exchangeOrders.split(',').includes(String(cur.exchange))
      : cur.motion ? canMoveMotion
      : cur.player === undefined ? fieldTapOn
        : cur.index !== undefined ? canMovePoints
          : cur.dragging ? canMovePlayers : playerTapOn;
    if (!ok) finish();
  }, [canMoveExchanges, canMoveMotion, canMovePlayers, canMovePoints, exchangeOrders, fieldTapOn, playerTapOn]);
  useEffect(() => finish, []);

  const toField = (x: number, y: number): Pt | undefined => {
    const ctm = svgRef.current?.getScreenCTM();
    return ctm ? screenToField(ctm.inverse(), x, y) : undefined;
  };

  // Handlers are rebuilt every render, so a press always reports to the current callbacks.
  // Pointer capture keeps move/up events on the pressed element, even off the field; React keeps that element across re-renders.
  const pressHandlers = (target: Target, movable: boolean) => {
    const mine = (e: ReactPointerEvent<SVGElement>) => {
      const cur = press.current;
      return cur && cur.pointerId === e.pointerId && cur.player === target.player && cur.index === target.index && !!cur.motion === !!target.motion
        && cur.exchange === target.exchange
        ? cur : null;
    };
    return {
      onPointerDown: (e: ReactPointerEvent<SVGElement>) => {
        e.preventDefault();
        if (press.current) return; // one pointer at a time: a second finger starts nothing
        e.currentTarget.setPointerCapture(e.pointerId);
        press.current = { ...target, pointerId: e.pointerId, start: toField(e.clientX, e.clientY), moved: false, dragging: movable };
        // If the pressed element goes away, its pointerup goes elsewhere: the window still ends the press (React's handler runs first).
        const pointerId = e.pointerId;
        const onWindow = (ev: PointerEvent) => { if (ev.pointerId === pointerId && press.current?.pointerId === pointerId) finish(); };
        window.addEventListener('pointerup', onWindow);
        window.addEventListener('pointercancel', onWindow);
        detach.current = () => {
          window.removeEventListener('pointerup', onWindow);
          window.removeEventListener('pointercancel', onWindow);
        };
        if (movable) props.onDragStart?.();
      },
      onPointerMove: (e: ReactPointerEvent<SVGElement>) => {
        const cur = mine(e);
        if (!cur) return;
        const to = toField(e.clientX, e.clientY);
        if (!to) return;
        if (!cur.moved && (!cur.start || Math.hypot(to.x - cur.start.x, to.y - cur.start.y) >= TAP_SLOP)) cur.moved = true;
        if (!cur.moved || !cur.dragging) return;
        if (target.exchange !== undefined) props.onExchangeMove?.(target.exchange, to);
        else if (target.motion) props.onMotionPointMove?.(target.index!, to);
        else if (target.player !== undefined) {
          if (target.index === undefined) props.onPlayerMove?.(target.player, to);
          else props.onPointMove?.(target.player, target.index, to);
        }
      },
      onPointerUp: (e: ReactPointerEvent<SVGElement>) => {
        const cur = mine(e);
        if (!cur) return;
        release(e);
        finish();
        if (cur.moved || target.exchange !== undefined) return;
        if (target.motion) { if (cur.start) props.onMotionPointTap?.(target.index!, cur.start); }
        else if (target.player === undefined) { if (cur.start) props.onFieldTap?.(cur.start); }
        else if (target.index === undefined) props.onPlayerTap?.(target.player);
        else if (cur.start) props.onPointTap?.(target.player, target.index, cur.start);
      },
      onPointerCancel: (e: ReactPointerEvent<SVGElement>) => { if (mine(e)) { release(e); finish(); } },
      onLostPointerCapture: (e: ReactPointerEvent<SVGElement>) => { if (mine(e)) finish(); },
      style: { cursor: movable ? 'grab' : 'pointer', touchAction: 'none' } as const,
    };
  };
  const release = (e: ReactPointerEvent<SVGElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const playerHandlers = (id: Id) => {
    const movable = canMovePlayers && !(lockQ && id === 'Q');
    return movable || (!readOnly && props.onPlayerTap) ? pressHandlers({ player: id }, movable) : {};
  };

  return (
    <svg
      ref={svgRef}
      viewBox={view.viewBox}
      className={cn('block select-none', className)}
      data-field=""
      role="img"
      aria-label={label ?? t('field.label')}
    >
      <Turf d={d} />
      {/* Taps on the empty field land here; routes let them through, players and handles sit on top. */}
      {fieldTap && (
        <rect x={view.x} y={view.y} width={view.width} height={view.height} fill="transparent" data-field-hit="" {...pressHandlers({}, false)} />
      )}

      {geometry && (
        <g pointerEvents={fieldTap ? 'none' : undefined}>
          {geometry.motion && <Route id={geometry.motion.player} points={geometry.motion.path} end="arrow" dashed />}
          {IDS.map((id) => {
            const r = geometry.routes[id];
            if (!r) return null;
            return (
              <g key={id}>
                <Route id={id} points={r.points} end={r.end} carrier={r.carrier} />
                {r.branches?.map((b) => {
                  const last = b.points[b.points.length - 1]!;
                  return (
                    <g key={b.label}>
                      <Route id={id} points={b.points} end="arrow" dashed />
                      <text x={last.x + 0.6} y={-last.y - 0.2} fontSize={0.95} fill={playerColour(id)} data-branch={b.label}>{b.label}</text>
                    </g>
                  );
                })}
              </g>
            );
          })}
          {!canMoveExchanges && geometry.exchanges.map((e) => <ExchangeMarker key={e.order} exchange={e} />)}
          {progression?.map((id, i) => {
            const last = geometry.routes[id]?.points.at(-1);
            if (!last) return null;
            const at = starAt(last);
            return <text key={id} x={at.x} y={at.y} fontSize={1.6} fontWeight={700} fill="var(--field-star)" data-star={i + 1}>{`★${i + 1}`}</text>;
          })}
        </g>
      )}

      {defense?.swap && <Defenders defenders={defense.swap} offense={players} ghost />}
      {defense && <Defenders defenders={defense.players} offense={players} ghost={false} />}

      {/* Draggable exchange markers sit above the field hit area, routes and defenders, but below players and handles,
          so a player or route point under a marker still gets the press (handoffs sit on Q or the carrier). */}
      {geometry && canMoveExchanges && geometry.exchanges.map((e) => (
        <ExchangeMarker key={e.order} exchange={e} handlers={pressHandlers({ exchange: e.order }, true)} />
      ))}

      {IDS.map((id) => {
        const p = players[id];
        return (
          <g key={id} data-player={id}>
            {selected?.player === id && selected.index === undefined && (
              <circle cx={p.x} cy={-p.y} r={1.35} fill="none" stroke="var(--foreground)" strokeWidth={0.18} pointerEvents="none" data-selected="" />
            )}
            <circle
              cx={p.x} cy={-p.y} r={0.9} fill={playerColour(id)} stroke="var(--field-turf)" strokeWidth={0.12}
              {...playerHandlers(id)}
            />
            <text x={p.x} y={-p.y + 0.38} textAnchor="middle" fontSize={1.1} fontWeight={700} fill="var(--player-ink)" pointerEvents="none">{id}</text>
          </g>
        );
      })}

      {geometry && canMovePoints && IDS.map((id) => geometry.routes[id]?.points.map((q, i) => {
        if (i === 0) return null;
        const on = selected?.player === id && selected.index === i;
        return (
          <circle
            key={`${id}-${i}`}
            className="handle"
            cx={q.x} cy={-q.y} r={0.8}
            fill={playerColour(id)} fillOpacity={on ? 1 : 0.25} stroke={playerColour(id)} strokeWidth={0.1}
            data-player={id} data-index={i} data-selected={on ? '' : undefined}
            {...pressHandlers({ player: id, index: i }, true)}
          />
        );
      }))}

      {/* Motion handles: like route handles, with a dashed outline. Path index 0 is the set position. */}
      {geometry?.motion && canMoveMotion && geometry.motion.path.map((q, i) => i === 0 ? null : (
        <circle
          key={`motion-${i}`}
          className="motion-handle"
          cx={q.x} cy={-q.y} r={0.8}
          fill={playerColour(geometry.motion!.player)} fillOpacity={0.25} stroke={playerColour(geometry.motion!.player)} strokeWidth={0.1} strokeDasharray="0.3 0.2"
          data-motion-index={i}
          {...pressHandlers({ motion: true, index: i }, true)}
        />
      ))}
    </svg>
  );
}
