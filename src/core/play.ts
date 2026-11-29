import { formatCall, type CallFields } from './call';
import { applyTags, conceptById, resolveConcept, resolveDigits } from './concept';
import { resolveFormation } from './formation';
import type { Assignment, Play, Playbook } from '../types';

/** Assignments generated from the play's source, motion-independent set alignment, and tags. Manual edits are dropped. */
function generate(p: Pick<Play, 'formation' | 'modifier' | 'strength' | 'qDepth' | 'source' | 'tags' | 'assignments'>): Assignment[] {
  const players = resolveFormation(p.formation, p.strength, p.modifier, p.qDepth);
  let base: Assignment[];
  if (p.source.kind === 'concept') base = resolveConcept(p.source.id, players, p.strength);
  else if (p.source.kind === 'digits') base = resolveDigits(p.source.x, p.source.y, p.source.z);
  else base = p.assignments.map(({ custom: _c, ...rest }) => rest);
  return applyTags(base, p.tags);
}

export function playCall(p: Play): string {
  const fields: Parameters<typeof formatCall>[0] = {
    tempo: p.tempo, formation: p.formation, modifier: p.modifier, strength: p.strength, motion: p.motion as CallFields['motion'],
    source: p.source.kind === 'concept' || p.source.kind === 'digits' ? p.source : { kind: 'concept', id: p.source.kind === 'run' ? p.source.id : 'custom' },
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
  if (qDepth !== undefined && qDepth !== 4) play.qDepth = qDepth;
  play.assignments = generate(play);
  play.name = playCall(play);
  return play;
}

/** "Reset": rebuild assignments from the source and tags, dropping manual route edits. */
export function regenerate(p: Play): Play {
  return { ...p, assignments: generate(p) };
}

const neg = (n: number): number => (n === 0 ? 0 : -n);
const other = <T extends 'R' | 'L'>(s: T): T => (s === 'R' ? 'L' : 'R') as T;

/** Mirror the play: strength, launch side, manual points. Names follow the new call. */
export function flipPlay(p: Play): Play {
  const out: Play = {
    ...p,
    strength: other(p.strength),
    assignments: p.assignments.map((a) => (a.custom ? { ...a, custom: a.custom.map((q) => ({ x: neg(q.x), y: q.y })) } : a)),
  };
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
