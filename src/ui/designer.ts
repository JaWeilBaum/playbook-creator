import { formatCall, parseCall, spokenWords, type CallFields } from '../core/call';
import { CONCEPTS } from '../core/concept';
import { isCustom, movePlayer, moveRoutePoint, setDepth, toggleFlip } from '../core/edit';
import { allowedModifiers, formationNames, resolveFormation } from '../core/formation';
import { buildPaths } from '../core/geometry';
import { applyHotRule } from '../core/hot';
import { MOTIONS } from '../core/motion';
import { numberReceivers } from '../core/numbering';
import { createPlay, flipPlay, nextPlayId, playCall, playWarnings, regenerate } from '../core/play';
import { needsJetMotion, routeDef, RUNS } from '../core/runs';
import { ROUTES } from '../core/routes';
import { CATEGORIES, SITUATIONS } from '../data/categories';
import { t, type TextKey } from '../i18n/en';
import type { Session } from '../state/session';
import type { Id, Modifier, Play, Side } from '../types';
import { renderAdvice } from './advice';
import { exchangeText, renderField } from './field';

type Blitz = 'off' | 'L' | 'R' | 'both';
const TAG_PLAYERS: Id[] = ['C', 'X', 'Y', 'Z'];
const MOTION_PLAYERS: Id[] = ['X', 'Y', 'Z'];
const LAUNCHES: Play['launch'][] = ['Quick', 'Drop', 'Sprint', 'Boot'];

// Kept at module level so the work survives switching screens.
const start = parseCall('Deuce Right – Mesh');
let current: Play = createPlay('draft', (start as { ok: true; call: CallFields }).call);
let spot = 25;
let blitz: Blitz = 'off';

/** Load an existing play into the designer (used by the Playbook screen). */
export function openPlay(p: Play): void {
  current = structuredClone(p);
  blitz = 'off';
}

function fieldsOf(p: Play): CallFields {
  const source = p.source.kind === 'concept' || p.source.kind === 'digits' || p.source.kind === 'run' ? p.source : ({ kind: 'concept', id: 'mesh' } as const);
  return { tempo: p.tempo, formation: p.formation, modifier: p.modifier, strength: p.strength, motion: p.motion as CallFields['motion'], source, tags: p.tags };
}

/** Rebuild the play from changed call fields. Hand edits are dropped; the read text stays unless the concept changed. */
function change(patch: Partial<CallFields>, resetRead = false): void {
  const f = { ...fieldsOf(current), ...patch };
  // Motion that a Jet-based run added for itself goes away when the play no longer needs it.
  const wasJetRun = current.source.kind === 'run' && needsJetMotion(current.source.id);
  const stillJetRun = f.source.kind === 'run' && needsJetMotion(f.source.id);
  if (patch.source && wasJetRun && !stillJetRun && f.motion?.type === 'Jet' && f.motion.player === 'Y') f.motion = undefined;
  if (f.modifier && !allowedModifiers(f.formation).includes(f.modifier)) f.modifier = undefined;
  const next = createPlay(current.id, f, current.qDepth);
  const merged: Play = { ...current, formation: next.formation, strength: next.strength, source: next.source, tags: next.tags, assignments: next.assignments, exchanges: next.exchanges, name: next.name };
  for (const k of ['tempo', 'modifier', 'motion'] as const) {
    if (next[k] === undefined) delete merged[k];
    else (merged as unknown as Record<string, unknown>)[k] = next[k];
  }
  if (resetRead) { merged.read = next.read; merged.launch = next.launch; merged.beats = next.beats; }
  delete merged.alignment; // a structural change starts from the generated alignment again
  current = merged;
}

