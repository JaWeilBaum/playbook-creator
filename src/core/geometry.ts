import { resolveFormation } from './formation';
import { motionPath, type MotionResult, type MotionType } from './motion';
import { buildRoutePoints, ROUTES } from './routes';
import type { Id, Play, Players, Pt } from '../types';

export interface DrawnRoute { points: Pt[]; end: 'arrow' | 'stop'; custom: boolean }
export interface PlayGeometry {
  /** Set alignment, before motion. */
  players: Players;
  motion?: { player: Id; path: Pt[] };
  routes: Partial<Record<Id, DrawnRoute>>;
}

/** Everything the diagram needs for a play. `d` = yards from the ball to the attacked goal line. */
export function buildPaths(
  play: Pick<Play, 'formation' | 'modifier' | 'strength' | 'motion' | 'assignments' | 'qDepth'>,
  d = 25,
): PlayGeometry {
  const players = resolveFormation(play.formation, play.strength, play.modifier, play.qDepth);
  let motion: MotionResult | undefined;
  if (play.motion) motion = motionPath(play.motion.type as MotionType, players[play.motion.player], play.strength);

  const routes: PlayGeometry['routes'] = {};
  for (const a of play.assignments) {
    const moving = motion && play.motion!.player === a.player;
    const start = moving ? motion!.routeStart : players[a.player];
    const route = a.routeId ? ROUTES[a.routeId] : undefined;
    if (a.custom) {
      routes[a.player] = { points: [start, ...a.custom], end: route?.end ?? 'arrow', custom: true };
    } else if (route) {
      const points = buildRoutePoints(start, route, {
        strength: play.strength, depth: a.depth, flip: a.flip, side: moving ? motion!.side : undefined, d,
      });
      routes[a.player] = { points, end: route.end, custom: false };
    }
  }
  return { players, motion: motion ? { player: play.motion!.player, path: motion.path } : undefined, routes };
}
