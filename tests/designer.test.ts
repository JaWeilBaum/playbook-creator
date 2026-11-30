// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import { Session } from '../src/state/session';
import { renderDesigner } from '../src/ui/designer';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

let session: Session;
let root: HTMLElement;
const ctl = <T extends HTMLElement>(name: string) => root.querySelector(`[data-ctl="${name}"]`) as T;
const set = (name: string, value: string, event = 'change') => {
  const c = ctl<HTMLSelectElement | HTMLInputElement>(name);
  c.value = value;
  c.dispatchEvent(new Event(event));
};
const click = (text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text)!.click();
const playerX = (id: string) => Number(root.querySelector(`g[data-player="${id}"] circle`)!.getAttribute('cx'));
const callText = () => ctl<HTMLInputElement>('call').value;

beforeEach(() => {
  session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  root = renderDesigner(session);
  click('New play');
  set('call', 'Deuce Right – Mesh'); // module state persists between tests; start from a known call
  set('motion', '');
  click('Reset routes');
});

test('renders five players with letters and a route per receiver', () => {
  for (const id of ['Q', 'C', 'X', 'Y', 'Z']) expect(root.querySelector(`g[data-player="${id}"] text`)!.textContent).toBe(id);
  expect(root.querySelectorAll('path[data-route]')).toHaveLength(4);
  expect(root.querySelector('.assignments')!.textContent).toContain('Z (S1): corner');
});

test('choosing a concept redraws the routes and the call', () => {
  set('concept', 'smash');
  expect(callText()).toBe('Deuce Right – Smash');
  expect(root.querySelector('.assignments')!.textContent).toContain('Y (S2): corner');
});

test('a typed call is parsed into the controls; a bad call shows the reason', () => {
  set('call', 'Trips Left – Jet – Flood – C Wheel');
  expect(ctl<HTMLSelectElement>('formation').value).toBe('Trips');
  expect(ctl<HTMLSelectElement>('strength').value).toBe('L');
  expect(ctl<HTMLSelectElement>('motion').value).toBe('Jet');
  expect(root.querySelector('.assignments')!.textContent).toContain('C: wheel');
  expect(root.querySelector('path[data-route="Y"][stroke-dasharray]')).not.toBeNull(); // dashed motion line
  set('call', 'Nope Right – Mesh');
  expect(root.querySelector('.hint')!.textContent).toMatch(/unknown formation/i);
  expect(ctl<HTMLSelectElement>('formation').value).toBe('Trips');
});

test('flip mirrors the field and the call', () => {
  expect(playerX('Z')).toBe(11);
  click('Flip');
  expect(playerX('Z')).toBe(-11);
  expect(callText()).toBe('Deuce Left – Mesh');
  click('Flip');
  expect(playerX('Z')).toBe(11);
});

test('modifier is disabled where not allowed; tags replace a route', () => {
  set('formation', 'Bunch');
  expect(ctl<HTMLSelectElement>('modifier').disabled).toBe(true);
  set('tag-C', 'wheel');
  expect(callText()).toBe('Bunch Right – Mesh – C Wheel');
});

test('run mode: pick a run, see exchanges and zig-zag carrier, warn about missing Gun', () => {
  set('mode', 'run');
  set('run', 'toss');
  expect(callText()).toBe('Deuce Right – Toss');
  expect(root.querySelector('.hint.warn')!.textContent).toMatch(/Gun/);
  expect(root.querySelector('g[data-exchange="1"] title')!.textContent).toBe('1. Backward pass Q → Y');
  expect(root.querySelector('.right')!.textContent).toContain('Exchanges');
  set('formation', 'Gun');
  expect(root.querySelector('.hint.warn')).toBeNull();
  set('run', 'jet');
  expect(ctl<HTMLSelectElement>('motion').value).toBe('Jet'); // the run brings its own motion
  set('mode', 'concept');
  set('motion', '');
});

test('long calls get a hint', () => {
  set('call', 'Go – Deuce Tight Right – X Zip – Smash – C Wheel');
  expect(root.querySelector('.hint')!.textContent).toMatch(/over 6 spoken words/i);
});

