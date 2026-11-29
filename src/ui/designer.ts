import { allowedModifiers, formationNames, resolveFormation } from '../core/formation';
import { numberReceivers } from '../core/numbering';
import { t } from '../i18n/en';
import type { Modifier, Side } from '../types';
import { renderField } from './field';

interface State { formation: string; strength: Side; modifier?: Modifier; qDepth: number; d: number }

export function renderDesigner(): HTMLElement {
  const state: State = { formation: 'Deuce', strength: 'R', qDepth: 4, d: 25 };
  const root = document.createElement('section');
  root.className = 'designer';
  const panel = document.createElement('div');
  panel.className = 'panel';
  const stage = document.createElement('div');
  stage.className = 'stage';
  root.append(panel, stage);

  function draw(): void {
    if (state.modifier && !allowedModifiers(state.formation).includes(state.modifier)) state.modifier = undefined;
    const players = resolveFormation(state.formation, state.strength, state.modifier, state.qDepth);
    const labels = numberReceivers(players, state.strength);
    const caption = document.createElement('p');
    caption.className = 'numbers';
    caption.textContent = Object.entries(labels).map(([id, n]) => `${id} = ${n}`).join('   ');
    stage.replaceChildren(renderField({ players, d: state.d }), caption);
  }

  function field(label: string, control: HTMLElement): HTMLElement {
    const l = document.createElement('label');
    l.append(label + ' ', control);
    return l;
  }
  function select(options: [string, string][], value: string, onChange: (v: string) => void): HTMLSelectElement {
    const s = document.createElement('select');
    for (const [v, text] of options) s.add(new Option(text, v, false, v === value));
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }
  function number(min: number, max: number, value: number, onChange: (v: number) => void): HTMLInputElement {
    const i = document.createElement('input');
    Object.assign(i, { type: 'number', min: String(min), max: String(max), step: '0.5', value: String(value) });
    i.addEventListener('input', () => {
      const v = Number(i.value);
      if (Number.isFinite(v) && i.value !== '') onChange(Math.min(max, Math.max(min, v)));
    });
    return i;
  }

  const modifierSelect = (): HTMLSelectElement => {
    const allowed = allowedModifiers(state.formation);
    const s = select(
      [['', t('designer.modifier.none')], ...allowed.map((m): [string, string] => [m, m])],
      state.modifier ?? '',
      (v) => { state.modifier = (v || undefined) as Modifier | undefined; draw(); },
    );
    s.disabled = allowed.length === 0;
    return s;
  };
  const modifierSlot = document.createElement('span');

  panel.append(
    field(t('designer.formation'), select(formationNames().map((n): [string, string] => [n, n]), state.formation, (v) => {
      state.formation = v;
      modifierSlot.replaceChildren(modifierSelect());
      draw();
    })),
    field(t('designer.strength'), select([['R', t('designer.strength.R')], ['L', t('designer.strength.L')]], state.strength, (v) => {
      state.strength = v as Side; draw();
    })),
    field(t('designer.modifier'), modifierSlot),
    field(t('designer.qDepth'), number(3, 5, state.qDepth, (v) => { state.qDepth = v; draw(); })),
    field(t('designer.ballSpot'), number(1, 49, state.d, (v) => { state.d = v; draw(); })),
  );
  modifierSlot.replaceChildren(modifierSelect());
  draw();
  return root;
}
