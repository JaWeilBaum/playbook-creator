// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { resolveFormation, setSavedFormations, withSavedFormations } from '@/core/formation';
import { buildPaths } from '@/core/geometry';
import { parseCall } from '@/core/call';
import { createPlay, isDrawn, playCall } from '@/core/play';
import { freezePlay } from '@/core/draw';
import { emptyPlaybook, serializePlaybook } from '@/core/playbook';
import { Session } from '@/state/session';
import type { Play } from '@/types';
import {
  applyCall, beginEdit, changeCall, designer, endEdit, enterDraw, flip, leaveDraw, formationRenamed, formationsReplaced, newPlay, openPlay, redo, resetDesigner, resetRoutes, saveFormation, savePlay, setAdviceRow, setBlitz,
  select, setName, setPlay, setQDepth, setSpot, setTool, subscribe, undo, unsavedDrawing, useDesigner,
} from '@/state/designer';
import { movePlayer } from '@/core/edit';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const mk = (id: string, text: string) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return createPlay(id, r.call);
};
const newSession = () => new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });

afterEach(() => setSavedFormations(undefined));
beforeEach(() => resetDesigner());

test('starts with a draft Deuce Right – Mesh, ball at 25, no blitz, no advice row', () => {
  const s = designer();
  expect(s.play.id).toBe('draft');
  expect(playCall(s.play)).toBe('Deuce Right – Mesh');
  expect(s.spot).toBe(25);
  expect(s.blitz).toBe('off');
  expect(s.adviceRow).toBe('');
});

test('openPlay loads a copy of the play and turns the blitz preview off', () => {
  setBlitz('L');
  const p = mk('p007', 'Trips Left – Flood');
  openPlay(p);
  expect(designer().play).toEqual(p);
  expect(designer().play).not.toBe(p);
  expect(designer().blitz).toBe('off');
});

test('subscribers hear every change and can unsubscribe', () => {
  const fn = vi.fn();
  const off = subscribe(fn);
  setSpot(10);
  setBlitz('both');
  expect(fn).toHaveBeenCalledTimes(2);
  off();
  setSpot(12);
  expect(fn).toHaveBeenCalledTimes(2);
  expect(designer().spot).toBe(12);
});

test('useDesigner re-renders on changes; state survives unmounting', () => {
  const { result, unmount } = renderHook(() => useDesigner());
  act(() => setSpot(8));
  expect(result.current.spot).toBe(8);
  unmount();
  const again = renderHook(() => useDesigner());
  expect(again.result.current.spot).toBe(8);
});

test('changeCall rebuilds the play; a modifier the formation does not allow is dropped', () => {
  applyCall('Deuce Tight Right – Mesh');
  expect(designer().play.modifier).toBe('Tight');
  changeCall({ formation: 'Bunch' });
  expect(designer().play.modifier).toBeUndefined();
  expect(playCall(designer().play)).toBe('Bunch Right – Mesh');
});

test('changeCall keeps the read text unless asked to reset it', () => {
  setPlay((p) => ({ ...p, read: { ...p.read, preSnap: 'mine' } }));
  changeCall({ formation: 'Trips' });
  expect(designer().play.read.preSnap).toBe('mine');
  changeCall({ source: { kind: 'concept', id: 'smash' } }, true);
  expect(designer().play.read.preSnap).not.toBe('mine');
});

test('a structural change drops the hand-set alignment', () => {
  setPlay((p) => ({ ...p, alignment: { Z: { x: 9, y: -2 } } }));
  changeCall({ formation: 'Trips' });
  expect(designer().play.alignment).toBeUndefined();
});

test('a Jet run brings its motion; leaving the run takes that motion away', () => {
  changeCall({ source: { kind: 'run', id: 'jet' } }, true);
  expect(designer().play.motion).toEqual({ type: 'Jet', player: 'Y' });
  changeCall({ source: { kind: 'concept', id: 'mesh' } }, true);
  expect(designer().play.motion).toBeUndefined();
});

