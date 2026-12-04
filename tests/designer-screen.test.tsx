import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setSavedFormations } from '@/core/formation';
import { SessionProvider } from '@/components/SessionProvider';
import { Toaster } from '@/components/ui/sonner';
import { DesignerScreen } from '@/screens/DesignerScreen';
import { parseCall } from '@/core/call';
import { createPlay } from '@/core/play';
import { freezePlay } from '@/core/draw';
import { emptyPlaybook, serializePlaybook } from '@/core/playbook';
import { applyCall, designer, openPlay, resetDesigner, select as selectPart, setPlay } from '@/state/designer';
import { buildPaths } from '@/core/geometry';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

type User = ReturnType<typeof userEvent.setup>;

/** matchMedia that reports a wide (>= 1024px) or narrow window. */
function stubWidth(wide: boolean) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: /min-width:\s*1024px/.test(query) ? wide : false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  })));
}

afterEach(() => setSavedFormations(undefined));
beforeEach(() => {
  resetDesigner();
  stubWidth(true);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

function open(session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() })) {
  const view = render(<SessionProvider session={session}><DesignerScreen /><Toaster /></SessionProvider>);
  return { session, user: userEvent.setup(), ...view };
}

const svg = () => document.querySelector('svg[data-field]') as SVGSVGElement;
const callInput = () => screen.getByRole('combobox', { name: 'Call' }) as HTMLInputElement;
const assignments = () => screen.getByRole('list', { name: 'Assignments' });
const select = (name: string) => screen.getByRole('combobox', { name });
const pick = async (user: User, label: string, option: string) => {
  await user.click(select(label));
  await user.click(await screen.findByRole('option', { name: option }));
};
const typeCall = async (user: User, text: string) => {
  await user.clear(callInput());
  await user.type(callInput(), `${text}{Enter}`);
};
/** Type into a number/text field and commit it (blur), like the old "change" event. */
const enter = async (user: User, el: HTMLElement, value: string) => {
  await user.clear(el);
  if (value) await user.type(el, value);
  await user.tab();
};
const click = (user: User, name: string) => user.click(screen.getByRole('button', { name }));
const playerX = (id: string) => Number(svg().querySelector(`g[data-player="${id}"] circle`)!.getAttribute('cx'));
const customBadge = () => screen.queryByText('Custom (edited by hand)');

/** jsdom has no SVG geometry: client coordinates are the SVG's user units. */
function identityCtm() {
  const inv = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  (svg() as unknown as { getScreenCTM: () => unknown }).getScreenCTM = () => ({ inverse: () => inv });
}
function drag(el: Element, x: number, yDown: number) {
  fireEvent.pointerDown(el, { pointerId: 1 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: x, clientY: yDown }); // SVG y points down
  fireEvent.pointerUp(el, { pointerId: 1 });
}

test('renders five players with letters and a route per receiver', () => {
  open();
  expect(screen.getByRole('img', { name: 'Field diagram' })).toBeInTheDocument();
  for (const id of ['Q', 'C', 'X', 'Y', 'Z']) expect(svg().querySelector(`g[data-player="${id}"] text`)!.textContent).toBe(id);
  expect(svg().querySelectorAll('path[data-route]')).toHaveLength(4);
  expect(assignments()).toHaveTextContent('Z (S1): corner');
  expect(callInput().value).toBe('Deuce Right – Mesh');
});

test('choosing a concept redraws the routes and the call', async () => {
  const { user } = open();
  await pick(user, 'Concept', 'Smash');
  expect(callInput().value).toBe('Deuce Right – Smash');
  expect(assignments()).toHaveTextContent('Y (S2): corner');
});

test('a typed call is parsed into the controls on Enter; a bad call shows the reason as you type', async () => {
  const { user } = open();
  await typeCall(user, 'Trips Left – Jet – Flood – C Wheel');
  expect(select('Formation')).toHaveTextContent('Trips');
  expect(select('Strength')).toHaveTextContent('Left');
  expect(select('Motion')).toHaveTextContent('Jet');
  expect(assignments()).toHaveTextContent('C: wheel');
  expect(svg().querySelector('path[data-route="Y"][stroke-dasharray]')).not.toBeNull(); // dashed motion line
  await user.clear(callInput());
  await user.type(callInput(), 'Nope Right – Mesh');
  expect(screen.getByRole('alert')).toHaveTextContent(/unknown formation/i);
  await user.keyboard('{Enter}');
  expect(screen.getByRole('alert')).toHaveTextContent(/unknown formation/i);
  expect(select('Formation')).toHaveTextContent('Trips');
});

test('the call box previews the formatted call and its spoken words, and applies a picked suggestion', async () => {
  const { user } = open();
  await user.clear(callInput());
  await user.type(callInput(), 'go - trips tight left - smash');
  expect(callInput()).toHaveAttribute('aria-expanded', 'true');
  const option = screen.getByRole('option', { name: /Go – Trips Tight Left – Smash/ });
  expect(screen.getByText(/5 spoken words/)).toBeInTheDocument();
  await user.click(option);
  expect(callInput().value).toBe('Go – Trips Tight Left – Smash');
  expect(select('Modifier')).toHaveTextContent('Tight');
  expect(callInput()).toHaveAttribute('aria-expanded', 'false');
});

