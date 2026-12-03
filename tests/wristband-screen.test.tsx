import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { SessionProvider } from '@/components/SessionProvider';
import { parseCall } from '@/core/call';
import { createPlay } from '@/core/play';
import { emptyPlaybook } from '@/core/playbook';
import { resetWristbandScreen, WristbandScreen } from '@/screens/WristbandScreen';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};

function open() {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(JSON.stringify({
    ...emptyPlaybook(),
    plays: [
      mk('p001', 'Deuce Right – Mesh', { category: 'man', situations: ['script'] }),
      mk('p002', 'Trips Left – Flood', { category: 'zone' }),
      mk('p003', 'Deuce Right – Smash', {}),
    ],
  }));
  const user = userEvent.setup();
  const view = render(<SessionProvider session={session}><WristbandScreen /></SessionProvider>);
  return { session, user, view };
}

const band = (title: string) => screen.getByRole('region', { name: `Band ${title}` });
const bands = () => screen.queryAllByRole('region', { name: /^Band / });
const setNumber = async (user: ReturnType<typeof userEvent.setup>, name: string | RegExp, value: string) => {
  const input = screen.getByRole('spinbutton', { name });
  await user.clear(input);
  if (value) await user.type(input, value);
  await user.tab();
};

beforeEach(() => {
  resetWristbandScreen();
  window.dispatchEvent(new Event('afterprint'));
});

test('has a wristband and a call sheet tab', () => {
  open();
  expect(screen.getByRole('tab', { name: 'Wristband' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tab', { name: 'Call sheet' })).toBeInTheDocument();
});

test('assign free numbers by category and report plays without one', async () => {
  const { session, user } = open();
  await user.click(screen.getByRole('button', { name: 'Assign free numbers' }));
  expect(session.playbook.plays.map((p) => p.wristband)).toEqual([20, 30, undefined]);
  expect(screen.getByRole('status')).toHaveTextContent('p003');
  expect(band('QB')).toHaveTextContent('20 Deuce Right – Mesh');
  expect(session.dirty).toBe(true);
});

test('the numbers table lists every play with its call and category', () => {
  open();
  const table = screen.getByRole('table');
  expect(within(table).getByRole('columnheader', { name: 'No.' })).toBeInTheDocument();
  const row = within(table).getByRole('row', { name: /Trips Left – Flood/ });
  expect(row).toHaveTextContent('Zone beaters');
});

test('editing a number updates the band, and a repeated number warns', async () => {
  const { session, user } = open();
  await user.click(screen.getByRole('button', { name: 'Assign free numbers' }));
  await setNumber(user, 'Number for Trips Left – Flood', '20');
  expect(session.playbook.plays.find((p) => p.id === 'p002')!.wristband).toBe(20);
  expect(screen.getByRole('list', { name: 'Warnings' })).toHaveTextContent(/Number 20 repeats/);
  await setNumber(user, 'Number for Trips Left – Flood', '');
  expect(session.playbook.plays.find((p) => p.id === 'p002')!.wristband).toBeUndefined();
});

test('a read-only playbook is not changed', async () => {
  const { session, user } = open();
  session.readOnly = true;
  await user.click(screen.getByRole('button', { name: 'Assign free numbers' }));
  expect(screen.getByRole('status')).toHaveTextContent('The playbook is read-only.');
  expect(session.playbook.plays.every((p) => p.wristband === undefined)).toBe(true);
});

test('Blue/Red/White columns and receiver bands', async () => {
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'Assign free numbers' }));
  await user.click(screen.getByRole('combobox', { name: 'Column style' }));
  await user.click(await screen.findByRole('option', { name: 'Blue / Red / White (shuffled numbers)' }));
  const colourNames = within(band('QB')).getAllByText(/^(Blue|Red|White)$/).map((e) => e.textContent);
  expect(colourNames).toEqual(['Blue', 'Red', 'White']);

  await user.click(screen.getByRole('combobox', { name: 'Column style' }));
  await user.click(await screen.findByRole('option', { name: 'Numbered' }));
  expect(within(band('QB')).queryByText('Blue')).not.toBeInTheDocument();

  await user.click(screen.getByRole('checkbox', { name: 'Also print receiver bands (X, Y, Z, C)' }));
  expect(bands().map((b) => b.getAttribute('aria-label'))).toEqual(['Band QB', 'Band X', 'Band Y', 'Band Z', 'Band C']);
});