test('applyCall: a typed call is the whole truth; a bad call returns the reason and changes nothing', () => {
  applyCall('Go – Trips Left – Jet – Flood – C Wheel');
  expect(playCall(designer().play)).toBe('Go – Trips Left – Jet – Flood – C Wheel');
  expect(applyCall('Deuce Right – Mesh')).toEqual({ ok: true });
  expect(designer().play.tempo).toBeUndefined();
  expect(designer().play.motion).toBeUndefined();
  const r = applyCall('Nope Right – Mesh');
  expect(r.ok).toBe(false);
  expect(!r.ok && r.error).toMatch(/unknown formation/i);
  expect(playCall(designer().play)).toBe('Deuce Right – Mesh');
});

test('flip, reset routes and new play', () => {
  flip();
  expect(playCall(designer().play)).toBe('Deuce Left – Mesh');
  setPlay((p) => ({ ...p, id: 'p004', alignment: { Z: { x: -9, y: -1 } } }));
  resetRoutes();
  expect(designer().play.alignment).toBeUndefined();
  newPlay();
  expect(designer().play.id).toBe('draft');
  expect(playCall(designer().play)).toBe('Deuce Left – Mesh');
});

test('savePlay adds a draft with the next id, replaces a saved one, and refuses read-only playbooks', () => {
  const session = newSession();
  expect(savePlay(session)).toEqual({ ok: true, id: 'p001' });
  expect(session.playbook.plays.map((p) => [p.id, p.name])).toEqual([['p001', 'Deuce Right – Mesh']]);
  expect(designer().play.id).toBe('p001');
  changeCall({ source: { kind: 'concept', id: 'smash' } }, true);
  savePlay(session);
  expect(session.playbook.plays.map((p) => [p.id, p.name])).toEqual([['p001', 'Deuce Right – Smash']]);
  newPlay();
  savePlay(session);
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001', 'p002']);
  session.readOnly = true;
  newPlay();
  expect(savePlay(session)).toEqual({ ok: false });
  expect(session.playbook.plays).toHaveLength(2);
});

test('the advice row is kept in the store', () => {
  setAdviceRow('cover2');
  expect(designer().adviceRow).toBe('cover2');
});

test('undo restores the previous play and redo re-applies it', () => {
  expect(designer().canUndo).toBe(false);
  flip();
  expect(designer().play.strength).toBe('L');
  expect(designer().canUndo).toBe(true);
  undo();
  expect(designer().play.strength).toBe('R');
  expect(designer().canRedo).toBe(true);
  redo();
  expect(designer().play.strength).toBe('L');
  expect(designer().canRedo).toBe(false);
});

test('a drag between beginEdit and endEdit is one step', () => {
  beginEdit();
  setPlay((p) => movePlayer(p, 'Z', { x: 8, y: -1 }));
  setPlay((p) => movePlayer(p, 'Z', { x: 9, y: -1 }));
  setPlay((p) => movePlayer(p, 'Z', { x: 10, y: -1 }));
  endEdit();
  expect(designer().play.alignment).toBeDefined();
  undo();
  expect(designer().play.alignment).toBeUndefined();
  expect(designer().canUndo).toBe(false);
});

test('a change that returns the same play records nothing; a new change clears redo', () => {
  setPlay((p) => p);
  expect(designer().canUndo).toBe(false);
  flip();
  undo();
  expect(designer().canRedo).toBe(true);
  resetRoutes();
  expect(designer().canRedo).toBe(false);
});

test('undo after save keeps the saved id', () => {
  const session = newSession();
  flip();
  savePlay(session);
  expect(designer().play.id).toBe('p001');
  undo();
  expect(designer().play.id).toBe('p001');
  expect(designer().play.strength).toBe('R');
});

test('openPlay clears history', () => {
  flip();
  openPlay(mk('p007', 'Trips Left – Flood'));
  expect(designer().canUndo).toBe(false);
  expect(designer().canRedo).toBe(false);
});

