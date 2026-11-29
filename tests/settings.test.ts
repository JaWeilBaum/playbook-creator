// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { emptyPlaybook, serializePlaybook } from '../src/core/playbook';
import { Session } from '../src/state/session';
import { renderSettings } from '../src/ui/settings';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const tick = () => new Promise((r) => setTimeout(r, 0));
const click = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === text)!.click();

test('connect, load and report status; the token field is a password input', async () => {
  const gh = new FakeGithub();
  gh.set(serializePlaybook(emptyPlaybook()));
  const s = new Session({ fetch: gh.fetch, storage: memoryStorage() });
  const root = renderSettings(s);
  const [owner, repo, , token] = [...root.querySelectorAll('input')];
  owner!.value = 'me'; repo!.value = 'data'; token!.value = 'ghp_x';
  expect(token!.type).toBe('password');
  click(root, 'Connect');
  click(root, 'Load playbook.json');
  await tick(); await tick();
  expect(root.querySelector('[role=status]')!.textContent).toBe('All changes saved');
  expect(s.conn).toMatchObject({ owner: 'me', repo: 'data', branch: 'main' });
});

test('errors are shown, not thrown', async () => {
  const gh = new FakeGithub();
  gh.forceStatus = 401;
  const s = new Session({ fetch: gh.fetch, storage: memoryStorage() });
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: 'bad' }, false);
  const root = renderSettings(s);
  click(root, 'Load playbook.json');
  await tick(); await tick();
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/token/i);
});
