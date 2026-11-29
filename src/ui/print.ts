/**
 * Print arbitrary nodes through a dedicated root: the stylesheet hides the app
 * while printing. `pageCss` sets the paper size (an @page rule).
 */
export function printNodes(nodes: HTMLElement[], pageCss: string): void {
  const root = document.createElement('div');
  root.id = 'print-root';
  root.append(...nodes);
  const style = document.createElement('style');
  style.textContent = pageCss;
  document.body.append(root, style);
  const cleanup = () => { root.remove(); style.remove(); window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  window.print();
}
