import raw from '../data/concepts.json';
import { numberReceivers } from './numbering';
import { parseRouteRef, ROUTES } from './routes';
import type { Assignment, Id, Players, Side } from '../types';

export interface ConceptDef {
  id: string;
  a: Record<string, string>;
  noBackside?: Record<string, string>;
  read: string;
  beats: string[];
  launch?: 'Quick' | 'Drop' | 'Sprint' | 'Boot';
}
export const CONCEPTS = raw as unknown as ConceptDef[];
export const conceptById = (id: string): ConceptDef | undefined => CONCEPTS.find((c) => c.id === id);

const ORDER: Id[] = ['X', 'Y', 'Z', 'C'];
const CROSSERS = new Set(['drag', 'shallow']);

/** Rule 5: if two crossers end within 0.5 yd in depth, move the later one 1 yd deeper. */
function separateCrossers(list: Assignment[]): Assignment[] {
  const seen: number[] = [];
  return list.map((a) => {
    if (!a.routeId || !CROSSERS.has(a.routeId)) return a;
    let depth = a.depth ?? ROUTES[a.routeId]!.path[0]![1];
    if (seen.some((d) => Math.abs(d - depth) < 0.5)) depth += 1;
    seen.push(depth);
    return depth === (a.depth ?? ROUTES[a.routeId]!.path[0]![1]) ? a : { ...a, depth };
  });
}

/**
 * Turn a concept into one assignment per X, Y, Z, C for a given alignment.
 * Receivers the concept does not mention run hitch; C keeps sit (spec §8).
 * Pass the set alignment (before motion): numbering ignores motion.
 */
export function resolveConcept(conceptId: string, players: Players, strength: Side): Assignment[] {
  const def = conceptById(conceptId);
  if (!def) throw new Error(`Unknown concept: ${conceptId}`);
  const labels = numberReceivers(players, strength);
  const byLabel: Record<string, Id> = {};
  for (const [id, label] of Object.entries(labels)) byLabel[label] = id as Id;

  const table = def.noBackside && !byLabel.B1 ? def.noBackside : def.a;
  const out = new Map<Id, Assignment>(ORDER.map((p) => [p, { player: p, routeId: p === 'C' ? 'sit' : 'hitch' }]));

  for (const [key, ref] of Object.entries(table)) {
    const options = key.split('|');
    const target = options.map((k) => (k === 'C' ? 'C' : byLabel[k])).find((p): p is Id => !!p);
    if (!target) continue; // rule 2: no matching player
    const { routeId, depth } = parseRouteRef(ref);
    const a: Assignment = { player: target, routeId };
    if (depth !== undefined) a.depth = depth;
    // "S3|C" flat: the C who takes it works toward strength (Drive's plain "C" flat goes backside).
    if (target === 'C' && routeId === 'flat' && options.length > 1) a.flip = true;
    out.set(target, a);
  }
  return separateCrossers(ORDER.map((p) => out.get(p)!));
}

/** Three digits = X, Y, Z routes; C sits (spec §7). */
export function resolveDigits(x: number, y: number, z: number): Assignment[] {
  const byDigit = (d: number): string => {
    const r = Object.values(ROUTES).find((r) => r.digit === d);
    if (!r) throw new Error(`No route for digit ${d}`);
    return r.id;
  };
  return [
    { player: 'X', routeId: byDigit(x) },
    { player: 'Y', routeId: byDigit(y) },
    { player: 'Z', routeId: byDigit(z) },
    { player: 'C', routeId: 'sit' },
  ];
}

/** Tags replace one player's route and are applied after everything else. */
export function applyTags(assignments: Assignment[], tags: { player: Id; routeId: string }[]): Assignment[] {
  return separateCrossers(
    assignments.map((a) => {
      const tag = tags.find((t) => t.player === a.player);
      return tag ? { player: a.player, routeId: tag.routeId } : a;
    }),
  );
}
