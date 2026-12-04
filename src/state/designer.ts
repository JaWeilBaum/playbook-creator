import { useSyncExternalStore } from 'react';
import { parseCall, type CallFields } from '../core/call';
import { freezePlay } from '../core/draw';
import { allowedModifiers, formationNameError, formationNames, formationQDepth, mirror, withSavedFormations } from '../core/formation';
import { buildPaths } from '../core/geometry';
import { t, type TextKey } from '../i18n/en';
import { createPlay, flipPlay, isDrawn, nextPlayId, playCall, regenerate } from '../core/play';
import { needsJetMotion } from '../core/runs';
import { renamePlayFormation } from '../core/savedFormations';
import { canonical } from '../core/playbook';
import type { Id, Play, Playbook, SavedFormation } from '../types';
import { onFormationsReplaced, type Session } from './session';

/** Blitz preview on the designer field: which side(s) show the hot-rule routes. */
export type Blitz = 'off' | 'L' | 'R' | 'both';

/** What a tap or drag on the field does in Draw mode. */
export type Tool = 'move' | 'route' | 'motion' | 'exchange';
/** A selected player, or one of its route points (`index` counts from 1). */
export interface Selection { player: Id; index?: number }

export interface DesignerState {
  /** The play being designed (id "draft" until it is saved). */
  play: Play;
  /** Yards from the ball to the attacked goal line. */
  spot: number;
  blitz: Blitz;
  /** Advice row chosen in the advice panel ('' = none). */
  adviceRow: string;
  canUndo: boolean;
  canRedo: boolean;
  /** Draw-mode tool (view state, not part of undo history). */
  tool: Tool;
  selected?: Selection;
}

const START = 'Deuce Right – Mesh';

function initial(): DesignerState {
  const r = parseCall(START);
  if (!r.ok) throw new Error(r.error);
  return { play: createPlay('draft', r.call), spot: 25, blitz: 'off', adviceRow: '', canUndo: false, canRedo: false, tool: 'move' };
}

/** Undo steps kept; the oldest is dropped beyond this. */
export const HISTORY_LIMIT = 100;

// Module level, so the work survives switching screens.
let state: DesignerState = initial();
const listeners = new Set<() => void>();
// Undo history of the play only (spot, blitz and advice row are view settings).
let past: Play[] = [];
let future: Play[] = [];
/** Inside beginEdit/endEdit: only the first change records a step. */
let inEdit = false;
let editRecorded = false;

function update(patch: Partial<DesignerState>): void {
  state = { ...state, ...patch, canUndo: past.length > 0, canRedo: future.length > 0 };
  // A drawn play has no blitz preview (and no toggle to turn it off): every route to one (delete, undo, redo…) clears it.
  if (state.blitz !== 'off' && isDrawn(state.play)) state.blitz = 'off';
  for (const fn of listeners) fn();
}

function clearHistory(): void {
  past = [];
  future = [];
  inEdit = false;
  editRecorded = false;
}

/** Every recorded play change goes through here. */
function commit(next: Play): void {
  if (next === state.play) return;
  if (!inEdit || !editRecorded) {
    past.push(state.play);
    if (past.length > HISTORY_LIMIT) past.shift();
    future = [];
    editRecorded = inEdit;
  }
  update({ play: next });
}

/** The current designer state (a new object after every change). */
export const designer = (): DesignerState => state;

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The designer state; the component re-renders on every change. */
export function useDesigner(): DesignerState {
  return useSyncExternalStore(subscribe, designer, designer);
}

/** Back to the starting draft (tests). */
export function resetDesigner(): void {
  clearHistory();
  state = initial();
  for (const fn of listeners) fn();
}

export function setPlay(next: Play | ((p: Play) => Play)): void {
  commit(typeof next === 'function' ? next(state.play) : next);
}

/** Start a gesture (a drag): the setPlay calls until endEdit form one undo step. */
export function beginEdit(): void {
  inEdit = true;
  editRecorded = false;
}
export function endEdit(): void {
  inEdit = false;
  editRecorded = false;
}

