// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { Session } from '../src/state/session';
import { renderScout } from '../src/ui/scout';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};
function open(plays = [mk('p001', 'Deuce Right – Mesh', { wristband: 21 }), mk('p002', 'Trips Left – Flood', { wristband: 31 })]) {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(JSON.stringify({ ...emptyPlaybook(), plays }));
  return { session, root: renderScout(session) };
}
const ctl = <T extends HTMLElement>(root: HTMLElement, n: string) => root.querySelector(`[data-ctl="${n}"]`) as T;
const put = (root: HTMLElement, n: string, v: string) => { ctl<HTMLInputElement>(root, n).value = v; };
const click = (root: HTMLElement, text: string, scope: ParentNode = root) => [...scope.querySelectorAll('button')].find((b) => b.textContent === text)!.click();

test('logs a result and shows it in the log and the totals', () => {
  const { session, root } = open();
  put(root, 'play', 'p001'); put(root, 'down', '3'); put(root, 'distance', '6'); put(root, 'result', 'complete'); put(root, 'yards', '11'); put(root, 'coverage', '3');
  click(root, 'Add to log');
  expect(session.playbook.log).toEqual([{ playId: 'p001', down: 3, distance: 6, result: 'complete', yards: 11, coverage: '3' }]);
  expect(session.dirty).toBe(true);
  expect(root.querySelector('.scout-log')!.textContent).toContain('21 Deuce Right – Mesh · 3 & 6 · Complete · 11 yd · vs 3');
  const row = root.querySelector('tr[data-play-id="p001"]')!.textContent!;
  expect(row).toContain('100%');
  expect(row).toContain('11');
});

test('a bad entry shows the reason and logs nothing', () => {
  const { session, root } = open();
  put(root, 'down', '7');
  click(root, 'Add to log');
  expect(session.playbook.log).toEqual([]);
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/down/i);
});

test('newest first, and delete removes the right entry', () => {
  const { session, root } = open();
  for (const y of ['1', '2', '3']) { put(root, 'yards', y); click(root, 'Add to log'); }
  const items = () => [...root.querySelectorAll('.scout-log li')].map((li) => li.textContent);
  expect(items()[0]).toContain('3 yd');
  click(root, 'Delete', root.querySelectorAll('.scout-log li')[1]!); // the "2 yd" entry
  expect(session.playbook.log.map((e) => e.yards)).toEqual([1, 3]);
});

test('without plays it asks for one first; read-only refuses', () => {
  expect(open([]).root.textContent).toMatch(/save a play/i);
  const { session, root } = open();
  session.readOnly = true;
  click(root, 'Add to log');
  expect(session.playbook.log).toEqual([]);
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/read-only/i);
});

test('the play card shows the totals from the log', async () => {
  const { session, root } = open();
  put(root, 'yards', '8'); click(root, 'Add to log');
  const { renderPlayCard } = await import('../src/ui/card');
  expect(renderPlayCard(session.playbook.plays[0]!, session.playbook).textContent).toContain('1 calls, 100% complete, 8 yd avg');
});
