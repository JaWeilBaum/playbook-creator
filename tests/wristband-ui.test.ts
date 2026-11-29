// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { Session } from '../src/state/session';
import { renderWristband } from '../src/ui/wristband';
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
  return { session, root: renderWristband(session) };
}
const click = (root: HTMLElement, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text)!.click();
const ctl = (root: HTMLElement, n: string) => root.querySelector(`[data-ctl="${n}"]`) as HTMLInputElement;

test('assign free numbers by category and report plays without one', () => {
  const { session, root } = open();
  click(root, 'Assign free numbers');
  expect(session.playbook.plays.map((p) => p.wristband)).toEqual([20, 30, undefined]);
  expect(root.querySelector('[role=status]')!.textContent).toContain('p003');
  expect(root.querySelector('.band')!.textContent).toContain('20 Deuce Right – Mesh');
  expect(session.dirty).toBe(true);
});

test('editing a number updates the band, and a repeated number warns', () => {
  const { session, root } = open();
  click(root, 'Assign free numbers');
  const input = root.querySelector('tr[data-play-id="p002"] input') as HTMLInputElement;
  input.value = '20';
  input.dispatchEvent(new Event('change'));
  expect(session.playbook.plays.find((p) => p.id === 'p002')!.wristband).toBe(20);
  expect(root.querySelector('.warnings')!.textContent).toMatch(/Number 20 repeats/);
});

test('Blue/Red/White and receiver bands', () => {
  const { root } = open();
  click(root, 'Assign free numbers');
  ctl(root, 'colours').checked = true;
  ctl(root, 'colours').dispatchEvent(new Event('change'));
  expect([...root.querySelectorAll('.band-colour')].map((e) => e.textContent)).toEqual(['Blue', 'Red', 'White']);
  ctl(root, 'colours').checked = false;
  ctl(root, 'colours').dispatchEvent(new Event('change'));
  ctl(root, 'receivers').checked = true;
  ctl(root, 'receivers').dispatchEvent(new Event('change'));
  expect([...root.querySelectorAll('.band-title')].map((e) => e.textContent)).toEqual(['QB', 'X', 'Y', 'Z', 'C']);
  ctl(root, 'receivers').checked = false;
  ctl(root, 'receivers').dispatchEvent(new Event('change'));
});

test('band size is set in millimetres', () => {
  const { root } = open();
  ctl(root, 'width').value = '100';
  ctl(root, 'width').dispatchEvent(new Event('change'));
  expect((root.querySelector('.band') as HTMLElement).style.width).toBe('100mm');
  ctl(root, 'width').value = '130';
  ctl(root, 'width').dispatchEvent(new Event('change'));
});

test('call sheet shows plays for their situation and sections can be hidden and moved', () => {
  const { root } = open();
  const script = [...root.querySelectorAll('.sheet-section')].find((s) => s.querySelector('h3')!.textContent!.startsWith('Script'))!;
  expect(script.textContent).toContain('Deuce Right – Mesh');
  ctl(root, 'include-script').checked = false;
  ctl(root, 'include-script').dispatchEvent(new Event('change'));
  expect([...root.querySelectorAll('.sheet-section h3')].map((h) => h.textContent)).not.toContain('Script (first 6–8)');
  ctl(root, 'include-script').checked = true;
  ctl(root, 'include-script').dispatchEvent(new Event('change'));
  const first = () => root.querySelector('.sheet-section h3')!.textContent;
  expect(first()).toBe('Script (first 6–8)');
  (root.querySelector('.sheet-row button') as HTMLButtonElement).click(); // ↑ on the first: no-op
  expect(first()).toBe('Script (first 6–8)');
  root.querySelectorAll('.sheet-row')[0]!.querySelectorAll('button')[1]!.click(); // ↓
  expect(first()).toBe('Own 5 to midfield');
  root.querySelectorAll('.sheet-row')[1]!.querySelectorAll('button')[0]!.click(); // ↑ restores
  expect(first()).toBe('Script (first 6–8)');
});
