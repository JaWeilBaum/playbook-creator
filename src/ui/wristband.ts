import { buildCallSheet, type SheetSection } from '../core/callsheet';
import { playCall } from '../core/play';
import { assignNumbers, buildBand, setWristband, wristbandWarnings, type Band, type BandOptions } from '../core/wristband';
import { categoryLabel } from '../data/categories';
import { t } from '../i18n/en';
import type { Session } from '../state/session';
import { printNodes } from './print';

const opts = { columns: 3, rows: 8, colours: false, receivers: false, widthMm: 130, heightMm: 70 };
let sheetOrder: string[] = [];
const sheetOff = new Set<string>();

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

export function renderWristband(session: Session): HTMLElement {
  const root = h('section', 'wristband');
  const status = h('p');
  status.setAttribute('role', 'status');
  const warn = h('ul', 'warnings');
  const table = h('table', 'numbers-table');
  const preview = h('div', 'preview');
  const sheetControls = h('div', 'sheet-controls');
  const sheetPreview = h('div', 'preview');

  const btn = (text: string, on: () => void) => { const b = h('button', '', text); b.type = 'button'; b.addEventListener('click', on); return b; };
  const labelled = (text: string, control: HTMLElement) => { const l = h('label'); l.append(text + ' ', control); return l; };
  const edit = (fn: Parameters<Session['edit']>[0]) => {
    if (session.readOnly) { status.textContent = 'The playbook is read-only.'; return false; }
    session.edit(fn);
    return true;
  };
  const numInput = (value: number, min: number, max: number, on: (v: number) => void, name: string) => {
    const i = h('input'); i.type = 'number'; i.min = String(min); i.max = String(max); i.value = String(value); i.dataset.ctl = name;
    i.addEventListener('change', () => { const v = Number(i.value); if (Number.isFinite(v) && i.value !== '') { on(Math.min(max, Math.max(min, v))); drawBands(); } });
    return i;
  };

  function bandOptions(kind: BandOptions['kind']): BandOptions {
    return { kind, columns: opts.colours ? 3 : opts.columns, rows: opts.rows, colours: opts.colours };
  }

  function drawNumbers(): void {
    const pb = session.playbook;
    const head = h('tr');
    for (const c of [t('band.number'), 'Call', t('playbook.category')]) head.append(h('th', '', c));
    table.replaceChildren(head);
    for (const p of [...pb.plays].sort((a, b) => (a.wristband ?? 9999) - (b.wristband ?? 9999))) {
      const tr = h('tr');
      tr.dataset.playId = p.id;
      const num = h('input'); num.type = 'number'; num.min = '0'; num.max = '99'; num.value = p.wristband?.toString() ?? '';
      num.addEventListener('change', () => {
        const v = num.value === '' ? undefined : Math.min(99, Math.max(0, Math.round(Number(num.value))));
        if (edit((b) => setWristband(b, p.id, v))) drawAll();
      });
      const td = h('td'); td.append(num);
      tr.append(td, h('td', '', playCall(p)), h('td', '', categoryLabel(p.category)));
      table.append(tr);
    }
    if (pb.plays.length === 0) table.replaceChildren(h('caption', '', t('band.noPlays')));
    warn.replaceChildren(...wristbandWarnings(pb).map((w) => h('li', '', w)));
  }

  function drawBands(): void {
    const pb = session.playbook;
    const kinds: BandOptions['kind'][] = opts.receivers ? ['qb', 'X', 'Y', 'Z', 'C'] : ['qb'];
    const bands = kinds.map((k) => buildBand(pb, bandOptions(k)));
    preview.replaceChildren(...bands.map((b) => renderBand(b, opts.widthMm, opts.heightMm, opts.rows)));
    const over = bands[0]!.overflow;
    if (over > 0) preview.append(h('p', 'hint', `${over} ${t('band.overflow')}`));
  }

  function sections(): SheetSection[] {
    const all = buildCallSheet(session.playbook);
    const known = new Set(all.map((s) => s.id));
    sheetOrder = [...sheetOrder.filter((id) => known.has(id)), ...all.map((s) => s.id).filter((id) => !sheetOrder.includes(id))];
    return sheetOrder.map((id) => all.find((s) => s.id === id)!);
  }

  function drawSheet(): void {
    const all = sections();
    sheetControls.replaceChildren(...all.map((s, i) => {
      const row = h('div', 'sheet-row');
      const c = h('input'); c.type = 'checkbox'; c.checked = !sheetOff.has(s.id); c.dataset.ctl = `include-${s.id}`;
      c.addEventListener('change', () => { if (c.checked) sheetOff.delete(s.id); else sheetOff.add(s.id); drawSheet(); });
      const move = (d: -1 | 1) => () => { const j = i + d; if (j < 0 || j >= sheetOrder.length) return; [sheetOrder[i], sheetOrder[j]] = [sheetOrder[j]!, sheetOrder[i]!]; drawSheet(); };
      const label = h('label'); label.append(c, ' ' + s.title);
      row.append(label, btn('↑', move(-1)), btn('↓', move(1)));
      row.querySelectorAll('button')[0]!.setAttribute('aria-label', t('sheet.up'));
      row.querySelectorAll('button')[1]!.setAttribute('aria-label', t('sheet.down'));
      return row;
    }));
    sheetPreview.replaceChildren(renderSheet(all.filter((s) => !sheetOff.has(s.id))));
  }

  function drawAll(): void { drawNumbers(); drawBands(); drawSheet(); }

  const options = h('div', 'band-options');
  const colours = h('input'); colours.type = 'checkbox'; colours.checked = opts.colours; colours.dataset.ctl = 'colours';
  colours.addEventListener('change', () => { opts.colours = colours.checked; drawBands(); });
  const receivers = h('input'); receivers.type = 'checkbox'; receivers.checked = opts.receivers; receivers.dataset.ctl = 'receivers';
  receivers.addEventListener('change', () => { opts.receivers = receivers.checked; drawBands(); });
  options.append(
    labelled(t('band.columns'), numInput(opts.columns, 1, 6, (v) => { opts.columns = v; }, 'columns')),
    labelled(t('band.rows'), numInput(opts.rows, 1, 20, (v) => { opts.rows = v; }, 'rows')),
    labelled(t('band.width'), numInput(opts.widthMm, 30, 300, (v) => { opts.widthMm = v; }, 'width')),
    labelled(t('band.height'), numInput(opts.heightMm, 20, 200, (v) => { opts.heightMm = v; }, 'height')),
    labelled(t('band.colours'), colours), labelled(t('band.receivers'), receivers),
    btn(t('band.print'), () => {
      const bands = [...preview.querySelectorAll('.band')].map((b) => b.cloneNode(true) as HTMLElement);
      printNodes(bands, '@page { size: A4 portrait; margin: 10mm }');
    }),
  );

  root.append(
    h('h2', '', t('band.numbers')),
    btn(t('band.assign'), () => {
      const r = assignNumbers(session.playbook);
      if (edit(() => r.playbook)) {
        const notes = [
          r.skipped.noCategory.length ? `${t('band.skippedNoCategory')} ${r.skipped.noCategory.join(', ')}` : '',
          r.skipped.full.length ? `${t('band.skippedFull')} ${r.skipped.full.join(', ')}` : '',
        ].filter(Boolean);
        status.textContent = notes.join(' ');
        drawAll();
      }
    }),
    status, warn, table,
    h('h2', '', t('band.options')), options, preview,
    h('h2', '', t('sheet.title')), sheetControls,
    btn(t('sheet.print'), () => printNodes([renderSheet(sections().filter((s) => !sheetOff.has(s.id)))], '@page { size: A4 portrait; margin: 10mm }')),
    sheetPreview,
  );
  drawAll();
  return root;
}
