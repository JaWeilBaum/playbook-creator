import type { DefenseCall, DefPlayer, Id, Players, Pt } from '../types';

export const RUSHES = ['Hold', 'Solo', 'Duo'] as const;
export type Rush = (typeof RUSHES)[number];
export const COVERAGES = ['Man', '1', '2', '3', '4', 'Box', 'Tri'] as const;

export interface Shape { rushers: number; under: number; deep: number }
const SHAPES: Record<string, Partial<Record<Rush, [number, number, number]>>> = {
  Man: { Hold: [0, 5, 0], Solo: [1, 4, 0], Duo: [2, 3, 0] },
  '1': { Hold: [0, 4, 1], Solo: [1, 3, 1], Duo: [2, 2, 1] },
  '2': { Hold: [0, 3, 2], Solo: [1, 2, 2], Duo: [2, 1, 2] },
  '3': { Hold: [0, 2, 3], Solo: [1, 1, 3], Duo: [2, 0, 3] },
  '4': { Hold: [0, 1, 4], Solo: [1, 0, 4] },
  Box: { Solo: [1, 2, 2] },
  Tri: { Solo: [1, 3, 1], Duo: [2, 2, 1] },
};

export function defenseShape(rush: Rush, coverage: string): Shape | null {
  const s = SHAPES[coverage]?.[rush];
  return s ? { rushers: s[0], under: s[1], deep: s[2] } : null;
}
export const validCall = (rush: Rush, coverage: string): boolean => defenseShape(rush, coverage) !== null;
export const digitsText = (s: Shape): string => `${s.rushers}-${s.under}-${s.deep}`;

// Alignments (x, depth) from spec §12. Zones are generated around these landmarks.
const UNDER: Record<number, [number, number][]> = {
  1: [[0, 5]], 2: [[-7, 5], [7, 5]], 3: [[-8, 4], [0, 5], [8, 4]], 4: [[-9, 4], [-3, 4], [3, 4], [9, 4]],
};
const DEEP: Record<number, [number, number][]> = {
  1: [[0, 12]], 2: [[-6, 12], [6, 12]], 3: [[-8.5, 10], [0, 12], [8.5, 10]], 4: [[-9.4, 10], [-3.1, 10], [3.1, 10], [9.4, 10]],
};
const UNDER_LABELS: Record<number, string[]> = { 1: ['M'], 2: ['CB-L', 'CB-R'], 3: ['CB-L', 'M', 'CB-R'], 4: ['CB-L', 'M-L', 'M-R', 'CB-R'] };
const DEEP_LABELS: Record<number, string[]> = { 1: ['S'], 2: ['S1', 'S2'], 3: ['CB-L', 'S', 'CB-R'], 4: ['CB-L', 'S1', 'S2', 'CB-R'] };

const HALF_WIDTH = 12.5;
const RUSH_DEPTH = 7.5;
const RECEIVERS: Id[] = ['X', 'Y', 'Z', 'C'];

export interface DefenseContext {
  /** Offense set alignment: man coverage lines up on these receivers. */
  players: Players;
  /** Press alignment (1.5 yd off) instead of 5 yd. */
  press?: boolean;
  /** Override the rusher x positions (used by pressure presets). */
  rusherX?: number[];
  /** Green Dog: the defender on C starts 7+ yd off. */
  greenDog?: boolean;
}
export type BuildResult =
  | { ok: true; call: DefenseCall; digits: string; warnings: string[]; swapTo?: DefPlayer[] }
  | { ok: false; error: string };

/** Zone rectangles between neighbouring defenders: the layer tiles the whole width. */
function withZones(list: { label: string; at: Pt }[], y0: number, y1: number): DefPlayer[] {
  const sorted = [...list].sort((a, b) => a.at.x - b.at.x);
  return sorted.map((d, i) => {
    const left = i === 0 ? -HALF_WIDTH : (sorted[i - 1]!.at.x + d.at.x) / 2;
    const right = i === sorted.length - 1 ? HALF_WIDTH : (d.at.x + sorted[i + 1]!.at.x) / 2;
    return { label: d.label, at: d.at, job: 'zone' as const, zone: [{ x: left, y: y0 }, { x: right, y: y1 }] as [Pt, Pt] };
  });
}

function layer(coverage: string, kind: 'under' | 'deep', count: number): { label: string; at: Pt }[] {
  if (count === 0) return [];
  if (coverage === 'Box') {
    const xs = kind === 'under' ? [[-6, 4], [6, 4]] : [[-6, 11], [6, 11]];
    const labels = kind === 'under' ? ['M-L', 'M-R'] : ['S1', 'S2'];
    return xs.map(([x, y], i) => ({ label: labels[i]!, at: { x: x!, y: y! } }));
  }
  if (coverage === 'Tri' && kind === 'deep') return [{ label: 'S', at: { x: 0, y: 13 } }];
  const spots = (kind === 'under' ? UNDER : DEEP)[count]!;
  const labels = (kind === 'under' ? UNDER_LABELS : DEEP_LABELS)[count]!;
  return spots.map(([x, y], i) => ({ label: labels[i]!, at: { x: x, y: y } }));
}

