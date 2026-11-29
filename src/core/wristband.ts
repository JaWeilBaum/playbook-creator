import { CATEGORIES, categoryLabel } from '../data/categories';
import { playCall } from './play';
import type { Id, Play, Playbook } from '../types';

const RANGE = 10;
const range = (category: string): [number, number] | undefined => {
  const c = CATEGORIES.find((x) => x.id === category);
  return c ? [c.start, c.start + RANGE - 1] : undefined;
};

/** Next unused number in the category's range, or null when the range is full. */
export function nextFreeNumber(pb: Playbook, category: string): number | null {
  const r = range(category);
  if (!r) return null;
  const used = new Set(pb.plays.map((p) => p.wristband));
  for (let n = r[0]; n <= r[1]; n++) if (!used.has(n)) return n;
  return null;
}

export function setWristband(pb: Playbook, id: string, n: number | undefined): Playbook {
  return {
    ...pb,
    plays: pb.plays.map((p) => {
      if (p.id !== id) return p;
      const { wristband: _w, ...rest } = p;
      return n === undefined ? rest : { ...rest, wristband: n };
    }),
  };
}

/** Give every play that has a category but no number the next free one in its range. */
export function assignNumbers(pb: Playbook): { playbook: Playbook; skipped: { noCategory: string[]; full: string[] } } {
  let cur = pb;
  const skipped = { noCategory: [] as string[], full: [] as string[] };
  for (const p of pb.plays) {
    if (p.wristband !== undefined) continue;
    if (!range(p.category)) { skipped.noCategory.push(p.id); continue; }
    const n = nextFreeNumber(cur, p.category);
    if (n === null) skipped.full.push(p.id);
    else cur = setWristband(cur, p.id, n);
  }
  return { playbook: cur, skipped };
}

export function wristbandWarnings(pb: Playbook): string[] {
  const out: string[] = [];
  const byNumber = new Map<number, string[]>();
  for (const p of pb.plays) {
    if (p.wristband === undefined) continue;
    byNumber.set(p.wristband, [...(byNumber.get(p.wristband) ?? []), p.id]);
    const r = range(p.category);
    if (r && (p.wristband < r[0] || p.wristband > r[1])) {
      out.push(`Play ${p.id} (${categoryLabel(p.category)}) has number ${p.wristband}, outside its range ${r[0]}–${r[1]}.`);
    }
  }
  for (const [n, ids] of byNumber) if (ids.length > 1) out.push(`Number ${n} repeats: ${ids.join(', ')}.`);
  for (const c of CATEGORIES) {
    const used = new Set(pb.plays.filter((p) => p.wristband !== undefined && p.wristband >= c.start && p.wristband < c.start + RANGE).map((p) => p.wristband));
    if (used.size === RANGE) out.push(`The ${c.label} range ${c.start}–${c.start + RANGE - 1} is full.`);
  }
  return out;
}

// ---- bands ----
export interface BandOptions { kind: 'qb' | Exclude<Id, 'Q'>; columns: number; rows: number; colours: boolean }
export interface BandCell { number: number; text: string }
export interface Band { title: string; columns: { name?: 'Blue' | 'Red' | 'White'; cells: BandCell[] }[]; overflow: number }

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** A repeatable shuffle (seeded Fisher-Yates), so a printed band can be reprinted identically. */
export function shuffledNumbers(numbers: number[], seed: string): number[] {
  const out = [...numbers];
  let s = hash(seed) || 1;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

export function routeText(p: Play, player: Id): string {
  const a = p.assignments.find((x) => x.player === player);
  if (!a) return '';
  return a.custom ? 'custom' : `${a.routeId ?? ''}${a.depth ? ' @' + a.depth : ''}`;
}

const COLOURS = ['Blue', 'Red', 'White'] as const;

/** Bands hold the plays that have a wristband number. The QB band shows full calls; a receiver band only that player's route. */
export function buildBand(pb: Playbook, o: BandOptions): Band {
  const plays = pb.plays.filter((p) => p.wristband !== undefined).sort((a, b) => a.wristband! - b.wristband!);
  const text = (p: Play) => (o.kind === 'qb' ? playCall(p) : routeText(p, o.kind));
  const title = o.kind === 'qb' ? 'QB' : o.kind;

  if (o.colours) {
    const shown = plays.slice(0, o.rows);
    const numbers = shown.map((p) => p.wristband!);
    const columns = COLOURS.map((name) => {
      const map = shuffledNumbers(numbers, name);
      const cells = shown.map((p, i) => ({ number: map[i]!, text: text(p) })).sort((a, b) => a.number - b.number);
      return { name, cells };
    });
    return { title, columns, overflow: plays.length - shown.length };
  }

  const capacity = o.columns * o.rows;
  const shown = plays.slice(0, capacity);
  const columns = Array.from({ length: o.columns }, (_, c) => ({
    cells: shown.slice(c * o.rows, (c + 1) * o.rows).map((p) => ({ number: p.wristband!, text: text(p) })),
  }));
  return { title, columns, overflow: plays.length - shown.length };
}
