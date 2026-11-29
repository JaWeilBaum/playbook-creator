import raw from '../data/routes.json';
import { END_ZONE } from './field';
import type { Pt, Route, Side } from '../types';

type RawRoute = { digit?: number; end: 'arrow' | 'stop'; path: [number, number][] };

// Routes whose break depth the coach may change (spec §7 "Depth override").
const DEPTH_EDITABLE = new Set([
  'hitch', 'slant', 'out', 'curl', 'comeback', 'dig', 'corner', 'post', 'drag', 'shallow',
  'sit', 'stick', 'snag', 'whip', 'pivot', 'choice', 'sluggo', 'outnup', 'stuttergo', 'hitchgo', 'postcorner',
]);

export const ROUTES: Record<string, Route> = Object.fromEntries(
  Object.entries(raw as unknown as Record<string, RawRoute>).map(([id, r]) => [
    id,
    { id, digit: r.digit, path: r.path, end: r.end, depthEditable: DEPTH_EDITABLE.has(id) } satisfies Route,
  ]),
);

export const MAX_X = 12;

/** "out@9" → { routeId: 'out', depth: 9 } */
export function parseRouteRef(ref: string): { routeId: string; depth?: number } {
  const [routeId, depth] = ref.split('@');
  return depth === undefined ? { routeId: routeId! } : { routeId: routeId!, depth: Number(depth) };
}

export interface BuildOpts {
  strength: Side;
  /** Break depth override (yd from the line). Only for depth-editable routes. */
  depth?: number;
  flip?: boolean;
  /** Which sideline "inside" is measured against: +1 right, -1 left. Defaults to the side of `start`. */
  side?: 1 | -1;
  /** Yards from the ball to the attacked goal line (for the end-zone clip). Default 25. */
  d?: number;
}

/**
 * Field points for a route, starting with `start` itself. Path points are
 * [inside, depth]: x = x0 − s·inside, y = depth (from the line of scrimmage).
 * s is the side of the start (C at x = 0 uses the strength side).
 */
export function buildRoutePoints(start: Pt, route: Route, opts: BuildOpts): Pt[] {
  const towardStrength = opts.strength === 'R' ? 1 : -1;
  let s: number = opts.side ?? (start.x !== 0 ? Math.sign(start.x) : -towardStrength);
  if (opts.flip) s = -s;
  const first = route.path[0]?.[1] ?? 0;
  const scale = route.depthEditable && opts.depth !== undefined && first > 0 ? opts.depth / first : 1;
  const yMax = (opts.d ?? 25) + END_ZONE - 0.5;
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const pts: Pt[] = [{ ...start }];
  for (const [inside, depth] of route.path) {
    pts.push({ x: clamp(start.x - s * inside, -MAX_X, MAX_X), y: Math.min(depth * scale, yMax) });
  }
  return pts;
}
