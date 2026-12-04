import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { SessionProvider } from '@/components/SessionProvider';
import { ThemeProvider } from '@/components/ThemeProvider';
import { emptyPlaybook, serializePlaybook } from '@/core/playbook';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { applyCall, designer, resetDesigner } from '@/state/designer';
import { Session } from '@/state/session';
import type { Play, SavedFormation } from '@/types';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const TOKEN = 'ghp_SECRET123';
const play = (id: string, name = id): Play => ({
  id, name, formation: 'Deuce', strength: 'R', source: { kind: 'custom' },
  tags: [], assignments: [], exchanges: [], launch: 'Quick',
  read: { preSnap: '', progression: [] }, category: '', situations: [], beats: [], weakVs: [], coachingPoints: '',
});
const pbText = (...plays: Play[]): string => serializePlaybook({ ...emptyPlaybook(), plays });

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

function setup(initial?: string) {
  const gh = new FakeGithub();
  if (initial !== undefined) gh.set(initial);
  const storage = memoryStorage();
  const s = new Session({ fetch: gh.fetch, storage });
  return { gh, s, storage };
}
const show = (s: Session) =>
  render(<SessionProvider session={s}><ThemeProvider><SettingsScreen /></ThemeProvider></SessionProvider>);
const status = () => screen.getByRole('status');
const button = (name: string) => screen.getByRole('button', { name });

test('connect and load report status; the token field is a password input', async () => {
  const user = userEvent.setup();
  const { gh, s, storage } = setup(serializePlaybook(emptyPlaybook()));
  show(s);
  const token = screen.getByLabelText('Fine-grained token (Contents: read and write)');
  expect(token).toHaveAttribute('type', 'password');
  expect(token).toHaveAttribute('autocomplete', 'off');
  expect(screen.getByLabelText('Branch')).toHaveValue('main');
  await user.type(screen.getByLabelText('Owner'), ' me ');
  await user.type(screen.getByLabelText('Repository'), 'data');
  await user.type(token, TOKEN);
  await user.click(button('Connect'));
  expect(s.conn).toEqual({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN });
  // Not remembered: nothing is written to storage.
  expect(storage.getItem('playbook.connection')).toBeNull();
  await user.click(button('Load playbook.json'));
  await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
  expect(gh.requests.at(-1)!.headers.Authorization).toContain(TOKEN);
});

test('"Remember on this device" stores the connection; a remembered connection fills the form', async () => {
  const user = userEvent.setup();
  const { s, storage } = setup();
  const first = show(s);
  const remember = screen.getByRole('checkbox', { name: 'Remember on this device' });
  expect(remember).not.toBeChecked();
  await user.type(screen.getByLabelText('Owner'), 'me');
  await user.type(screen.getByLabelText('Repository'), 'data');
  await user.clear(screen.getByLabelText('Branch'));
  await user.type(screen.getByLabelText('Branch'), 'dev');
  await user.type(screen.getByLabelText(/token/i), TOKEN);
  await user.click(remember);
  await user.click(button('Connect'));
  expect(JSON.parse(storage.getItem('playbook.connection')!)).toEqual({ owner: 'me', repo: 'data', branch: 'dev', token: TOKEN });
  first.unmount();

  const again = new Session({ fetch: new FakeGithub().fetch, storage });
  show(again);
  expect(screen.getByLabelText('Owner')).toHaveValue('me');
  expect(screen.getByLabelText('Repository')).toHaveValue('data');
  expect(screen.getByLabelText('Branch')).toHaveValue('dev');
  expect(screen.getByLabelText(/token/i)).toHaveValue(TOKEN);
  expect(screen.getByRole('checkbox', { name: 'Remember on this device' })).toBeChecked();
});

test('disconnect forgets the connection and clears the token field', async () => {
  const user = userEvent.setup();
  const { s, storage } = setup();
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, true);
  show(s);
  await user.click(button('Disconnect'));
  expect(s.conn).toBeUndefined();
  expect(storage.getItem('playbook.connection')).toBeNull();
  expect(screen.getByLabelText(/token/i)).toHaveValue('');
});

test('errors are shown, not thrown', async () => {
  const user = userEvent.setup();
  const { gh, s } = setup();
  gh.forceStatus = 401;
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: 'bad' }, false);
  show(s);
  await user.click(button('Load playbook.json'));
  await waitFor(() => expect(status()).toHaveTextContent(/token/i));
});