test('Escape in the call box goes back to the current call', async () => {
  const { user } = open();
  await user.clear(callInput());
  await user.type(callInput(), 'Nope{Escape}');
  expect(callInput().value).toBe('Deuce Right – Mesh');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('flip mirrors the field and the call', async () => {
  const { user } = open();
  expect(playerX('Z')).toBe(11);
  await click(user, 'Flip');
  expect(playerX('Z')).toBe(-11);
  expect(callInput().value).toBe('Deuce Left – Mesh');
  await click(user, 'Flip');
  expect(playerX('Z')).toBe(11);
});

test('Undo button reverts a flip', async () => {
  const { user } = open();
  const undoBtn = () => screen.getByRole('button', { name: 'Undo' });
  const redoBtn = () => screen.getByRole('button', { name: 'Redo' });
  expect(undoBtn()).toBeDisabled();
  expect(redoBtn()).toBeDisabled();
  await click(user, 'Flip');
  expect(designer().play.strength).toBe('L');
  expect(undoBtn()).toBeEnabled();
  await user.click(undoBtn());
  expect(designer().play.strength).toBe('R');
  expect(callInput().value).toBe('Deuce Right – Mesh');
  expect(redoBtn()).toBeEnabled();
  await user.click(redoBtn());
  expect(designer().play.strength).toBe('L');
});

test('Ctrl+Z undoes and Ctrl+Shift+Z redoes', async () => {
  const { user } = open();
  await click(user, 'Flip');
  await user.click(document.body);
  await user.keyboard('{Control>}z{/Control}');
  expect(designer().play.strength).toBe('R');
  await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
  expect(designer().play.strength).toBe('L');
  await user.keyboard('{Meta>}z{/Meta}');
  expect(designer().play.strength).toBe('R');
});

test('Ctrl+Z inside the call box does not undo the play', async () => {
  const { user } = open();
  await click(user, 'Flip');
  await user.click(callInput());
  await user.keyboard('{Control>}z{/Control}');
  expect(designer().play.strength).toBe('L');
});

test('a drag with many moves is one undo step', () => {
  open();
  identityCtm();
  const z = svg().querySelector('g[data-player="Z"] circle')!;
  fireEvent.pointerDown(z, { pointerId: 1 });
  fireEvent.pointerMove(z, { pointerId: 1, clientX: 9, clientY: 1 });
  fireEvent.pointerMove(z, { pointerId: 1, clientX: 8, clientY: 2 });
  fireEvent.pointerUp(z, { pointerId: 1 });
  expect(playerX('Z')).toBe(8);
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(playerX('Z')).toBe(11);
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('modifier is disabled where not allowed; tags replace a route', async () => {
  const { user } = open();
  await pick(user, 'Formation', 'Bunch');
  expect(select('Modifier')).toBeDisabled();
  await pick(user, 'Tag for C', 'wheel');
  expect(callInput().value).toBe('Bunch Right – Mesh – C Wheel');
  await pick(user, 'Tag for C', '(from play)');
  expect(callInput().value).toBe('Bunch Right – Mesh');
});

test('run mode: pick a run, see exchanges and zig-zag carrier, warn about missing Gun', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Run / trick');
  await pick(user, 'Run', 'Toss');
  expect(callInput().value).toBe('Deuce Right – Toss');
  expect(screen.getByText(/Gun/, { selector: '[data-warning]' })).toBeInTheDocument();
  expect(svg().querySelector('g[data-exchange="1"] title')!.textContent).toBe('1. Backward pass Q → Y');
  expect(screen.getByRole('list', { name: 'Exchanges' })).toHaveTextContent('Backward pass Q → Y');
  await pick(user, 'Formation', 'Gun');
  expect(document.querySelector('[data-warning]')).toBeNull();
  await pick(user, 'Run', 'Jet');
  expect(select('Motion')).toHaveTextContent('Jet'); // the run brings its own motion
});

test('long calls get a hint', async () => {
  const { user } = open();
  await typeCall(user, 'Go – Deuce Tight Right – X Zip – Smash – C Wheel');
  expect(screen.getByText(/over 6 spoken words/i)).toBeInTheDocument();
});

test('digits mode builds routes from three digits; a digit can be changed', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Digits (X-Y-Z)');
  expect(callInput().value).toBe('Deuce Right – 6-2-9');
  expect(assignments()).toHaveTextContent('X (B1): dig');
  await enter(user, screen.getByRole('spinbutton', { name: 'X' }), '3');
  expect(callInput().value).toBe('Deuce Right – 3-2-9');
});

test('ball spot moves the no-run zone', async () => {
  const { user } = open();
  const zoneY = () => svg().querySelectorAll('rect')[3]!.getAttribute('y');
  expect(zoneY()).toBe('-25');
  await enter(user, screen.getByRole('spinbutton', { name: 'Ball to goal line (yd)' }), '8');
  expect(zoneY()).toBe('-8');
  expect(designer().spot).toBe(8);
});

test('number fields clamp to their range', async () => {
  const { user } = open();
  await enter(user, screen.getByRole('spinbutton', { name: 'QB depth (yd)' }), '9');
  expect(designer().play.qDepth).toBe(5);
  await enter(user, screen.getByRole('spinbutton', { name: 'QB depth (yd)' }), '4');
  expect(designer().play.qDepth).toBeUndefined();
});

test('QB depth shows the saved formation\'s own depth when none is stored', () => {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.importText(serializePlaybook({ ...emptyPlaybook(), formations: [
    { name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } },
  ] }));
  const r = parseCall('Empty Right – Mesh');
  if (!r.ok) throw new Error(r.error);
  openPlay(createPlay('p1', r.call));
  open(session);
  expect(screen.getByRole('spinbutton', { name: 'QB depth (yd)' })).toHaveValue(3);
});

test('dragging a handle marks the play custom; reset clears it', async () => {
  const { user } = open();
  identityCtm();
  expect(customBadge()).toBeNull();
  const handle = svg().querySelector('circle.handle[data-player="Z"][data-index="2"]')!;
  fireEvent.pointerDown(handle, { pointerId: 1 });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: 8, clientY: -15 });
  expect(customBadge()).not.toBeNull();
  expect(assignments()).toHaveTextContent('Z (S1): custom route');
  const moved = svg().querySelector('circle.handle[data-player="Z"][data-index="2"]')!;
  expect(moved.getAttribute('cx')).toBe('8');
  expect(moved.getAttribute('cy')).toBe('-15');
  fireEvent.pointerUp(handle, { pointerId: 1 });
  await click(user, 'Reset routes');
  expect(customBadge()).toBeNull();
  expect(assignments()).toHaveTextContent('Z (S1): corner');
});