/** Step back one change. The play keeps its current id, so undo after saving still edits the saved play. */
export function undo(): void {
  if (inEdit) return; // mid-drag: the open step would be lost
  const prev = past.pop();
  if (!prev) return;
  future.push(state.play);
  update({ play: { ...prev, id: state.play.id } });
}
export function redo(): void {
  if (inEdit) return;
  const next = future.pop();
  if (!next) return;
  past.push(state.play);
  update({ play: { ...next, id: state.play.id } });
}
/** A saved formation was renamed: the play and its undo history use the new name. Not an undo step itself. */
export function formationRenamed(from: string, to: string): void {
  const re = (p: Play): Play => renamePlayFormation(p, from, to);
  past = past.map(re);
  future = future.map(re);
  const play = re(state.play);
  if (play !== state.play) update({ play });
}
/**
 * The playbook's saved formations changed from `before` to `after`. Where the designer play or its undo history is a
 * generated play on a formation that is gone, it becomes a drawn play that looks the same (resolved against `before`).
 * The session calls this on every playbook change (delete, load, import, merge…); see `onFormationsReplaced`.
 */
export function formationsReplaced(before: SavedFormation[], after: SavedFormation[]): void {
  const kept = new Set(after.map((f) => f.name));
  const gone = new Set(before.map((f) => f.name).filter((n) => !kept.has(n)));
  if (gone.size === 0) return;
  withSavedFormations(before, () => {
    // Frozen at the default spot, like deleteFormation freezes the playbook copy: near the goal a freeze would clip points.
    const fr = (p: Play): Play => (!isDrawn(p) && gone.has(p.formation) ? freezePlay(p, 25) : p);
    past = past.map(fr);
    future = future.map(fr);
    const play = fr(state.play);
    if (play !== state.play) update({ play });
  });
}
onFormationsReplaced(formationsReplaced);
export const setSpot = (spot: number): void => update({ spot });
export const setBlitz = (blitz: Blitz): void => update({ blitz });
export const setAdviceRow = (adviceRow: string): void => update({ adviceRow });
export const setTool = (tool: Tool): void => update({ tool });
export const select = (selected: Selection | undefined): void => update({ selected });

/**
 * The designer holds a drawn play that opening another play would lose: never saved, its saved copy is gone,
 * or it differs from its saved copy in `pb`. A generated play can be rebuilt from its call, so it never counts.
 */
export function unsavedDrawing(pb: Playbook): boolean {
  const current = state.play;
  if (!isDrawn(current)) return false;
  const saved = pb.plays.find((p) => p.id === current.id);
  return !saved || JSON.stringify(canonical(saved)) !== JSON.stringify(canonical(current));
}

/** Load an existing play into the designer (used by the Playbook screen). */
export function openPlay(p: Play): void {
  clearHistory();
  update({ play: structuredClone(p), blitz: 'off', tool: 'move', selected: undefined });
}

function fieldsOf(p: Play): CallFields {
  const source = p.source.kind === 'concept' || p.source.kind === 'digits' || p.source.kind === 'run' ? p.source : ({ kind: 'concept', id: 'mesh' } as const);
  return { tempo: p.tempo, formation: p.formation, modifier: p.modifier, strength: p.strength, motion: p.motion as CallFields['motion'], source, tags: p.tags };
}

/** Rebuild the play from changed call fields. Hand edits are dropped; the read text stays unless `resetRead` (the concept changed). */
export function changeCall(patch: Partial<CallFields>, resetRead = false): void {
  commit(rebuilt(state.play, patch, resetRead));
}

function rebuilt(current: Play, patch: Partial<CallFields>, resetRead: boolean): Play {
  const f = { ...fieldsOf(current), ...patch };
  // Motion that a Jet-based run added for itself goes away when the play no longer needs it.
  const wasJetRun = current.source.kind === 'run' && needsJetMotion(current.source.id);
  const stillJetRun = f.source.kind === 'run' && needsJetMotion(f.source.id);
  if (patch.source && wasJetRun && !stillJetRun && f.motion?.type === 'Jet' && f.motion.player === 'Y') f.motion = undefined;
  if (f.modifier && !allowedModifiers(f.formation).includes(f.modifier)) f.modifier = undefined;
  const next = createPlay(current.id, f, current.qDepth);
  const merged: Play = { ...current, formation: next.formation, strength: next.strength, source: next.source, tags: next.tags, assignments: next.assignments, exchanges: next.exchanges, name: next.name };
  for (const k of ['tempo', 'modifier', 'motion'] as const) {
    if (next[k] === undefined) delete merged[k];
    else (merged as unknown as Record<string, unknown>)[k] = next[k];
  }
  if (resetRead) { merged.read = next.read; merged.launch = next.launch; merged.beats = next.beats; }
  delete merged.alignment; // a structural change starts from the generated alignment again
  return merged;
}

