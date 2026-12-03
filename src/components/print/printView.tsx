import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

let current: { el: HTMLElement; root: Root; done: () => void } | undefined;

function clear(): void {
  if (!current) return;
  const { el, root, done } = current;
  current = undefined;
  window.removeEventListener('afterprint', done);
  root.unmount();
  el.remove();
}

/**
 * Print a React view: renders it into `#print-root` (a direct child of <body>; the
 * print CSS in index.css hides everything else and keeps it light), opens the
 * browser's print dialog, and removes the view again on `afterprint`.
 * The view sets its own paper size with a <PageStyle>.
 */
export function printView(node: ReactNode): void {
  clear();
  const el = document.createElement('div');
  el.id = 'print-root';
  // `light` switches off the `dark:` variant inside the view (see @custom-variant in index.css).
  el.className = 'light';
  document.body.append(el);
  const root = createRoot(el);
  const done = () => clear();
  current = { el, root, done };
  flushSync(() => root.render(node));
  window.addEventListener('afterprint', done);
  window.print();
}

/** The @page rule for a print view: paper size and margin. */
export function PageStyle({ size, margin }: { size: string; margin: string }) {
  return <style>{`@page { size: ${size}; margin: ${margin} }`}</style>;
}