test('history is capped at 100', () => {
  for (let i = 0; i < 101; i++) flip();
  let undos = 0;
  while (designer().canUndo) { undo(); undos++; }
  expect(undos).toBe(100);
  const before = designer();
  undo();
  expect(designer()).toBe(before);
  expect(designer().play.strength).toBe('L'); // 101 flips from R; the oldest step was dropped
});

test('undo and redo do nothing while an edit is open', () => {
  flip();
  undo();
  beginEdit();
  setPlay((p) => movePlayer(p, 'Z', { x: 8, y: -1 }));
  const mid = designer();
  undo();
  expect(designer()).toBe(mid);
  redo();
  expect(designer()).toBe(mid);
  endEdit();
  undo();
  expect(designer().play.alignment).toBeUndefined();
});

test('openPlay ends an open edit', () => {
  beginEdit();
  openPlay(mk('p007', 'Trips Left – Flood'));
  flip();
  flip();
  undo();
  expect(designer().play.strength).toBe('R');
  expect(designer().canUndo).toBe(true);
});

test('setQDepth: the saved formation\'s Q depth is the default and is not stored', () => {
  setSavedFormations([{ name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }]);
  applyCall('Empty Right – Mesh');
  setQDepth(4);
  expect(designer().play.qDepth).toBe(4);
  setQDepth(3);
  expect(designer().play.qDepth).toBeUndefined();
  expect('qDepth' in designer().play).toBe(false);
});

test('saves the dragged alignment as a Right formation', () => {
  const session = newSession();
  setPlay((p) => movePlayer(p, 'X', { x: 9, y: -1 }));
  setQDepth(3.5);
  const drawn = buildPaths(designer().play).players;
  expect(saveFormation(session, 'Nub')).toEqual({ ok: true });
  expect(session.playbook.formations).toEqual([{ name: 'Nub', players: drawn }]);
  const p = designer().play;
  expect(p.formation).toBe('Nub');
  expect(p.modifier).toBeUndefined();
  expect(p.alignment).toBeUndefined();
  expect(p.qDepth).toBeUndefined();
  expect(buildPaths(p).players).toEqual(drawn);
  undo();
  expect(designer().play.formation).toBe('Deuce');
  expect(designer().play.qDepth).toBe(3.5);
});

test('saving from a Left play stores mirrored positions and the play still looks identical', () => {
  const session = newSession();
  applyCall('Trips Wide Left – Flood');
  setPlay((p) => movePlayer(p, 'C', { x: 2, y: -2 }));
  const before = buildPaths(designer().play).players;
  expect(saveFormation(session, 'Spread')).toEqual({ ok: true });
  const stored = session.playbook.formations![0]!.players;
  expect(stored.C).toEqual({ x: -2, y: -2 });
  expect(resolveFormation('Spread', 'L')).toEqual(before);
  expect(designer().play.strength).toBe('L');
  expect(buildPaths(designer().play).players).toEqual(before);
});

test('rejects a taken name', () => {
  const session = newSession();
  expect(saveFormation(session, 'Nub')).toEqual({ ok: true });
  expect(saveFormation(session, 'nub')).toEqual({ ok: false, error: 'formation.error.taken' });
  expect(saveFormation(session, 'Deuce')).toEqual({ ok: false, error: 'formation.error.reserved' });
  expect(saveFormation(session, '')).toEqual({ ok: false, error: 'formation.error.empty' });
  expect(saveFormation(session, 'My Set')).toEqual({ ok: false, error: 'formation.error.format' });
  expect(session.playbook.formations).toHaveLength(1);
  session.readOnly = true;
  expect(saveFormation(session, 'Other')).toEqual({ ok: false, error: 'designer.readOnly' });
});

