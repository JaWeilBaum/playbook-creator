import { formatDefenseCall } from '../core/callsheet';
import { buildDefense, COVERAGES, RUSHES, validCall, type Rush } from '../core/defense';
import { formationNames, resolveFormation } from '../core/formation';
import { DEFENSE_PRESETS, type PresetCall } from '../data/defensePresets';
import { t, type TextKey } from '../i18n/en';
import type { Session } from '../state/session';
import type { DefenseCall, Side } from '../types';
import { renderField } from './field';

// Kept at module level so the work survives switching screens.
const state = {
  rush: 'Solo' as Rush, coverage: '3', tags: [] as string[], press: false,
  formation: 'Deuce', strength: 'R' as Side, situations: [] as string[],
};

const SITUATIONS = DEFENSE_PRESETS.filter((p) => p.group === 'situation');
const callKey = (c: Pick<DefenseCall, 'rush' | 'coverage' | 'tags'>) => formatDefenseCall({ ...c, players: [], situations: [] });

export function renderDefense(session: Session): HTMLElement {
  const root = document.createElement('section');
  root.className = 'designer defense';
  const left = document.createElement('div'); left.className = 'panel';
  const stage = document.createElement('div'); stage.className = 'stage';
  const right = document.createElement('div'); right.className = 'panel right';
  root.append(left, stage, right);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);
  const field = (label: string, control: HTMLElement) => { const l = el('label'); l.append(label + ' ', control); return l; };
  const select = (name: string, options: [string, string, boolean?][], value: string, on: (v: string) => void) => {
    const s = el('select');
    s.dataset.ctl = name;
    for (const [v, text, disabled] of options) { const o = new Option(text, v, false, v === value); o.disabled = !!disabled; s.add(o); }
    s.addEventListener('change', () => on(s.value));
    return s;
  };
  const check = (name: string, label: string, checked: boolean, on: (v: boolean) => void) => {
    const c = el('input', { type: 'checkbox', checked });
    c.dataset.ctl = name;
    c.addEventListener('change', () => on(c.checked));
    const l = el('label', { className: 'check' }); l.append(c, ' ' + label);
    return l;
  };
  const btn = (text: string, on: () => void) => { const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', on); return b; };
  const status = el('p', { role: 'status' });

  const swapTag = () => state.tags.find((x) => /^swap\s/i.test(x));

  function apply(c: PresetCall): void {
    state.rush = c.rush;
    state.coverage = c.coverage;
    state.tags = [...(c.tags ?? [])];
    drawAll();
  }

  function build() {
    const players = resolveFormation(state.formation, state.strength);
    return { players, result: buildDefense(state.rush, state.coverage, state.tags, { players, press: state.press }) };
  }

  function drawStage(): void {
    const { players, result } = build();
    if (!result.ok) { stage.replaceChildren(el('p', { className: 'warn', textContent: result.error })); return; }
    const svg = renderField({ players, d: 25, defense: { players: result.call.players, swap: result.swapTo } });
    const digits = el('p', { className: 'numbers', textContent: `${t('defense.digits')}: ${result.digits}` });
    stage.replaceChildren(svg, digits, ...result.warnings.map((w) => el('p', { className: 'hint warn', textContent: w })));
  }

  function drawLeft(): void {
    const toggle = (re: RegExp, word: string) => (on: boolean) => {
      state.tags = state.tags.filter((x) => !re.test(x));
      if (on) state.tags.push(word);
      drawAll();
    };
    const hasTag = (re: RegExp) => state.tags.some((x) => re.test(x));
    const swapTo = swapTag()?.split(/\s+/)[1] ?? '';
    left.replaceChildren(
      el('h3', { textContent: t('defense.title') }),
      el('p', { className: 'call-text', textContent: callKey({ rush: state.rush, coverage: state.coverage, tags: state.tags }) }),
      field(t('defense.rush'), select('rush', RUSHES.map((r): [string, string] => [r, t(`defense.rush.${r}` as TextKey)]), state.rush, (v) => {
        state.rush = v as Rush;
        if (!validCall(state.rush, state.coverage)) state.coverage = COVERAGES.find((c) => validCall(state.rush, c))!;
        drawAll();
      })),
      field(t('defense.coverage'), select('coverage', COVERAGES.map((c): [string, string, boolean] => [c, c, !validCall(state.rush, c)]), state.coverage, (v) => { state.coverage = v; drawAll(); })),
      el('h4', { textContent: t('defense.tags') }),
      check('spy', 'Spy', hasTag(/^spy$/i), toggle(/^spy$/i, 'Spy')),
      check('mug', 'Mug', hasTag(/^mug$/i), toggle(/^mug$/i, 'Mug')),
      field(t('defense.swap'), select('swap', [['', t('defense.swap.none')], ...COVERAGES.filter((c) => c !== state.coverage).map((c): [string, string, boolean] => [c, c, !validCall(state.rush, c)])], swapTo, (v) => {
        state.tags = state.tags.filter((x) => !/^swap\s/i.test(x));
        if (v) state.tags.push(`Swap ${v}`);
        drawAll();
      })),
      field(t('defense.vs'), select('formation', formationNames().map((n): [string, string] => [n, n]), state.formation, (v) => { state.formation = v; drawAll(); })),
      select('strength', [['R', t('designer.strength.R')], ['L', t('designer.strength.L')]], state.strength, (v) => { state.strength = v as Side; drawAll(); }),
      check('press', t('defense.press'), state.press, (v) => { state.press = v; drawAll(); }),
      el('h4', { textContent: t('defense.situations') }),
      ...SITUATIONS.map((p) => check(`sit-${p.id}`, p.label, state.situations.includes(p.id), (on) => {
        state.situations = on ? [...state.situations, p.id] : state.situations.filter((x) => x !== p.id);
      })),
      btn(t('defense.save'), () => {
        const { result } = build();
        if (!result.ok) { status.textContent = result.error; return; }
        if (session.readOnly) { status.textContent = t('defense.readOnly'); return; }
        const call: DefenseCall = { ...result.call, situations: [...state.situations] };
        const key = callKey(call);
        session.edit((pb) => ({ ...pb, defense: [...pb.defense.filter((d) => callKey(d) !== key), call] }));
        status.textContent = `${t('defense.saved')}: ${key}`;
        drawRight();
      }),
      status,
    );
  }

  function drawRight(): void {
    const saved = session.playbook.defense;
    const list = el('ul', { className: 'saved-calls' });
    for (const d of saved) {
      const li = el('li');
      li.append(
        el('span', { textContent: `${callKey(d)}${d.situations.length ? ' · ' + d.situations.join(', ') : ''} ` }),
        btn(t('defense.load'), () => {
          state.rush = d.rush; state.coverage = d.coverage; state.tags = [...d.tags]; state.situations = [...d.situations];
          drawAll();
        }),
        btn(t('defense.delete'), () => {
          if (session.readOnly) { status.textContent = t('defense.readOnly'); return; }
          const key = callKey(d);
          session.edit((pb) => ({ ...pb, defense: pb.defense.filter((x) => callKey(x) !== key) }));
          drawRight();
        }),
      );
      list.append(li);
    }
    const presets = el('div', { className: 'presets' });
    for (const group of ['pressure', 'situation'] as const) {
      presets.append(el('h3', { textContent: group === 'pressure' ? t('defense.presets') : t('defense.situationTable') }));
      for (const p of DEFENSE_PRESETS.filter((x) => x.group === group)) {
        const row = el('div', { className: 'preset' });
        row.dataset.preset = p.id;
        row.append(el('strong', { textContent: p.label }), el('span', { className: 'hint', textContent: ` ${p.note} ` }));
        for (const c of p.calls) row.append(btn(`${callKey({ rush: c.rush, coverage: c.coverage, tags: c.tags ?? [] })}${c.when ? ` (${c.when})` : ''}`, () => apply(c)));
        presets.append(row);
      }
    }
    right.replaceChildren(el('h3', { textContent: t('defense.saved') }), saved.length ? list : el('p', { className: 'hint', textContent: t('defense.none') }), presets);
  }

  function drawAll(): void { drawLeft(); drawStage(); drawRight(); }
  drawAll();
  return root;
}