test('the blitz preview shows the hot routes and cannot be dragged', async () => {
  const { user } = open();
  const group = screen.getByRole('radiogroup', { name: 'Show blitz (hot rule)' });
  expect(within(group).getByRole('radio', { name: 'Off' })).toBeChecked();
  const routeZ = () => svg().querySelector('path[data-route="Z"]')!.getAttribute('d');
  const before = routeZ();
  await user.click(within(group).getByRole('radio', { name: 'Right' }));
  expect(designer().blitz).toBe('R');
  expect(routeZ()).not.toBe(before);
  expect(svg().querySelector('circle.handle')).toBeNull();
  await user.click(within(group).getByRole('radio', { name: 'Off' }));
  expect(routeZ()).toBe(before);
  expect(designer().play.assignments.find((a) => a.player === 'Z')!.routeId).toBe('corner'); // the play itself is untouched
});

test('save adds the play to the playbook and marks it unsaved', async () => {
  const { user, session } = open();
  await click(user, 'Save play to playbook');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001']);
  expect(session.playbook.plays[0]!.name).toBe('Deuce Right – Mesh');
  expect(session.dirty).toBe(true);
  expect(await screen.findByText(/Saved to the playbook.*\(p001\)/)).toBeInTheDocument();
  await pick(user, 'Concept', 'Smash');
  await click(user, 'Save play to playbook'); // same play id: replaced, not duplicated
  expect(session.playbook.plays).toHaveLength(1);
  await click(user, 'New play');
  await click(user, 'Save play to playbook');
  expect(session.playbook.plays.map((p) => p.id)).toEqual(['p001', 'p002']);
});

test('a read-only playbook refuses to save the play', async () => {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.readOnly = true;
  const { user } = open(session);
  await click(user, 'Save play to playbook');
  expect(session.playbook.plays).toHaveLength(0);
  expect(await screen.findByText(/read-only/i)).toBeInTheDocument();
});

test('the QB read, progression, launch and play details edit the play', async () => {
  const { user } = open();
  const read = screen.getByRole('textbox', { name: 'QB pre-snap read' });
  await user.clear(read);
  await user.type(read, 'Count deep');
  expect(designer().play.read.preSnap).toBe('Count deep');
  await enter(user, screen.getByRole('textbox', { name: 'Progression (e.g. Z Y C)' }), 'z, y q c');
  expect(designer().play.read.progression).toEqual(['Z', 'Y', 'C']);
  expect(svg().querySelector('[data-star="3"]')).not.toBeNull();
  await pick(user, 'Launch', 'Boot');
  expect(designer().play.launch).toBe('Boot');
  await pick(user, 'Category', 'Man beaters');
  expect(designer().play.category).toBe('man');
  await user.click(screen.getByRole('checkbox', { name: 'Score phase' }));
  expect(designer().play.situations).toEqual(['score']);
  await user.click(screen.getByRole('checkbox', { name: 'Score phase' }));
  expect(designer().play.situations).toEqual([]);
  await enter(user, screen.getByRole('textbox', { name: 'Built to beat (comma separated)' }), 'man, c1 ,');
  expect(designer().play.beats).toEqual(['man', 'c1']);
  await enter(user, screen.getByRole('textbox', { name: 'Weak against (comma separated)' }), 'c2');
  expect(designer().play.weakVs).toEqual(['c2']);
  await user.type(screen.getByRole('textbox', { name: 'Coaching points' }), 'Win inside');
  expect(designer().play.coachingPoints).toBe('Win inside');
});

test('motion and motion player', async () => {
  const { user } = open();
  expect(select('Motion player')).toBeDisabled();
  await pick(user, 'Motion', 'Jet');
  await pick(user, 'Motion player', 'Z');
  expect(callInput().value).toMatch(/Z Jet/);
  await pick(user, 'Motion', 'None');
  expect(designer().play.motion).toBeUndefined();
});

test('advice: pick what the defense shows, see suggestions and apply one', async () => {
  const { user } = open();
  const advice = () => screen.getByRole('region', { name: 'Advice' });
  await pick(user, 'Defense shows', 'Cover 2');
  expect(advice()).toHaveTextContent('Sideline hole at 12–15 yd, deep middle');
  await user.click(within(advice()).getByRole('button', { name: 'flood' }));
  expect(callInput().value).toBe('Deuce Right – Flood');
  await pick(user, 'Defense shows', 'Cover 4');
  await user.click(within(advice()).getByRole('button', { name: 'toss' }));
  expect(callInput().value).toBe('Deuce Right – Toss');
  await pick(user, 'Defense shows', 'Man / Cover 0');
  await user.click(within(advice()).getByRole('button', { name: 'stack' }));
  expect(callInput().value).toBe('Stack Right – Toss');
  // advice with nothing to apply is plain text
  expect(within(advice()).getByText('double moves').tagName).not.toBe('BUTTON');
});

test('advice lists the playbook plays that beat the look, and shows the motion test and checklist', async () => {
  const { user } = open();
  await click(user, 'Save play to playbook'); // Mesh beats man and c1
  await pick(user, 'Defense shows', 'Man / Cover 0');
  const advice = screen.getByRole('region', { name: 'Advice' });
  expect(within(advice).getByRole('list', { name: 'Your plays that beat it' })).toHaveTextContent('Deuce Right – Mesh');
  await user.click(within(advice).getByRole('button', { name: 'QB checklist' }));
  expect(advice).toHaveTextContent(/count deep/i);
  await user.click(within(advice).getByRole('button', { name: 'Motion test' }));
  expect(advice).toHaveTextContent(/follows the motion/i);
});

test('advice can start from a saved defense call', async () => {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  session.edit((pb) => ({ ...pb, defense: [{ rush: 'Duo', coverage: 'Man', tags: [], players: [], situations: [] }] }));
  const { user } = open(session);
  await pick(user, 'or a saved defense call', 'Duo Man');
  expect(select('Defense shows')).toHaveTextContent('Man / Cover 0');
  expect(screen.getByRole('region', { name: 'Advice' })).toHaveTextContent('No help, little time');
});