/** Parse a typed call and apply it. A typed call is the whole truth: anything it leaves out (tempo, modifier, motion) is cleared. */
export function applyCall(text: string): { ok: true } | { ok: false; error: string } {
  const r = parseCall(text);
  if (!r.ok) return r;
  changeCall({ tempo: undefined, modifier: undefined, motion: undefined, ...r.call }, true);
  return { ok: true };
}

export const flip = (): void => setPlay(flipPlay);
/** Drop hand edits: routes and alignment come from the source again. */
export const resetRoutes = (): void => setPlay(regenerate);
/** Keep the drawing but treat it as a new, unsaved play. */
export const newPlay = (): void => update({ play: { ...state.play, id: 'draft' } });

/** Turn the play into a drawn play that looks the same (one undo step). A drawn play stays as it is. */
export function enterDraw(): void {
  if (isDrawn(state.play)) return;
  commit(freezePlay(state.play, state.spot));
}

/**
 * Back from a drawing to a generated play with `source`. The formation stays if it still exists, else plain Deuce (no modifier);
 * a drawn motion cannot be regenerated, so it is dropped. One undo step.
 */
export function leaveDraw(source: CallFields['source']): void {
  const known = formationNames().includes(state.play.formation);
  // A missing formation falls back to plain Deuce: the old modifier belonged to the old formation.
  changeCall(known ? { source, motion: undefined } : { source, formation: 'Deuce', modifier: undefined, motion: undefined }, true);
  update({ tool: 'move', selected: undefined });
}

/** Rename the play (the name of a drawn play). One undo step. */
export const setName = (name: string): void => setPlay((p) => ({ ...p, name }));

/** Change the QB depth (the formation's own depth is the default and is not stored). */
export function setQDepth(v: number): void {
  const isDefault = v === formationQDepth(state.play.formation);
  const next = regenerate({ ...state.play, qDepth: isDefault ? undefined : v });
  if (isDefault) delete next.qDepth;
  setPlay(next);
}

/** Put the play into the session's playbook: a draft gets the next free id, a saved play is replaced. */
export function savePlay(session: Session): { ok: true; id: string } | { ok: false } {
  if (session.readOnly) return { ok: false };
  const current = state.play;
  const id = current.id === 'draft' ? nextPlayId(session.playbook) : current.id;
  const name = isDrawn(current) ? current.name.trim() || t('designer.drawnDefaultName') : playCall(current);
  const saved: Play = { ...current, id, name };
  update({ play: saved });
  session.edit((pb) => ({ ...pb, plays: [...pb.plays.filter((p) => p.id !== saved.id), saved] }));
  return { ok: true, id };
}

/**
 * Save the play's current alignment (with its QB depth) as a new formation in the session's playbook,
 * stored in the Right orientation, and switch the play to it. The play looks the same afterwards; one undo step.
 * A drawn play is not rebuilt: it only takes the new name as its formation label.
 */
export function saveFormation(session: Session, name: string): { ok: true } | { ok: false; error: TextKey } {
  if (session.readOnly) return { ok: false, error: 'designer.readOnly' };
  const err = formationNameError(name, (session.playbook.formations ?? []).map((f) => f.name));
  if (err) return { ok: false, error: `formation.error.${err}` };
  const current = state.play;
  const drawn = buildPaths(current).players;
  const formation: SavedFormation = { name, players: current.strength === 'L' ? mirror(drawn) : drawn };
  session.edit((pb) => ({ ...pb, formations: [...(pb.formations ?? []), formation] }));
  // A drawn play keeps its drawing: the formation is only its label.
  if (isDrawn(current)) {
    const { modifier: _m, ...label } = current;
    commit({ ...label, formation: name });
    return { ok: true };
  }
  const { qDepth: _drawnDepth, ...rest } = current; // the new formation carries the depth as its default
  commit(rebuilt(rest, { formation: name, modifier: undefined }, false));
  return { ok: true };
}
