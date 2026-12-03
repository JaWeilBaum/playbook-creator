import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { ImperativeScreen } from '@/components/ImperativeScreen';
import { SessionProvider } from '@/components/SessionProvider';
import { SIDEBAR_KEY } from '@/components/AppShell';
import { parseCall } from '@/core/call';
import { createPlay } from '@/core/play';
import { emptyPlaybook } from '@/core/playbook';
import { useRoute } from '@/hooks/useRoute';
import { SCREEN_VIEWS } from '@/screens';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const setHash = (hash: string) => act(() => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
});

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  history.replaceState(null, '', '#/designer');
  vi.stubGlobal('innerWidth', 1280);
});

const newSession = () => new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
const sidebar = () => document.querySelector('[data-slot="sidebar"]') as HTMLElement;
const navLink = (name: string) => within(sidebar()).getByRole('link', { name });

test('useRoute: unknown hashes fall back to the designer and it follows hashchange', () => {
  history.replaceState(null, '', '#/nope');
  const { result } = renderHook(() => useRoute());
  expect(result.current).toBe('designer');
  setHash('#/defense');
  expect(result.current).toBe('defense');
  setHash('#/whatever');
  expect(result.current).toBe('designer');
});

test('the sidebar has one link per screen and marks the active one with aria-current', () => {
  history.replaceState(null, '', '#/playbook');
  render(<App session={newSession()} />);
  for (const name of ['Designer', 'Playbook', 'Defense', 'Wristband & call sheet', 'Self-scout', 'Settings', 'History']) {
    expect(navLink(name)).toBeInTheDocument();
  }
  expect(navLink('Playbook')).toHaveAttribute('aria-current', 'page');
  expect(navLink('Playbook')).toHaveAttribute('href', '#/playbook');
  expect(navLink('Designer')).not.toHaveAttribute('aria-current');
  setHash('#/history');
  expect(navLink('History')).toHaveAttribute('aria-current', 'page');
  expect(navLink('Playbook')).not.toHaveAttribute('aria-current');
});

test('the header shows the app name', () => {
  render(<App session={newSession()} />);
  expect(within(sidebar()).getByText('Playbook Creator')).toBeInTheDocument();
});

test('collapsing hides the labels but keeps accessible names and shows tooltips', async () => {
  const user = userEvent.setup();
  render(<App session={newSession()} />);
  expect(sidebar()).toHaveAttribute('data-state', 'expanded');
  // Expanded: no tooltips, the labels are visible.
  await user.hover(navLink('Defense'));
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  await user.unhover(navLink('Defense'));

  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
  expect(sidebar()).toHaveAttribute('data-state', 'collapsed');
  expect(sidebar()).toHaveAttribute('data-collapsible', 'icon');
  // Labels are visually hidden (screen-reader only) when collapsed...
  const label = within(navLink('Defense')).getByText('Defense');
  expect(label.className).toContain('group-data-[collapsible=icon]:sr-only');
  // ...but the link keeps its accessible name and gets a tooltip.
  await user.hover(navLink('Defense'));
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Defense');
});

test('the collapsed state persists across a remount', async () => {
  const user = userEvent.setup();
  const first = render(<App session={newSession()} />);
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
  expect(localStorage.getItem(SIDEBAR_KEY)).toBe('false');
  first.unmount();
  render(<App session={newSession()} />);
  expect(sidebar()).toHaveAttribute('data-state', 'collapsed');
});

test('Ctrl+B and Cmd+B toggle the sidebar', async () => {
  const user = userEvent.setup();
  render(<App session={newSession()} />);
  await user.keyboard('{Control>}b{/Control}');
  expect(sidebar()).toHaveAttribute('data-state', 'collapsed');
  await user.keyboard('{Meta>}b{/Meta}');
  expect(sidebar()).toHaveAttribute('data-state', 'expanded');
});

