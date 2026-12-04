import { formatCall, type CallFields } from './call';
import { applyTags, conceptById, resolveConcept, resolveDigits } from './concept';
import { formationQDepth, resolveFormation } from './formation';
import { resolveRun, runById } from './runs';
import type { Assignment, Exchange, Play, Playbook } from '../types';

/** A play drawn by hand: explicit alignment, custom routes and a drawn motion path; nothing is generated. */
export function isDrawn(p: Pick<Play, 'source'>): boolean {
  return p.source.kind === 'custom';
}

interface Generated { assignments: Assignment[]; exchanges: Exchange[]; warnings: string[]; motion?: Play['motion'] }

/** Assignments and exchanges generated from the play's source, motion-independent set alignment, and tags. Manual edits are dropped. */
function generate(p: Pick<Play, 'formation' | 'modifier' | 'strength' | 'qDepth' | 'source' | 'tags' | 'assignments' | 'exchanges' | 'motion'>): Generated {
  const players = resolveFormation(p.formation, p.strength, p.modifier, p.qDepth);
  let base: Assignment[];
  let exchanges: Exchange[] = [];
  let warnings: string[] = [];
  let motion: Play['motion'];
  if (p.source.kind === 'concept') base = resolveConcept(p.source.id, players, p.strength);
  else if (p.source.kind === 'digits') base = resolveDigits(p.source.x, p.source.y, p.source.z);
  else if (p.source.kind === 'run') {
    const r = resolveRun(p.source.id, players, p.strength, p.motion);
    base = r.assignments; exchanges = r.exchanges; warnings = r.warnings; motion = r.motion;
  } else {
    base = p.assignments.map(({ custom: _c, ...rest }) => rest);
    exchanges = p.exchanges;
  }
  return { assignments: applyTags(base, p.tags), exchanges, warnings, motion };
}

/** Problems with the play's prerequisites (e.g. a Toss outside the Gun). Never blocks: legality is the coach's call. */
export function playWarnings(p: Play): string[] {
  if (isDrawn(p)) return [];
  return generate(p).warnings;
}

/** The play's call. A drawn play has no call of its own: its name stands in. */
export function playCall(p: Play): string {
  if (isDrawn(p)) return p.name;
  const fields: Parameters<typeof formatCall>[0] = {
    tempo: p.tempo, formation: p.formation, modifier: p.modifier, strength: p.strength, motion: p.motion as CallFields['motion'],
    source: p.source.kind === 'concept' || p.source.kind === 'digits' || p.source.kind === 'run' ? p.source : { kind: 'concept', id: 'custom' },
    tags: p.tags,
  };
  return formatCall(fields);
}

/** A new play from parsed call fields. */
export function createPlay(id: string, c: CallFields, qDepth?: number): Play {
  const concept = c.source.kind === 'concept' ? conceptById(c.source.id) : undefined;
  const play: Play = {
    id, name: '', formation: c.formation, strength: c.strength, source: c.source, tags: c.tags,
    assignments: [], exchanges: [], launch: concept?.launch ?? 'Quick',
    read: { preSnap: concept?.read ?? '', progression: [] },
    category: '', situations: [], beats: concept?.beats ?? [], weakVs: [], coachingPoints: '',
  };
  if (c.tempo) play.tempo = c.tempo;
  if (c.modifier) play.modifier = c.modifier;
  if (c.motion) play.motion = c.motion;
  if (qDepth !== undefined && qDepth !== formationQDepth(c.formation)) play.qDepth = qDepth;
  const g = generate(play);
  if (g.motion && !play.motion) play.motion = g.motion;
  play.assignments = g.assignments;
  play.exchanges = g.exchanges;
  play.name = playCall(play);
  return play;
}

/** "Reset": rebuild assignments from the source and tags, dropping manual route edits. A drawn play has nothing to rebuild. */
export function regenerate(p: Play): Play {
  if (isDrawn(p)) return p;
  const g = generate(p);
  const { alignment: _a, ...rest } = p;
  const out: Play = { ...rest, assignments: g.assignments, exchanges: g.exchanges };
  if (g.motion && !p.motion) out.motion = g.motion;
  return out;
}

const neg = (n: number): number => (n === 0 ? 0 : -n);
const other = <T extends 'R' | 'L'>(s: T): T => (s === 'R' ? 'L' : 'R') as T;

/** Mirror the play: strength, launch side, manual points, drawn motion. Names follow the new call (a drawn play keeps its name). */
export function flipPlay(p: Play): Play {
  const out: Play = {
    ...p,
    strength: other(p.strength),
    assignments: p.assignments.map((a) => (a.custom ? { ...a, custom: a.custom.map((q) => ({ x: neg(q.x), y: q.y })) } : a)),
    exchanges: p.exchanges.map((e) => ({ ...e, at: { x: neg(e.at.x), y: e.at.y } })),
  };
  if (p.alignment) out.alignment = Object.fromEntries(Object.entries(p.alignment).map(([id, q]) => [id, { x: neg(q.x), y: q.y }]));
  if (p.motion?.path) out.motion = { ...p.motion, path: p.motion.path.map((q) => ({ x: neg(q.x), y: q.y })) };
  if (p.launchSide) out.launchSide = other(p.launchSide);
  if (p.read.escape) out.read = { ...p.read, escape: other(p.read.escape) };
  if (p.name === playCall(p)) out.name = playCall(out);
  return out;
}

/** Next free `pNNN` id. */
export function nextPlayId(pb: Playbook): string {
  const max = Math.max(0, ...pb.plays.map((p) => Number(/^p(\d+)$/.exec(p.id)?.[1] ?? 0)));
  return `p${String(max + 1).padStart(3, '0')}`;
}
