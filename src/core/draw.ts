import { buildPaths } from './geometry';
import { isDrawn, playCall } from './play';
import { isCarrierRoute } from './runs';
import type { Assignment, Play } from '../types';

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
