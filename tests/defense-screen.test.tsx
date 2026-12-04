import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { SessionProvider } from '@/components/SessionProvider';
import { emptyPlaybook, serializePlaybook } from '@/core/playbook';
import { DefenseScreen, resetDefenseScreen } from '@/screens/DefenseScreen';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => resetDefenseScreen());

function open(session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() })) {
  const view = render(<SessionProvider session={session}><DefenseScreen /></SessionProvider>);
  return { session, user: userEvent.setup(), view };
}

const diagram = () => screen.getByRole('region', { name: 'Diagram' });
const callText = () => within(diagram()).getByRole('heading').textContent;
const defenders = () => diagram().querySelectorAll('g[data-defender]');
const warnings = () => within(diagram()).queryByRole('list', { name: 'Warnings' });
const group = (name: string) => screen.getByRole('group', { name });
const tags = () => screen.getByRole('toolbar', { name: 'Tags' });
const radio = (groupName: string, name: string) => within(screen.getByRole('radiogroup', { name: groupName })).getByRole('radio', { name });
const pick = async (user: User, label: string, option: string) => {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
};
const savedRows = () => within(screen.getByRole('table', { name: 'Saved calls' })).getAllByRole('row').slice(1);

test('has a heading, draws five defenders and the digits next to the call', () => {
  open();
  expect(screen.getByRole('heading', { name: 'Defense' })).toBeInTheDocument();
  expect(callText()).toBe('Solo 3');
  expect(defenders()).toHaveLength(5);
  expect(diagram()).toHaveTextContent(/Rushers-under-deep:?\s*1-1-3/);
  expect(radio('Rush', 'Solo (1)')).toHaveAttribute('aria-checked', 'true');
  expect(radio('Coverage', '3')).toHaveAttribute('aria-checked', 'true');
});

test('coverages the table does not allow are disabled, and a rush change fixes a bad pair', async () => {
  const { user } = open();
  await user.click(radio('Rush', 'Duo (2)'));
  expect(radio('Coverage', '4')).toBeDisabled();
  await user.click(radio('Rush', 'Hold (0)'));
  expect(radio('Coverage', 'Box')).toBeDisabled();
  await user.click(radio('Rush', 'Solo (1)'));
  await user.click(radio('Coverage', 'Box'));
  expect(callText()).toBe('Solo Box');
  await user.click(radio('Rush', 'Duo (2)')); // Duo Box is not in the table
  expect(radio('Coverage', 'Box')).toHaveAttribute('aria-checked', 'false');
  expect(callText()).not.toMatch(/Box/);
  expect(defenders()).toHaveLength(5);
});

test('clicking the chosen rush or coverage again keeps it', async () => {
  const { user } = open();
  await user.click(radio('Rush', 'Solo (1)'));
  await user.click(radio('Coverage', '3'));
  expect(callText()).toBe('Solo 3');
});

test('the rush and coverage table lists the digits of every allowed pair and picks one', async () => {
  const { user } = open();
  const table = screen.getByRole('table', { name: 'Rush and coverage' });
  const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
  expect(headers).toEqual(['Coverage', 'Hold (0)', 'Solo (1)', 'Duo (2)']);
  const row4 = within(table).getByRole('row', { name: /^4/ });
  expect(within(row4).getAllByRole('cell').map((c) => c.textContent)).toEqual(['0-1-4', '1-0-4', '–']);
  await user.click(within(within(table).getByRole('row', { name: /^Tri/ })).getByRole('button', { name: /Duo Tri/ }));
  expect(callText()).toBe('Duo Tri');
  expect(within(table).getByRole('button', { name: /Duo Tri/ })).toHaveAttribute('aria-pressed', 'true');
});

test('tags change the call and the digits', async () => {
  const { user } = open();
  await user.click(within(tags()).getByRole('button', { name: 'Spy' }));
  expect(callText()).toBe('Solo 3 Spy');
  expect(diagram()).toHaveTextContent('0-2-3');
  await user.click(within(tags()).getByRole('button', { name: 'Spy' }));
  await user.click(within(tags()).getByRole('button', { name: 'Mug' }));
  expect(callText()).toBe('Solo 3 Mug');
  expect(within(tags()).getByRole('button', { name: 'Mug' })).toHaveAttribute('aria-pressed', 'true');
});

test('Swap draws both alignments; "No swap" removes it', async () => {
  const { user } = open();
  await pick(user, 'Swap to', '2');
  expect(callText()).toBe('Solo 3 Swap 2');
  expect(defenders()).toHaveLength(10);
  await pick(user, 'Swap to', 'No swap');
  expect(callText()).toBe('Solo 3');
  expect(defenders()).toHaveLength(5);
});

test('man coverage warns which receiver is open and shows lines to the receivers', async () => {
  const { user } = open();
  await user.click(radio('Rush', 'Duo (2)'));
  await user.click(radio('Coverage', 'Man'));
  expect(within(warnings()!).getByRole('listitem')).toHaveTextContent(/open.*C/i);
  expect(diagram().querySelectorAll('[data-man]')).toHaveLength(3);
  await user.click(radio('Rush', 'Solo (1)'));
  expect(warnings()).toBeNull();
  expect(diagram().querySelectorAll('[data-man]')).toHaveLength(4);
});