test('formationRenamed points the designer play and its undo history at the new name', () => {
  setSavedFormations([{ name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }]);
  applyCall('Empty Right – Mesh');
  flip();
  formationRenamed('Empty', 'Spread');
  expect(designer().play.formation).toBe('Spread');
  expect(designer().canUndo).toBe(true);
  undo(); // back to the Right play: still the renamed formation
  expect(designer().play.formation).toBe('Spread');
  expect(designer().play.strength).toBe('R');
  undo(); // the Deuce draft is untouched
  expect(designer().play.formation).toBe('Deuce');
  redo();
  redo();
  expect(designer().play.formation).toBe('Spread');
  expect(designer().play.strength).toBe('L');
});

test('formationRenamed leaves a play on another formation as it is', () => {
  const before = designer().play;
  formationRenamed('Empty', 'Spread');
  expect(designer().play).toBe(before);
  expect(designer().canUndo).toBe(false);
});

test('formationsReplaced freezes the designer play and its undo history on a formation that is gone, so they look the same', () => {
  const list = [{ name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }];
  setSavedFormations(list);
  applyCall('Empty Right – Mesh');
  const right = designer().play;
  flip();
  const left = designer().play;
  const looks = (p: Play) => buildPaths(p, 25).players;
  const before = [looks(right), looks(left)];
  formationsReplaced(list, []);
  setSavedFormations(undefined); // the session drops it from the registry
  expect(isDrawn(designer().play)).toBe(true);
  expect(looks(designer().play)).toEqual(before[1]);
  undo();
  expect(isDrawn(designer().play)).toBe(true);
  expect(looks(designer().play)).toEqual(before[0]);
  undo(); // the Deuce draft is untouched
  expect(designer().play.formation).toBe('Deuce');
  expect(isDrawn(designer().play)).toBe(false);
});

test('formationsReplaced leaves a play on another formation as it is', () => {
  const before = designer().play;
  formationsReplaced([{ name: 'Empty', players: resolveFormation('Deuce', 'R') }], []);
  expect(designer().play).toBe(before);
  expect(designer().canUndo).toBe(false);
});

describe('the playbook is replaced without a saved formation the draft uses', () => {
  const empty = { name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } };
  const nub = { name: 'Nub', players: { ...empty.players, X: { x: 9, y: -1 } } };
  const load = (session: Session, formations: typeof empty[]) => {
    const r = session.importText(serializePlaybook({ ...emptyPlaybook(), formations }));
    if (!r.ok) throw new Error(r.error);
  };
  const looks = (p: Play) => buildPaths(p, 25).players;

  test('an import without the formation freezes the draft and its undo history, so they look the same', () => {
    const session = newSession();
    load(session, [empty, nub]);
    applyCall('Empty Right – Mesh');
    const right = looks(designer().play);
    flip();
    const left = looks(designer().play);
    load(session, [nub]);
    expect(isDrawn(designer().play)).toBe(true);
    expect(looks(designer().play)).toEqual(left);
    undo();
    expect(isDrawn(designer().play)).toBe(true);
    expect(looks(designer().play)).toEqual(right);
    undo(); // the Deuce draft is untouched
    expect(isDrawn(designer().play)).toBe(false);
    redo();
    redo();
    expect(looks(designer().play)).toEqual(left);
  });

  test('a playbook that still has the formation leaves the draft alone', () => {
    const session = newSession();
    load(session, [empty, nub]);
    applyCall('Empty Right – Mesh');
    const before = designer().play;
    load(session, [nub, empty]);
    session.edit((pb) => ({ ...pb, formations: pb.formations!.filter((f) => f.name !== 'Nub') }));
    expect(designer().play).toBe(before);
  });
});

test('enterDraw freezes the play and turns the blitz preview off', () => {
  setSpot(12);
  setBlitz('both');
  const before = designer().play;
  enterDraw();
  expect(designer().play).toEqual(freezePlay(before, 12));
  expect(isDrawn(designer().play)).toBe(true);
  expect(designer().blitz).toBe('off');
});

test('enterDraw on a drawn play does nothing', () => {
  enterDraw();
  const drawn = designer().play;
  enterDraw();
  expect(designer().play).toBe(drawn);
  undo();
  expect(isDrawn(designer().play)).toBe(false);
  expect(designer().canUndo).toBe(false);
});