test('depth: a depth-editable route gets a control; changing it moves the break, clearing restores it', async () => {
  const { user } = open();
  const dig = () => screen.getByRole('spinbutton', { name: 'X: Break depth (yd from the line)' }) as HTMLInputElement;
  expect(dig().value).toBe('3'); // Mesh: X runs drag at 3
  await enter(user, dig(), '5');
  expect(assignments()).not.toHaveTextContent('custom');
  const y = (id: string) => Number(svg().querySelector(`path[data-route="${id}"]`)!.getAttribute('d')!.split(' ')[3]!.replace(/[^\d.-]/g, ''));
  expect(y('X')).toBe(-5); // SVG y is upside down: the break is 5 yd downfield
  expect(customBadge()).not.toBeNull();
  await enter(user, dig(), '');
  expect(dig().value).toBe('3');
  expect(customBadge()).toBeNull();
  expect(screen.queryByRole('spinbutton', { name: 'C: Break depth (yd from the line)' })).toBeNull(); // seam: depth is fixed
});

test('flip a route: the seam bends the other way and the play is custom until flipped back', async () => {
  const { user } = open();
  const endX = () => Number(svg().querySelector('path[data-route="C"]')!.getAttribute('d')!.split(' ').at(-2)!.replace(/[^\d.-]/g, ''));
  const flipC = () => screen.getByRole('button', { name: 'C: Flip this route (inside / outside)' });
  expect(endX()).toBe(-1);
  await user.click(flipC());
  expect(endX()).toBe(1);
  expect(customBadge()).not.toBeNull();
  await user.click(flipC());
  expect(endX()).toBe(-1);
  expect(customBadge()).toBeNull();
  expect(screen.queryByRole('button', { name: /^Q: Flip/ })).toBeNull();
});

test('dragging a player moves the set position and the route follows; reset and structural changes clear it', async () => {
  const { user } = open();
  identityCtm();
  const z = () => playerX('Z');
  drag(svg().querySelector('g[data-player="Z"] circle')!, 9, 2); // y down 2 = 2 yd behind the line
  expect(z()).toBe(9);
  expect(customBadge()).not.toBeNull();
  expect(svg().querySelector('path[data-route="Z"]')!.getAttribute('d')).toMatch(/^M9 2/);
  await click(user, 'Reset routes');
  expect(z()).toBe(11);
  drag(svg().querySelector('g[data-player="Z"] circle')!, 9, 2);
  await pick(user, 'Formation', 'Trips');
  expect(customBadge()).toBeNull();
  expect(z()).toBe(11);
});

test('QB can be dragged in Draw mode only', async () => {
  const { user } = open();
  identityCtm();
  drag(svg().querySelector('g[data-player="Q"] circle')!, 5, 4);
  expect(playerX('Q')).toBe(0);
  await pick(user, 'Play type', 'Draw');
  identityCtm();
  drag(svg().querySelector('g[data-player="Q"] circle')!, 5, 4);
  expect(playerX('Q')).toBe(5);
});

test('choosing Draw shows the Name box with the call text', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  expect(designer().play.source.kind).toBe('custom');
  const name = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
  expect(name.value).toBe('Deuce Right – Mesh');
  expect(screen.queryByRole('combobox', { name: 'Call' })).toBeNull();
  // Controls that would rebuild the drawing from a call are gone; Launch and Save as formation stay.
  for (const label of ['Formation', 'Strength', 'Modifier', 'Concept', 'Motion', 'Tag for C']) expect(screen.queryByRole('combobox', { name: label })).toBeNull();
  expect(screen.queryByRole('spinbutton', { name: 'QB depth (yd)' })).toBeNull();
  expect(select('Launch')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save as formation' })).toBeInTheDocument();
  expect(screen.getByText('Drawn')).toBeInTheDocument();
  const advice = screen.getByRole('region', { name: 'Advice' });
  expect(advice).toHaveTextContent('No advice for drawn plays.');
  expect(within(advice).queryByRole('combobox', { name: 'Defense shows' })).toBeNull();
  // Typing renames the play when the box is left; one undo step.
  await user.clear(name);
  await user.type(name, 'Banana{Enter}');
  expect(designer().play.name).toBe('Banana');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.name).toBe('Deuce Right – Mesh');
  expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Deuce Right – Mesh');
});

test('leaving Draw asks first and Cancel keeps the drawing', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  await pick(user, 'Play type', 'Concept');
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('Your drawing will be replaced by the generated play.');
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(designer().play.source.kind).toBe('custom');
  expect(select('Play type')).toHaveTextContent('Draw');
  await pick(user, 'Play type', 'Digits (X-Y-Z)');
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Replace drawing' }));
  expect(designer().play.source).toEqual({ kind: 'digits', x: 6, y: 2, z: 9 });
  expect(callInput().value).toBe('Deuce Right – 6-2-9');
});

