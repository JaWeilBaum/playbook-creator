// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { emptyPlaybook, serializePlaybook } from '../src/core/playbook';
import { Session } from '../src/state/session';
import { renderHistory } from '../src/ui/history';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const tick = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
const click = (root: HTMLElement, text: string, scope: ParentNode = root) => [...scope.querySelectorAll('button')].find((b) => b.textContent === text)!.click();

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

test('lists versions, shows one, restores it as a new version', async () => {
  const { gh, s } = await setup();
  const root = renderHistory(s);
  await tick();
  const rows = () => [...root.querySelectorAll('.commits li')];
  expect(rows().map((r) => r.textContent)).toEqual([expect.stringContaining('Second'), expect.stringContaining('First')]);
  click(root, 'View', rows()[1]!);
  await tick();
  expect(root.querySelector('.version h3')!.textContent).toContain('0 plays');
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  click(root, 'Restore this version');
  await tick();
  expect(s.playbook.settings.teamName).toBe('One');
  expect(gh.commits).toHaveLength(3);
  expect(rows()).toHaveLength(3);
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/restored/i);
});

test('declining the confirmation restores nothing', async () => {
  const { gh, s } = await setup();
  const root = renderHistory(s);
  await tick();
  click(root, 'View', root.querySelectorAll('.commits li')[1]!);
  await tick();
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  click(root, 'Restore this version');
  await tick();
  expect(gh.commits).toHaveLength(2);
});

test('tags the latest version; errors are shown', async () => {
  const { gh, s } = await setup();
  const root = renderHistory(s);
  await tick();
  (root.querySelector('[data-ctl="tag"]') as HTMLInputElement).value = 'game-2027-05-08';
  click(root, 'Tag latest version');
  await tick();
  expect(Object.keys(gh.tags)).toEqual(['refs/tags/game-2027-05-08']);
  click(root, 'Tag latest version');
  await tick();
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/already exists/i);
});

test('without a connection it says so', async () => {
  const s = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  const root = renderHistory(s);
  click(root, 'Load history');
  await tick();
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/connect to github/i);
});
