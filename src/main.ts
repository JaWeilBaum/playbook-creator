import { t, type TextKey } from './i18n/en';
import { parseRoute, SCREENS, type ScreenId } from './router';
import { renderDesigner } from './ui/designer';
import { session } from './state/app';
import { renderDefense } from './ui/defense';
import { renderHistory } from './ui/history';
import { renderWristband } from './ui/wristband';
import { renderPlaybook } from './ui/playbook';
import { renderScout } from './ui/scout';
import { renderSettings } from './ui/settings';
import { renderStub } from './ui/screens';
import './index.css';
import './legacy.css';
import './style.css';

const root = document.getElementById('app')!;

function render(): void {
  const current = parseRoute(location.hash);
  const nav = document.createElement('nav');
  for (const id of SCREENS) {
    const a = document.createElement('a');
    a.href = `#/${id}`;
    a.textContent = t(`nav.${id}` as TextKey);
    if (id === current) a.setAttribute('aria-current', 'page');
    nav.append(a);
  }
  const indicator = document.createElement('span');
  indicator.className = 'indicator';
  indicator.textContent = session.readOnly ? t('status.readOnly') : session.dirty ? t('status.unsaved') : '';
  nav.append(indicator);
  root.replaceChildren(nav, screenFor(current));
}

function screenFor(id: ScreenId): HTMLElement {
  if (id === 'designer') return renderDesigner(session);
  if (id === 'scout') return renderScout(session);
  if (id === 'defense') return renderDefense(session);
  if (id === 'history') return renderHistory(session);
  if (id === 'wristband') return renderWristband(session);
  if (id === 'playbook') return renderPlaybook(session);
  if (id === 'settings') return renderSettings(session);
  return renderStub(id);
}

window.addEventListener('hashchange', render);
session.subscribe(() => {
  const el = document.querySelector('.indicator');
  if (el) el.textContent = session.readOnly ? t('status.readOnly') : session.dirty ? t('status.unsaved') : '';
});
render();
