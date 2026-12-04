import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SessionProvider } from '@/components/SessionProvider';
import { parseCall } from '@/core/call';
import { freezePlay } from '@/core/draw';
import { createPlay } from '@/core/play';
import { emptyPlaybook } from '@/core/playbook';
import { PlaybookScreen } from '@/screens/PlaybookScreen';
import { Session } from '@/state/session';
import { designer, enterDraw, openPlay, resetDesigner, savePlay } from '@/state/designer';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};
const defaultPlays = () => [
  mk('p001', 'Deuce Right – Mesh', { wristband: 21, category: 'man' }),
  mk('p002', 'Trips Left – Flood', { category: 'zone' }),
];

function open(plays = defaultPlays()) {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(JSON.stringify({ ...emptyPlaybook(), plays }));
  const view = render(<SessionProvider session={session}><PlaybookScreen /></SessionProvider>);
  return { session, view, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;
const cards = () => screen.queryAllByRole('article').map((a) => a.getAttribute('aria-label'));
const card = (name: string | RegExp) => screen.getByRole('article', { name });
const pick = async (user: User, label: string, option: string) => {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
};
const menu = async (user: User, cardName: string | RegExp, item: string) => {
  await user.click(within(card(cardName)).getByRole('button', { name: /more actions/i }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
};

beforeEach(() => { location.hash = ''; resetDesigner(); });
afterEach(() => { window.dispatchEvent(new Event('afterprint')); vi.restoreAllMocks(); });

test('shows a heading and a card per play with its diagram, number, call and badges', () => {
  open();
  expect(screen.getByRole('heading', { name: 'Playbook' })).toBeInTheDocument();
  expect(cards()).toEqual(['21 · Deuce Right – Mesh', 'Trips Left – Flood']);
  const mesh = card(/Deuce Right/);
  expect(within(mesh).getByRole('img', { name: 'Deuce Right – Mesh' })).toBeInTheDocument();
  expect(within(mesh).getByText('21')).toBeInTheDocument();
  expect(within(mesh).getByText('Man beaters')).toBeInTheDocument();
  expect(within(card(/Flood/)).getByText('Zone beaters')).toBeInTheDocument();
});

test('without plays it says so', () => {
  open([]);
  expect(screen.getByText(/no plays yet/i)).toBeInTheDocument();
  expect(screen.queryAllByRole('article')).toHaveLength(0);
});

test('filters by category, formation, coverage beaten and text, and can clear them', async () => {
  const { user } = open();
  await pick(user, 'Category', 'Zone beaters');
  expect(cards()).toEqual(['Trips Left – Flood']);
  await pick(user, 'Category', 'All');
  await pick(user, 'Formation', 'Deuce');
  expect(cards()).toEqual(['21 · Deuce Right – Mesh']);
  await pick(user, 'Formation', 'All');
  await pick(user, 'Beats', 'c3');
  expect(cards()).toEqual(['Trips Left – Flood']);
  await pick(user, 'Beats', 'All');
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'mesh');
  expect(cards()).toEqual(['21 · Deuce Right – Mesh']);
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'xyz');
  expect(cards()).toEqual([]);
  expect(screen.getByText(/no plays match/i)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(cards()).toEqual(['21 · Deuce Right – Mesh', 'Trips Left – Flood']);
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
});

test('filters are kept when coming back to the screen', async () => {
  const { user, view } = open();
  await pick(user, 'Category', 'Zone beaters');
  view.unmount();
  open();
  expect(cards()).toEqual(['Trips Left – Flood']);
  await user.click(screen.getByRole('button', { name: 'Clear filters' })); // leave them clean
  expect(cards()).toHaveLength(2);
});

test('duplicate, mirror and counter add plays and mark the playbook unsaved', async () => {
  const { session, user } = open();
  await menu(user, /Deuce Right/, 'Duplicate');
  await menu(user, /^21 · Deuce Right/, 'Mirror');
  await menu(user, /^21 · Deuce Right/, 'Make a counter');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001', 'p002', 'p003', 'p004', 'p005']);
  expect(session.playbook.plays.find((p) => p.id === 'p001')!.counterId).toBe('p005');
  expect(session.dirty).toBe(true);
  expect(screen.getAllByRole('article')).toHaveLength(5);
});

test('delete asks first', async () => {
  const { session, user } = open();
  const confirm = vi.spyOn(window, 'confirm');
  confirm.mockReturnValueOnce(false);
  await menu(user, /Flood/, 'Delete');
  expect(session.playbook.plays).toHaveLength(2);
  confirm.mockReturnValueOnce(true);
  await menu(user, /Flood/, 'Delete');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001']);
  expect(cards()).toEqual(['21 · Deuce Right – Mesh']);
});

test('a read-only playbook cannot be changed here', async () => {
  const { session, user } = open();
  act(() => { session.readOnly = true; });
  await menu(user, /Deuce Right/, 'Duplicate');
  expect(session.playbook.plays).toHaveLength(2);
  expect(screen.getByRole('status')).toHaveTextContent(/read-only/i);
});

test('open sends the play to the designer, from the card and from the menu', async () => {
  const { user } = open();
  await user.click(within(card(/Deuce Right/)).getByRole('button', { name: 'Open' }));
  expect(location.hash).toBe('#/designer');
  location.hash = '';
  await menu(user, /Flood/, 'Open in Designer');
  expect(location.hash).toBe('#/designer');
});

test('prints the shown plays as cards, sorted by wristband number, 2 per A4 or 1 per A5', async () => {
  const printed: { ids: string[]; page: string }[] = [];
  const print = vi.spyOn(window, 'print').mockImplementation(() => {
    const root = document.getElementById('print-root')!;
    printed.push({
      ids: within(root).getAllByRole('article').map((c) => c.dataset.playId!),
      page: root.querySelector('style')!.textContent!,
    });
  });
  const { user } = open([
    mk('p001', 'Deuce Right – Mesh', { wristband: 21, category: 'man' }),
    mk('p002', 'Trips Left – Flood', { wristband: 11, category: 'zone' }),
    mk('p003', 'Trips Right – Flood', { category: 'zone' }),
  ]);
  await user.click(screen.getByRole('button', { name: 'Print cards' }));
  await user.click(await screen.findByRole('menuitem', { name: '2 per A4 page' }));
  expect(print).toHaveBeenCalledTimes(1);
  expect(printed[0]!.ids).toEqual(['p002', 'p001', 'p003']);
  expect(printed[0]!.page).toContain('A4 portrait');
  act(() => { window.dispatchEvent(new Event('afterprint')); });
  expect(document.getElementById('print-root')).toBeNull();

  await pick(user, 'Category', 'Zone beaters');
  await user.click(screen.getByRole('button', { name: 'Print cards' }));
  await user.click(await screen.findByRole('menuitem', { name: '1 per A5 page' }));
  expect(printed[1]!.ids).toEqual(['p002', 'p003']);
  expect(printed[1]!.page).toContain('A5 landscape');
  act(() => { window.dispatchEvent(new Event('afterprint')); });
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
});

test('the formation filter offers a deleted formation that drawn plays still name', async () => {
  const drawn = { ...freezePlay(mk('p003', 'Deuce Right – Smash')), formation: 'Gone', name: 'Banana' };
  const { user } = open([...defaultPlays(), drawn]);
  await pick(user, 'Formation', 'Gone');
  expect(cards()).toEqual(['Banana']);
  await pick(user, 'Formation', 'All'); // filters are remembered between visits
});

test('opening a play over an unsaved drawing asks first; Cancel keeps the drawing', async () => {
  const { user } = open();
  act(() => enterDraw());
  const drawing = designer().play;
  await user.click(within(card(/Flood/)).getByRole('button', { name: 'Open' }));
  const dialog = await screen.findByRole('dialog', { name: 'Discard your drawing?' });
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(designer().play).toBe(drawing);
  expect(location.hash).toBe('');
});

test('confirming opens the play over the unsaved drawing', async () => {
  const { user } = open();
  act(() => enterDraw());
  await menu(user, /Flood/, 'Open in Designer');
  const dialog = await screen.findByRole('dialog', { name: 'Discard your drawing?' });
  await user.click(within(dialog).getByRole('button', { name: 'Open anyway' }));
  expect(designer().play.id).toBe('p002');
  expect(location.hash).toBe('#/designer');
});

test('a saved, unchanged drawing opens another play without asking', async () => {
  const { session, user } = open();
  act(() => { enterDraw(); savePlay(session); });
  await user.click(within(card(/Flood/)).getByRole('button', { name: 'Open' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(designer().play.id).toBe('p002');
});

test('a generated draft opens another play without asking', async () => {
  const { user } = open();
  act(() => openPlay(mk('p009', 'Trips Left – Flood')));
  await user.click(within(card(/Deuce Right/)).getByRole('button', { name: 'Open' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(designer().play.id).toBe('p001');
});