test('blitz toggle and Reset are hidden in Draw mode', async () => {
  const { user } = open();
  expect(screen.getByRole('button', { name: 'Reset routes' })).toBeInTheDocument();
  expect(screen.getByRole('radiogroup', { name: 'Show blitz (hot rule)' })).toBeInTheDocument();
  await pick(user, 'Play type', 'Draw');
  expect(screen.queryByRole('button', { name: 'Reset routes' })).toBeNull();
  expect(screen.queryByRole('radiogroup', { name: 'Show blitz (hot rule)' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Flip' })).toBeInTheDocument();
});

test('a choice route draws its man and zone branches', async () => {
  const { user } = open();
  await pick(user, 'Tag for Z', 'choice');
  expect([...svg().querySelectorAll('text[data-branch]')].map((t) => t.getAttribute('data-branch'))).toEqual(['man', 'zone']);
  expect(svg().querySelectorAll('path[data-route="Z"][stroke-dasharray]')).toHaveLength(2);
  await pick(user, 'Tag for Z', '(from play)');
  expect(svg().querySelector('text[data-branch]')).toBeNull();
});

test('the work survives leaving the screen', async () => {
  const { user, unmount } = open();
  await pick(user, 'Concept', 'Smash');
  unmount();
  open();
  expect(callInput().value).toBe('Deuce Right – Smash');
});

test('a play opened elsewhere (the Playbook screen) shows up', () => {
  open();
  const r = parseCall('Trips Left – Flood');
  if (!r.ok) throw new Error(r.error);
  act(() => openPlay(createPlay('p009', r.call)));
  expect(callInput().value).toBe('Trips Left – Flood');
  expect(select('Formation')).toHaveTextContent('Trips');
});

test('under 1024px the side panels open as sheets', async () => {
  stubWidth(false);
  const { user } = open();
  expect(callInput()).toBeInTheDocument(); // the call box stays on screen
  expect(screen.queryByRole('combobox', { name: 'Formation' })).toBeNull();
  await click(user, 'Play setup');
  const setup = await screen.findByRole('dialog', { name: 'Play setup' });
  expect(within(setup).getByRole('combobox', { name: 'Formation' })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  await click(user, 'Details');
  const details = await screen.findByRole('dialog', { name: 'Details' });
  expect(within(details).getByRole('list', { name: 'Assignments' })).toHaveTextContent('Z (S1): corner');
});

test('Save as formation dialog adds the formation to the select', async () => {
  const { user, session } = open();
  await click(user, 'Save as formation');
  const dialog = await screen.findByRole('dialog');
  const name = within(dialog).getByRole('textbox', { name: 'Formation name' });
  await user.type(name, 'Deuce{Enter}');
  expect(within(dialog).getByText('That word is already used in calls.')).toBeInTheDocument();
  await user.clear(name);
  await user.type(name, 'Nub');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(session.playbook.formations?.map((f) => f.name)).toEqual(['Nub']);
  expect(designer().play.formation).toBe('Nub');
  await user.click(select('Formation'));
  expect(await screen.findByRole('option', { name: 'Nub' })).toBeInTheDocument();
});

test('Route tool: tap Z, tap the field twice → Z route has two new points', async () => {
  const { user } = open();
  expect(screen.queryByRole('radiogroup', { name: 'Tool' })).toBeNull();
  await pick(user, 'Play type', 'Draw');
  const tools = screen.getByRole('radiogroup', { name: 'Tool' });
  expect(within(tools).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Move', 'Route', 'Motion', 'Exchange']);
  expect(within(tools).getByRole('radio', { name: 'Move' })).toBeChecked();
  await user.click(within(tools).getByRole('radio', { name: 'Route' }));
  expect(designer().tool).toBe('route');
  identityCtm();
  const before = designer().play.assignments.find((a) => a.player === 'Z')!.custom!.length;
  const tap = (el: Element, x: number, y: number) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: x, clientY: y });
    fireEvent.pointerUp(el, { pointerId: 1, clientX: x, clientY: y });
  };
  tap(svg().querySelector('g[data-player="Z"] circle')!, 10, 0);
  expect(designer().selected).toEqual({ player: 'Z' });
  expect(svg().querySelector('g[data-player="Z"] [data-selected]')).not.toBeNull();
  tap(svg().querySelector('[data-field-hit]')!, 6, -12);
  tap(svg().querySelector('[data-field-hit]')!, 2, -14);
  const custom = designer().play.assignments.find((a) => a.player === 'Z')!.custom!;
  expect(custom).toHaveLength(before + 2);
  expect(custom.slice(-2)).toEqual([{ x: 6, y: 12 }, { x: 2, y: 14 }]);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.assignments.find((a) => a.player === 'Z')!.custom).toHaveLength(before + 1);
});

test('Move tool: tapping a route handle selects it', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  identityCtm();
  const handle = svg().querySelector('.handle[data-player="Z"][data-index="1"]')!;
  const x = Number(handle.getAttribute('cx'));
  const y = Number(handle.getAttribute('cy'));
  const before = designer().play;
  fireEvent.pointerDown(handle, { pointerId: 1, clientX: x, clientY: y });
  fireEvent.pointerUp(handle, { pointerId: 1, clientX: x, clientY: y });
  expect(designer().selected).toEqual({ player: 'Z', index: 1 });
  expect(designer().play).toBe(before);
  expect(designer().canUndo).toBe(true); // only the enterDraw step
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.source.kind).not.toBe('custom');
});

test('a second finger during a drag starts nothing, and undo still works afterwards', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  await user.click(within(screen.getByRole('radiogroup', { name: 'Tool' })).getByRole('radio', { name: 'Route' }));
  identityCtm();
  fireEvent.pointerDown(svg().querySelector('g[data-player="Z"] circle')!, { pointerId: 9, clientX: 10, clientY: 0 });
  fireEvent.pointerUp(svg().querySelector('g[data-player="Z"] circle')!, { pointerId: 9, clientX: 10, clientY: 0 });
  const zLen = () => designer().play.assignments.find((a) => a.player === 'Z')!.custom!.length;
  const before = zLen();
  const handle = svg().querySelector('.handle[data-player="X"][data-index="1"]')!;
  const hx = Number(handle.getAttribute('cx'));
  const hy = Number(handle.getAttribute('cy'));
  fireEvent.pointerDown(handle, { pointerId: 1, clientX: hx, clientY: hy });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: hx + 2, clientY: hy });
  const field = svg().querySelector('[data-field-hit]')!;
  fireEvent.pointerDown(field, { pointerId: 2, clientX: 4, clientY: -14 });
  fireEvent.pointerUp(field, { pointerId: 2, clientX: 4, clientY: -14 });
  expect(zLen()).toBe(before); // the second finger added nothing
  fireEvent.pointerUp(handle, { pointerId: 1, clientX: hx + 2, clientY: hy });
  const moved = designer().play;
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play).not.toBe(moved); // the drag is one undo step: the edit was closed
  expect(designer().play.assignments.find((a) => a.player === 'X')!.custom![0]!.x).toBe(hx);
});

