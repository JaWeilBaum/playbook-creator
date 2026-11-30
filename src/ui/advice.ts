import { adviceFor, adviceRow, playsThatBeat } from '../core/advice';
import { playCall } from '../core/play';
import { ADVICE, MOTION_TEST, QB_CHECKLIST, type AdviceItem } from '../data/advice';
import { t } from '../i18n/en';
import type { Session } from '../state/session';

let chosen = '';

/** Advice for the look the defense shows (spec §13). Items that name a concept, run or formation apply it with one click. */
export function renderAdvice(session: Session, apply: (item: AdviceItem) => void): HTMLElement {
  const root = document.createElement('section');
  root.className = 'advice';
  const body = document.createElement('div');

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);

  function draw(): void {
    const row = adviceRow(chosen);
    if (!row) { body.replaceChildren(); return; }
    const list = el('div', { className: 'advice-items' });
    for (const item of row.suggest) {
      if (item.concept || item.run || item.formation) {
        const b = el('button', { type: 'button', textContent: item.label });
        b.addEventListener('click', () => apply(item));
        list.append(b);
      } else {
        list.append(el('span', { className: 'advice-note', textContent: item.label }));
      }
    }
    const mine = playsThatBeat(session.playbook, row.id);
    const yours = el('ul');
    for (const p of mine) yours.append(el('li', { textContent: `${p.wristband ?? '–'} ${playCall(p)}` }));
    body.replaceChildren(
      el('h4', { textContent: t('advice.suggest') }), list,
      el('p', { className: 'hint', textContent: `${t('advice.weak')}: ${row.weak}` }),
      el('h4', { textContent: t('advice.yours') }),
      mine.length ? yours : el('p', { className: 'hint', textContent: t('advice.none') }),
    );
  }

  const select = el('select');
  select.dataset.ctl = 'advice-row';
  select.add(new Option(t('advice.pick'), ''));
  for (const a of ADVICE) select.add(new Option(a.shows, a.id, false, a.id === chosen));
  select.value = chosen;
  select.addEventListener('change', () => { chosen = select.value; draw(); });

  const saved = session.playbook.defense;
  const fromCall = el('select');
  fromCall.dataset.ctl = 'advice-call';
  fromCall.add(new Option(t('advice.pick'), ''));
  saved.forEach((d, i) => fromCall.add(new Option([d.rush, d.coverage, ...d.tags].join(' '), String(i))));
  fromCall.addEventListener('change', () => {
    const d = saved[Number(fromCall.value)];
    if (!d) return;
    chosen = adviceFor(d)[0] ?? '';
    select.value = chosen;
    draw();
  });

  const label = (text: string, control: HTMLElement) => { const l = el('label'); l.append(text + ' ', control); return l; };
  const checklist = el('ol');
  for (const item of QB_CHECKLIST) checklist.append(el('li', { textContent: item }));
  const motion = el('details');
  motion.append(el('summary', { textContent: t('advice.motionTest') }), el('p', { textContent: MOTION_TEST.man }), el('p', { textContent: MOTION_TEST.zone }));
  const qb = el('details');
  qb.append(el('summary', { textContent: t('advice.checklist') }), checklist);

  root.append(el('h3', { textContent: t('advice.title') }), label(t('advice.shows'), select), ...(saved.length ? [label(t('advice.fromCall'), fromCall)] : []), body, motion, qb);
  draw();
  return root;
}
