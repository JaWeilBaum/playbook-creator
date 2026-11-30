import { END_ZONE, FIELD_LENGTH, fieldBounds, noRunZones } from '../core/field';
import type { PlayGeometry } from '../core/geometry';
import type { DefPlayer, Id, Players, Pt } from '../types';

export const PLAYER_COLOURS: Record<Id, string> = {
  Q: '#111111', C: '#8a8a8a', X: '#d62828', Y: '#2a9d3f', Z: '#1d4ed8',
};

const NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/**
 * SVG field in yard units. SVG y points down, so a field y (downfield = +) is drawn at -y.
 * d = yards from the ball to the attacked goal line.
 */
export interface FieldOptions {
  players: Players;
  d: number;
  geometry?: PlayGeometry;
  /** Defense: triangles with labels, zones as dashed boxes, man coverage as dotted lines to the receiver. */
  defense?: { players: DefPlayer[]; swap?: DefPlayer[] };
  /** QB progression, drawn as numbered stars at the end of each route. */
  progression?: Id[];
  /** Called while a route point handle is dragged; points are in field yards. */
  onPointMove?: (player: Id, index: number, to: Pt) => void;
  /** Called while a player circle (X, Y, Z, C) is dragged. */
  onPlayerMove?: (player: Id, to: Pt) => void;
}

const ids: Id[] = ['Q', 'C', 'X', 'Y', 'Z'];

function fieldPoint(svg: SVGSVGElement, e: PointerEvent): Pt {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const r = pt.matrixTransform(svg.getScreenCTM()!.inverse());
  return { x: r.x, y: -r.y };
}

