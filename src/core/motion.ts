import { MAX_X } from './routes';
import type { Pt, Side } from '../types';

export const MOTIONS = ['Jet', 'Zip', 'Zoom', 'Orbit', 'Return'] as const;
export type MotionType = (typeof MOTIONS)[number];

export interface MotionResult {
  /** Dashed line to draw, starting at the set position. */
  path: Pt[];
  /** Where the route begins after the motion. */
  routeStart: Pt;
  /** Side the route's "inside" is measured from after the motion (+1 right, -1 left). */
  side: 1 | -1;
}

const clamp = (n: number) => Math.min(MAX_X, Math.max(-MAX_X, n));

/** Motion paths from spec §6. The Orbit loop is a proposal: out and behind Q at y = -6, then back toward the original side. */
export function motionPath(type: MotionType, set: Pt, strength: Side): MotionResult {
  const sgn: 1 | -1 = set.x !== 0 ? (Math.sign(set.x) as 1 | -1) : strength === 'R' ? 1 : -1;
  switch (type) {
    case 'Jet': {
      const across: Pt[] = set.y === -3 ? [set] : [set, { x: set.x, y: -3 }];
      const end = { x: 0, y: -3 };
      return { path: [...across, end], routeStart: end, side: (-sgn) as 1 | -1 };
    }
    case 'Zip': {
      const end = { x: clamp(set.x - sgn * 3), y: set.y };
      return { path: [set, end], routeStart: end, side: (Math.sign(end.x) || sgn) as 1 | -1 };
    }
    case 'Zoom': {
      const end = { x: clamp(set.x + sgn * 3), y: set.y };
      return { path: [set, end], routeStart: end, side: sgn };
    }
    case 'Orbit': {
      const end = { x: sgn * 2.5, y: -5 };
      return { path: [set, { x: set.x, y: -6 }, { x: 0, y: -6 }, end], routeStart: end, side: sgn };
    }
    case 'Return': {
      const toward = { x: set.x - sgn * 3, y: set.y };
      return { path: [set, toward, set], routeStart: set, side: sgn };
    }
  }
}
