/**
 * DOM builders for the printed wristbands and call sheet. The screen itself is
 * React (src/screens/WristbandScreen.tsx); these build what goes into #print-root
 * until the dedicated React print views replace them.
 */
import type { SheetSection } from '../core/callsheet';
import type { Band } from '../core/wristband';

function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

/** One band at its physical size in millimetres. */
export function renderBand(band: Band, widthMm: number, heightMm: number, rows: number): HTMLElement {
  const el = h('div', 'band');
  el.style.width = `${widthMm}mm`;
  el.style.height = `${heightMm}mm`;
  el.style.setProperty('--rows', String(rows));
  el.style.setProperty('--h', `${heightMm}mm`);
  const title = h('div', 'band-title', band.title);
  const cols = h('div', 'band-cols');
  cols.style.gridTemplateColumns = `repeat(${band.columns.length}, minmax(0, 1fr))`;
  for (const c of band.columns) {
    const col = h('div', 'band-col');
    if (c.name) col.append(h('div', `band-colour ${c.name.toLowerCase()}`, c.name));
    for (const cell of c.cells) {
      const row = h('div', 'band-cell');
      row.append(h('b', '', String(cell.number)), document.createTextNode(` ${cell.text}`));
      col.append(row);
    }
    cols.append(col);
  }
  el.append(title, cols);
  return el;
}

export function renderSheet(sections: SheetSection[]): HTMLElement {
  const root = h('div', 'sheet');
  for (const s of sections) {
    const box = h('section', 'sheet-section');
    box.append(h('h3', '', s.title));
    const ul = h('ul');
    let lastGroup: string | undefined;
    for (const it of s.items) {
      if (it.group && it.group !== lastGroup) { ul.append(h('li', 'sheet-group', it.group.toUpperCase())); lastGroup = it.group; }
      ul.append(h('li', '', `${it.number !== undefined ? it.number + '  ' : ''}${it.call}`));
    }
    for (let i = s.items.length; i < s.slots; i++) ul.append(h('li', 'blank', ' '));
    box.append(ul);
    root.append(box);
  }
  return root;
}