test('Route tool: a tap on a handle of the selected route adds a point there; another route selects its player', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  await user.click(within(screen.getByRole('radiogroup', { name: 'Tool' })).getByRole('radio', { name: 'Route' }));
  identityCtm();
  const tap = (el: Element, x: number, y: number) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: x, clientY: y });
    fireEvent.pointerUp(el, { pointerId: 1, clientX: x, clientY: y });
  };
  tap(svg().querySelector('g[data-player="Z"] circle')!, 10, 0);
  const z = () => designer().play.assignments.find((a) => a.player === 'Z')!.custom!;
  const n = z().length;
  const last = svg().querySelector(`.handle[data-player="Z"][data-index="${n}"]`)!;
  const x = Number(last.getAttribute('cx')) - 0.5;
  const y = Number(last.getAttribute('cy'));
  tap(last, x, y);
  expect(z()).toHaveLength(n + 1);
  expect(z().at(-1)).toEqual({ x, y: -y });
  const xHandle = svg().querySelector('.handle[data-player="X"][data-index="1"]')!;
  tap(xHandle, Number(xHandle.getAttribute('cx')), Number(xHandle.getAttribute('cy')));
  expect(designer().selected).toEqual({ player: 'X' });
  expect(z()).toHaveLength(n + 1);
});

test('the Motion and Exchange tools have their own hints', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  expect(screen.getByText('Drag a player or the circles on a route to change them.')).toBeInTheDocument();
  await user.click(within(screen.getByRole('radiogroup', { name: 'Tool' })).getByRole('radio', { name: 'Motion' }));
  expect(screen.getByText('Tap a player, then tap the field behind the line to draw its motion.')).toBeInTheDocument();
  await user.click(within(screen.getByRole('radiogroup', { name: 'Tool' })).getByRole('radio', { name: 'Exchange' }));
  expect(screen.queryByText('Tap a player, then tap the field behind the line to draw its motion.')).toBeNull();
  expect(screen.getByText('Tap the field to add an exchange from the selected player (or Q). Drag a marker to move it.')).toBeInTheDocument();
});

const tapAt = (el: Element, x: number, y: number) => {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: x, clientY: y });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: x, clientY: y });
};
const playerCircle = (id: string) => svg().querySelector(`g[data-player="${id}"] circle`)!;
const motionTool = (user: User) => user.click(within(screen.getByRole('radiogroup', { name: 'Tool' })).getByRole('radio', { name: 'Motion' }));

test('Motion tool: tap Y, tap the field → dashed motion and Y\'s route starts at the new point', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  await motionTool(user);
  identityCtm();
  expect(svg().querySelectorAll('.handle')).toHaveLength(0); // route handles belong to Move and Route
  tapAt(playerCircle('C'), 0, 0);
  expect(designer().selected).toBeUndefined(); // C cannot go in motion
  tapAt(playerCircle('Y'), playerX('Y'), 0);
  expect(designer().selected).toEqual({ player: 'Y' });
  const before = designer().play;
  tapAt(svg().querySelector('[data-field-hit]')!, 3, 2);
  expect(designer().play.motion).toEqual({ type: 'Custom', player: 'Y', path: [{ x: 3, y: -2 }] });
  expect(svg().querySelector('path[data-route="Y"][stroke-dasharray]')).not.toBeNull();
  expect(buildPaths(designer().play, designer().spot).routes.Y!.points[0]).toEqual({ x: 3, y: -2 });
  expect(svg().querySelector('.motion-handle[data-motion-index="1"]')).not.toBeNull();
  tapAt(svg().querySelector('[data-field-hit]')!, 1, 3);
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }, { x: 1, y: -3 }]);
  tapAt(playerCircle('C'), 0, 0);
  expect(designer().selected).toEqual({ player: 'Y' }); // still Y
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }]);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play).toEqual(before);
});

test('motion handles drag in the Move and Motion tools, one undo step per drag', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => setPlay((p) => ({ ...p, motion: { type: 'Custom', player: 'Y', path: [{ x: 3, y: -2 }, { x: 1, y: -3 }] } })));
  identityCtm();
  drag(svg().querySelector('.motion-handle[data-motion-index="2"]')!, -2, 4);
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }, { x: -2, y: -4 }]);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }, { x: 1, y: -3 }]);
  await motionTool(user);
  drag(svg().querySelector('.motion-handle[data-motion-index="1"]')!, 4, 1);
  expect(designer().play.motion!.path).toEqual([{ x: 4, y: -1 }, { x: 1, y: -3 }]);
});

test('Motion tool: a tap on a motion handle extends the selected motion there; otherwise it selects the player in motion', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => setPlay((p) => ({ ...p, motion: { type: 'Custom', player: 'Y', path: [{ x: 3, y: -2 }, { x: 1, y: -3 }] } })));
  await motionTool(user);
  identityCtm();
  act(() => selectPart({ player: 'Z' }));
  const last = () => svg().querySelector('.motion-handle[data-motion-index="2"]')!;
  tapAt(last(), 1, 3);
  expect(designer().selected).toEqual({ player: 'Y' });
  expect(designer().play.motion!.path).toHaveLength(2);
  tapAt(last(), 1.5, 3);
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }, { x: 1, y: -3 }, { x: 1.5, y: -3 }]);
});

test('Remove last motion point and Clear motion, shown for the player in motion', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => setPlay((p) => ({ ...p, motion: { type: 'Custom', player: 'Y', path: [{ x: 3, y: -2 }, { x: 1, y: -3 }] } })));
  act(() => selectPart({ player: 'Z' }));
  expect(within(drawPanel()).queryByRole('button', { name: 'Clear motion' })).toBeNull();
  act(() => selectPart({ player: 'Y' }));
  expect(within(drawPanel()).getByRole('heading', { name: 'Motion' })).toBeInTheDocument();
  await user.click(within(drawPanel()).getByRole('button', { name: 'Remove last motion point' }));
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }]);
  await user.click(within(drawPanel()).getByRole('button', { name: 'Clear motion' }));
  expect(designer().play.motion).toBeUndefined();
  expect(svg().querySelector('.motion-handle')).toBeNull();
  expect(within(drawPanel()).queryByRole('button', { name: 'Clear motion' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.motion!.path).toEqual([{ x: 3, y: -2 }]);
});

const zRoute = () => designer().play.assignments.find((a) => a.player === 'Z')!;
const drawPanel = () => screen.getByRole('region', { name: 'Selected player' });

