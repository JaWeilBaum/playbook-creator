import { END_ZONE } from './field';
import { buildPaths } from './geometry';
import { MAX_X } from './routes';
import type { Id, Play, Pt } from '../types';

const round1 = (n: number): number => {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
};

/** A play is "custom" once any route was edited by hand. Reset (regenerate) clears it. */
export const isCustom = (p: Play): boolean => p.assignments.some((a) => !!a.custom);

/**
 * Move one point of a player's route. `index` counts from 1 (0 is the start, which is not draggable).
 * The route's other points are frozen as custom points so only the dragged one changes.
 */
export function moveRoutePoint(play: Play, player: Id, index: number, to: Pt, d = 25): Play {
  const route = buildPaths(play, d).routes[player];
  if (!route || index < 1 || index >= route.points.length) return play;
  const custom = (play.assignments.find((a) => a.player === player)?.custom ?? route.points.slice(1)).map((p) => ({ ...p }));
  const yMax = d + END_ZONE - 0.5;
  custom[index - 1] = {
    x: round1(Math.min(MAX_X, Math.max(-MAX_X, to.x))),
    y: round1(Math.min(yMax, to.y)),
  };
  return { ...play, assignments: play.assignments.map((a) => (a.player === player ? { ...a, custom } : a)) };
}
