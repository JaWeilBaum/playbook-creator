import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { SessionProvider } from '@/components/SessionProvider';
import { parseCall } from '@/core/call';
import { createPlay } from '@/core/play';
import { emptyPlaybook } from '@/core/playbook';
import { PlayCardPrint } from '@/components/print/PlayCardPrint';
import { ScoutScreen } from '@/screens/ScoutScreen';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};
const defaultPlays = () => [mk('p002', 'Trips Left – Flood', { wristband: 31 }), mk('p001', 'Deuce Right – Mesh', { wristband: 21 })];

function open(plays = defaultPlays()) {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(JSON.stringify({ ...emptyPlaybook(), plays }));
  render(<SessionProvider session={session}><ScoutScreen /></SessionProvider>);
  return { session, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;
const pick = async (user: User, label: string, option: string) => {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
};
const type = async (user: User, label: string, value: string) => {
  const input = screen.getByRole('spinbutton', { name: label });
  await user.clear(input);
  await user.type(input, value);
};
const add = (user: User) => user.click(screen.getByRole('button', { name: 'Add to log' }));
const logItems = () => within(screen.getByRole('list', { name: 'Log (newest first)' })).getAllByRole('listitem');

test('has a heading and the play picker lists plays by wristband number', async () => {
  const { user } = open();
  expect(screen.getByRole('heading', { name: 'Self-scout' })).toBeInTheDocument();
  await user.click(screen.getByRole('combobox', { name: 'Play' }));
  const options = (await screen.findAllByRole('option')).map((o) => o.textContent);
  expect(options).toEqual(['21 Deuce Right – Mesh', '31 Trips Left – Flood']);
});

test('logs a result and shows it in the log and the totals', async () => {
  const { session, user } = open();
  await pick(user, 'Play', '21 Deuce Right – Mesh');
  await type(user, 'Down', '3');
  await type(user, 'Distance (yd)', '6');
  await pick(user, 'Result', 'Complete');
  await type(user, 'Yards', '11');
  await pick(user, 'Defense showed', '3');
  await add(user);
  expect(session.playbook.log).toEqual([{ playId: 'p001', down: 3, distance: 6, result: 'complete', yards: 11, coverage: '3' }]);
  expect(session.dirty).toBe(true);
  expect(logItems()[0]).toHaveTextContent('21 Deuce Right – Mesh');
  expect(logItems()[0]).toHaveTextContent('3 & 6');
  expect(logItems()[0]).toHaveTextContent('Complete');
  expect(logItems()[0]).toHaveTextContent('11 yd');
  expect(logItems()[0]).toHaveTextContent('vs 3');

  const table = screen.getByRole('table', { name: 'Totals per play' });
  const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
  expect(headers).toEqual(['Play', 'Calls', 'Complete %', 'Avg yd', 'Yards', 'INT', 'Sacks', 'Runs']);
  const cells = within(within(table).getByRole('row', { name: /Deuce Right/ })).getAllByRole('cell').map((c) => c.textContent);
  expect(cells).toEqual(['21 Deuce Right – Mesh', '1', '100%', '11', '11', '0', '0', '0']);
});

test('without a coverage the entry has none and the log shows no "vs"', async () => {
  const { session, user } = open();
  await add(user);
  expect(session.playbook.log).toEqual([{ playId: 'p001', down: 1, distance: 10, result: 'complete', yards: 0 }]);
  expect(logItems()[0]).not.toHaveTextContent('vs');
});

test('a bad entry shows the reason and logs nothing', async () => {
  const { session, user } = open();
  await type(user, 'Down', '7');
  await add(user);
  expect(session.playbook.log).toEqual([]);
  expect(screen.getByRole('status')).toHaveTextContent(/down/i);
});

test('newest first, and delete removes the right entry', async () => {
  const { session, user } = open();
  for (const y of ['1', '2', '3']) { await type(user, 'Yards', y); await add(user); }
  expect(logItems()[0]).toHaveTextContent('3 yd');
  await user.click(within(logItems()[1]!).getByRole('button', { name: /Delete/ })); // the "2 yd" entry
  expect(session.playbook.log.map((e) => e.yards)).toEqual([1, 3]);
  expect(logItems()).toHaveLength(2);
});

test('the log shows at most the newest 100 entries', () => {
  const plays = defaultPlays();
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  const log = Array.from({ length: 105 }, (_, i) => ({ playId: 'p001', down: 1, distance: 10, result: 'run' as const, yards: i }));
  session.importText(JSON.stringify({ ...emptyPlaybook(), plays, log }));
  render(<SessionProvider session={session}><ScoutScreen /></SessionProvider>);
  expect(logItems()).toHaveLength(100);
  expect(logItems()[0]).toHaveTextContent('104 yd');
});

test('entries for a deleted play stay visible and are marked', () => {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(JSON.stringify({ ...emptyPlaybook(), plays: defaultPlays(), log: [{ playId: 'gone', down: 2, distance: 5, result: 'sack', yards: -4 }] }));
  render(<SessionProvider session={session}><ScoutScreen /></SessionProvider>);
  expect(logItems()[0]).toHaveTextContent('gone (deleted)');
  expect(screen.getByRole('row', { name: /gone \(deleted\)/ })).toBeInTheDocument();
});

test('with an empty log it says nothing is logged yet', () => {
  open();
  expect(screen.getByText('Nothing logged yet.')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

test('without plays it asks for one first', () => {
  open([]);
  expect(screen.getByText(/save a play/i)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add to log' })).not.toBeInTheDocument();
});

test('read-only refuses to add or delete', async () => {
  const { session, user } = open();
  await add(user);
  act(() => { session.readOnly = true; });
  await add(user);
  expect(session.playbook.log).toHaveLength(1);
  expect(screen.getByRole('status')).toHaveTextContent(/read-only/i);
  await user.click(within(logItems()[0]!).getByRole('button', { name: /Delete/ }));
  expect(session.playbook.log).toHaveLength(1);
});

test('the play card shows the totals from the log', async () => {
  const { session, user } = open();
  await pick(user, 'Play', '21 Deuce Right – Mesh');
  await type(user, 'Yards', '8');
  await add(user);
  const play = session.playbook.plays.find((p) => p.id === 'p001')!;
  const card = render(<PlayCardPrint plays={[play]} playbook={session.playbook} perPage={2} />);
  expect(card.container).toHaveTextContent('1 calls, 100% complete, 8 yd avg');
});

test('the React screen is not rendered inside the legacy container', () => {
  open();
  expect(screen.getByRole('heading', { name: 'Self-scout' }).closest('.legacy-ui')).toBeNull();
});
