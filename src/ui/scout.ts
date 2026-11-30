import { addScoutEntry, removeScoutEntry, RESULTS, scoutSummary } from '../core/scout';
import { playCall } from '../core/play';
import { COVERAGES } from '../core/defense';
import { t, type TextKey } from '../i18n/en';
import type { Session } from '../state/session';
import type { ScoutEntry } from '../types';

export function renderScout(session: Session): HTMLElement {
  const root = document.createElement('section');
  root.className = 'scout';
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);
  const status = el('p', { role: 'status' });
  const form = el('div', { className: 'scout-form' });
  const log = el('div');
  const totals = el('div');
  root.append(el('h2', { textContent: t('scout.title') }), form, status, el('h3', { textContent: t('scout.totals') }), totals, el('h3', { textContent: t('scout.log') }), log);

  const nameOf = (id: string) => { const p = session.playbook.plays.find((x) => x.id === id); return p ? `${p.wristband ?? '–'} ${playCall(p)}` : `${id} (deleted)`; };

  function drawForm(): void {
    const plays = session.playbook.plays;
    if (plays.length === 0) { form.replaceChildren(el('p', { className: 'hint', textContent: t('scout.noPlays') })); return; }
    const labelled = (text: string, control: HTMLElement) => { const l = el('label'); l.append(text + ' ', control); return l; };
    const play = el('select'); play.dataset.ctl = 'play';
    for (const p of [...plays].sort((a, b) => (a.wristband ?? 9999) - (b.wristband ?? 9999))) play.add(new Option(nameOf(p.id), p.id));
    const num = (name: string, value: string, min: string, max?: string) => {
      const i = el('input', { type: 'number', value, min, step: '1' }); i.dataset.ctl = name;
      if (max) i.max = max;
      return i;
    };
    const down = num('down', '1', '1', '4'), distance = num('distance', '10', '0'), yards = num('yards', '0', '-50');
    const result = el('select'); result.dataset.ctl = 'result';
    for (const r of RESULTS) result.add(new Option(t(`scout.result.${r}` as TextKey), r));
    const coverage = el('select'); coverage.dataset.ctl = 'coverage';
    coverage.add(new Option('–', ''));
    for (const c of [...COVERAGES, 'Blitz']) coverage.add(new Option(c, c));
    const add = el('button', { type: 'button', textContent: t('scout.add') });
    add.addEventListener('click', () => {
      if (session.readOnly) { status.textContent = t('scout.readOnly'); return; }
      const entry: ScoutEntry = { playId: play.value, down: Number(down.value), distance: Number(distance.value), result: result.value as ScoutEntry['result'], yards: Number(yards.value), coverage: coverage.value };
      const r = addScoutEntry(session.playbook, entry);
      if (!r.ok) { status.textContent = r.error; return; }
      session.edit(() => r.playbook);
      status.textContent = '';
      drawLists();
    });
    form.replaceChildren(labelled(t('scout.play'), play), labelled(t('scout.down'), down), labelled(t('scout.distance'), distance), labelled(t('scout.result'), result), labelled(t('scout.yards'), yards), labelled(t('scout.coverage'), coverage), add);
  }

  function drawLists(): void {
    const pb = session.playbook;
    const rows = scoutSummary(pb);
    if (rows.length === 0) { totals.replaceChildren(el('p', { className: 'hint', textContent: t('scout.empty') })); log.replaceChildren(); return; }
    const table = el('table', { className: 'numbers-table' });
    const head = el('tr');
    for (const h of ['Play', 'Calls', 'Complete %', 'Avg yd', 'Yards', 'INT', 'Sacks', 'Runs']) head.append(el('th', { textContent: h }));
    table.append(head);
    for (const r of rows) {
      const tr = el('tr');
      tr.dataset.playId = r.playId;
      for (const v of [nameOf(r.playId), r.calls, `${r.completionPct}%`, r.avgYards, r.yards, r.ints, r.sacks, r.runs]) tr.append(el('td', { textContent: String(v) }));
      table.append(tr);
    }
    totals.replaceChildren(table);

    const ul = el('ul', { className: 'scout-log' });
    pb.log.map((e, i) => ({ e, i })).reverse().slice(0, 100).forEach(({ e, i }) => {
      const li = el('li');
      li.append(el('span', { textContent: `${nameOf(e.playId)} · ${e.down} & ${e.distance} · ${t(`scout.result.${e.result}` as TextKey)} · ${e.yards} yd${e.coverage ? ' · vs ' + e.coverage : ''} ` }));
      const del = el('button', { type: 'button', textContent: t('scout.delete') });
      del.addEventListener('click', () => {
        if (session.readOnly) { status.textContent = t('scout.readOnly'); return; }
        session.edit((b) => removeScoutEntry(b, i));
        drawLists();
      });
      li.append(del);
      ul.append(li);
    });
    log.replaceChildren(ul);
  }

  drawForm();
  drawLists();
  return root;
}