export function renderDesigner(session: Session): HTMLElement {
  const root = document.createElement('section');
  root.className = 'designer';
  const left = document.createElement('div'); left.className = 'panel';
  const stage = document.createElement('div'); stage.className = 'stage';
  const right = document.createElement('div'); right.className = 'panel right';
  root.append(left, stage, right);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);
  const field = (label: string, control: HTMLElement) => { const l = el('label'); l.append(label + ' ', control); return l; };
  const select = (name: string, options: [string, string][], value: string, on: (v: string) => void, disabled = false) => {
    const s = el('select');
    s.dataset.ctl = name;
    for (const [v, text] of options) s.add(new Option(text, v, false, v === value));
    s.disabled = disabled;
    s.addEventListener('change', () => on(s.value));
    return s;
  };
  const num = (name: string, min: number, max: number, value: number, on: (v: number) => void, step = 1) => {
    const i = el('input', { type: 'number', min: String(min), max: String(max), step: String(step), value: String(value) });
    i.dataset.ctl = name;
    i.addEventListener('change', () => {
      const v = Number(i.value);
      if (i.value !== '' && Number.isFinite(v)) on(Math.min(max, Math.max(min, v)));
    });
    return i;
  };
  const btn = (text: string, on: () => void) => { const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', on); return b; };
  const status = el('p', { role: 'status' });

  function previewPlay(): Play {
    return blitz === 'off' ? current : { ...current, assignments: applyHotRule(current, blitz) };
  }

  function drawStage(): void {
    const shown = previewPlay();
    const geometry = buildPaths(shown, spot);
    const svg = renderField({
      players: geometry.players, d: spot, geometry, progression: current.read.progression,
      // Dragging only edits the real play, never the blitz preview.
      onPointMove: blitz === 'off' ? (player, index, to) => { current = moveRoutePoint(current, player, index, to, spot); drawStage(); drawRight(); } : undefined,
      onPlayerMove: blitz === 'off' ? (player, to) => { current = movePlayer(current, player, to); drawStage(); drawRight(); } : undefined,
    });
    stage.replaceChildren(svg, el('p', { className: 'numbers', textContent: t('designer.dragHint') }));
  }

  function drawRight(): void {
    const players = resolveFormation(current.formation, current.strength, current.modifier, current.qDepth);
    const labels = numberReceivers(players, current.strength);
    const list = el('ul', { className: 'assignments' });
    for (const a of current.assignments) {
      const label = labels[a.player as 'X'] ? ` (${labels[a.player as 'X']})` : '';
      const li = el('li', { className: 'assignment' });
      li.dataset.player = a.player;
      li.append(el('span', { textContent: `${a.player}${label}: ${a.custom ? 'custom route' : a.routeId ?? ''}${a.flip ? ' ⇄' : ''} ` }));
      const route = a.routeId ? routeDef(a.routeId) : undefined;
      if (route?.depthEditable && !a.custom) {
        const nominal = route.path[0]![1];
        const depth = el('input', { type: 'number', min: '1', max: '20', step: '0.5', value: String(a.depth ?? nominal), title: t('designer.depth') });
        depth.dataset.ctl = `depth-${a.player}`;
        depth.addEventListener('change', () => {
          const v = Number(depth.value);
          current = setDepth(current, a.player, depth.value === '' || !Number.isFinite(v) ? undefined : v);
          drawStage(); drawRight();
        });
        li.append(depth);
      }
      if (a.routeId && !a.custom && a.player !== 'Q') {
        const flip = el('button', { type: 'button', textContent: '⇄', title: t('designer.flipRoute') });
        flip.dataset.ctl = `flip-${a.player}`;
        flip.addEventListener('click', () => { current = toggleFlip(current, a.player); drawStage(); drawRight(); });
        li.append(flip);
      }
      list.append(li);
    }
    const read = el('textarea', { rows: 3, value: current.read.preSnap });
    read.addEventListener('change', () => { current = { ...current, read: { ...current.read, preSnap: read.value } }; });
    const prog = el('input', { type: 'text', value: current.read.progression.join(' ') });
    prog.addEventListener('change', () => {
      const ids = prog.value.toUpperCase().split(/[\s,]+/).filter((x): x is Id => ['X', 'Y', 'Z', 'C'].includes(x));
      current = { ...current, read: { ...current.read, progression: ids } };
      drawStage();
    });
    const coaching = el('textarea', { rows: 3, value: current.coachingPoints });
    coaching.addEventListener('change', () => { current = { ...current, coachingPoints: coaching.value }; });
    const csv = (name: string, label: string, values: string[], on: (v: string[]) => void) => {
      const i = el('input', { type: 'text', value: values.join(', ') });
      i.dataset.ctl = name;
      i.addEventListener('change', () => on(i.value.split(',').map((x) => x.trim()).filter(Boolean)));
      return field(label, i);
    };
    const list_ = (name: string, label: string, options: [string, string][]) => {
      const box = el('fieldset');
      box.append(el('legend', { textContent: label }));
      for (const [id, text] of options) {
        const c = el('input', { type: 'checkbox', checked: current.situations.includes(id) });
        c.dataset.ctl = `${name}-${id}`;
        c.addEventListener('change', () => {
          current = { ...current, situations: c.checked ? [...current.situations, id] : current.situations.filter((x) => x !== id) };
        });
        const l = el('label'); l.append(c, ' ' + text);
        box.append(l);
      }
      return box;
    };
    const exchanges = el('ol', { className: 'assignments' });
    for (const e of current.exchanges) exchanges.append(el('li', { textContent: exchangeText(e).replace(/^\d+\. /, '') }));
    right.replaceChildren(
      el('h3', { textContent: t('designer.assignments') }), list,
      ...(current.exchanges.length ? [el('h3', { textContent: t('designer.exchanges') }), exchanges] : []),
      ...(isCustom(current) ? [el('p', { className: 'badge', textContent: t('designer.custom') })] : []),
      field(t('designer.launch'), select('launch', LAUNCHES.map((l): [string, string] => [l, l]), current.launch, (v) => { current = { ...current, launch: v as Play['launch'] }; })),
      field(t('designer.read'), read), field(t('designer.progression'), prog),
      field(t('designer.category'), select('category', [['', t('designer.noCategory')], ...CATEGORIES.map((c): [string, string] => [c.id, c.label])], current.category, (v) => { current = { ...current, category: v }; })),
      list_('situations', t('designer.situations'), SITUATIONS.map((x) => [x.id, x.label] as [string, string])),
      csv('beats', t('designer.beats'), current.beats, (v) => { current = { ...current, beats: v }; }),
      csv('weakVs', t('designer.weakVs'), current.weakVs, (v) => { current = { ...current, weakVs: v }; }),
      field(t('designer.coaching'), coaching),
      renderAdvice(session, (item) => {
        if (item.concept) change({ source: { kind: 'concept', id: item.concept } }, true);
        else if (item.run) change({ source: { kind: 'run', id: item.run } }, true);
        else if (item.formation) change({ formation: item.formation });
        else return;
        drawAll();
      }),
    );
  }

  function drawLeft(): void {
    const call = el('input', { type: 'text', value: playCall(current), placeholder: t('designer.callHint') });
    call.dataset.ctl = 'call';
    const callMsg = el('p', { className: 'hint' });
    const words = spokenWords(playCall(current));
    callMsg.textContent = `${words} ${t('designer.words')}${words > 6 ? ' – ' + t('designer.tooLong') : ''}`;
    call.addEventListener('change', () => {
      const r = parseCall(call.value);
      if (!r.ok) { callMsg.textContent = r.error; return; }
      // A typed call is the whole truth: anything it leaves out (tempo, modifier, motion) is cleared.
      change({ tempo: undefined, modifier: undefined, motion: undefined, ...r.call }, true);
      drawAll();
    });

    const mods = allowedModifiers(current.formation);
    const concept = current.source.kind === 'concept' ? current.source.id : CONCEPTS[0]!.id;
    const digits = current.source.kind === 'digits' ? current.source : { x: 6, y: 2, z: 9 };
    const modeDigits = current.source.kind === 'digits';
    const mode = current.source.kind === 'digits' ? 'digits' : current.source.kind === 'run' ? 'run' : 'concept';
    const runId = current.source.kind === 'run' ? current.source.id : RUNS[0]!.id;

    const playControls: HTMLElement[] = mode === 'run'
      ? [field(t('designer.run'), select('run', RUNS.map((x): [string, string] => [x.id, x.label]), runId, (v) => { change({ source: { kind: 'run', id: v } }, true); drawAll(); }))]
      : modeDigits
      ? (['x', 'y', 'z'] as const).map((k) => field(k.toUpperCase(), num(`digit-${k}`, 0, 9, digits[k], (v) => { change({ source: { kind: 'digits', ...digits, [k]: v } }, true); drawAll(); })))
      : [field(t('designer.concept'), select('concept', CONCEPTS.map((c): [string, string] => [c.id, c.id[0]!.toUpperCase() + c.id.slice(1)]), concept, (v) => { change({ source: { kind: 'concept', id: v } }, true); drawAll(); }))];

    const tagRows = TAG_PLAYERS.map((p) => field(p, select(`tag-${p}`,
      [['', t('designer.tag.generated')], ...Object.keys(ROUTES).map((r): [string, string] => [r, r])],
      current.tags.find((x) => x.player === p)?.routeId ?? '',
      (v) => { change({ tags: [...current.tags.filter((x) => x.player !== p), ...(v ? [{ player: p, routeId: v }] : [])] }); drawAll(); })));

    left.replaceChildren(
      field(t('designer.call'), call), callMsg,
      field(t('designer.formation'), select('formation', formationNames().map((n): [string, string] => [n, n]), current.formation, (v) => { change({ formation: v }); drawAll(); })),
      field(t('designer.strength'), select('strength', [['R', t('designer.strength.R')], ['L', t('designer.strength.L')]], current.strength, (v) => { change({ strength: v as Side }); drawAll(); })),
      field(t('designer.modifier'), select('modifier', [['', t('designer.modifier.none')], ...mods.map((m): [string, string] => [m, m])], current.modifier ?? '', (v) => { change({ modifier: (v || undefined) as Modifier | undefined }); drawAll(); }, mods.length === 0)),
      field(t('designer.qDepth'), num('qDepth', 3, 5, current.qDepth ?? 4, (v) => { current = { ...regenerate({ ...current, qDepth: v === 4 ? undefined : v }) }; if (v === 4) delete current.qDepth; drawAll(); }, 0.5)),
      field(t('designer.ballSpot'), num('ballSpot', 1, 49, spot, (v) => { spot = v; drawStage(); }, 0.5)),
      field(t('designer.mode'), select('mode', [['concept', t('designer.mode.concept')], ['digits', t('designer.mode.digits')], ['run', t('designer.mode.run')]], mode, (v) => {
        change({ source: v === 'digits' ? { kind: 'digits', x: 6, y: 2, z: 9 } : v === 'run' ? { kind: 'run', id: RUNS[0]!.id } : { kind: 'concept', id: 'mesh' } }, true); drawAll();
      })),
      ...playControls,
      ...playWarnings(current).map((w) => el('p', { className: 'hint warn', textContent: w })),
      field(t('designer.motion'), select('motion', [['', t('designer.motion.none')], ...MOTIONS.map((m): [string, string] => [m, m])], current.motion?.type ?? '', (v) => {
        change({ motion: v ? { type: v as (typeof MOTIONS)[number], player: current.motion?.player ?? 'Y' } : undefined }); drawAll();
      })),
      field(t('designer.motionPlayer'), select('motionPlayer', MOTION_PLAYERS.map((p): [string, string] => [p, p]), current.motion?.player ?? 'Y', (v) => {
        if (current.motion) { change({ motion: { type: current.motion.type as (typeof MOTIONS)[number], player: v as Id } }); drawAll(); }
      }, !current.motion)),
      el('h3', { textContent: t('designer.tags') }), ...tagRows,
      field(t('designer.blitz'), select('blitz', (['off', 'L', 'R', 'both'] as Blitz[]).map((b): [string, string] => [b, t(`designer.blitz.${b}` as TextKey)]), blitz, (v) => { blitz = v as Blitz; drawStage(); })),
      btn(t('designer.flip'), () => { current = flipPlay(current); drawAll(); }),
      btn(t('designer.reset'), () => { current = regenerate(current); drawAll(); }),
      btn(t('designer.save'), () => {
        if (session.readOnly) { status.textContent = t('designer.readOnly'); return; }
        const id = current.id === 'draft' ? nextPlayId(session.playbook) : current.id;
        current = { ...current, id, name: playCall(current) };
        const saved = current;
        session.edit((pb) => ({ ...pb, plays: [...pb.plays.filter((p) => p.id !== saved.id), saved] }));
        status.textContent = `${t('designer.saved')} (${id})`;
      }),
      btn(t('designer.new'), () => { current = { ...current, id: 'draft' }; status.textContent = ''; drawAll(); }),
      status,
    );
  }

  function drawAll(): void { drawLeft(); drawStage(); drawRight(); }
  drawAll();
  return root;
}