test('digits mode builds routes from three digits', () => {
  set('mode', 'digits');
  expect(callText()).toBe('Deuce Right – 6-2-9');
  expect(root.querySelector('.assignments')!.textContent).toContain('X (B1): dig');
});

test('ball spot moves the no-run zone', () => {
  const zoneY = () => root.querySelector('svg')!.querySelectorAll('rect')[3]!.getAttribute('y');
  expect(zoneY()).toBe('-25');
  set('ballSpot', '8');
  expect(zoneY()).toBe('-8');
});

test('dragging a handle marks the play custom; reset clears it', () => {
  const svg = root.querySelector('svg')! as unknown as Record<string, unknown>;
  // jsdom has no SVG geometry: map client coordinates 1:1 to the SVG's user units.
  svg.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } });
  svg.getScreenCTM = () => ({ inverse: () => ({}) });
  const handle = root.querySelector('circle.handle[data-player="Z"][data-index="2"]')!;
  expect(root.querySelector('.badge')).toBeNull();
  handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  window.dispatchEvent(new MouseEvent('pointermove', { clientX: 8, clientY: -15 })); // SVG y points down
  expect(root.querySelector('.badge')).not.toBeNull();
  expect(root.querySelector('.assignments')!.textContent).toContain('Z (S1): custom route');
  const moved = root.querySelector('circle.handle[data-player="Z"][data-index="2"]')!;
  expect(moved.getAttribute('cx')).toBe('8');
  expect(moved.getAttribute('cy')).toBe('-15');
  window.dispatchEvent(new MouseEvent('pointerup'));
  click('Reset routes');
  expect(root.querySelector('.badge')).toBeNull();
  expect(root.querySelector('.assignments')!.textContent).toContain('Z (S1): corner');
});

test('save adds the play to the playbook and marks it unsaved', () => {
  click('Save play to playbook');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001']);
  expect(session.playbook.plays[0]!.name).toBe('Deuce Right – Mesh');
  expect(session.dirty).toBe(true);
  set('concept', 'smash');
  click('Save play to playbook'); // same play id: replaced, not duplicated
  expect(session.playbook.plays).toHaveLength(1);
  click('New play');
  click('Save play to playbook');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001', 'p002']);
});

test('a read-only playbook refuses to save the play', () => {
  session.readOnly = true;
  click('Save play to playbook');
  expect(session.playbook.plays).toHaveLength(0);
  expect(root.querySelector('[role=status]')!.textContent).toMatch(/read-only/i);
});

test('advice: pick what the defense shows, see suggestions and apply one', () => {
  set('advice-row', 'cover2');
  expect(root.querySelector('.advice')!.textContent).toContain('Sideline hole at 12–15 yd, deep middle');
  const flood = [...root.querySelectorAll('.advice-items button')].find((b) => b.textContent === 'flood') as HTMLButtonElement;
  flood.click();
  expect(callText()).toBe('Deuce Right – Flood');
  set('advice-row', 'cover4');
  ([...root.querySelectorAll('.advice-items button')].find((b) => b.textContent === 'toss') as HTMLButtonElement).click();
  expect(callText()).toBe('Deuce Right – Toss');
  set('advice-row', 'man');
  ([...root.querySelectorAll('.advice-items button')].find((b) => b.textContent === 'stack') as HTMLButtonElement).click();
  expect(callText()).toBe('Stack Right – Toss');
  expect(root.querySelector('.advice-note')!.textContent).toBe('double moves'); // advice with nothing to apply is plain text
  set('advice-row', '');
});

test('advice lists the playbook plays that beat the look, and shows the checklist', () => {
  click('Save play to playbook'); // Mesh beats man and c1
  set('advice-row', 'man');
  expect(root.querySelector('.advice ul')!.textContent).toContain('Deuce Right – Mesh');
  expect(root.querySelector('.advice')!.textContent).toMatch(/count deep/i);
  expect(root.querySelector('.advice')!.textContent).toMatch(/follows the motion/i);
  set('advice-row', '');
});

