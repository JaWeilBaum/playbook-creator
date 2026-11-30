import { resolveConcept } from './concept';
import { motionPath } from './motion';
import { buildRoutePoints, ROUTES } from './routes';
import type { Assignment, Exchange, Id, Play, Players, Pt, Route, Side } from '../types';

export interface RunDef { id: string; label: string; base: string; needs: string }
export const RUNS: RunDef[] = [
  { id: 'jet', label: 'Jet', base: 'jet', needs: 'Jet motion' },
  { id: 'jetpass', label: 'Jet Pass', base: 'jet', needs: 'Jet motion' },
  { id: 'jetfake', label: 'Jet Fake', base: 'jet', needs: 'Jet motion' },
  { id: 'toss', label: 'Toss', base: 'toss', needs: 'Gun' },
  { id: 'tosspass', label: 'Toss Pass', base: 'toss', needs: 'Gun' },
  { id: 'draw', label: 'Draw', base: 'draw', needs: 'Gun' },
  { id: 'reverse', label: 'Reverse', base: 'reverse', needs: 'Jet motion' },
  { id: 'reversepass', label: 'Reverse Pass', base: 'reverse', needs: 'Jet motion' },
  { id: 'qbreturn', label: 'QB Return', base: 'qbreturn', needs: 'Y near Q' },
  { id: 'fleaflicker', label: 'Flea Flicker', base: 'qbreturn', needs: 'Y near Q' },
  { id: 'throwback', label: 'Throwback', base: 'throwback', needs: 'a pitch or handoff first' },
  { id: 'double', label: 'Double', base: 'double', needs: 'Z or X behind the line' },
];
/** Runs that start from Jet motion (jet family and reverses). */
export const needsJetMotion = (id: string): boolean => ['jet', 'reverse'].includes(runById(id)?.base ?? '');
export const runById = (id: string): RunDef | undefined => RUNS.find((r) => r.id === id);

/** The concept a Jet Fake turns into after the fake (Flood: the spec's own Jet example). */
export const JET_FAKE_CONCEPT = 'flood';

const r = (id: string, path: [number, number][]): Route => ({ id, path, end: 'arrow', depthEditable: false });
/** Ball-carrier routes, drawn zig-zag. [inside, depth]; all shapes are proposals like the pass routes. */
export const RUN_ROUTES: Record<string, Route> = Object.fromEntries([
  r('edge', [[-6, -2], [-10, 2], [-11, 10]]),
  r('sweep', [[-4, -3.5], [-9, -1], [-10, 6]]),
  r('drawrun', [[1, -4], [2, -2], [2, 5], [3, 12]]),
  r('reversetail', [[-5, -3]]),
  r('reversecarry', [[3, -2], [6, -3], [14, -2.5], [20, 2], [22, 10]]),
  r('qreturny', [[1, -4], [1, -2.5]]),
  r('qrun', [[0, -2.5], [3, 0], [6, 8]]),
  r('qstay', [[0, -2.5]]),
  r('qrelease', [[0, -1], [-2, 3], [-4, 10]]),
  r('lateral', [[1.5, -2.5], [2, -2.5]]),
].map((x) => [x.id, x]));
export const isCarrierRoute = (id?: string): boolean => !!id && id in RUN_ROUTES;
export const routeDef = (id: string): Route | undefined => ROUTES[id] ?? RUN_ROUTES[id];

export interface RunResult {
  assignments: Assignment[];
  exchanges: Exchange[];
  warnings: string[];
  /** Motion the run needs when the play has none. */
  motion?: { type: 'Jet'; player: Id };
}

const RECEIVERS: Id[] = ['X', 'Y', 'Z'];
const ORDER: Id[] = ['X', 'Y', 'Z', 'C', 'Q'];
const px = (n: number): number => (n === 0 ? 0 : n);

/** The widest receiver (not `except`) on one side, falling back to the widest anywhere. */
function outsideOn(players: Players, side: number, except: Id[]): Id {
  const pool = RECEIVERS.filter((p) => !except.includes(p));
  const onSide = pool.filter((p) => Math.sign(players[p].x) === side);
  const best = (list: Id[]) => [...list].sort((a, b) => Math.abs(players[b].x) - Math.abs(players[a].x))[0]!;
  return onSide.length ? best(onSide) : best(pool);
}

/**
 * Assignments and exchanges for a run play (spec §9). Receivers without a job
 * run `go` to clear space; C keeps `sit`. `needs` problems come back as
 * warnings, never errors: the coach decides what is legal.
 */
