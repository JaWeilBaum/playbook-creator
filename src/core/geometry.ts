import { END_ZONE } from './field';
import { resolveFormation } from './formation';
import { MOTIONS, motionPath, type MotionResult, type MotionType } from './motion';
import { isDrawn } from './play';
import { buildRoutePoints } from './routes';
import { isCarrierRoute, routeDef } from './runs';
import type { Exchange, Id, Play, Players, Pt } from '../types';

/** `carrier` routes are drawn zig-zag (the ball carrier). */
export interface DrawnRoute {
  points: Pt[]; end: 'arrow' | 'stop'; custom: boolean; carrier: boolean;
  /** Choice route: the man branch (break away from leverage) and the zone branch (stop), drawn dashed. */
  branches?: { label: 'man' | 'zone'; points: Pt[] }[];
}
export interface PlayGeometry {
  /** Set alignment, before motion. */
  players: Players;
  motion?: { player: Id; path: Pt[] };
  routes: Partial<Record<Id, DrawnRoute>>;
  exchanges: Exchange[];
}

/** Everything the diagram needs for a play. `d` = yards from the ball to the attacked goal line. */
export function buildPaths(
  play: Pick<Play, 'formation' | 'modifier' | 'strength' | 'motion' | 'assignments' | 'qDepth'> & {
    exchanges?: Exchange[]; alignment?: Play['alignment']; source?: Play['source'];
  },
  d = 25,
): PlayGeometry {
  const drawn = play.source !== undefined && isDrawn({ source: play.source });
  // A drawn play's alignment is the whole truth: its formation name is not resolved, so a dangling name never throws.
  const players = drawn ? blankPlayers() : { ...resolveFormation(play.formation, play.strength, play.modifier, play.qDepth) };
  for (const [id, at] of Object.entries(play.alignment ?? {})) players[id as Id] = { ...at };
  // A drawn motion has no `side`: routes after it are custom, or fall back to the route's own side.
  let motion: (Omit<MotionResult, 'side'> & { side?: MotionResult['side'] }) | undefined;
  if (play.motion?.path) {
    // Hand-drawn motion (type 'Custom' is not a preset). An empty path draws nothing; so does a non-preset type with no path.
    const set = players[play.motion.player];
    if (play.motion.path.length) motion = { path: [set, ...play.motion.path], routeStart: play.motion.path.at(-1)! };
  } else if (play.motion && (MOTIONS as readonly string[]).includes(play.motion.type)) motion = motionPath(play.motion.type as MotionType, players[play.motion.player], play.strength);

  const maxY = d + END_ZONE - 0.5;
  const routes: PlayGeometry['routes'] = {};
  for (const a of play.assignments) {
    const moving = motion && play.motion!.player === a.player;
    const start = moving ? motion!.routeStart : players[a.player];
    const route = a.routeId ? routeDef(a.routeId) : undefined;
    if (a.custom) {
      if (!a.custom.length) continue;
      const points = [start, ...a.custom.map((p) => (p.y > maxY ? { x: p.x, y: maxY } : p))];
      routes[a.player] = { points, end: a.end ?? route?.end ?? 'arrow', custom: true, carrier: a.carrier ?? isCarrierRoute(a.routeId) };
    } else if (route) {
      const points = buildRoutePoints(start, route, {
        strength: play.strength, depth: a.depth, flip: a.flip, side: moving ? motion!.side : undefined, d,
      });
      const drawn: DrawnRoute = { points, end: route.end, custom: false, carrier: isCarrierRoute(a.routeId) };
      if (a.routeId === 'choice') drawn.branches = choiceBranches(start, points.at(-1)!, a.flip, play.strength, moving ? motion!.side : undefined);
      routes[a.player] = drawn;
    }
  }
  return { players, motion: motion ? { player: play.motion!.player, path: motion.path } : undefined, routes, exchanges: play.exchanges ?? [] };
}

/**
 * The set alignment (before motion) to number receivers from. A drawn play: its drawn alignment (its formation is
 * only a "started from" label and may no longer exist). A generated play: its formation with modifier and Q depth.
 */
export function setPlayers(
  play: Pick<Play, 'formation' | 'modifier' | 'strength' | 'qDepth' | 'source'> & { alignment?: Play['alignment'] },
): Players {
  if (isDrawn(play)) return buildPaths({ ...play, assignments: [] }).players;
  return resolveFormation(play.formation, play.strength, play.modifier, play.qDepth);
}

/** Every player at the ball: the fallback for a drawn play whose alignment misses someone. */
function blankPlayers(): Players {
  const at = () => ({ x: 0, y: 0 });
  return { Q: at(), C: at(), X: at(), Y: at(), Z: at() };
}

/** Choice: man breaks 3 yd across and 3 yd deeper (inside by default), zone settles a yard back. */
function choiceBranches(start: Pt, stem: Pt, flip: boolean | undefined, strength: 'R' | 'L', side?: 1 | -1): NonNullable<DrawnRoute['branches']> {
  const towardStrength = strength === 'R' ? 1 : -1;
  // "inside" points to the middle; for a player at x = 0 it points to strength.
  const s = side ?? (start.x !== 0 ? Math.sign(start.x) : -towardStrength);
  const inward = flip ? s : -s;
  const clamp = (n: number) => Math.min(12, Math.max(-12, n));
  return [
    { label: 'man', points: [stem, { x: clamp(stem.x + inward * 3), y: stem.y + 3 }] },
    { label: 'zone', points: [stem, { x: stem.x, y: stem.y - 1 }] },
  ];
}