test('loading a repository without playbook.json says the first save creates it', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  show(s);
  await user.click(button('Load playbook.json'));
  await waitFor(() => expect(status()).toHaveTextContent('No playbook.json yet. Your first save will create it.'));
});

test('save commits with the commit message', async () => {
  const user = userEvent.setup();
  const { gh, s } = setup();
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  await s.load();
  act(() => s.edit((pb) => ({ ...pb, plays: [play('a')] })));
  show(s);
  const message = screen.getByLabelText('Commit message');
  expect(message).toHaveValue('Update playbook');
  await user.clear(message);
  await user.type(message, 'Add play a');
  await user.click(button('Save to GitHub'));
  await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
  expect(gh.commits.at(-1)!.message).toBe('Add play a');
});

test('a conflict asks which version to keep before saving', async () => {
  const user = userEvent.setup();
  const { gh, s } = setup(pbText(play('a')));
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  await s.load();
  gh.set(pbText(play('a', 'R')));
  act(() => s.edit((pb) => ({ ...pb, plays: [play('a', 'L')] })));
  show(s);
  await user.click(button('Save to GitHub'));
  expect(await screen.findByText('The file changed on GitHub. Choose which version to keep:')).toBeInTheDocument();
  const group = screen.getByRole('radiogroup', { name: 'Play a' });
  // Applying without a choice only repeats the prompt.
  await user.click(button('Apply choices and save'));
  expect(status()).toHaveTextContent('The file changed on GitHub. Choose which version to keep:');
  await user.click(within(group).getByRole('radio', { name: 'Keep mine' }));
  await user.click(button('Apply choices and save'));
  await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
  expect(JSON.parse(gh.text!).plays.map((p: Play) => p.name)).toEqual(['L']);
  expect(screen.queryByRole('radiogroup', { name: 'Play a' })).not.toBeInTheDocument();
});

test('a formation conflict is labelled with the formation name', async () => {
  const user = userEvent.setup();
  const fm = (x: number): SavedFormation => ({
    name: 'Empty', players: { Q: { x: 0, y: -5 }, C: { x: 0, y: 0 }, X: { x, y: 0 }, Y: { x: 5, y: 0 }, Z: { x: 10, y: 0 } },
  });
  const text = (x: number) => serializePlaybook({ ...emptyPlaybook(), formations: [fm(x)] });
  const { gh, s } = setup(text(-10));
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  await s.load();
  gh.set(text(-8));
  act(() => s.edit((pb) => ({ ...pb, formations: [fm(-12)] })));
  show(s);
  await user.click(button('Save to GitHub'));
  const group = await screen.findByRole('radiogroup', { name: 'Formation Empty' });
  await user.click(within(group).getByRole('radio', { name: 'Keep mine' }));
  await user.click(button('Apply choices and save'));
  await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
  expect(JSON.parse(gh.text!).formations[0].players.X.x).toBe(-12);
});

test('remote deletions must be confirmed before saving', async () => {
  const user = userEvent.setup();
  const { gh, s } = setup(pbText(play('a'), play('b')));
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  await s.load();
  gh.set(pbText(play('a')));
  act(() => s.edit((pb) => ({ ...pb, plays: [...pb.plays, play('c')] })));
  show(s);
  await user.click(button('Save to GitHub'));
  expect(await screen.findByText(/These plays will be deleted: b/)).toBeInTheDocument();
  await user.click(button('Confirm deletion and save'));
  await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
});

test('export downloads playbook.json without the token', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: TOKEN }, false);
  let blob: Blob | undefined;
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: vi.fn((b: Blob) => { blob = b; return 'blob:x'; }),
    revokeObjectURL: vi.fn(),
  }));
  const clicked: HTMLAnchorElement[] = [];
  const spy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this); });
  show(s);
  await user.click(button('Export JSON'));
  expect(clicked[0]!.download).toBe('playbook.json');
  const text = await blob!.text();
  expect(text).toBe(s.exportText());
  expect(text).not.toContain(TOKEN);
  expect(location.href).not.toContain(TOKEN);
  spy.mockRestore();
});

