import { clampBehindLine, clampRoutePoint } from './edit';
import { buildPaths } from './geometry';
import { isDrawn, playCall } from './play';
import { isCarrierRoute } from './runs';
import type { Assignment, Exchange, Id, Play, Pt } from '../types';

/**
 * Freeze a generated play (concept, digits, run) into a drawn play that looks the same:
 * explicit alignment, custom route points and a drawn motion path. `d` = yards to the goal line.
 * Choice branches are dropped; `routeId` stays as a hint. A drawn play is returned unchanged.
 */
export function freezePlay(play: Play, d = 25): Play {
  if (isDrawn(play)) return play;
  const g = buildPaths(play, d);
  const assignments = play.assignments.map((a): Assignment => {
    const { depth: _d, flip: _f, custom: _c, end: _e, carrier: _k, ...keep } = a;
    const r = g.routes[a.player];
    // No drawn route: keep just the player (and note), so a stale routeId can't draw a route later.
    if (!r) return a.note === undefined ? { player: a.player } : { player: a.player, note: a.note };
    const out: Assignment = { ...keep, custom: r.points.slice(1), end: r.end };
    // Omit `carrier` when false, unless the routeId would otherwise make it a carrier.
    if (r.carrier || isCarrierRoute(a.routeId)) out.carrier = r.carrier;
    return out;
  });
  const out: Play = {
    ...play,
    name: playCall(play),
    source: { kind: 'custom' },
    tags: [],
    alignment: { ...g.players },
    assignments,
  };
  if (g.motion) out.motion = { type: 'Custom', player: g.motion.player, path: g.motion.path.slice(1) };
  return out;
}

/** Just the player (and note): no route is drawn, and no routeId is left to regenerate one. */
const bare = (a: Assignment): Assignment => (a.note === undefined ? { player: a.player } : { player: a.player, note: a.note });

const withAssignment = (play: Play, player: Id, fn: (a: Assignment) => Assignment): Play => {
  if (!play.assignments.some((a) => a.player === player)) return play;
  return { ...play, assignments: play.assignments.map((a) => (a.player === player ? fn(a) : a)) };
};

/** The route's points after the start, as drawn now (custom points, or the generated route frozen). */
const routePoints = (play: Play, player: Id, d: number): Pt[] => {
  const a = play.assignments.find((x) => x.player === player);
  return (a?.custom ?? buildPaths(play, d).routes[player]?.points.slice(1) ?? []).map((p) => ({ ...p }));
};

/** Add a point at the end of a player's route (clamped like `moveRoutePoint`). Creates the assignment if missing. */
export function appendRoutePoint(play: Play, player: Id, to: Pt, d = 25): Play {
  const pt = clampRoutePoint(to, d);
  if (!play.assignments.some((a) => a.player === player)) {
    return { ...play, assignments: [...play.assignments, { player, custom: [pt], end: 'arrow' }] };
  }
  const custom = [...routePoints(play, player, d), pt];
  return withAssignment(play, player, (a) => ({ ...a, custom }));
}

/** Remove one route point. `index` counts from 1 (0 is the start). Removing the last point leaves no route. */
export function removeRoutePoint(play: Play, player: Id, index: number, d = 25): Play {
  const points = routePoints(play, player, d);
  if (!Number.isInteger(index) || index < 1 || index > points.length) return play;
  const custom = points.filter((_, i) => i !== index - 1);
  return withAssignment(play, player, (a) => (custom.length ? { ...a, custom } : bare(a)));
}

/** Erase a player's route: just the player (and note) is left. */
export function clearRoute(play: Play, player: Id): Play {
  return withAssignment(play, player, bare);
}

/** Arrow or stop at the end of the route. */
export function setRouteEnd(play: Play, player: Id, end: 'arrow' | 'stop'): Play {
  return withAssignment(play, player, (a) => ({ ...a, end }));
}

/**
 * Mark the route as the ball carrier's (drawn zig-zag), or not. Off removes the key,
 * unless the routeId is a run route that would turn it back on: then `carrier: false` is kept.
 */
export function setCarrier(play: Play, player: Id, on: boolean): Play {
  return withAssignment(play, player, ({ carrier: _c, ...rest }) =>
    on ? { ...rest, carrier: true } : isCarrierRoute(rest.routeId) ? { ...rest, carrier: false } : rest,
  );
}