test('band size is set in millimetres and kept within limits', async () => {
  const { user } = open();
  await setNumber(user, 'Width (mm)', '100');
  expect(band('QB').style.width).toBe('100mm');
  await setNumber(user, 'Height (mm)', '5');
  expect(band('QB').style.height).toBe('20mm');
  expect(screen.getByRole('spinbutton', { name: 'Height (mm)' })).toHaveValue(20);
});

test('band options are kept when the screen is opened again', async () => {
  const { user, view } = open();
  await setNumber(user, 'Width (mm)', '100');
  view.unmount();
  open();
  expect(band('QB').style.width).toBe('100mm');
});

test('printing the wristbands renders the bands into #print-root and clears it afterwards', async () => {
  let printed: HTMLElement[] = [];
  const print = vi.fn(() => {
    printed = within(document.getElementById('print-root')!).getAllByRole('region');
  });
  vi.stubGlobal('print', print);
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'Assign free numbers' }));
  await user.click(screen.getByRole('checkbox', { name: 'Also print receiver bands (X, Y, Z, C)' }));
  await user.click(screen.getByRole('button', { name: 'Print wristbands' }));
  expect(print).toHaveBeenCalledOnce();
  expect(printed.map((b) => b.getAttribute('aria-label'))).toEqual(['Band QB', 'Band X', 'Band Y', 'Band Z', 'Band C']);
  expect(printed[0]!.style.width).toBe('130mm');
  expect(printed[0]!.style.height).toBe('70mm');
  expect(printed[0]!.textContent).toContain('20 Deuce Right – Mesh');
  act(() => { window.dispatchEvent(new Event('afterprint')); });
  expect(document.getElementById('print-root')).toBeNull();
});

test('call sheet shows plays for their situation and sections can be hidden and moved', async () => {
  const { user } = open();
  await user.click(screen.getByRole('tab', { name: 'Call sheet' }));
  const preview = screen.getByRole('region', { name: 'Call sheet preview' });
  const headings = () => within(preview).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
  expect(within(preview).getByRole('region', { name: 'Script (first 6–8)' })).toHaveTextContent('Deuce Right – Mesh');

  await user.click(screen.getByRole('checkbox', { name: 'Script (first 6–8)' }));
  expect(headings()).not.toContain('Script (first 6–8)');
  await user.click(screen.getByRole('checkbox', { name: 'Script (first 6–8)' }));
  expect(headings()[0]).toBe('Script (first 6–8)');

  expect(screen.getByRole('button', { name: 'Move up: Script (first 6–8)' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Move down: Script (first 6–8)' }));
  expect(headings()[0]).toBe('Own 5 to midfield');
  await user.click(screen.getByRole('button', { name: 'Move up: Script (first 6–8)' }));
  expect(headings()[0]).toBe('Script (first 6–8)');
});

test('printing the call sheet renders the visible sections into #print-root', async () => {
  let titles: string[] = [];
  const print = vi.fn(() => {
    titles = within(document.getElementById('print-root')!).getAllByRole('heading', { level: 3 }).map((h) => h.textContent!);
  });
  vi.stubGlobal('print', print);
  const { user } = open();
  await user.click(screen.getByRole('tab', { name: 'Call sheet' }));
  await user.click(screen.getByRole('checkbox', { name: 'Script (first 6–8)' }));
  await user.click(screen.getByRole('button', { name: 'Print call sheet' }));
  expect(print).toHaveBeenCalledOnce();
  expect(titles[0]).toBe('Own 5 to midfield');
  expect(titles).not.toContain('Script (first 6–8)');
  act(() => { window.dispatchEvent(new Event('afterprint')); });
});