test('import reads a JSON file and reports errors', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  show(s);
  const file = screen.getByLabelText('Import JSON');
  await user.upload(file, new File([pbText(play('a'))], 'playbook.json', { type: 'application/json' }));
  await waitFor(() => expect(status()).toHaveTextContent('Unsaved changes'));
  expect(s.playbook.plays.map((p) => p.id)).toEqual(['a']);
  await user.upload(file, new File(['{ nope'], 'bad.json', { type: 'application/json' }));
  await waitFor(() => expect(status()).not.toHaveTextContent('Unsaved changes'));
  expect(status().textContent).not.toBe('');
  expect(s.playbook.plays.map((p) => p.id)).toEqual(['a']);
});

test('the theme choice switches between light, dark and system', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  show(s);
  const group = screen.getByRole('radiogroup', { name: 'Theme' });
  expect(within(group).getByRole('radio', { name: 'System' })).toBeChecked();
  await user.click(within(group).getByRole('radio', { name: 'Dark' }));
  expect(document.documentElement).toHaveClass('dark');
  expect(localStorage.getItem('theme')).toBe('dark');
  await user.click(within(group).getByRole('radio', { name: 'Light' }));
  expect(document.documentElement).not.toHaveClass('dark');
  expect(localStorage.getItem('theme')).toBe('light');
});

test('the app shows the settings screen and feedback appears as a toast', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '#/settings');
  const { gh, s } = setup();
  gh.forceStatus = 401;
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: 'bad' }, false);
  render(<App session={s} />);
  const main = document.querySelector('main')!;
  expect(within(main).getByText('GitHub connection')).toBeInTheDocument();
  await user.click(button('Load playbook.json'));
  const toaster = await waitFor(() => {
    const el = document.querySelector('[data-sonner-toast]');
    if (!el) throw new Error('no toast yet');
    return el as HTMLElement;
  });
  expect(toaster).toHaveTextContent(/token/i);
});

const players: SavedFormation['players'] = { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } };
const withFormations = (s: Session, ...names: string[]) => {
  const r = s.importText(serializePlaybook({
    ...emptyPlaybook(),
    formations: names.map((name) => ({ name, players })),
    plays: [{ ...play('a', 'Empty Right – Mesh'), formation: 'Empty', source: { kind: 'concept', id: 'mesh' } }, play('b')],
  }));
  if (!r.ok) throw new Error(r.error);
};
const formationsCard = () => screen.getByText('Formations', { selector: '[data-slot="card-title"]' }).closest('[data-slot="card"]') as HTMLElement;

test('lists saved formations', () => {
  const { s } = setup();
  withFormations(s, 'Empty', 'Nub');
  show(s);
  const card = within(formationsCard());
  expect(card.getByRole('img', { name: 'Empty' })).toBeInTheDocument();
  expect(card.getByRole('img', { name: 'Nub' })).toBeInTheDocument();
  expect(card.getByText('Empty')).toBeInTheDocument();
  expect(card.getByRole('button', { name: 'Rename Nub' })).toBeInTheDocument();
});

test('shows an empty state when the playbook has no saved formations', () => {
  const { s } = setup();
  show(s);
  expect(within(formationsCard()).getByText(/No saved formations yet/)).toBeInTheDocument();
  expect(within(formationsCard()).queryByRole('img')).toBeNull();
});

