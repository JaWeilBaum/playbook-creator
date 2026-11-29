import { END_ZONE, FIELD_LENGTH, fieldBounds, noRunZones } from '../core/field';
import type { Id, Players } from '../types';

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
export function renderField(opts: { players: Players; d: number }): SVGSVGElement {
  const { players, d } = opts;
  const b = fieldBounds(d);
  const svg = el('svg', {
    viewBox: `${-b.halfWidth} ${-b.yMax} ${b.halfWidth * 2} ${b.yMax - b.yMin}`,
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

  for (const id of ['Q', 'C', 'X', 'Y', 'Z'] as Id[]) {
    const p = players[id];
    const g = el('g', { 'data-player': id });
    g.append(el('circle', { cx: p.x, cy: -p.y, r: 0.9, fill: PLAYER_COLOURS[id], stroke: '#fff', 'stroke-width': 0.12 }));
    const text = el('text', {
      x: p.x, y: -p.y + 0.38, 'text-anchor': 'middle', 'font-size': 1.1, 'font-weight': 700, fill: '#fff',
      'font-family': 'system-ui, sans-serif',
    });
    text.textContent = id;
    g.append(text);
    svg.append(g);
  }
  return svg;
}