/** A play without its motion. */
const noMotion = ({ motion: _m, ...rest }: Play): Play => rest;

/** The drawn motion path (points after the set position), or undefined for no motion or a preset one. */
const motionPath = (play: Play): Pt[] | undefined => (play.motion?.type === 'Custom' ? play.motion.path : undefined);

/**
 * Add a point to a player's drawn motion (clamped behind the line: x within ±12, −8 ≤ y ≤ 0).
 * The same player's motion grows; any other motion (another player's, or a preset) is replaced. C cannot move.
 */
export function appendMotionPoint(play: Play, player: Id, to: Pt): Play {
  if (player === 'C') return play;
  const pt = clampBehindLine(to);
  const path = motionPath(play);
  const keep = path && play.motion!.player === player ? path : [];
  return { ...play, motion: { type: 'Custom', player, path: [...keep, pt] } };
}

/** Move one motion point. `index` counts from 1 (0 is the set position). */
export function moveMotionPoint(play: Play, index: number, to: Pt): Play {
  const path = motionPath(play);
  if (!path || !Number.isInteger(index) || index < 1 || index > path.length) return play;
  const next = path.map((p, i) => (i === index - 1 ? clampBehindLine(to) : { ...p }));
  return { ...play, motion: { ...play.motion!, path: next } };
}

/** Remove one motion point. `index` counts from 1. Removing the last point removes the motion. */
export function removeMotionPoint(play: Play, index: number): Play {
  const path = motionPath(play);
  if (!path || !Number.isInteger(index) || index < 1 || index > path.length) return play;
  const next = path.filter((_, i) => i !== index - 1);
  return next.length ? { ...play, motion: { ...play.motion!, path: next } } : noMotion(play);
}

/** Remove the motion (drawn or preset). */
export function clearMotion(play: Play): Play {
  return play.motion ? noMotion(play) : play;
}

/** The exchanges sorted by order and renumbered 1..n (copies; the input is not touched). */
const renumber = (list: Exchange[]): Exchange[] => list.map((e, i) => ({ ...e, order: i + 1 }));
const byOrder = (play: Play): Exchange[] => [...play.exchanges].sort((a, b) => a.order - b.order);

/** Add a handoff from `from` at `at` (clamped like a route point), with no receiver yet, as the last exchange. */
export function addExchange(play: Play, at: Pt, from: Id, d = 25): Play {
  const order = play.exchanges.reduce((m, e) => Math.max(m, e.order), 0) + 1;
  return { ...play, exchanges: [...play.exchanges, { type: 'handoff', from, to: null, at: clampRoutePoint(at, d), order }] };
}

/** Change the type, passer, receiver or point (clamped like a route point) of the exchange with that order. */
export function updateExchange(
  play: Play,
  order: number,
  patch: Partial<Pick<Exchange, 'type' | 'from' | 'to' | 'at'>>,
  d = 25,
): Play {
  const i = play.exchanges.findIndex((e) => e.order === order);
  if (i < 0) return play;
  const old = play.exchanges[i]!;
  const next: Exchange = { ...old };
  if (patch.type !== undefined) next.type = patch.type;
  if (patch.from !== undefined) next.from = patch.from;
  if (patch.to !== undefined) next.to = patch.to;
  if (patch.at !== undefined) next.at = clampRoutePoint(patch.at, d);
  const same = next.type === old.type && next.from === old.from && next.to === old.to
    && next.at.x === old.at.x && next.at.y === old.at.y;
  if (same) return play;
  return { ...play, exchanges: play.exchanges.map((e, j) => (j === i ? next : e)) };
}

/** Remove the exchange with that order; the rest keep their sequence, renumbered 1..n. */
export function removeExchange(play: Play, order: number): Play {
  if (!play.exchanges.some((e) => e.order === order)) return play;
  return { ...play, exchanges: renumber(byOrder(play).filter((e) => e.order !== order)) };
}

/** Move the exchange with that order to position `to` (1..n); the others shift, all renumbered 1..n. */
export function moveExchangeOrder(play: Play, order: number, to: number): Play {
  const list = byOrder(play);
  const from = list.findIndex((e) => e.order === order);
  if (from < 0 || !Number.isInteger(to) || to < 1 || to > list.length || to === from + 1) return play;
  const [moved] = list.splice(from, 1);
  list.splice(to - 1, 0, moved!);
  return { ...play, exchanges: renumber(list) };
}