export function resolveRun(id: string, players: Players, strength: Side, motion?: Play['motion']): RunResult {
  const def = runById(id);
  if (!def) throw new Error(`Unknown run: ${id}`);

  const jobs = new Map<Id, Assignment>(ORDER.map((p) => [p, { player: p, routeId: p === 'C' ? 'sit' : p === 'Q' ? undefined : 'go' }]));
  const give = (player: Id, routeId: string) => jobs.set(player, { player, routeId });
  const ex: Exchange[] = [];
  const warnings: string[] = [];
  const add = (type: Exchange['type'], from: Id, to: Id | null, at: Pt) => ex.push({ type, from, to, at: { x: px(at.x), y: at.y }, order: ex.length + 1 });

  // Runs that start from Jet motion
  const jetFamily = def.base === 'jet' || def.base === 'reverse';
  let autoMotion: RunResult['motion'];
  let carrier: Id = 'Y';
  let dir = 0;
  if (jetFamily) {
    if (motion && motion.type !== 'Jet') warnings.push(`${def.label} needs Jet motion; the motion is ${motion.type}.`);
    if (!motion) autoMotion = { type: 'Jet', player: 'Y' };
    carrier = motion?.player ?? 'Y';
    dir = motionPath('Jet', players[carrier], strength).side;
    add('handoff', 'Q', carrier, { x: 0, y: -3 });
  }
  const needGun = () => { if (players.Y.y > -3 || players.Y.x === 0) warnings.push(`${def.label} needs the Gun formation.`); };

  switch (id) {
    case 'jet':
      give(carrier, 'edge');
      break;
    case 'jetpass': {
      give(carrier, 'edge');
      const target = outsideOn(players, dir, [carrier]);
      const edge = buildRoutePoints({ x: 0, y: -3 }, RUN_ROUTES.edge!, { strength, side: dir as 1 | -1 });
      add('forward', carrier, target, edge[1]!);
      break;
    }
    case 'jetfake': {
      ex.length = 0;
      add('fake', 'Q', carrier, { x: 0, y: -3 });
      for (const a of resolveConcept(JET_FAKE_CONCEPT, players, strength)) jobs.set(a.player, a);
      give(carrier, 'edge');
      break;
    }
    case 'reverse':
    case 'reversepass': {
      const taker = outsideOn(players, dir, [carrier]);
      give(carrier, 'reversetail');
      give(taker, 'reversecarry');
      const h = { x: Math.sign(players[taker].x) * (Math.abs(players[taker].x) - 6), y: -3 };
      add('handoff', carrier, taker, h);
      if (id === 'reversepass') {
        const target = outsideOn(players, -dir, [carrier, taker]);
        const pts = buildRoutePoints(players[taker], RUN_ROUTES.reversecarry!, { strength });
        add('forward', taker, target, pts[3]!);
      }
      break;
    }
    case 'toss':
    case 'tosspass': {
      needGun();
      give('Y', 'sweep');
      add('backward', 'Q', 'Y', { x: players.Y.x / 2, y: -4 });
      if (id === 'tosspass') {
        const pts = buildRoutePoints(players.Y, RUN_ROUTES.sweep!, { strength });
        add('forward', 'Y', outsideOn(players, Math.sign(players.Y.x) || (strength === 'R' ? 1 : -1), ['Y']), pts[1]!);
      }
      break;
    }
    case 'draw':
      needGun();
      give('Y', 'drawrun');
      add('handoff', 'Q', 'Y', { x: players.Y.x / 2, y: -4 });
      break;
    case 'qbreturn':
    case 'fleaflicker': {
      if (Math.abs(players.Y.x) > 4 || players.Y.y > -1) warnings.push(`${def.label} needs Y near Q.`);
      give('Y', 'qreturny');
      add('handoff', 'Q', 'Y', { x: players.Y.x / 2, y: -4 });
      add('backward', 'Y', 'Q', { x: players.Y.x / 4, y: -2.5 });
      if (id === 'qbreturn') give('Q', 'qrun');
      else {
        give('Q', 'qstay');
        add('forward', 'Q', outsideOn(players, strength === 'R' ? 1 : -1, ['Y']), { x: 0, y: -2.5 });
      }
      break;
    }
    case 'throwback': {
      warnings.push(...(players.Y.y > -3 ? [`${def.label} needs a pitch or handoff first: here Y takes a pitch.`] : []));
      give('Y', 'sweep');
      give('Q', 'qrelease');
      add('backward', 'Q', 'Y', { x: players.Y.x / 2, y: -4 });
      add('forward', 'Y', 'Q', buildRoutePoints(players.Y, RUN_ROUTES.sweep!, { strength })[1]!);
      break;
    }
    case 'double': {
      const behind = (['Z', 'X'] as Id[]).find((p) => players[p].y < 0);
      if (!behind) warnings.push(`${def.label} needs Z or X behind the line.`);
      const c: Id = behind ?? 'Z';
      const target: Id = 'Y'; // the receiver who is never the pitch man
      give(c, 'lateral');
      give(target, 'go');
      add('backward', 'Q', c, { x: players[c].x / 2, y: -3 });
      add('forward', c, target, buildRoutePoints(players[c], RUN_ROUTES.lateral!, { strength })[2]!);
      break;
    }
  }

  const assignments = ORDER.map((p) => jobs.get(p)!).filter((a) => a.routeId);
  return { assignments, exchanges: ex, warnings, ...(autoMotion ? { motion: autoMotion } : {}) };
}
