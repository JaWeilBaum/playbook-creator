import raw from '../data/formations.json';
import type { Id, Modifier, Players, Pt, SavedFormation, Side } from '../types';

const FORMATIONS = raw as unknown as Record<string, Record<Id, [number, number]>>;
const MODIFIERS: Record<string, Modifier[]> = {
  Deuce: ['Tight', 'Wide'],
  Trips: ['Tight', 'Wide'],
  Stack: ['Wide'],
};

const IDS: Id[] = ['Q', 'C', 'X', 'Y', 'Z'];
const neg = (n: number): number => (n === 0 ? 0 : -n); // avoids -0

/** Built-in formation names from the data file (never saved ones). */
export function builtInFormationNames(): string[] {
  return Object.keys(FORMATIONS);
}

// The open playbook's saved formations (Right orientation). The session keeps this in step.
let saved: SavedFormation[] = [];

/** Register the open playbook's saved formations (undefined clears them). */
export function setSavedFormations(list: SavedFormation[] | undefined): void {
  saved = list ?? [];
}

/** Run `fn` with `list` as the saved formations, then put the previous ones back. */
export function withSavedFormations<T>(list: SavedFormation[], fn: () => T): T {
  const prev = saved;
  saved = list;
  try { return fn(); } finally { saved = prev; }
}

const savedFormation = (name: string): SavedFormation | undefined => saved.find((f) => f.name === name);

export function isSavedFormation(name: string): boolean {
  return savedFormation(name) !== undefined;
}

/** Built-ins first, then saved formations in file order. */
export function formationNames(): string[] {
  return [...builtInFormationNames(), ...saved.map((f) => f.name)];
}

const clampQDepth = (d: number): number => Math.min(5, Math.max(3, d));

/** The default QB depth (yd behind the line): 4 for built-ins, the drawn depth (3..5) for a saved formation. */
export function formationQDepth(name: string): number {
  const f = savedFormation(name);
  return f ? clampQDepth(-f.players.Q.y) : 4;
}

// Words a call can contain besides the formation name; a saved formation may not use them.
const CALL_WORDS = ['Tight', 'Wide', 'Right', 'Left', 'R', 'L', 'Go', 'Normal', 'Freeze'];
const NAME_FORMAT = /^[A-Za-z][A-Za-z0-9]*$/;

export type FormationNameError = 'empty' | 'format' | 'reserved' | 'taken';

/** Why `name` can't be used for a saved formation, or null. `taken` holds the other saved names. All checks ignore case. */
export function formationNameError(name: string, taken: string[]): FormationNameError | null {
  if (name.trim() === '') return 'empty';
  if (!NAME_FORMAT.test(name)) return 'format';
  const lower = name.toLowerCase();
  if ([...builtInFormationNames(), ...CALL_WORDS].some((w) => w.toLowerCase() === lower)) return 'reserved';
  if (taken.some((t) => t.toLowerCase() === lower)) return 'taken';
  return null;
}

export function allowedModifiers(name: string): Modifier[] {
  return MODIFIERS[name] ?? [];
}

export function mirror(players: Players): Players {
  const out = {} as Players;
  for (const id of IDS) out[id] = { x: neg(players[id].x), y: players[id].y };
  return out;
}

/**
 * Positions for a formation (built-in or saved). Both are stored in the Right
 * orientation; modifiers are applied there, then Left mirrors the result.
 * qDepth (yd behind the line) defaults to formationQDepth(name) and is clamped to 3..5.
 */
export function resolveFormation(name: string, strength: Side, modifier?: Modifier, qDepth?: number): Players {
  const def = FORMATIONS[name];
  const own = def ? undefined : savedFormation(name);
  if (!def && !own) throw new Error(`Unknown formation: ${name}`);
  if (modifier && !allowedModifiers(name).includes(modifier)) {
    throw new Error(`Modifier ${modifier} is not allowed on ${name}`);
  }
  const p = {} as Players;
  for (const id of IDS) p[id] = def ? { x: def[id][0], y: def[id][1] } : { ...own!.players[id] };
  p.Q.y = -clampQDepth(qDepth ?? formationQDepth(name));

  if (modifier === 'Tight') {
    const id: Id = name === 'Deuce' ? 'Y' : 'X'; // Deuce: Y, Trips: X
    p[id] = { ...p[id], x: 2 };
  } else if (modifier === 'Wide') {
    for (const id of ['X', 'Y', 'Z'] as Id[]) {
      if (Math.abs(p[id].x) === 11) p[id] = { ...p[id], x: Math.sign(p[id].x) * 11.75 };
    }
  }
  return strength === 'L' ? mirror(p) : p;
}

export type { Pt };