test('the selected-player panel shows a hint until a player is selected', async () => {
  const { user } = open();
  expect(screen.queryByRole('region', { name: 'Selected player' })).toBeNull(); // only for drawn plays
  await pick(user, 'Play type', 'Draw');
  expect(drawPanel()).toHaveTextContent('Tap a player or a route point to edit its route.');
  act(() => selectPart({ player: 'Z' }));
  expect(drawPanel()).toHaveTextContent('Z');
  expect(within(drawPanel()).getByRole('button', { name: 'Delete point' })).toBeDisabled();
});

test('T-bar sets the route end', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => selectPart({ player: 'Z' }));
  const ends = within(drawPanel()).getByRole('radiogroup', { name: 'Route end' });
  expect(within(ends).getByRole('radio', { name: 'Arrow' })).toHaveAttribute('aria-checked', 'true');
  await user.click(within(ends).getByRole('radio', { name: 'T-bar' }));
  expect(zRoute().end).toBe('stop');
  expect(within(ends).getByRole('radio', { name: 'T-bar' })).toHaveAttribute('aria-checked', 'true');
});

test('Ball carrier marks the route as the carrier', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => selectPart({ player: 'Z' }));
  await user.click(within(drawPanel()).getByRole('checkbox', { name: 'Ball carrier' }));
  expect(zRoute().carrier).toBe(true);
  await user.click(within(drawPanel()).getByRole('checkbox', { name: 'Ball carrier' }));
  expect(zRoute().carrier).toBeUndefined();
});

test('Delete point removes the selected handle', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  const before = zRoute().custom!;
  act(() => selectPart({ player: 'Z', index: 1 }));
  await user.click(within(drawPanel()).getByRole('button', { name: 'Delete point' }));
  expect(zRoute().custom).toEqual(before.slice(1));
  expect(designer().selected).toEqual({ player: 'Z' });
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(zRoute().custom).toEqual(before);
});

test('Delete and Backspace delete the selected handle, but not while typing', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  const before = zRoute().custom!;
  act(() => selectPart({ player: 'Z', index: 1 }));
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: 'Backspace' });
  expect(zRoute().custom).toEqual(before);
  fireEvent.keyDown(window, { key: 'Delete' });
  expect(zRoute().custom).toEqual(before.slice(1));
  expect(designer().selected).toEqual({ player: 'Z' });
  fireEvent.keyDown(window, { key: 'Backspace' }); // no handle selected now
  expect(zRoute().custom).toEqual(before.slice(1));
  act(() => selectPart({ player: 'Z', index: 1 }));
  fireEvent.keyDown(window, { key: 'Backspace' });
  expect(zRoute().custom ?? []).toEqual(before.slice(2));
});

test('Remove last point drops the end of the route', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  const before = zRoute().custom!;
  act(() => selectPart({ player: 'Z' }));
  await user.click(within(drawPanel()).getByRole('button', { name: 'Remove last point' }));
  expect(zRoute().custom).toEqual(before.slice(0, -1));
});

test('Clear route removes the route', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => selectPart({ player: 'Z', index: 1 }));
  await user.click(within(drawPanel()).getByRole('button', { name: 'Clear route' }));
  expect(zRoute()).toEqual({ player: 'Z' });
  expect(designer().selected).toEqual({ player: 'Z' });
  expect(svg().querySelector('path[data-route="Z"]')).toBeNull();
  expect(within(drawPanel()).getByRole('button', { name: 'Clear route' })).toBeDisabled();
  expect(within(drawPanel()).getByRole('button', { name: 'Remove last point' })).toBeDisabled();
});

const exchangeTool = (user: User) => user.click(within(screen.getByRole('radiogroup', { name: 'Tool' })).getByRole('radio', { name: 'Exchange' }));
const exchangesPanel = () => screen.getByRole('region', { name: 'Exchanges' });
const marker = (order: number) => svg().querySelector(`[data-exchange="${order}"]`)!;

test('Exchange tool: tap the field adds exchange #1 from Q; with a player selected, from that player', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  await exchangeTool(user);
  identityCtm();
  expect(designer().play.exchanges).toEqual([]);
  tapAt(svg().querySelector('[data-field-hit]')!, 1, 2);
  expect(designer().play.exchanges).toEqual([{ type: 'handoff', from: 'Q', to: null, at: { x: 1, y: -2 }, order: 1 }]);
  expect(marker(1).querySelector('text')!.textContent).toBe('H');
  tapAt(playerCircle('Y'), playerX('Y'), 0);
  expect(designer().selected).toEqual({ player: 'Y' });
  tapAt(svg().querySelector('[data-field-hit]')!, 4, -6);
  expect(designer().play.exchanges[1]).toEqual({ type: 'handoff', from: 'Y', to: null, at: { x: 4, y: 6 }, order: 2 });
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.exchanges).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.exchanges).toEqual([]);
});

test('exchange markers drag in the Move and Exchange tools, one undo step per drag', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => setPlay((p) => ({ ...p, exchanges: [{ type: 'handoff', from: 'Q', to: 'C', at: { x: 0, y: -3 }, order: 1 }] })));
  identityCtm();
  const m = marker(1);
  fireEvent.pointerDown(m, { pointerId: 1, clientX: 0, clientY: 3 });
  fireEvent.pointerMove(m, { pointerId: 1, clientX: 1, clientY: 3 });
  fireEvent.pointerMove(m, { pointerId: 1, clientX: 2, clientY: 4 });
  fireEvent.pointerUp(m, { pointerId: 1, clientX: 2, clientY: 4 });
  expect(designer().play.exchanges[0]!.at).toEqual({ x: 2, y: -4 });
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.exchanges[0]!.at).toEqual({ x: 0, y: -3 });
  await exchangeTool(user);
  drag(marker(1), -1, 2);
  expect(designer().play.exchanges).toHaveLength(1); // a drag adds nothing
  expect(designer().play.exchanges[0]!.at).toEqual({ x: -1, y: -2 });
  await motionTool(user);
  expect(marker(1).getAttribute('style') ?? '').not.toMatch(/grab/); // not draggable in the Motion tool
});

