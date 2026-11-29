import { t } from '../i18n/en';
import type { Choice, Conflict } from '../core/merge';
import type { Session } from '../state/session';

function labelled(text: string, input: HTMLElement): HTMLLabelElement {
  const l = document.createElement('label');
  l.append(text + ' ', input);
  return l;
}
function input(type: string, value = ''): HTMLInputElement {
  const i = document.createElement('input');
  i.type = type;
  i.value = value;
  if (type === 'password') i.autocomplete = 'off';
  return i;
}
function button(text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

export function renderSettings(session: Session): HTMLElement {
  const root = document.createElement('section');
  root.className = 'settings';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const resolution = document.createElement('div');
  const say = (msg: string) => { status.textContent = msg; };

  const c = session.conn;
  const owner = input('text', c?.owner), repo = input('text', c?.repo), branch = input('text', c?.branch ?? 'main');
  const token = input('password', c?.token), remember = input('checkbox');
  remember.checked = !!c;
  const message = input('text', 'Update playbook');

  const read = () => ({ owner: owner.value.trim(), repo: repo.value.trim(), branch: branch.value.trim() || 'main', token: token.value.trim() });
  const guard = async (fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { say(e instanceof Error ? e.message : 'Something went wrong.'); }
  };

  async function save(choices: Record<string, Choice> = {}, confirm = false) {
    const out = await session.save(message.value || 'Update playbook', choices, confirm);
    resolution.replaceChildren();
    if (out.status === 'saved') { say(t('status.saved')); return; }
    showResolution(out.conflicts, out.deletions);
  }

  function showResolution(conflicts: Conflict[], deletions: string[]) {
    const choices: Record<string, Choice> = {};
    const box = document.createElement('div');
    if (conflicts.length) {
      const h = document.createElement('p');
      h.textContent = t('settings.conflicts');
      box.append(h);
      for (const k of conflicts) {
        const row = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = k.kind === 'play' ? `Play ${k.key}` : k.kind;
        row.append(legend);
        for (const [value, text] of [['local', t('settings.keepLocal')], ['remote', t('settings.keepRemote')]] as const) {
          const r = input('radio');
          r.name = `choice-${k.key}`;
          r.addEventListener('change', () => { choices[k.key] = value; });
          row.append(labelled(text, r));
        }
        box.append(row);
      }
    }
    if (deletions.length) {
      const p = document.createElement('p');
      p.textContent = `${t('settings.deletions')} ${deletions.join(', ')}`;
      box.append(p);
    }
    box.append(button(deletions.length && !conflicts.length ? t('settings.confirmDelete') : t('settings.resolve'), () => {
      if (conflicts.some((k) => !choices[k.key])) { say(t('settings.conflicts')); return; }
      void guard(() => save(choices, true));
    }));
    resolution.replaceChildren(box);
  }

  const fileInput = input('file');
  fileInput.accept = 'application/json,.json';
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const r = session.importText(await file.text());
    say(r.ok ? t('status.unsaved') : r.error);
  });

  root.append(
    Object.assign(document.createElement('h2'), { textContent: t('settings.github') }),
    labelled(t('settings.owner'), owner), labelled(t('settings.repo'), repo), labelled(t('settings.branch'), branch),
    labelled(t('settings.token'), token), labelled(t('settings.remember'), remember),
    button(t('settings.connect'), () => { session.connect(read(), remember.checked); say(''); }),
    button(t('settings.disconnect'), () => { session.disconnect(); token.value = ''; say(''); }),
    button(t('settings.load'), () => void guard(async () => {
      const r = await session.load();
      say(r.status === 'loaded' ? t('status.saved') : r.status === 'missing' ? 'No playbook.json yet. Your first save will create it.' : r.error);
    })),
    labelled(t('settings.commitMessage'), message),
    button(t('settings.save'), () => void guard(() => save())),
    button(t('settings.export'), () => {
      const url = URL.createObjectURL(new Blob([session.exportText()], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'playbook.json' });
      a.click();
      URL.revokeObjectURL(url);
    }),
    labelled(t('settings.import'), fileInput),
    status, resolution,
  );
  return root;
}
