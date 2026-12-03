import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { App } from '@/App';
import { SessionProvider } from '@/components/SessionProvider';
import { Toaster } from '@/components/ui/sonner';
import { emptyPlaybook, serializePlaybook } from '@/core/playbook';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '#/history');
});

async function setup() {
  const gh = new FakeGithub();
  const s = new Session({ fetch: gh.fetch, storage: memoryStorage() });
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: 't' }, false);
  gh.set(serializePlaybook(emptyPlaybook()));
  await s.load();
  s.edit((pb) => ({ ...pb, settings: { ...pb.settings, teamName: 'One' } }));
  await s.save('First');
  s.edit((pb) => ({ ...pb, settings: { ...pb.settings, teamName: 'Two' } }));
  await s.save('Second');
  return { gh, s };
}

function show(s: Session) {
  return render(
    <SessionProvider session={s}>
      <HistoryScreen />
      <Toaster />
    </SessionProvider>,
  );
}

const versionsTable = () => screen.getByRole('table', { name: 'Saved versions' });
const bodyRows = () => within(versionsTable()).getAllByRole('row').slice(1);

test('lists the saved versions newest first in a table', async () => {
  const { s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  const [second, first] = bodyRows();
  expect(second).toHaveTextContent('Second');
  expect(second).toHaveTextContent('c000000');
  expect(first).toHaveTextContent('First');
  expect(within(second!).getByText('Current')).toBeInTheDocument();
  expect(within(first!).queryByText('Current')).not.toBeInTheDocument();
});

test('views a version, restores it after confirming and reloads the list', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  await user.click(within(bodyRows()[1]!).getByRole('button', { name: /view/i }));
  const detail = await screen.findByRole('region', { name: /c000000/ });
  expect(within(detail).getByRole('heading')).toHaveTextContent('0 plays');
  expect(within(detail).getByText(/no plays/i)).toBeInTheDocument();

  await user.click(within(detail).getByRole('button', { name: 'Restore this version' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent(/saved as a new version/i);
  await user.click(within(dialog).getByRole('button', { name: 'Restore' }));

  await waitFor(() => expect(gh.commits).toHaveLength(3));
  expect(s.playbook.settings.teamName).toBe('One');
  await waitFor(() => expect(bodyRows()).toHaveLength(3));
  expect(await screen.findByText(/restored c000000 as a new version/i)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('restoring the current version says nothing changed', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  await user.click(within(bodyRows()[0]!).getByRole('button', { name: /view/i }));
  await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Restore' }));
  expect(await screen.findByText(/already the current one/i)).toBeInTheDocument();
  expect(gh.commits).toHaveLength(2);
});

test('cancelling the confirmation restores nothing', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  await user.click(within(bodyRows()[1]!).getByRole('button', { name: /view/i }));
  await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(gh.commits).toHaveLength(2);
});

test('a failed restore shows the error', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  s.edit((pb) => ({ ...pb, settings: { ...pb.settings, teamName: 'Unsaved' } }));
  await user.click(within(bodyRows()[1]!).getByRole('button', { name: /view/i }));
  await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Restore' }));
  expect(await screen.findByText(/unsaved changes/i)).toBeInTheDocument();
  expect(gh.commits).toHaveLength(2);
});

test('tags the latest version; a duplicate tag shows the error', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  const tagButton = screen.getByRole('button', { name: 'Tag latest version' });
  expect(tagButton).toBeDisabled();
  await user.type(screen.getByLabelText('Tag name'), 'game-2027-05-08');
  await user.click(tagButton);
  expect(await screen.findByText(/tagged the latest version as game-2027-05-08/i)).toBeInTheDocument();
  expect(Object.keys(gh.tags)).toEqual(['refs/tags/game-2027-05-08']);
  expect(gh.tags['refs/tags/game-2027-05-08']).toBe('c00000002');

  await user.type(screen.getByLabelText('Tag name'), 'game-2027-05-08');
  await user.click(tagButton);
  expect(await screen.findByText(/already exists/i)).toBeInTheDocument();
});

test('the refresh button loads the list again', async () => {
  const user = userEvent.setup();
  const { s } = await setup();
  show(s);
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  s.edit((pb) => ({ ...pb, settings: { ...pb.settings, teamName: 'Three' } }));
  await s.save('Third');
  await user.click(screen.getByRole('button', { name: 'Load history' }));
  await waitFor(() => expect(bodyRows()).toHaveLength(3));
});

test('shows a loading state while the list loads', async () => {
  const { s } = await setup();
  show(s);
  expect(screen.getByText(/loading versions/i)).toBeInTheDocument();
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  expect(screen.queryByText(/loading versions/i)).not.toBeInTheDocument();
});

test('with no saved versions it says so', async () => {
  const gh = new FakeGithub();
  const s = new Session({ fetch: gh.fetch, storage: memoryStorage() });
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: 't' }, false);
  show(s);
  expect(await screen.findByText('No saved versions yet.')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

test('a failed load shows the error and can be retried', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  gh.forceStatus = 500;
  show(s);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  gh.forceStatus = null;
  await user.click(screen.getByRole('button', { name: 'Load history' }));
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('without a connection it says so and links to Settings', () => {
  const s = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  show(s);
  expect(screen.getByText(/connect to github in settings/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute('href', '#/settings');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Tag latest version' })).not.toBeInTheDocument();
});

test('the app shows the React History screen (not the legacy bridge) with toasts mounted', async () => {
  const user = userEvent.setup();
  const { gh, s } = await setup();
  render(<App session={s} />);
  expect(screen.getByRole('heading', { level: 1, name: 'History' })).toBeInTheDocument();
  await waitFor(() => expect(bodyRows()).toHaveLength(2));
  expect(versionsTable().closest('.legacy-ui')).toBeNull();
  await user.type(screen.getByLabelText('Tag name'), 'v1');
  await user.click(screen.getByRole('button', { name: 'Tag latest version' }));
  expect(await screen.findByText(/tagged the latest version as v1/i)).toBeInTheDocument();
  expect(Object.keys(gh.tags)).toEqual(['refs/tags/v1']);
});