test('the offense formation, strength and press move the man defenders', async () => {
  const { user } = open();
  await user.click(radio('Coverage', 'Man'));
  const spot = () => diagram().querySelector('g[data-defender="on X"] polygon')!.getAttribute('points');
  const start = spot();
  await user.click(screen.getByRole('checkbox', { name: 'Press man (1.5 yd)' }));
  const pressed = spot();
  expect(pressed).not.toBe(start);
  await user.click(radio('Strength', 'Left'));
  const left = spot();
  expect(left).not.toBe(pressed);
  await pick(user, 'Against', 'Trips');
  expect(spot()).not.toBe(left);
  expect(defenders()).toHaveLength(5);
});

test('presets fill in the call; the situation table lists the spec situations', async () => {
  const { user } = open();
  const presets = screen.getByRole('table', { name: 'Pressure presets' });
  await user.click(within(within(presets).getByRole('row', { name: /Mike/ })).getByRole('button', { name: 'Solo 3 Mike' }));
  expect(callText()).toBe('Solo 3 Mike');
  const situations = screen.getByRole('table', { name: 'Situation table' });
  expect(within(situations).getByRole('row', { name: /Overtime/ })).toHaveTextContent('Pressure early, zone when close.');
  expect(within(within(situations).getByRole('row', { name: /Overtime/ })).getByRole('button', { name: 'Duo Man (early)' })).toBeInTheDocument();
  const short = within(situations).getByRole('row', { name: /3rd \/ 4th short/ });
  await user.click(within(short).getByRole('button', { name: 'Duo Man' }));
  expect(callText()).toBe('Duo Man');
  await user.click(within(short).getByRole('button', { name: 'Duo 2' }));
  expect(callText()).toBe('Duo 2');
});

test('save adds the call to the playbook (replacing the same call), open loads it, delete removes it', async () => {
  const { session, user } = open();
  expect(screen.getByText('No saved calls yet.')).toBeInTheDocument();
  await user.click(within(group('Good for')).getByRole('checkbox', { name: '3rd / 4th short' }));
  await user.click(screen.getByRole('button', { name: 'Save call' }));
  expect(session.playbook.defense).toHaveLength(1);
  expect(session.playbook.defense[0]).toMatchObject({ rush: 'Solo', coverage: '3', situations: ['short'] });
  expect(session.playbook.defense[0]!.players).toHaveLength(5);
  expect(screen.getByRole('status')).toHaveTextContent('Saved calls: Solo 3');
  await user.click(screen.getByRole('button', { name: 'Save call' }));
  expect(session.playbook.defense).toHaveLength(1);
  expect(session.dirty).toBe(true);
  expect(savedRows()).toHaveLength(1);
  expect(savedRows()[0]).toHaveTextContent('Solo 3');
  expect(savedRows()[0]).toHaveTextContent('3rd / 4th short');

  await user.click(radio('Rush', 'Hold (0)'));
  await user.click(within(group('Good for')).getByRole('checkbox', { name: '3rd / 4th short' }));
  expect(callText()).toBe('Hold 3');
  await user.click(within(savedRows()[0]!).getByRole('button', { name: /Open/ }));
  expect(callText()).toBe('Solo 3');
  expect(within(group('Good for')).getByRole('checkbox', { name: '3rd / 4th short' })).toBeChecked();
  await user.click(within(savedRows()[0]!).getByRole('button', { name: /Delete/ }));
  expect(session.playbook.defense).toHaveLength(0);
  expect(screen.getByText('No saved calls yet.')).toBeInTheDocument();
});

test('a read-only playbook refuses to save or delete', async () => {
  const { session, user } = open();
  await user.click(screen.getByRole('button', { name: 'Save call' }));
  act(() => { session.readOnly = true; });
  await user.click(radio('Rush', 'Duo (2)'));
  await user.click(screen.getByRole('button', { name: 'Save call' }));
  expect(session.playbook.defense).toHaveLength(1);
  expect(screen.getByRole('status')).toHaveTextContent(/read-only/i);
  await user.click(within(savedRows()[0]!).getByRole('button', { name: /Delete/ }));
  expect(session.playbook.defense).toHaveLength(1);
});

test('the call being built survives leaving and coming back to the screen', async () => {
  const { user, view } = open();
  await user.click(radio('Rush', 'Duo (2)'));
  await user.click(within(tags()).getByRole('button', { name: 'Spy' }));
  view.unmount();
  open();
  expect(callText()).toBe('Duo 3 Spy');
});

test('a saved formation picked as "Against" that disappears falls back to Deuce instead of crashing', async () => {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  const players = { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } };
  const r = session.importText(serializePlaybook({ ...emptyPlaybook(), formations: [{ name: 'Empty', players }] }));
  if (!r.ok) throw new Error(r.error);
  const { user } = open(session);
  await pick(user, 'Against', 'Empty');
  expect(screen.getByRole('combobox', { name: 'Against' })).toHaveTextContent('Empty');
  act(() => { session.importText(serializePlaybook(emptyPlaybook())); });
  expect(defenders()).toHaveLength(5);
  expect(screen.getByRole('combobox', { name: 'Against' })).toHaveTextContent('Deuce');
});
