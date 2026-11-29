import { buildPaths } from './geometry';
import type { Assignment, Play } from '../types';

const DEEP = 5;

/**
 * Hot rule preview (spec §10): C runs sit, and every receiver on the blitz side
 * whose route goes deeper than 5 yd converts to slant. Side comes from the set alignment.
 */
export function applyHotRule(play: Play, blitz: 'L' | 'R' | 'both'): Assignment[] {
  const geo = buildPaths(play);
  return play.assignments.map((a) => {
    if (a.player === 'C') return { player: 'C', routeId: 'sit' };
    if (a.player === 'Q') return a;
    const x = geo.players[a.player].x;
    const side = x === 0 ? play.strength : x > 0 ? 'R' : 'L';
    if (blitz !== 'both' && side !== blitz) return a;
    const route = geo.routes[a.player];
    const depth = route ? Math.max(...route.points.map((q) => q.y)) : 0;
    return depth > DEEP ? { player: a.player, routeId: 'slant' } : a;
  });
}
