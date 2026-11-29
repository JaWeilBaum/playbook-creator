import { playCall } from '../core/play';
import type { CommitInfo } from '../github/api';
import { t } from '../i18n/en';
import type { Session } from '../state/session';

export function renderHistory(session: Session): HTMLElement {
  const root = document.createElement('section');
  root.className = 'history';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const list = document.createElement('ul');
  list.className = 'commits';
  const detail = document.createElement('div');
  detail.className = 'version';

  const btn = (text: string, on: () => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.addEventListener('click', on);
    return b;
  };
  const guard = async (fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { status.textContent = e instanceof Error ? e.message : 'Something went wrong.'; }
  };

  async function load(): Promise<void> {
    if (!session.conn) { status.textContent = t('history.notConnected'); return; }
    const commits = await session.history();
    status.textContent = commits.length ? '' : t('history.empty');
    list.replaceChildren(...commits.map((c) => row(c)));
    detail.replaceChildren();
  }

  function row(c: CommitInfo): HTMLElement {
    const li = document.createElement('li');
    li.dataset.sha = c.sha;
    const when = c.date ? new Date(c.date).toLocaleString() : '';
    li.append(Object.assign(document.createElement('span'), { textContent: `${when}  ${c.message}  (${c.sha.slice(0, 7)}) ` }));
    li.append(
      btn(t('history.view'), () => void guard(async () => {
        const v = await session.versionAt(c.sha);
        if (!v.ok) { status.textContent = v.error; return; }
        const ul = document.createElement('ul');
        for (const p of v.playbook.plays) ul.append(Object.assign(document.createElement('li'), { textContent: `${p.wristband ?? '–'} ${playCall(p)}` }));
        detail.replaceChildren(
          Object.assign(document.createElement('h3'), { textContent: `${c.sha.slice(0, 7)} – ${v.playbook.plays.length} ${t('history.plays')}` }),
          ul,
          btn(t('history.restore'), () => void guard(async () => {
            if (!confirm(t('history.confirmRestore'))) return;
            const r = await session.restore(c.sha);
            await load();
            status.textContent = r.status === 'restored' ? `Restored ${c.sha.slice(0, 7)} as a new version.` : 'That version is already the current one.';
          })),
        );
      })),
    );
    return li;
  }

  const tag = document.createElement('input');
  tag.type = 'text'; tag.placeholder = t('history.tagName'); tag.dataset.ctl = 'tag';
  root.append(
    btn(t('history.load'), () => void guard(load)),
    status,
    list, detail,
    tag,
    btn(t('history.tag'), () => void guard(async () => {
      await session.tagLatest(tag.value.trim());
      status.textContent = `Tagged the latest version as ${tag.value.trim()}.`;
    })),
  );
  if (session.conn) void guard(load);
  return root;
}