test('under 768px the sidebar is a sheet opened from a menu button', async () => {
  vi.stubGlobal('innerWidth', 500);
  const user = userEvent.setup();
  render(<App session={newSession()} />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByRole('link', { name: 'Self-scout' })).toBeInTheDocument();
  // Choosing a screen closes the sheet.
  await user.click(within(dialog).getByRole('link', { name: 'Settings' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('the status badge follows the session', async () => {
  const s = newSession();
  render(<App session={s} />);
  expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  act(() => s.edit((pb) => ({ ...pb, name: 'Changed' })));
  expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
  const gh = new FakeGithub();
  gh.set('{ not valid json');
  const ro = new Session({ fetch: gh.fetch, storage: memoryStorage() });
  ro.connect({ owner: 'me', repo: 'data', branch: 'main', token: 'ghp_x' }, false);
  await ro.load();
  render(<App session={ro} />);
  expect(screen.getByText('Read-only')).toBeInTheDocument();
});

test('the theme menu switches between light, dark and system', async () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
  const user = userEvent.setup();
  render(<App session={newSession()} />);
  await user.click(screen.getByRole('button', { name: /theme/i }));
  await user.click(await screen.findByRole('menuitemradio', { name: 'Dark' }));
  expect(document.documentElement).toHaveClass('dark');
  expect(localStorage.getItem('theme')).toBe('dark');
  await user.click(screen.getByRole('button', { name: /theme/i }));
  await user.click(await screen.findByRole('menuitemradio', { name: 'Light' }));
  expect(document.documentElement).not.toHaveClass('dark');
  await user.click(screen.getByRole('button', { name: /theme/i }));
  await user.click(await screen.findByRole('menuitemradio', { name: 'System' }));
  expect(localStorage.getItem('theme')).toBe('system');
});

test('ImperativeScreen mounts the old screen in a legacy-ui container and re-renders on hashchange', () => {
  const s = newSession();
  let n = 0;
  const renderOld = vi.fn((session: Session) => {
    const el = document.createElement('section');
    el.textContent = `old screen ${++n} ${session === s}`;
    return el;
  });
  render(<SessionProvider session={s}><ImperativeScreen render={renderOld} /></SessionProvider>);
  const box = screen.getByText('old screen 1 true').parentElement!;
  expect(box).toHaveClass('legacy-ui');
  setHash('#/designer?again');
  expect(screen.getByText('old screen 2 true')).toBeInTheDocument();
  expect(box.children).toHaveLength(1);
});

test('the app mounts the old screen for the current route', () => {
  // Fake old screens, so this test doesn't depend on which screens are still imperative.
  const saved = { ...SCREEN_VIEWS };
  const fake = (text: string) => () => <ImperativeScreen render={() => Object.assign(document.createElement('section'), { textContent: text })} />;
  SCREEN_VIEWS.defense = fake('old defense');
  SCREEN_VIEWS.designer = fake('old designer');
  try {
    history.replaceState(null, '', '#/defense');
    render(<App session={newSession()} />);
    const legacy = () => document.querySelector('main .legacy-ui') as HTMLElement;
    expect(legacy()).not.toBeNull();
    expect(within(legacy()).getByText('old defense')).toBeInTheDocument();
    setHash('#/nope');
    expect(within(legacy()).getByText('old designer')).toBeInTheDocument();
    // React UI never sits inside the legacy container.
    expect(sidebar().closest('.legacy-ui')).toBeNull();
  } finally {
    Object.assign(SCREEN_VIEWS, saved);
  }
});

test('opening a play from the playbook shows it in the designer', async () => {
  const user = userEvent.setup();
  const s = newSession();
  const r = parseCall('Trips Left – Flood');
  if (!r.ok) throw new Error(r.error);
  s.importText(JSON.stringify({ ...emptyPlaybook(), plays: [createPlay('p001', r.call)] }));
  history.replaceState(null, '', '#/playbook');
  render(<App session={s} />);
  await user.click(within(screen.getByRole('article', { name: /Trips Left/ })).getByRole('button', { name: 'Open' }));
  const legacy = () => document.querySelector('main .legacy-ui') as HTMLElement;
  // jsdom fires hashchange asynchronously.
  await waitFor(() => expect(navLink('Designer')).toHaveAttribute('aria-current', 'page'));
  expect((within(legacy()).getByLabelText('Call') as HTMLInputElement).value).toMatch(/Trips Left/);
});
