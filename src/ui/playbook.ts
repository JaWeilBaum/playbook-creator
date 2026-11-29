import { counterCopy, deletePlay, duplicatePlay, filterPlays, mirrorCopy, type Filters } from '../core/library';
import { buildPaths } from '../core/geometry';
import { playCall } from '../core/play';
import { formationNames } from '../core/formation';
import { CATEGORIES, categoryLabel } from '../data/categories';
import { t } from '../i18n/en';
import type { Session } from '../state/session';
import type { Playbook } from '../types';
import { renderPlayCard } from './card';
import { openPlay } from './designer';
import { renderField } from './field';
import { printNodes } from './print';

const filters: Filters = {};
let perPage: 1 | 2 = 2;

export function renderPlaybook(session: Session): HTMLElement {
  const root = document.createElement('section');
  root.className = 'playbook';
  const bar = document.createElement('div'); bar.className = 'filters';
  const grid = document.createElement('div'); grid.className = 'grid';
  const status = document.createElement('p'); status.setAttribute('role', 'status');
  root.append(bar, status, grid);

  const select = (name: string, label: string, options: string[][], value: string, on: (v: string) => void) => {
    const s = document.createElement('select');
    s.dataset.ctl = name;
    s.add(new Option(t('playbook.all'), ''));
    for (const [v, text] of options) s.add(new Option(text, v, false, v === value));
    s.value = value;
    s.addEventListener('change', () => on(s.value));
    const l = document.createElement('label');
    l.append(label + ' ', s);
    return l;
  };
  const btn = (text: string, on: () => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.addEventListener('click', on);
    return b;
  };
  const apply = (fn: (pb: Playbook) => Playbook) => {
    if (session.readOnly) { status.textContent = t('playbook.readOnly'); return; }
    session.edit(fn);
    draw();
  };

  function visible() { return filterPlays(session.playbook.plays, filters); }

  function draw(): void {
    const pb = session.playbook;
    const beats = [...new Set(pb.plays.flatMap((p) => p.beats))].sort();
    const search = document.createElement('input');
    search.type = 'search'; search.value = filters.text ?? ''; search.dataset.ctl = 'search';
    search.addEventListener('change', () => { filters.text = search.value; draw(); });
    const per = document.createElement('select');
    per.dataset.ctl = 'perPage';
    per.add(new Option('2 per A4', '2', false, perPage === 2));
    per.add(new Option('1 per A5', '1', false, perPage === 1));
    per.addEventListener('change', () => { perPage = per.value === '1' ? 1 : 2; });
    bar.replaceChildren(
      select('category', t('playbook.category'), CATEGORIES.map((c) => [c.id, c.label]), filters.category ?? '', (v) => { filters.category = v; draw(); }),
      select('formation', t('playbook.formation'), formationNames().map((n) => [n, n]), filters.formation ?? '', (v) => { filters.formation = v; draw(); }),
      select('beat', t('playbook.beat'), beats.map((b) => [b, b]), filters.beat ?? '', (v) => { filters.beat = v; draw(); }),
      Object.assign(document.createElement('label'), {}),
      btn(t('playbook.print'), () => {
        const cards = visible().sort((a, b) => (a.wristband ?? 999) - (b.wristband ?? 999)).map((p) => renderPlayCard(p, pb));
        const page = perPage === 2 ? '@page { size: A4 portrait; margin: 8mm } .play-card { height: 138mm }' : '@page { size: A5 landscape; margin: 6mm } .play-card { height: 135mm }';
        printNodes(cards, page);
      }),
    );
    bar.children[3]!.append(t('playbook.search') + ' ', search);
    bar.append(Object.assign(document.createElement('label'), { textContent: t('playbook.perPage') + ' ' }));
    bar.lastElementChild!.append(per);

    const plays = visible();
    if (pb.plays.length === 0) { grid.replaceChildren(Object.assign(document.createElement('p'), { textContent: t('playbook.empty') })); return; }
    grid.replaceChildren(...plays.map((p) => {
      const tile = document.createElement('article');
      tile.className = 'tile';
      tile.dataset.playId = p.id;
      const geo = buildPaths(p);
      const title = document.createElement('h3');
      title.textContent = `${p.wristband !== undefined ? p.wristband + ' · ' : ''}${playCall(p)}`;
      const meta = document.createElement('p');
      meta.className = 'hint';
      meta.textContent = [categoryLabel(p.category), p.beats.join(', ')].filter(Boolean).join(' · ');
      const actions = document.createElement('div');
      actions.className = 'actions';
      actions.append(
        btn(t('playbook.open'), () => { openPlay(p); location.hash = '#/designer'; }),
        btn(t('playbook.duplicate'), () => apply((b) => duplicatePlay(b, p.id).playbook)),
        btn(t('playbook.mirror'), () => apply((b) => mirrorCopy(b, p.id).playbook)),
        btn(t('playbook.counter'), () => apply((b) => counterCopy(b, p.id).playbook)),
        btn(t('playbook.delete'), () => { if (confirm(t('playbook.confirmDelete'))) apply((b) => deletePlay(b, p.id)); }),
      );
      tile.append(title, renderField({ players: geo.players, d: 25, geometry: geo, progression: p.read.progression }), meta, actions);
      return tile;
    }));
  }
  draw();
  return root;
}