test('renaming updates the list', async () => {
  const user = userEvent.setup();
  resetDesigner();
  const { s } = setup();
  withFormations(s, 'Empty', 'Nub');
  applyCall('Empty Right – Mesh');
  show(s);
  await user.click(button('Rename Empty'));
  const dialog = await screen.findByRole('dialog', { name: 'Rename formation' });
  const input = within(dialog).getByLabelText('Formation name');
  expect(input).toHaveValue('Empty');
  // Validation as for "Save as formation": another saved name is taken.
  await user.clear(input);
  await user.type(input, 'nub{Enter}');
  expect(within(dialog).getByRole('alert')).toHaveTextContent('This playbook already has a formation with that name.');
  await user.clear(input);
  await user.type(input, '  Spread  {Enter}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const card = within(formationsCard());
  expect(card.getByRole('img', { name: 'Spread' })).toBeInTheDocument();
  expect(card.queryByRole('img', { name: 'Empty' })).toBeNull();
  expect(s.playbook.formations!.map((f) => f.name)).toEqual(['Spread', 'Nub']);
  expect(s.playbook.plays.map((p) => p.formation)).toEqual(['Spread', 'Deuce']);
  expect(designer().play.formation).toBe('Spread');
  resetDesigner();
});

test('a case change of the same name is allowed', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  withFormations(s, 'Empty');
  show(s);
  await user.click(button('Rename Empty'));
  const dialog = await screen.findByRole('dialog', { name: 'Rename formation' });
  const input = within(dialog).getByLabelText('Formation name');
  await user.clear(input);
  await user.type(input, 'EMPTY');
  await user.click(within(dialog).getByRole('button', { name: 'Rename' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(s.playbook.formations!.map((f) => f.name)).toEqual(['EMPTY']);
});

test('a read-only playbook lists formations without Rename', () => {
  const { s } = setup();
  withFormations(s, 'Empty');
  s.readOnly = true;
  show(s);
  expect(within(formationsCard()).getByRole('img', { name: 'Empty' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Rename Empty' })).toBeNull();
});

test('deleting a used formation lists its plays and converts them', async () => {
  const user = userEvent.setup();
  resetDesigner();
  const { s } = setup();
  withFormations(s, 'Empty', 'Nub');
  applyCall('Empty Right – Mesh');
  show(s);
  await user.click(button('Delete Empty'));
  const dialog = await screen.findByRole('dialog', { name: 'Delete formation Empty?' });
  expect(dialog).toHaveTextContent('1 play uses this formation.');
  expect(within(dialog).getByRole('listitem')).toHaveTextContent('Empty Right – Mesh');
  expect(dialog).toHaveTextContent(/become drawn plays.*call, hot-rule preview and advice/);
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(s.playbook.formations!.map((f) => f.name)).toEqual(['Nub']);
  expect(s.playbook.plays[0]!.source).toEqual({ kind: 'custom' });
  expect(s.playbook.plays[1]!.formation).toBe('Deuce');
  expect(within(formationsCard()).queryByRole('img', { name: 'Empty' })).toBeNull();
  // The designer's draft on Empty is frozen too, so it still draws.
  expect(designer().play.source).toEqual({ kind: 'custom' });
  resetDesigner();
});

test('the delete dialog counts several plays', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  const r = s.importText(serializePlaybook({
    ...emptyPlaybook(),
    formations: [{ name: 'Empty', players }],
    plays: [
      { ...play('a', 'Empty Right – Mesh'), formation: 'Empty', source: { kind: 'concept', id: 'mesh' } },
      { ...play('b', 'Empty Left – Mesh'), formation: 'Empty', strength: 'L', source: { kind: 'concept', id: 'mesh' } },
    ],
  }));
  if (!r.ok) throw new Error(r.error);
  show(s);
  await user.click(button('Delete Empty'));
  const dialog = await screen.findByRole('dialog', { name: 'Delete formation Empty?' });
  expect(dialog).toHaveTextContent('2 plays use this formation.');
  expect(within(dialog).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Empty Right – Mesh', 'Empty Left – Mesh']);
});

test('deleting an unused formation asks a simple confirm', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  withFormations(s, 'Empty', 'Nub');
  show(s);
  const before = s.playbook.plays;
  await user.click(button('Delete Nub'));
  const dialog = await screen.findByRole('dialog', { name: 'Delete formation Nub?' });
  expect(dialog).toHaveTextContent('No plays use this formation.');
  expect(within(dialog).queryByRole('list')).toBeNull();
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(s.playbook.formations!.map((f) => f.name)).toEqual(['Empty']);
  expect(s.playbook.plays).toEqual(before);
  // The button is gone with its row: focus moves to the Formations card title, not the page body.
  await waitFor(() => expect(screen.getByText('Formations', { selector: '[data-slot="card-title"]' })).toHaveFocus());
});

test('cancelling a delete changes nothing and returns focus to the button', async () => {
  const user = userEvent.setup();
  const { s } = setup();
  withFormations(s, 'Empty', 'Nub');
  show(s);
  const before = s.playbook;
  const trigger = button('Delete Empty');
  await user.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'Delete formation Empty?' });
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(s.playbook).toBe(before);
  await waitFor(() => expect(trigger).toHaveFocus());
});

test('a read-only playbook has no Delete', () => {
  const { s } = setup();
  withFormations(s, 'Empty');
  s.readOnly = true;
  show(s);
  expect(screen.queryByRole('button', { name: 'Delete Empty' })).toBeNull();
});