test('undo after enterDraw returns the generated play', () => {
  const before = designer().play;
  enterDraw();
  undo();
  expect(designer().play).toEqual(before);
});

test('leaveDraw back to a concept regenerates', () => {
  expect(applyCall('Trips Left – Jet – Flood')).toEqual({ ok: true });
  enterDraw();
  expect(designer().play.motion?.type).toBe('Custom');
  setPlay((p) => movePlayer(p, 'X', { x: -9, y: -1 }));
  leaveDraw({ kind: 'concept', id: 'mesh' });
  const p = designer().play;
  expect(p.source).toEqual({ kind: 'concept', id: 'mesh' });
  expect(p.formation).toBe('Trips');
  expect(p.strength).toBe('L');
  expect(p.motion).toBeUndefined();
  expect(p.alignment).toBeUndefined();
  expect(p.assignments.every((a) => a.custom === undefined)).toBe(true);
  expect(playCall(p)).toBe('Trips Left – Mesh');
  undo(); // one step back: the drawing
  expect(isDrawn(designer().play)).toBe(true);
  expect(designer().play.alignment!.X).toEqual({ x: -9, y: -1 });
});

test('leaveDraw on a play whose formation no longer exists uses Deuce', () => {
  setSavedFormations([{ name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }]);
  applyCall('Empty Right – Mesh');
  enterDraw();
  setSavedFormations(undefined);
  leaveDraw({ kind: 'concept', id: 'flood' });
  expect(designer().play.formation).toBe('Deuce');
  expect(designer().play.modifier).toBeUndefined();
  expect(playCall(designer().play)).toBe('Deuce Right – Flood');
});

test('setName renames the play as an undo step', () => {
  enterDraw();
  setName('Bunch Fade');
  expect(designer().play.name).toBe('Bunch Fade');
  undo();
  expect(designer().play.name).toBe('Deuce Right – Mesh');
});

test('savePlay keeps the drawn name', () => {
  const session = newSession();
  enterDraw();
  setName('Bunch Fade');
  expect(savePlay(session)).toEqual({ ok: true, id: expect.any(String) });
  expect(designer().play.name).toBe('Bunch Fade');
  expect(session.playbook.plays.at(-1)!.name).toBe('Bunch Fade');
});

test('empty name saves as "Drawn play"', () => {
  const session = newSession();
  enterDraw();
  setName('   ');
  savePlay(session);
  expect(designer().play.name).toBe('Drawn play');
  expect(session.playbook.plays.at(-1)!.name).toBe('Drawn play');
});

test('saveFormation on a drawn play keeps the drawing and only labels the formation', () => {
  const session = newSession();
  enterDraw();
  setPlay((p) => movePlayer(p, 'X', { x: 9, y: -1 }));
  const before = designer().play;
  expect(saveFormation(session, 'Nub')).toEqual({ ok: true });
  expect(session.playbook.formations!.map((f) => f.name)).toEqual(['Nub']);
  const p = designer().play;
  expect(p.formation).toBe('Nub');
  expect(isDrawn(p)).toBe(true);
  expect(p.alignment).toEqual(before.alignment);
  expect(p.assignments).toEqual(before.assignments);
  undo();
  expect(designer().play).toEqual(before);
});

test('leaveDraw falls back to Deuce without the old modifier', () => {
  setSavedFormations([{ name: 'Nub', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }]);
  expect(applyCall('Trips Tight Right – Mesh')).toEqual({ ok: true });
  enterDraw();
  setPlay((p) => ({ ...p, formation: 'Nub' })); // a label for a saved formation, modifier still Tight
  setSavedFormations(undefined);
  leaveDraw({ kind: 'concept', id: 'mesh' });
  expect(designer().play.formation).toBe('Deuce');
  expect(designer().play.modifier).toBeUndefined();
  expect(playCall(designer().play)).toBe('Deuce Right – Mesh');
});

