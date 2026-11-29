import { t, type TextKey } from '../i18n/en';
import type { ScreenId } from '../router';

export function renderStub(id: ScreenId): HTMLElement {
  const el = document.createElement('section');
  const h = document.createElement('h2');
  h.textContent = t(`nav.${id}` as TextKey);
  const p = document.createElement('p');
  p.textContent = t('stub.comingSoon');
  el.append(h, p);
  return el;
}