/** Zig-zag along a path for the ball carrier: a small sideways wobble every yard. */
function zigzag(points: Pt[]): Pt[] {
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

const EXCHANGE_LABEL: Record<string, string> = { handoff: 'H', backward: 'B', forward: 'F', fake: 'K' };
const EXCHANGE_NAME: Record<string, string> = { handoff: 'Handoff', backward: 'Backward pass', forward: 'Forward pass', fake: 'Fake' };
export const exchangeText = (e: { type: string; from: string; to: string | null; order: number }): string =>
  `${e.order}. ${EXCHANGE_NAME[e.type] ?? e.type} ${e.from}${e.to ? ' → ' + e.to : ''}`;

/** Follow the pointer until release. The designer redraws the field while dragging, so measure against whichever field is on screen. */
function startDrag(svg: SVGSVGElement, onMove: (to: Pt) => void): void {
  const live = () => (svg.isConnected ? svg : (document.querySelector('svg.field') as SVGSVGElement | null) ?? svg);
  const move = (ev: PointerEvent) => onMove(fieldPoint(live(), ev));
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function drawRoute(svg: SVGSVGElement, id: Id, points: Pt[], end: 'arrow' | 'stop', dashed: boolean, colour: string, carrier = false): void {
  const d = (carrier ? zigzag(points) : points).map((q, i) => `${i ? 'L' : 'M'}${q.x} ${-q.y}`).join(' ');
  const path = el('path', { d, fill: 'none', stroke: colour, 'stroke-width': 0.22, 'stroke-linejoin': 'round', 'data-route': id });
  if (dashed) path.setAttribute('stroke-dasharray', '0.6 0.5');
  svg.append(path);
  if (dashed || points.length < 2) return;
  const a = points[points.length - 2]!, b = points[points.length - 1]!;
  const ang = Math.atan2(-(b.y - a.y), b.x - a.x);
  const rot = (len: number, off: number): [number, number] => [b.x - Math.cos(ang) * len - Math.sin(ang) * off, -b.y - Math.sin(ang) * len + Math.cos(ang) * off];
  if (end === 'arrow') {
    const [x1, y1] = rot(1.1, 0.55), [x2, y2] = rot(1.1, -0.55);
    svg.append(el('polygon', { points: `${b.x},${-b.y} ${x1},${y1} ${x2},${y2}`, fill: colour, 'data-end': 'arrow' }));
  } else {
    const [x1, y1] = rot(0, 0.8), [x2, y2] = rot(0, -0.8);
    svg.append(el('line', { x1, y1, x2, y2, stroke: colour, 'stroke-width': 0.28, 'data-end': 'stop' }));
  }
}

const DEF_COLOUR: Record<DefPlayer['job'], string> = { blitz: '#b91c1c', man: '#6d28d9', zone: '#0f766e', spy: '#c2410c' };

function drawDefense(svg: SVGSVGElement, defenders: DefPlayer[], offense: Players, ghost: boolean): void {
  for (const d of defenders) {
    const colour = DEF_COLOUR[d.job];
    if (!ghost && d.zone) {
      const [a, b] = d.zone;
      svg.append(el('rect', { x: a.x, y: -b.y, width: b.x - a.x, height: b.y - a.y, fill: colour, 'fill-opacity': 0.06, stroke: colour, 'stroke-opacity': 0.4, 'stroke-width': 0.08, 'stroke-dasharray': '0.5 0.4', 'data-zone': d.label }));
    }
    if (!ghost && d.manTarget) {
      const t = offense[d.manTarget];
      svg.append(el('line', { x1: d.at.x, y1: -d.at.y, x2: t.x, y2: -t.y, stroke: colour, 'stroke-width': 0.12, 'stroke-dasharray': '0.25 0.35' }));
    }
    const g = el('g', { 'data-defender': d.label, opacity: ghost ? 0.45 : 1 });
    const tri = el('polygon', {
      points: `${d.at.x - 1},${-d.at.y - 0.8} ${d.at.x + 1},${-d.at.y - 0.8} ${d.at.x},${-d.at.y + 1}`,
      fill: ghost ? 'none' : colour, stroke: colour, 'stroke-width': 0.15,
    });
    if (ghost) tri.setAttribute('stroke-dasharray', '0.4 0.3');
    const text = el('text', { x: d.at.x, y: -d.at.y - 1.35, 'text-anchor': 'middle', 'font-size': 0.95, 'font-weight': 700, fill: colour, 'font-family': 'system-ui, sans-serif' });
    text.textContent = d.label;
    g.append(tri, text);
    svg.append(g);
  }
}

export function renderField(opts: FieldOptions): SVGSVGElement {
  const { players, d, geometry } = opts;
  const b = fieldBounds(d);
  // Show the play window (9 yd behind the line to 24 yd downfield), not all 70 yd; end zones appear when the ball is near them.
  const top = Math.min(b.yMax, 24);
  const bottom = Math.max(b.yMin, -9);
  const svg = el('svg', {
    viewBox: `${-b.halfWidth} ${-top} ${b.halfWidth * 2} ${top - bottom}`,
    class: 'field',
    role: 'img',
    'aria-label': 'Field diagram',
  });
  const rect = (y0: number, y1: number, fill: string) =>
    el('rect', { x: -b.halfWidth, y: -y1, width: b.halfWidth * 2, height: y1 - y0, fill });

  svg.append(rect(b.yMin, b.yMax, '#f4f6f0'));
  svg.append(rect(d, d + END_ZONE, '#dfe7d6'), rect(d - FIELD_LENGTH - END_ZONE, d - FIELD_LENGTH, '#dfe7d6'));
  const z = noRunZones(d);
  svg.append(rect(z.attacked[0], z.attacked[1], 'rgba(214,40,40,0.15)'));
  svg.append(rect(z.own[0], z.own[1], 'rgba(214,40,40,0.08)'));

  const hline = (y: number, stroke: string, w = 0.1, dash?: string) => {
    const l = el('line', { x1: -b.halfWidth, x2: b.halfWidth, y1: -y, y2: -y, stroke, 'stroke-width': w });
    if (dash) l.setAttribute('stroke-dasharray', dash);
    return l;
  };
  // 5-yd marks counted from the attacked goal line, plus goal lines and midfield
  for (let k = 1; k < FIELD_LENGTH / 5; k++) svg.append(hline(d - k * 5, '#c5ccbd', k === 5 ? 0.2 : 0.08));
  svg.append(hline(d, '#555', 0.2), hline(d - FIELD_LENGTH, '#555', 0.2));
  svg.append(hline(0, '#1d4ed8', 0.12, '0.5 0.4')); // line of scrimmage

  if (geometry) {
    if (geometry.motion) drawRoute(svg, geometry.motion.player, geometry.motion.path, 'arrow', true, PLAYER_COLOURS[geometry.motion.player]);
    for (const id of ids) {
      const r = geometry.routes[id];
      if (!r) continue;
      drawRoute(svg, id, r.points, r.end, false, PLAYER_COLOURS[id], r.carrier);
      for (const b of r.branches ?? []) {
        drawRoute(svg, id, b.points, 'arrow', true, PLAYER_COLOURS[id]);
        const end = b.points[b.points.length - 1]!;
        const tag = el('text', { x: end.x + 0.6, y: -end.y - 0.2, 'font-size': 0.95, fill: PLAYER_COLOURS[id], 'font-family': 'system-ui, sans-serif', 'data-branch': b.label });
        tag.textContent = b.label;
        svg.append(tag);
      }
    }
    for (const e of geometry.exchanges) {
      const g = el('g', { 'data-exchange': e.order });
      g.append(el('circle', { cx: e.at.x, cy: -e.at.y, r: 0.75, fill: '#fff', stroke: '#111', 'stroke-width': 0.12 }));
      const label = el('text', { x: e.at.x, y: -e.at.y + 0.33, 'text-anchor': 'middle', 'font-size': 0.95, 'font-weight': 700, fill: '#111', 'font-family': 'system-ui, sans-serif' });
      label.textContent = EXCHANGE_LABEL[e.type] ?? '?';
      const title = el('title', {});
      title.textContent = exchangeText(e);
      g.append(label, title);
      svg.append(g);
    }
    opts.progression?.forEach((id, i) => {
      const last = geometry.routes[id]?.points.at(-1);
      if (!last) return;
      const star = el('text', { x: last.x > 7 ? last.x - 3.2 : last.x + 1, y: -last.y - 0.6, 'font-size': 1.6, 'font-weight': 700, fill: '#b45309', 'data-star': i + 1 });
      star.textContent = `★${i + 1}`;
      svg.append(star);
    });
  }

  if (opts.defense) {
    if (opts.defense.swap) drawDefense(svg, opts.defense.swap, players, true);
    drawDefense(svg, opts.defense.players, players, false);
  }

  for (const id of ids) {
    const p = players[id];
    const g = el('g', { 'data-player': id });
    const circle = el('circle', { cx: p.x, cy: -p.y, r: 0.9, fill: PLAYER_COLOURS[id], stroke: '#fff', 'stroke-width': 0.12 });
    if (opts.onPlayerMove && id !== 'Q') {
      const move = opts.onPlayerMove;
      circle.style.cursor = 'grab';
      circle.style.touchAction = 'none';
      circle.addEventListener('pointerdown', (e) => { e.preventDefault(); startDrag(svg, (to) => move(id, to)); });
    }
    g.append(circle);
    const text = el('text', {
      x: p.x, y: -p.y + 0.38, 'text-anchor': 'middle', 'font-size': 1.1, 'font-weight': 700, fill: '#fff',
      'font-family': 'system-ui, sans-serif',
    });
    text.textContent = id;
    g.append(text);
    svg.append(g);
  }
  if (geometry && opts.onPointMove) {
    const move = opts.onPointMove;
    for (const id of ids) {
      geometry.routes[id]?.points.forEach((q, i) => {
        if (i === 0) return;
        const h = el('circle', { cx: q.x, cy: -q.y, r: 0.8, fill: PLAYER_COLOURS[id], 'fill-opacity': 0.25, stroke: PLAYER_COLOURS[id], 'stroke-width': 0.1, class: 'handle', 'data-player': id, 'data-index': i });
        h.style.cursor = 'grab';
        h.style.touchAction = 'none';
        h.addEventListener('pointerdown', (e) => { e.preventDefault(); startDrag(svg, (to) => move(id, i, to)); });
        svg.append(h);
      });
    }
  }
  return svg;
}
