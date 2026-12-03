import { END_ZONE, FIELD_LENGTH, fieldBounds } from './field';
import type { Pt } from '../types';

/**
 * Pure drawing math for the field diagram. The SVG is in yard units; SVG y points down,
 * so a field y (downfield = +) is drawn at -y.
 */

/** The affine part of a DOMMatrix (what getScreenCTM().inverse() returns). */
export interface Matrix2D { a: number; b: number; c: number; d: number; e: number; f: number }

/** Screen (client) coordinates → field yards, given the inverse of the SVG's screen matrix. */
export function screenToField(inv: Matrix2D, clientX: number, clientY: number): Pt {
  const x = inv.a * clientX + inv.c * clientY + inv.e;
  const y = inv.b * clientX + inv.d * clientY + inv.f;
  return { x, y: -y };
}

/** SVG path data through the points (field y drawn at -y). */
export const pathD = (points: Pt[]): string => points.map((q, i) => `${i ? 'L' : 'M'}${q.x} ${-q.y}`).join(' ');

/** Zig-zag along a path for the ball carrier: a small sideways wobble every yard. */
export function zigzag(points: Pt[]): Pt[] {
  const out: Pt[] = [points[0]!];
  let flip = 1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.round(len));
    const nx = len ? -(b.y - a.y) / len : 0, ny = len ? (b.x - a.x) / len : 0;
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      out.push({ x: a.x + (b.x - a.x) * t + nx * 0.4 * flip, y: a.y + (b.y - a.y) * t + ny * 0.4 * flip });
      flip = -flip;
    }
    out.push(b);
  }
  return out;
}

export type RouteEnd =
  | { kind: 'arrow'; points: string }
  | { kind: 'stop'; x1: number; y1: number; x2: number; y2: number };

/** Arrow head (polygon points) or stop bar (line) at the last point, in SVG coordinates. */
export function routeEnd(points: Pt[], end: 'arrow' | 'stop'): RouteEnd | undefined {
  if (points.length < 2) return undefined;
  const a = points[points.length - 2]!, b = points[points.length - 1]!;
  const ang = Math.atan2(-(b.y - a.y), b.x - a.x);
  const rot = (len: number, off: number): [number, number] =>
    [b.x - Math.cos(ang) * len - Math.sin(ang) * off, -b.y - Math.sin(ang) * len + Math.cos(ang) * off];
  if (end === 'arrow') {
    const [x1, y1] = rot(1.1, 0.55), [x2, y2] = rot(1.1, -0.55);
    return { kind: 'arrow', points: `${b.x},${-b.y} ${x1},${y1} ${x2},${y2}` };
  }
  const [x1, y1] = rot(0, 0.8), [x2, y2] = rot(0, -0.8);
  return { kind: 'stop', x1, y1, x2, y2 };
}

const EXCHANGE_LABEL: Record<string, string> = { handoff: 'H', backward: 'B', forward: 'F', fake: 'K' };
const EXCHANGE_NAME: Record<string, string> = { handoff: 'Handoff', backward: 'Backward pass', forward: 'Forward pass', fake: 'Fake' };

/** One-letter mark drawn in the exchange disc. */
export const exchangeLabel = (type: string): string => EXCHANGE_LABEL[type] ?? '?';

/** Tooltip text for an exchange, e.g. "1. Handoff Q → C". */
export const exchangeText = (e: { type: string; from: string; to: string | null; order: number }): string =>
  `${e.order}. ${EXCHANGE_NAME[e.type] ?? e.type} ${e.from}${e.to ? ' → ' + e.to : ''}`;

/** The play window: 9 yd behind the line to 24 yd downfield, clipped to the field (end zones included). */
export function fieldView(d: number): { x: number; y: number; width: number; height: number; viewBox: string } {
  const b = fieldBounds(d);
  const top = Math.min(b.yMax, 24);
  const bottom = Math.max(b.yMin, -9);
  const v = { x: -b.halfWidth, y: -top, width: b.halfWidth * 2, height: top - bottom };
  return { ...v, viewBox: `${v.x} ${v.y} ${v.width} ${v.height}` };
}

/** 5-yd marks counted from the attacked goal line (field y), midfield drawn thicker. */
export function yardLines(d: number): { y: number; width: number }[] {
  const out: { y: number; width: number }[] = [];
  for (let k = 1; k < FIELD_LENGTH / 5; k++) out.push({ y: d - k * 5, width: k === 5 ? 0.2 : 0.08 });
  return out;
}

/** Field-y ranges of the two end zones. */
export const endZones = (d: number): [number, number][] =>
  [[d, d + END_ZONE], [d - FIELD_LENGTH - END_ZONE, d - FIELD_LENGTH]];

/** Where the progression star text goes (SVG coordinates) for a route ending at `last`. */
export const starAt = (last: Pt): Pt => ({ x: last.x > 7 ? last.x - 3.2 : last.x + 1, y: -last.y - 0.6 });

/** Downward triangle (polygon points, SVG coordinates) for a defender. */
export const defenderTriangle = (at: Pt): string =>
  `${at.x - 1},${-at.y - 0.8} ${at.x + 1},${-at.y - 0.8} ${at.x},${-at.y + 1}`;
