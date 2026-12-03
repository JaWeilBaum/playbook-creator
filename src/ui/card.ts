import { buildPaths } from '../core/geometry';
import { resolveFormation } from '../core/formation';
import { numberReceivers } from '../core/numbering';
import { playCall } from '../core/play';
import { scoutTotals } from '../core/scout';
import { categoryLabel } from '../data/categories';
import { t } from '../i18n/en';
import type { Id, Play, Playbook } from '../types';
import { exchangeText, renderField } from './field';
import { printNodes } from './print';

function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}
const line = (label: string, value: string): HTMLElement | null => {
  if (!value) return null;
  const p = h('p', 'card-line');
  p.append(Object.assign(h('strong'), { textContent: `${label}: ` }), document.createTextNode(value));
  return p;
};

export function familyOf(p: Play): string {
  const s = p.source;
  return s.kind === 'concept' || s.kind === 'run' ? s.id : s.kind === 'digits' ? `${s.x}-${s.y}-${s.z}` : 'custom';
}

export function assignmentLines(p: Play): string[] {
  const labels = numberReceivers(resolveFormation(p.formation, p.strength, p.modifier, p.qDepth), p.strength);
  return p.assignments.map((a) => {
    const tag = labels[a.player as 'X'] ? ` (${labels[a.player as 'X']})` : '';
    return `${a.player}${tag}: ${a.custom ? 'custom route' : `${a.routeId}${a.depth ? ' @' + a.depth : ''}`}`;
  });
}

/** One play card for print: everything a player or coach needs on one page (spec §14). */
export function renderPlayCard(p: Play, pb: Playbook): HTMLElement {
  const card = h('article', 'play-card');
  card.dataset.playId = p.id;
  const head = h('header', 'card-head');
  head.append(h('span', 'card-number', p.wristband !== undefined ? String(p.wristband) : '–'), h('span', 'card-call', playCall(p)));
  const geo = buildPaths(p);
  const diagram = renderField({ players: geo.players, d: 25, geometry: geo, progression: p.read.progression });

  const info = h('div', 'card-info');
  const counter = p.counterId ? pb.plays.find((x) => x.id === p.counterId) : undefined;
  const totals = scoutTotals(pb.log, p.id);
  const assignments = h('ul', 'card-assign');
  for (const l of assignmentLines(p)) assignments.append(h('li', '', l));
  const hot = p.read.hot ? `${p.read.hot} sit` : 'C sit';
  const rows = [
    line('Family', [familyOf(p), categoryLabel(p.category)].filter(Boolean).join(' · ')),
    line(t('card.beats'), p.beats.join(', ')),
    line(t('card.weakVs'), p.weakVs.join(', ')),
    line('Situation', p.situations.join(', ')),
    line('Exchanges', p.exchanges.map(exchangeText).join('; ')),
  ];
  info.append(...rows.filter((r): r is HTMLElement => !!r), assignments);
  const read = [
    line(t('card.read'), p.read.preSnap),
    line(t('card.progression'), p.read.progression.join(' → ')),
    line(t('card.hot'), hot),
    line(t('card.escape'), p.read.escape ? (p.read.escape === 'R' ? 'Right' : 'Left') : ''),
    line(t('card.counter'), counter ? `${counter.wristband ?? '–'} ${playCall(counter)}` : ''),
    line(t('card.coaching'), p.coachingPoints),
    line(t('card.scout'), totals.calls ? `${totals.calls} calls, ${totals.completionPct}% complete, ${totals.avgYards} yd avg` : ''),
  ];
  info.append(...read.filter((r): r is HTMLElement => !!r), h('p', 'card-scramble', t('card.scramble')));
  card.append(head, h('div', 'card-body'));
  card.querySelector('.card-body')!.append(diagram, info);
  return card;
}

const PAGE_CSS: Record<1 | 2, string> = {
  2: '@page { size: A4 portrait; margin: 8mm } .play-card { height: 138mm }',
  1: '@page { size: A5 landscape; margin: 6mm } .play-card { height: 135mm }',
};

/** Print play cards sorted by wristband number: 2 per A4 page or 1 per A5 page. */
export function printPlayCards(plays: Play[], pb: Playbook, perPage: 1 | 2): void {
  const cards = [...plays].sort((a, b) => (a.wristband ?? 999) - (b.wristband ?? 999)).map((p) => renderPlayCard(p, pb));
  printNodes(cards, PAGE_CSS[perPage]);
}

export type { Id };
