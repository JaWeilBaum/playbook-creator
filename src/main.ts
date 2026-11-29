import { t, type TextKey } from './i18n/en';
import { parseRoute, SCREENS, type ScreenId } from './router';
import { renderDesigner } from './ui/designer';
import { renderStub } from './ui/screens';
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
  root.replaceChildren(nav, screenFor(current));
}

function screenFor(id: ScreenId): HTMLElement {
  return id === 'designer' ? renderDesigner() : renderStub(id);
}

window.addEventListener('hashchange', render);
render();
