import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { CallSheetPrint } from '@/components/print/CallSheetPrint';
import { PlayCardPrint } from '@/components/print/PlayCardPrint';
import { WristbandPrint } from '@/components/print/WristbandPrint';
import { parseCall } from '@/core/call';
import { buildCallSheet } from '@/core/callsheet';
import { freezePlay } from '@/core/draw';
import { createPlay } from '@/core/play';
import { emptyPlaybook } from '@/core/playbook';
import { setSavedFormations } from '@/core/formation';
import { deleteFormation } from '@/core/savedFormations';
import type { SavedFormation } from '@/types';
import { buildBand } from '@/core/wristband';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};

const mesh = () => mk('p001', 'Deuce Right – Mesh', {
  wristband: 21, category: 'man', coachingPoints: 'Rub the corner.', weakVs: ['zone'], situations: ['script'], counterId: 'p002',
  read: { preSnap: 'Corner, then the open crosser, then C', progression: ['Z', 'X', 'C'], escape: 'R' },
});
const flood = () => mk('p002', 'Trips Left – Flood', { wristband: 31, category: 'zone' });
const playbook = () => ({
  ...emptyPlaybook(), plays: [mesh(), flood(), mk('p003', 'Deuce Right – Smash')],
  log: [{ playId: 'p001', down: 1, distance: 10, result: 'complete' as const, yards: 8 }],
});
const cards = () => screen.getAllByRole('article');
const pageRule = (c: HTMLElement) => c.querySelector('style')?.textContent ?? '';

test('a play card carries everything the spec lists', () => {
  const pb = playbook();
  render(<PlayCardPrint plays={[pb.plays[0]!]} playbook={pb} perPage={2} />);
  const card = screen.getByRole('article', { name: '21 Deuce Right – Mesh' });
  const c = within(card);
  expect(c.getByText('21')).toBeInTheDocument();
  expect(c.getByRole('heading', { name: 'Deuce Right – Mesh' })).toBeInTheDocument();
  expect(c.getByRole('img', { name: 'Deuce Right – Mesh' })).toBeInTheDocument();
  expect(within(c.getByRole('list', { name: 'Assignments' })).getAllByRole('listitem').map((li) => li.textContent))
    .toEqual(expect.arrayContaining(['Z (S1): corner', 'X (B1): drag @3', 'C: seam']));
  const text = card.textContent!;
  for (const s of [
    'Family: mesh · Man beaters', 'Situation: script', 'Built to beat: man, c1', 'Weak against: zone',
    'QB read: Corner, then the open crosser, then C', 'Progression: Z → X → C', 'Hot: C sit', 'Escape: Right',
    'Counter: 31 Trips Left – Flood', 'Coaching points: Rub the corner.', 'Self-scout: 1 calls, 100% complete, 8 yd avg', 'Scramble',
  ]) expect(text).toContain(s);
});

test('the diagram is a read-only field with the QB progression', () => {
  const pb = playbook();
  render(<PlayCardPrint plays={[pb.plays[0]!]} playbook={pb} perPage={1} />);
  const svg = screen.getByRole('img', { name: 'Deuce Right – Mesh' });
  expect(svg.querySelectorAll('.handle')).toHaveLength(0);
  expect([...svg.querySelectorAll('[data-star]')].map((s) => s.textContent)).toEqual(['★1', '★2', '★3']);
});

test('empty lines are left out and a play without a number shows a dash', () => {
  const pb = playbook();
  render(<PlayCardPrint plays={[pb.plays[2]!]} playbook={pb} perPage={2} />);
  const card = screen.getByRole('article');
  expect(card).toHaveAccessibleName('– Deuce Right – Smash');
  for (const s of ['Weak against', 'Counter', 'Coaching points', 'Self-scout', 'Escape', 'Situation']) expect(card.textContent).not.toContain(s);
});

test('cards print sorted by wristband number, 2 per A4 page', () => {
  const pb = playbook();
  const { container } = render(<PlayCardPrint plays={[pb.plays[2]!, pb.plays[1]!, pb.plays[0]!]} playbook={pb} perPage={2} />);
  expect(cards().map((c) => c.dataset.playId)).toEqual(['p001', 'p002', 'p003']);
  expect(pageRule(container)).toContain('size: A4 portrait');
  // Two cards (plus the page margins) fit on one A4 page; a card never splits.
  for (const c of cards()) {
    expect(c.style.height).toBe('138mm');
    expect(c).toHaveClass('break-inside-avoid');
  }
});

