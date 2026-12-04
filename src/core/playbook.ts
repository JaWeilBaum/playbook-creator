import type { Playbook } from '../types';
import { builtInFormationNames, formationNameError } from './formation';

export const SCHEMA_VERSION = 2;

export function emptyPlaybook(): Playbook {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      teamName: '',
      routeDepths: {},
      hotAt: 2,
      colours: { Q: '#111111', C: '#8a8a8a', X: '#d62828', Y: '#2a9d3f', Z: '#1d4ed8' },
    },
    plays: [],
    defense: [],
    log: [],
  };
}

// Fixed key order for stable diffs (spec §11). Keys not listed sort alphabetically after these.
const KEY_ORDER = [
  'schemaVersion', 'settings', 'plays', 'formations', 'defense', 'log',
  'teamName', 'routeDepths', 'hotAt', 'colours',
  'id', 'wristband', 'name', 'tempo', 'cadence', 'formation', 'modifier', 'strength', 'motion', 'source',
  'tags', 'assignments', 'exchanges', 'launch', 'launchSide', 'read', 'category', 'situations', 'beats',
  'weakVs', 'killPairId', 'counterId', 'coachingPoints',
  'kind', 'type', 'player', 'routeId', 'depth', 'custom', 'end', 'carrier', 'path', 'note', 'from', 'to', 'at', 'order', 'x', 'y', 'z',
  'preSnap', 'progression', 'hot', 'escape',
  'rush', 'coverage', 'players', 'label', 'job', 'manTarget', 'zone',
  'playId', 'down', 'distance', 'result', 'yards',
];
const RANK = new Map(KEY_ORDER.map((k, i) => [k, i]));

function compareKeys(a: string, b: string): number {
  const ra = RANK.get(a) ?? Infinity;
  const rb = RANK.get(b) ?? Infinity;
  if (ra !== rb) return ra < rb ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

const round1 = (n: number): number => {
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r; // no -0
};

export function canonical(value: unknown): unknown {
  if (typeof value === 'number') return round1(value);
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value).sort(compareKeys)) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = canonical(v);
    }
    return out;
  }
  return value;
}

/** Deterministic text for a playbook: fixed key order, plays sorted by id, coordinates rounded to 0.1. */
export function serializePlaybook(pb: Playbook): string {
  const sorted: Playbook = { ...pb, plays: [...pb.plays].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) };
  return JSON.stringify(canonical(sorted), null, 2) + '\n';
}

export type ParseResult =
  | { ok: true; playbook: Playbook }
  | { ok: false; readOnly: true; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const PLAYER_IDS = ['Q', 'C', 'X', 'Y', 'Z'] as const;
const isPt = (v: unknown): boolean => isObj(v) && typeof v.x === 'number' && typeof v.y === 'number';
const isValidPlayers = (v: unknown): boolean => isObj(v) && PLAYER_IDS.every((id) => isPt(v[id]));

/** Returns an error message, or null when the structure is valid. */
export function validatePlaybook(d: unknown): string | null {
  if (!isObj(d)) return 'The file is not a playbook object.';
  const s = d.settings;
  if (!isObj(s) || typeof s.teamName !== 'string' || !isObj(s.routeDepths) || !isObj(s.colours) || (s.hotAt !== 1 && s.hotAt !== 2)) {
    return 'Settings are missing or malformed.';
  }
  if (!Array.isArray(d.plays) || !Array.isArray(d.defense) || !Array.isArray(d.log)) {
    return 'plays, defense and log must be lists.';
  }
  const savedNames: string[] = [];
  if (d.formations !== undefined) {
    if (!Array.isArray(d.formations)) return 'formations must be a list.';
    for (const f of d.formations) {
      if (!isObj(f) || typeof f.name !== 'string' || !isValidPlayers(f.players)) {
        return 'A saved formation is missing its name or player positions.';
      }
      if (formationNameError(f.name, savedNames) !== null) return `Invalid saved formation name: ${f.name}`;
      savedNames.push(f.name);
    }
  }
  const known = new Set([...builtInFormationNames(), ...savedNames]);
  const seen = new Set<string>();
  for (const p of d.plays) {
    if (!isObj(p) || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string' || typeof p.formation !== 'string') {
      return 'A play is missing its id, name or formation.';
    }
    if (seen.has(p.id)) return `Duplicate play id: ${p.id}`;
    seen.add(p.id);
    // Drawn plays carry their own positions; every other play is built from a named formation.
    const drawn = isObj(p.source) && p.source.kind === 'custom';
    if (!drawn && !known.has(p.formation)) return `Play ${p.id} uses an unknown formation: ${p.formation}`;
  }
  return null;
}

/** Parse and validate file text. Invalid or newer files come back read-only: the app must not save them. */
export function parsePlaybook(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, readOnly: true, error: 'The file is not valid JSON.' };
  }
  if (isObj(data) && typeof data.schemaVersion === 'number' && data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, readOnly: true, error: 'This playbook was written by a newer version of the app.' };
  }
  if (!isObj(data) || (data.schemaVersion !== 1 && data.schemaVersion !== SCHEMA_VERSION)) {
    return { ok: false, readOnly: true, error: 'Unknown or missing schemaVersion.' };
  }
  const err = validatePlaybook(data);
  if (err) return { ok: false, readOnly: true, error: err };
  // Version 1 files need no change beyond the version number.
  return { ok: true, playbook: { ...data, schemaVersion: SCHEMA_VERSION } as unknown as Playbook };
}
