import { END_ZONE } from './field';
import { buildPaths } from './geometry';
import { canonical } from './playbook';
import { isDrawn, regenerate } from './play';
import { MAX_X, ROUTES } from './routes';
import type { Id, Play, Pt } from '../types';

const round1 = (n: number): number => {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
};

const same = (a: unknown, b: unknown): boolean => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** A play is "custom" once anything was edited by hand: a route point, a depth, a flip, or a player's position. Reset clears it. A drawn play is never "custom": it has nothing to reset to. */
export const isCustom = (p: Play): boolean =>
  !isDrawn(p) && ((!!p.alignment && Object.keys(p.alignment).length > 0) || !same(p.assignments, regenerate(p).assignments));

const patch = (play: Play, player: Id, fn: (a: Play['assignments'][number]) => Play['assignments'][number]): Play => ({
  ...play,
  assignments: play.assignments.map((a) => (a.player === player ? fn(a) : a)),
});

/** Change where a route breaks. Clearing (undefined) goes back to the generated depth. Routes with fixed depth are left alone. */
export function setDepth(play: Play, player: Id, depth: number | undefined): Play {
  const a = play.assignments.find((x) => x.player === player);
  if (!a?.routeId || !ROUTES[a.routeId]?.depthEditable || a.custom) return play;
  const generated = depth === undefined ? regenerate(play).assignments.find((x) => x.player === player)?.depth : undefined;
  return patch(play, player, ({ depth: _d, ...rest }) => {
    const d = depth ?? generated;
    return d === undefined ? rest : { ...rest, depth: Math.round(Math.max(0.5, d) * 10) / 10 };
  });
}

/** Mirror one route's inside/outside (e.g. a seam bending the other way). */
export function toggleFlip(play: Play, player: Id): Play {
  return patch(play, player, ({ flip, ...rest }) => (flip ? rest : { ...rest, flip: true }));
}

/** Keep a point on or behind the line of scrimmage: x within ±MAX_X, −8 ≤ y ≤ 0. Rounded to 0.1. */
export const clampBehindLine = (to: Pt): Pt => ({
  x: round1(Math.min(MAX_X, Math.max(-MAX_X, to.x))),
  y: round1(Math.min(0, Math.max(-8, to.y))),
});

/** Move a player's set position. On or behind the line, inside the field. In a generated play the QB's depth has its own control; in a drawn play the QB moves like anyone. */
export function movePlayer(play: Play, player: Id, to: Pt): Play {
  if (player === 'Q' && !isDrawn(play)) return play;
  return { ...play, alignment: { ...play.alignment, [player]: clampBehindLine(to) } };
}

/** Keep a route point on the field: x within ±MAX_X, y short of the back of the end zone (`d` = yards to the goal line). Rounded to 0.1. */
export const clampRoutePoint = (to: Pt, d = 25): Pt => ({
  x: round1(Math.min(MAX_X, Math.max(-MAX_X, to.x))),
  y: round1(Math.min(d + END_ZONE - 0.5, to.y)),
});

/**
 * Move one point of a player's route. `index` counts from 1 (0 is the start, which is not draggable).
 * The route's other points are frozen as custom points so only the dragged one changes.
 */
export function moveRoutePoint(play: Play, player: Id, index: number, to: Pt, d = 25): Play {
  const route = buildPaths(play, d).routes[player];
  if (!route || index < 1 || index >= route.points.length) return play;
  const custom = (play.assignments.find((a) => a.player === player)?.custom ?? route.points.slice(1)).map((p) => ({ ...p }));
  custom[index - 1] = clampRoutePoint(to, d);
  return { ...play, assignments: play.assignments.map((a) => (a.player === player ? { ...a, custom } : a)) };
}