test('advice can start from a saved defense call', () => {
  session.edit((pb) => ({ ...pb, defense: [{ rush: 'Duo', coverage: 'Man', tags: [], players: [], situations: [] }] }));
  click('Reset routes'); // redraws the panels
  set('advice-call', '0');
  expect(ctl<HTMLSelectElement>('advice-row').value).toBe('man');
  expect(root.querySelector('.advice')!.textContent).toContain('No help, little time');
  set('advice-row', '');
});

const stubSvg = () => {
  const svg = root.querySelector('svg')! as unknown as Record<string, unknown>;
  svg.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } });
  svg.getScreenCTM = () => ({ inverse: () => ({}) });
};
const drag = (el: Element, x: number, yDown: number) => {
  el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  window.dispatchEvent(new MouseEvent('pointermove', { clientX: x, clientY: yDown })); // SVG y points down
  window.dispatchEvent(new MouseEvent('pointerup'));
};

test('depth: a depth-editable route gets a control; changing it moves the break, clearing restores it', () => {
  const dig = () => ctl<HTMLInputElement>('depth-X');
  expect(dig()).not.toBeNull(); // Mesh: X runs drag at 3
  expect(dig().value).toBe('3');
  set('depth-X', '5');
  expect(root.querySelector('.assignments')!.textContent).not.toContain('custom');
  const y = (id: string) => Number(root.querySelector(`path[data-route="${id}"]`)!.getAttribute('d')!.split(' ')[3]!.replace(/[^\d.-]/g, ''));
  expect(y('X')).toBe(-5); // SVG y is upside down: the break is 5 yd downfield
  expect(root.querySelector('.badge')).not.toBeNull();
  set('depth-X', '');
  expect(dig().value).toBe('3');
  expect(root.querySelector('.badge')).toBeNull();
  expect(ctl('depth-C')).toBeNull(); // seam: depth is fixed
});

test('flip a route: the seam bends the other way and the play is custom until flipped back', () => {
  const endX = () => Number(root.querySelector('path[data-route="C"]')!.getAttribute('d')!.split(' ').at(-2)!.replace(/[^\d.-]/g, ''));
  expect(endX()).toBe(-1);
  ctl<HTMLButtonElement>('flip-C').click();
  expect(endX()).toBe(1);
  expect(root.querySelector('.badge')).not.toBeNull();
  ctl<HTMLButtonElement>('flip-C').click();
  expect(endX()).toBe(-1);
  expect(root.querySelector('.badge')).toBeNull();
});

test('dragging a player moves the set position and the route follows; reset and structural changes clear it', () => {
  stubSvg();
  const z = () => Number(root.querySelector('g[data-player="Z"] circle')!.getAttribute('cx'));
  drag(root.querySelector('g[data-player="Z"] circle')!, 9, 2); // y down 2 = 2 yd behind the line
  expect(z()).toBe(9);
  expect(root.querySelector('.badge')).not.toBeNull();
  expect(root.querySelector('path[data-route="Z"]')!.getAttribute('d')).toMatch(/^M9 2/);
  click('Reset routes');
  expect(z()).toBe(11);
  stubSvg();
  drag(root.querySelector('g[data-player="Z"] circle')!, 9, 2);
  set('formation', 'Trips');
  expect(root.querySelector('.badge')).toBeNull();
  expect(z()).toBe(11);
  set('formation', 'Deuce');
});

test('the QB circle is not draggable', () => {
  stubSvg();
  const q = () => Number(root.querySelector('g[data-player="Q"] circle')!.getAttribute('cx'));
  drag(root.querySelector('g[data-player="Q"] circle')!, 5, 4);
  expect(q()).toBe(0);
});

test('a choice route draws its man and zone branches', () => {
  set('tag-Z', 'choice');
  expect([...root.querySelectorAll('text[data-branch]')].map((t) => t.getAttribute('data-branch'))).toEqual(['man', 'zone']);
  expect(root.querySelectorAll('path[data-route="Z"][stroke-dasharray]')).toHaveLength(2);
  set('tag-Z', '');
  expect(root.querySelector('text[data-branch]')).toBeNull();
});