test('1 per A5 page: landscape, one card fills a page', () => {
  const pb = playbook();
  const { container } = render(<PlayCardPrint plays={pb.plays} playbook={pb} perPage={1} />);
  expect(pageRule(container)).toContain('size: A5 landscape');
  for (const c of cards()) expect(c.style.height).toBe('135mm');
});

test('a band has the configured mm size, its title and its numbered calls', () => {
  const pb = playbook();
  const band = buildBand(pb, { kind: 'qb', columns: 3, rows: 8, colours: false });
  const { container } = render(<WristbandPrint bands={[band]} widthMm={120} heightMm={60} rows={8} />);
  const el = screen.getByRole('region', { name: 'Band QB' });
  expect(el.style.width).toBe('120mm');
  expect(el.style.height).toBe('60mm');
  expect(el).toHaveTextContent('21 Deuce Right – Mesh');
  expect(pageRule(container)).toContain('size: A4 portrait');
});

test('Blue / Red / White columns are coloured, receiver bands are printed too', () => {
  const pb = playbook();
  const bands = (['qb', 'X', 'Y', 'Z', 'C'] as const).map((kind) => buildBand(pb, { kind, columns: 3, rows: 8, colours: kind === 'qb' }));
  render(<WristbandPrint bands={bands} widthMm={130} heightMm={70} rows={8} />);
  expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Band QB', 'Band X', 'Band Y', 'Band Z', 'Band C']);
  const qb = within(screen.getByRole('region', { name: 'Band QB' }));
  expect(qb.getByText('Blue')).toHaveStyle({ backgroundColor: '#1d4ed8', color: '#ffffff' });
  expect(qb.getByText('Red')).toHaveStyle({ backgroundColor: '#d62828', color: '#ffffff' });
  expect(qb.getByText('White')).toHaveStyle({ backgroundColor: '#ffffff', color: '#000000' });
});

test('the call sheet prints its sections in order, with group headings and blank lines to fill in', () => {
  const pb = playbook();
  const sections = buildCallSheet(pb);
  const { container } = render(<CallSheetPrint sections={sections} />);
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(sections.map((s) => s.title));
  const script = within(screen.getByRole('region', { name: 'Script (first 6–8)' }));
  const rows = script.getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('21 Deuce Right – Mesh');
  expect(rows).toHaveLength(8);
  expect(within(screen.getByRole('region', { name: 'By coverage' })).getByText('MAN')).toBeInTheDocument();
  expect(pageRule(container)).toContain('size: A4 portrait');
});

test('a drawn play prints its name on the card and the call sheet', () => {
  const drawn = { ...freezePlay(mesh()), name: 'Banana' };
  const pb = { ...playbook(), plays: [drawn, flood()] };
  render(<PlayCardPrint plays={[drawn]} playbook={pb} perPage={2} />);
  const card = screen.getByRole('article', { name: '21 Banana' });
  expect(within(card).getByRole('heading', { name: 'Banana' })).toBeInTheDocument();
  expect(within(card).getByRole('img', { name: 'Banana' })).toBeInTheDocument();
  render(<CallSheetPrint sections={buildCallSheet(pb)} />);
  expect(within(screen.getByRole('region', { name: 'Script (first 6–8)' })).getAllByRole('listitem')[0]).toHaveTextContent('21 Banana');
});

test('play cards still print after a saved formation that plays used is deleted', () => {
  const spread: SavedFormation = { name: 'Spread', players: { Q: { x: 0, y: -5 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } } };
  try {
    setSavedFormations([spread]);
    const used = mk('p009', 'Spread Right – Mesh');
    const pb = deleteFormation({ ...playbook(), formations: [spread], plays: [used] }, 'Spread');
    setSavedFormations(pb.formations);
    const frozen = pb.plays[0]!;
    expect(frozen.formation).toBe('Spread');
    render(<PlayCardPrint plays={[frozen]} playbook={pb} perPage={2} />);
    expect(within(screen.getByRole('article')).getByRole('list', { name: 'Assignments' })).toHaveTextContent('Z (S1)');
  } finally { setSavedFormations(undefined); }
});
