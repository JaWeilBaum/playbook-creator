// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { Session } from '../src/state/session';
import { renderPlayCard } from '../src/ui/card';
import { renderPlaybook } from '../src/ui/playbook';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};

let session: Session;
const start = () => {
  session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(JSON.stringify({
    ...emptyPlaybook(),
    plays: [
      mk('p001', 'Deuce Right – Mesh', { wristband: 21, category: 'man', coachingPoints: 'Rub the corner.', weakVs: ['zone'] }),
      mk('p002', 'Trips Left – Flood', { category: 'zone' }),
    ],
  }));
  return renderPlaybook(session);
};
const tiles = (root: HTMLElement) => [...root.querySelectorAll('.tile')].map((t) => (t as HTMLElement).dataset.playId);
const click = (root: HTMLElement, id: string, text: string) =>
  [...root.querySelector(`.tile[data-play-id="${id}"]`)!.querySelectorAll('button')].find((b) => b.textContent === text)!.click();

beforeEach(() => { location.hash = ''; });

test('shows a tile per play and an empty-state message', () => {
  expect(tiles(start())).toEqual(['p001', 'p002']);
  session.importText(JSON.stringify(emptyPlaybook()));
  const empty = renderPlaybook(session);
  expect(empty.textContent).toMatch(/no plays yet/i);
});

test('filters by category, formation and coverage beaten', () => {
  const root = start();
  const set = (name: string, v: string) => {
    const s = root.querySelector(`[data-ctl="${name}"]`) as HTMLSelectElement;
    s.value = v; s.dispatchEvent(new Event('change'));
  };
  set('category', 'zone');
  expect(tiles(root)).toEqual(['p002']);
  set('category', '');
  set('formation', 'Deuce');
  expect(tiles(root)).toEqual(['p001']);
  set('formation', '');
  set('beat', 'c3');
  expect(tiles(root)).toEqual(['p002']);
  set('beat', ''); // filters are kept between screens; leave them clean
  expect(tiles(root)).toEqual(['p001', 'p002']);
});

test('duplicate, mirror and counter add plays and mark the playbook unsaved', () => {
  const root = start();
  click(root, 'p001', 'Duplicate');
  click(root, 'p001', 'Mirror');
  click(root, 'p001', 'Counter');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001', 'p002', 'p003', 'p004', 'p005']);
  expect(session.playbook.plays.find((p) => p.id === 'p001')!.counterId).toBe('p005');
  expect(session.dirty).toBe(true);
});

test('delete asks first', () => {
  const root = start();
  const confirm = vi.spyOn(window, 'confirm');
  confirm.mockReturnValueOnce(false);
  click(root, 'p002', 'Delete');
  expect(session.playbook.plays).toHaveLength(2);
  confirm.mockReturnValueOnce(true);
  click(root, 'p002', 'Delete');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001']);
});

test('a read-only playbook cannot be changed here', () => {
  const root = start();
  session.readOnly = true;
  click(root, 'p001', 'Duplicate');
  expect(session.playbook.plays).toHaveLength(2);
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/read-only/i);
});

test('open sends the play to the designer', () => {
  const root = start();
  click(root, 'p001', 'Open');
  expect(location.hash).toBe('#/designer');
});

test('the play card carries everything the spec lists', () => {
  const pb = { ...session.playbook, log: [{ playId: 'p001', down: 1, distance: 10, result: 'complete' as const, yards: 8 }] };
  const card = renderPlayCard(pb.plays[0]!, pb).textContent!;
  for (const s of ['21', 'Deuce Right – Mesh', 'man', 'Rub the corner.', 'zone', 'Z (S1): corner', 'Scramble', 'C sit', '1 calls, 100% complete']) {
    expect(card).toContain(s);
  }
  expect(card).toContain('Corner, then the open crosser');
});
