import { resolveFormation } from './formation';
import { motionPath, type MotionResult, type MotionType } from './motion';
import { buildRoutePoints } from './routes';
import { isCarrierRoute, routeDef } from './runs';
import type { Exchange, Id, Play, Players, Pt } from '../types';

/** `carrier` routes are drawn zig-zag (the ball carrier). */
export interface DrawnRoute { points: Pt[]; end: 'arrow' | 'stop'; custom: boolean; carrier: boolean }
export interface PlayGeometry {
  /** Set alignment, before motion. */
  players: Players;
  motion?: { player: Id; path: Pt[] };
  routes: Partial<Record<Id, DrawnRoute>>;
  exchanges: Exchange[];
}

/** Everything the diagram needs for a play. `d` = yards from the ball to the attacked goal line. */
export function buildPaths(
  play: Pick<Play, 'formation' | 'modifier' | 'strength' | 'motion' | 'assignments' | 'qDepth'> & { exchanges?: Exchange[] },
  d = 25,
): PlayGeometry {
  const players = resolveFormation(play.formation, play.strength, play.modifier, play.qDepth);
  let motion: MotionResult | undefined;
  if (play.motion) motion = motionPath(play.motion.type as MotionType, players[play.motion.player], play.strength);

  const routes: PlayGeometry['routes'] = {};
  for (const a of play.assignments) {
    const moving = motion && play.motion!.player === a.player;
    const start = moving ? motion!.routeStart : players[a.player];
    const route = a.routeId ? routeDef(a.routeId) : undefined;
    if (a.custom) {
      routes[a.player] = { points: [start, ...a.custom], end: route?.end ?? 'arrow', custom: true, carrier: isCarrierRoute(a.routeId) };
    } else if (route) {
      const points = buildRoutePoints(start, route, {
        strength: play.strength, depth: a.depth, flip: a.flip, side: moving ? motion!.side : undefined, d,
      });
      routes[a.player] = { points, end: route.end, custom: false, carrier: isCarrierRoute(a.routeId) };
    }
  }
  return { players, motion: motion ? { player: play.motion!.player, path: motion.path } : undefined, routes, exchanges: play.exchanges ?? [] };
}