function parseTags(tags: string[]): { spy: boolean; mug: boolean; swap?: string; mike: boolean; edge: boolean; greenDog: boolean } {
  const has = (re: RegExp) => tags.some((t) => re.test(t));
  const swap = tags.map((t) => /^swap\s+(\S+)$/i.exec(t)?.[1]).find(Boolean);
  return { spy: has(/^spy$/i), mug: has(/^mug$/i), swap, mike: has(/^mike$/i), edge: has(/^edge$/i), greenDog: has(/^green\s?dog$/i) };
}

/** Build the five defenders for a call. Invalid rush/coverage pairs are an error, not a guess. */
export function buildDefense(rush: Rush, coverage: string, tags: string[], ctx: DefenseContext): BuildResult {
  const shape = defenseShape(rush, coverage);
  if (!shape) return { ok: false, error: `${rush} ${coverage} is not in the table.` };
  const warnings: string[] = [];
  const { spy, mug, swap, mike, edge, greenDog } = parseTags(tags);
  const players: DefPlayer[] = [];
  let { rushers, under, deep } = shape;

  // Rushers
  // Pressure tags move the rusher: Mike up the middle, Edge wide (Solo only).
  const xs = ctx.rusherX ?? (rushers === 1 ? [mike ? 0 : edge ? 9 : 3] : [-6, 6]);
  const rushLabels = ['R', 'B'];
  const rushPlayers: DefPlayer[] = [];
  for (let i = 0; i < rushers; i++) {
    const x = xs[i] ?? xs[0]!;
    rushPlayers.push({ label: rushLabels[i]!, at: { x, y: RUSH_DEPTH }, job: 'blitz' });
  }
  if (spy) {
    if (rushers === 0) warnings.push('Spy needs a rusher: this call has none.');
    else {
      const last = rushPlayers[rushPlayers.length - 1]!;
      rushPlayers[rushPlayers.length - 1] = { label: last.label, at: { x: 0, y: RUSH_DEPTH }, job: 'spy' };
      rushers -= 1; under += 1; // a spy counts as underneath
    }
  }
  if (mug && rushers > 0) {
    for (let i = 0; i < rushPlayers.length; i++) {
      const p = rushPlayers[i]!;
      if (p.job !== 'blitz') continue;
      rushPlayers[i] = { label: p.label, at: { x: p.at.x, y: 3 }, job: 'zone', zone: [{ x: p.at.x - 3, y: 0 }, { x: p.at.x + 3, y: 8 }] };
    }
    under += rushers; rushers = 0; // shown as a rush, played as coverage
  }
  players.push(...rushPlayers);

  if (coverage === 'Man') {
    const covering = under + deep;
    const targets = RECEIVERS.slice(0, Math.min(4, covering));
    const gap = ctx.press ? 1.5 : 5;
    for (const id of targets) {
      const r = ctx.players[id];
      const green = (ctx.greenDog || greenDog) && id === 'C';
      players.push({ label: green ? 'G' : `on ${id}`, at: { x: r.x, y: green ? RUSH_DEPTH : Math.max(r.y + gap, 1) }, job: 'man', manTarget: id });
    }
    if (covering > 4) players.push({ label: 'S', at: { x: 0, y: 12 }, job: 'zone', zone: [{ x: -HALF_WIDTH, y: 8 }, { x: HALF_WIDTH, y: 24 }] });
    if (covering < 4) warnings.push(`Open receiver(s): ${RECEIVERS.slice(covering).join(', ')}. Only ${covering} cover players.`);
  } else {
    // A spy or mugged rusher already stands in `players` and counts as underneath; the zones come from the table's own layers.
    players.push(...withZones(layer(coverage, 'under', shape.under), 0, 8));
    players.push(...withZones(layer(coverage, 'deep', deep), deep > 0 && shape.under > 0 ? 8 : 0, 24));
  }

  let swapTo: DefPlayer[] | undefined;
  if (swap) {
    const other = buildDefense(rush, swap, [], ctx);
    if (!other.ok) warnings.push(`Swap to ${swap} is not possible with ${rush}.`);
    else swapTo = other.call.players;
  }

  const call: DefenseCall = { rush, coverage, tags: [...tags], players, situations: [] };
  return { ok: true, call, digits: digitsText({ rushers, under, deep }), warnings, ...(swapTo ? { swapTo } : {}) };
}