test('saveFormation on a drawn play clears the modifier', () => {
  const session = newSession();
  expect(applyCall('Trips Tight Right – Mesh')).toEqual({ ok: true });
  enterDraw();
  expect(designer().play.modifier).toBe('Tight');
  expect(saveFormation(session, 'Nub')).toEqual({ ok: true });
  expect(designer().play.formation).toBe('Nub');
  expect(designer().play.modifier).toBeUndefined();
  expect('modifier' in designer().play).toBe(false);
});

test('tool and selection: default move and none; leaveDraw and openPlay reset them; not undo steps', () => {
  expect(designer().tool).toBe('move');
  expect(designer().selected).toBeUndefined();
  enterDraw();
  setTool('route');
  select({ player: 'Z' });
  expect(designer().tool).toBe('route');
  expect(designer().selected).toEqual({ player: 'Z' });
  undo(); // back before enterDraw: tool and selection are not part of history
  expect(designer().tool).toBe('route');
  redo();
  leaveDraw({ kind: 'concept', id: 'mesh' });
  expect(designer().tool).toBe('move');
  expect(designer().selected).toBeUndefined();
  enterDraw();
  setTool('exchange');
  select({ player: 'X', index: 1 });
  openPlay(mk('p007', 'Trips Left – Flood'));
  expect(designer().tool).toBe('move');
  expect(designer().selected).toBeUndefined();
});

describe('a drawn play never keeps a blitz preview', () => {
  const list = [{ name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }];

  test('deleting the formation of a blitz-previewed draft turns the preview off', () => {
    setSavedFormations(list);
    applyCall('Empty Right – Mesh');
    setBlitz('L');
    formationsReplaced(list, []);
    expect(isDrawn(designer().play)).toBe(true);
    expect(designer().blitz).toBe('off');
  });

  test('redo back to a drawn play turns the preview off', () => {
    enterDraw();
    undo();
    setBlitz('R');
    expect(designer().blitz).toBe('R');
    redo();
    expect(isDrawn(designer().play)).toBe(true);
    expect(designer().blitz).toBe('off');
  });

  test('undo back to a drawn play turns the preview off', () => {
    enterDraw();
    leaveDraw({ kind: 'concept', id: 'mesh' });
    setBlitz('both');
    undo();
    expect(isDrawn(designer().play)).toBe(true);
    expect(designer().blitz).toBe('off');
  });

  test('a drawn play ignores setBlitz', () => {
    enterDraw();
    setBlitz('L');
    expect(designer().blitz).toBe('off');
  });
});

test('formationsReplaced freezes at the default spot (25), like deleteFormation, so no point is clipped near the goal', () => {
  setSavedFormations(list5());
  applyCall('Empty Right – Smash');
  setSpot(3);
  const before = designer().play;
  formationsReplaced(list5(), []);
  const expected = withSavedFormations(list5(), () => freezePlay(before, 25));
  expect(designer().play).toEqual(expected);
  expect(withSavedFormations(list5(), () => freezePlay(before, 3))).not.toEqual(expected);
});
function list5() {
  return [{ name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } }];
}

describe('unsavedDrawing', () => {
  test('a generated draft is never an unsaved drawing', () => {
    expect(unsavedDrawing(emptyPlaybook())).toBe(false);
  });
  test('a drawn draft is unsaved until it is saved, and again after a change', () => {
    const session = newSession();
    enterDraw();
    expect(unsavedDrawing(session.playbook)).toBe(true);
    savePlay(session);
    expect(unsavedDrawing(session.playbook)).toBe(false);
    setName('Banana');
    expect(unsavedDrawing(session.playbook)).toBe(true);
  });
  test('a saved drawn play opened unchanged is not unsaved', () => {
    const saved = { ...freezePlay(mk('p004', 'Deuce Right – Mesh')), name: 'Banana' };
    const pb = { ...emptyPlaybook(), plays: [saved] };
    openPlay(saved);
    expect(unsavedDrawing(pb)).toBe(false);
    expect(unsavedDrawing(emptyPlaybook())).toBe(true); // its saved copy is gone
  });
});