test('the Exchanges panel edits type, from and to; changing the type updates the marker label', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  expect(within(exchangesPanel()).getByText('No exchanges yet. Choose Exchange and tap the field.')).toBeInTheDocument();
  act(() => setPlay((p) => ({ ...p, exchanges: [{ type: 'handoff', from: 'Q', to: null, at: { x: 0, y: -3 }, order: 1 }] })));
  expect(designer().selected).toBeUndefined(); // listed without a selected player
  expect(within(exchangesPanel()).getByRole('heading', { name: 'Exchanges' })).toBeInTheDocument();
  expect(select('Exchange 1: type')).toHaveTextContent('Handoff');
  expect(select('Exchange 1: to')).toHaveTextContent('None');
  await pick(user, 'Exchange 1: type', 'Fake');
  expect(designer().play.exchanges[0]!.type).toBe('fake');
  expect(marker(1).querySelector('text')!.textContent).toBe('K');
  await pick(user, 'Exchange 1: type', 'Backward pass');
  expect(marker(1).querySelector('text')!.textContent).toBe('B');
  await pick(user, 'Exchange 1: from', 'C');
  await pick(user, 'Exchange 1: to', 'Z');
  expect(designer().play.exchanges[0]).toMatchObject({ type: 'backward', from: 'C', to: 'Z' });
  await pick(user, 'Exchange 1: to', 'None');
  expect(designer().play.exchanges[0]!.to).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.exchanges[0]!.to).toBe('Z');
});

test('the Exchanges panel reorders and deletes; deleting renumbers', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  act(() => setPlay((p) => ({
    ...p,
    exchanges: [
      { type: 'handoff', from: 'Q', to: 'C', at: { x: 0, y: -3 }, order: 1 },
      { type: 'backward', from: 'C', to: 'X', at: { x: -2, y: -1 }, order: 2 },
      { type: 'forward', from: 'X', to: 'Z', at: { x: -4, y: 0 }, order: 3 },
    ],
  })));
  const panel = () => within(exchangesPanel());
  expect(panel().getByRole('button', { name: 'Move exchange 1 up' })).toBeDisabled();
  expect(panel().getByRole('button', { name: 'Move exchange 3 down' })).toBeDisabled();
  await user.click(panel().getByRole('button', { name: 'Move exchange 3 up' }));
  expect(designer().play.exchanges.map((e) => [e.order, e.type])).toEqual([[1, 'handoff'], [2, 'forward'], [3, 'backward']]);
  await user.click(panel().getByRole('button', { name: 'Move exchange 1 down' }));
  expect(designer().play.exchanges.map((e) => [e.order, e.type])).toEqual([[1, 'forward'], [2, 'handoff'], [3, 'backward']]);
  await user.click(panel().getByRole('button', { name: 'Delete exchange 1' }));
  expect(designer().play.exchanges.map((e) => [e.order, e.type])).toEqual([[1, 'handoff'], [2, 'backward']]);
  expect(marker(3)).toBeNull();
  expect(marker(2).querySelector('text')!.textContent).toBe('B');
  expect(panel().queryByRole('button', { name: 'Delete exchange 3' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(designer().play.exchanges).toHaveLength(3);
});

test('Exchange tool: a tap on a player under a marker selects the player and adds nothing', async () => {
  const { user } = open();
  await pick(user, 'Play type', 'Draw');
  const q = designer().play.alignment!.Q!;
  act(() => setPlay((p) => ({ ...p, exchanges: [{ type: 'handoff', from: 'Q', to: null, at: { ...q }, order: 1 }] })));
  await exchangeTool(user);
  identityCtm();
  // The marker comes before Q in the SVG, so Q is drawn on top and gets the press.
  expect(marker(1).compareDocumentPosition(playerCircle('Q')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  tapAt(playerCircle('Q'), q.x, -q.y);
  expect(designer().selected).toEqual({ player: 'Q' });
  expect(designer().play.exchanges).toHaveLength(1);
});

test('the designer still renders after a load drops the saved formation its draft uses', () => {
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  const empty = { name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } };
  const r = session.importText(serializePlaybook({ ...emptyPlaybook(), formations: [empty] }));
  if (!r.ok) throw new Error(r.error);
  open(session);
  act(() => { applyCall('Empty Right – Mesh'); });
  const x = playerX('X');
  act(() => { session.importText(serializePlaybook(emptyPlaybook())); });
  expect(svg()).toBeInTheDocument();
  expect(playerX('X')).toBe(x);
  expect(designer().play.source).toEqual({ kind: 'custom' });
});

test('a drawn play whose formation label no longer exists opens without error', () => {
  const r = parseCall('Deuce Right – Mesh');
  if (!r.ok) throw new Error(r.error);
  const drawn = { ...freezePlay(createPlay('p001', r.call), 25), formation: 'Gone' };
  openPlay(drawn);
  open();
  expect(svg()).toBeInTheDocument();
  expect(assignments()).toBeInTheDocument();
});

test('deleting the formation of a blitz-previewed draft leaves the draw tools working', async () => {
  const empty = { name: 'Empty', players: { Q: { x: 0, y: -3 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } };
  const session = new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });
  const r = session.importText(serializePlaybook({ ...emptyPlaybook(), formations: [empty] }));
  if (!r.ok) throw new Error(r.error);
  const { user } = open(session);
  await typeCall(user, 'Empty Right – Mesh');
  await user.click(screen.getByRole('radio', { name: 'Left' }));
  expect(designer().blitz).toBe('L');
  act(() => session.edit((pb) => ({ ...pb, formations: [] })));
  const tools = screen.getByRole('radiogroup', { name: 'Tool' });
  await user.click(within(tools).getByRole('radio', { name: 'Route' }));
  identityCtm();
  const before = designer().play.assignments.find((a) => a.player === 'Z')!.custom!.length;
  const tap = (el: Element, x: number, y: number) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: x, clientY: y });
    fireEvent.pointerUp(el, { pointerId: 1, clientX: x, clientY: y });
  };
  tap(svg().querySelector('g[data-player="Z"] circle')!, 12, 0);
  tap(svg().querySelector('[data-field-hit]')!, 6, -12);
  expect(designer().play.assignments.find((a) => a.player === 'Z')!.custom).toHaveLength(before + 1);
});
