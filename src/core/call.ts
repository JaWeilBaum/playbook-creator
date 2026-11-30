import { conceptById } from './concept';
import { allowedModifiers, formationNames } from './formation';
import { MOTIONS, type MotionType } from './motion';
import { ROUTES } from './routes';
import { RUNS, runById } from './runs';
import type { Id, Modifier, Play, Side } from '../types';

export type Tempo = NonNullable<Play['tempo']>;
export interface CallFields {
  tempo?: Tempo;
  formation: string;
  modifier?: Modifier;
  strength: Side;
  motion?: { type: MotionType; player: Id };
  source: Extract<Play['source'], { kind: 'concept' | 'digits' | 'run' }>;
  tags: { player: Id; routeId: string }[];
}
export type ParseCallResult = { ok: true; call: CallFields } | { ok: false; error: string };

const SEP = ' – ';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ci = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const TEMPOS: Tempo[] = ['Go', 'Normal', 'Freeze'];

/** `[Tempo] – [Formation] [Modifier] [Strength] – [Motion] – [Play] – [Tags]` */
export function formatCall(c: Pick<CallFields, 'tempo' | 'formation' | 'modifier' | 'strength' | 'motion' | 'source' | 'tags'>): string {
  const parts: string[] = [];
  if (c.tempo) parts.push(c.tempo);
  parts.push([c.formation, c.modifier, c.strength === 'R' ? 'Right' : 'Left'].filter(Boolean).join(' '));
  // Jet, Jet Pass and Jet Fake already say "Jet motion": the motion word is left out.
  const impliesJet = c.source.kind === 'run' && ['jet', 'jetpass', 'jetfake'].includes(c.source.id);
  if (c.motion && !(impliesJet && c.motion.type === 'Jet' && c.motion.player === 'Y')) {
    parts.push(c.motion.player === 'Y' ? c.motion.type : `${c.motion.player} ${c.motion.type}`);
  }
  parts.push(
    c.source.kind === 'digits' ? `${c.source.x}-${c.source.y}-${c.source.z}`
    : c.source.kind === 'run' ? (runById(c.source.id)?.label ?? cap(c.source.id))
    : cap(c.source.id),
  );
  if (c.tags.length) parts.push(c.tags.map((t) => `${t.player} ${cap(t.routeId)}`).join(', '));
  return parts.join(SEP);
}

/** Words the QB has to say. Each digit counts as one word. */
export function spokenWords(call: string): number {
  return call
    .split(/\s+[–—-]\s+|\s+/)
    .flatMap((w) => (/^\d-\d-\d$/.test(w) ? w.split('-') : w.split(/,\s*/)))
    .filter((w) => w && !/^[–—-]$/.test(w)).length;
}

const fail = (error: string): ParseCallResult => ({ ok: false, error });

export function parseCall(text: string): ParseCallResult {
  const segs = text.trim().split(/\s+[–—-]\s+/).map((s) => s.trim()).filter(Boolean);
  if (segs.length === 0) return fail('Type a call, for example "Deuce Right – Mesh".');

  let tempo: Tempo | undefined;
  const t = TEMPOS.find((x) => ci(x, segs[0]!));
  if (t) { tempo = t; segs.shift(); }

  const head = segs.shift();
  if (!head) return fail('Add a formation and strength, for example "Deuce Right".');
  const words = head.split(/\s+/);
  const formation = formationNames().find((n) => ci(n, words[0]!));
  if (!formation) return fail(`Unknown formation "${words[0]}". Try: ${formationNames().join(', ')}.`);
  let modifier: Modifier | undefined;
  let i = 1;
  const mod = (['Tight', 'Wide'] as Modifier[]).find((m) => words[i] && ci(m, words[i]!));
  if (mod) {
    if (!allowedModifiers(formation).includes(mod)) return fail(`${mod} is not allowed on ${formation}.`);
    modifier = mod;
    i++;
  }
  const sw = words[i]?.toLowerCase();
  const strength: Side | undefined = sw === 'right' || sw === 'r' ? 'R' : sw === 'left' || sw === 'l' ? 'L' : undefined;
  if (!strength) return fail('Say the strength: Right or Left.');
  if (words.length > i + 1) return fail(`Unexpected "${words.slice(i + 1).join(' ')}" after the strength.`);

  let motion: CallFields['motion'];
  let source: CallFields['source'] | undefined;
  const tags: CallFields['tags'] = [];
  let bareJet = false;
  for (const seg of segs) {
    const digits = /^(\d)-(\d)-(\d)$/.exec(seg);
    const concept = conceptById(seg.toLowerCase());
    const run = RUNS.find((x) => x.id === seg.toLowerCase().replace(/\s+/g, ''));
    const mo = /^(?:([XYZ])\s+)?(\w+)$/i.exec(seg);
    const motionType = mo && MOTIONS.find((m) => ci(m, mo[2]!));
    if (digits || concept || (run && run.id !== 'jet')) {
      if (source) return fail('A call has one play. Remove the extra one.');
      source = digits ? { kind: 'digits', x: +digits[1]!, y: +digits[2]!, z: +digits[3]! } : concept ? { kind: 'concept', id: concept.id } : { kind: 'run', id: run!.id };
    } else if (motionType) {
      if (/^jet$/i.test(seg)) bareJet = true;
      motion = { type: motionType, player: (mo![1]?.toUpperCase() as Id | undefined) ?? 'Y' };
    } else {
      const parts = seg.split(/,\s*/).map((p) => /^([CXYZ])\s+([A-Za-z]+)$/i.exec(p));
      if (parts.every((p) => p && ROUTES[p[2]!.toLowerCase()])) {
        for (const p of parts) tags.push({ player: p![1]!.toUpperCase() as Id, routeId: p![2]!.toLowerCase() });
      } else {
        return fail(`Do not understand "${seg}".`);
      }
    }
  }
  // A lone "Jet" with no other play is the Jet run (it brings its own Jet motion).
  if (!source && bareJet) source = { kind: 'run', id: 'jet' };
  if (!source) return fail('Add a play: a concept name, a run, or three digits.');
  if (source.kind === 'digits' && [source.x, source.y, source.z].some((d) => !Object.values(ROUTES).some((r) => r.digit === d))) {
    return fail('Digits must be 0 to 9.');
  }
  const call: CallFields = { formation, strength, source, tags };
  if (tempo) call.tempo = tempo;
  if (modifier) call.modifier = modifier;
  if (motion) call.motion = motion;
  return { ok: true, call };
}
