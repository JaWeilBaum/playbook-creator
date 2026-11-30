// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import { Session } from '../src/state/session';
import { renderDefense } from '../src/ui/defense';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

let session: Session;
let root: HTMLElement;
const ctl = <T extends HTMLElement>(n: string) => root.querySelector(`[data-ctl="${n}"]`) as T;
const set = (n: string, v: string) => { const c = ctl<HTMLSelectElement>(n); c.value = v; c.dispatchEvent(new Event('change')); };
const tick = (n: string, on: boolean) => { const c = ctl<HTMLInputElement>(n); c.checked = on; c.dispatchEvent(new Event('change')); };
const click = (text: string, scope: ParentNode = root) => [...scope.querySelectorAll('button')].find((b) => b.textContent === text)!.click();
const callText = () => root.querySelector('.call-text')!.textContent;
const digits = () => root.querySelector('.numbers')!.textContent;

beforeEach(() => {
  session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  root = renderDefense(session);
  // module state persists between tests: start from a known call
  tick('spy', false); tick('mug', false); set('swap', ''); set('rush', 'Solo'); set('coverage', '3'); set('formation', 'Deuce'); tick('press', false);
  for (const id of ['own5', 'short', 'long', 'noRunOnePt', 'twoPt', 'endHalf', 'overtime']) tick(`sit-${id}`, false);
});

test('draws five defenders and the digits next to the call', () => {
  expect(callText()).toBe('Solo 3');
  expect(root.querySelectorAll('g[data-defender]')).toHaveLength(5);
  expect(digits()).toContain('1-1-3');
});

test('coverage options the table does not allow are disabled, and a rush change fixes a bad pair', () => {
  const disabled = (v: string) => (ctl<HTMLSelectElement>('coverage').querySelector(`option[value="${v}"]`) as HTMLOptionElement).disabled;
  set('rush', 'Duo');
  expect(disabled('4')).toBe(true);
  set('rush', 'Hold');
  expect(disabled('Box')).toBe(true);
  set('rush', 'Solo');
  set('coverage', 'Box');
  set('rush', 'Duo'); // Duo Box is not in the table
  expect(ctl<HTMLSelectElement>('coverage').value).not.toBe('Box');
  expect(root.querySelectorAll('g[data-defender]')).toHaveLength(5);
});

test('tags change the call and the digits', () => {
  tick('spy', true);
  expect(callText()).toBe('Solo 3 Spy');
  expect(digits()).toContain('0-2-3');
  tick('spy', false);
  tick('mug', true);
  expect(callText()).toBe('Solo 3 Mug');
});

test('Swap draws both alignments', () => {
  set('swap', '2');
  expect(callText()).toBe('Solo 3 Swap 2');
  expect(root.querySelectorAll('g[data-defender]')).toHaveLength(10);
});

test('man coverage warns which receiver is open and shows lines to the receivers', () => {
  set('rush', 'Duo');
  set('coverage', 'Man');
  expect(root.querySelector('.hint.warn')!.textContent).toMatch(/open.*C/i);
  set('rush', 'Solo');
  expect(root.querySelector('.hint.warn')).toBeNull();
});

test('presets fill in the call; the situation table lists the spec situations', () => {
  const mike = root.querySelector('[data-preset="mike"]')!;
  click('Solo 3 Mike', mike);
  expect(callText()).toBe('Solo 3 Mike');
  expect([...root.querySelectorAll('[data-preset]')].map((p) => (p as HTMLElement).dataset.preset)).toContain('overtime');
  click('Duo Man', root.querySelector('[data-preset="short"]')!);
  expect(callText()).toBe('Duo Man');
  click('Duo 2', root.querySelector('[data-preset="short"]')!);
  expect(callText()).toBe('Duo 2');
});

test('save adds the call to the playbook (replacing the same call), open loads it, delete removes it', () => {
  tick('sit-short', true);
  click('Save call');
  expect(session.playbook.defense).toHaveLength(1);
  expect(session.playbook.defense[0]).toMatchObject({ rush: 'Solo', coverage: '3', situations: ['short'] });
  expect(session.playbook.defense[0]!.players).toHaveLength(5);
  click('Save call');
  expect(session.playbook.defense).toHaveLength(1);
  expect(session.dirty).toBe(true);
  set('rush', 'Hold');
  click('Open', root.querySelector('.saved-calls')!);
  expect(callText()).toBe('Solo 3');
  click('Delete', root.querySelector('.saved-calls')!);
  expect(session.playbook.defense).toHaveLength(0);
});

test('a read-only playbook refuses to save', () => {
  session.readOnly = true;
  click('Save call');
  expect(session.playbook.defense).toHaveLength(0);
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/read-only/i);
});
