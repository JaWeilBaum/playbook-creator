/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { printView } from '@/components/print/printView';

const root = () => document.getElementById('print-root');

afterEach(() => {
  window.dispatchEvent(new Event('afterprint'));
  document.documentElement.classList.remove('dark');
});

test('renders the view into #print-root before printing and clears it after printing', () => {
  let seen = '';
  vi.stubGlobal('print', vi.fn(() => { seen = root()?.textContent ?? ''; }));
  printView(<p>Card 21</p>);
  expect(window.print).toHaveBeenCalledOnce();
  expect(seen).toBe('Card 21');
  expect(root()).toHaveTextContent('Card 21');
  expect(root()!.parentElement).toBe(document.body);

  window.dispatchEvent(new Event('afterprint'));
  expect(root()).toBeNull();
});

test('a second print replaces the first view instead of adding to it', () => {
  vi.stubGlobal('print', vi.fn());
  printView(<p>First</p>);
  printView(<p>Second</p>);
  expect(document.querySelectorAll('#print-root')).toHaveLength(1);
  expect(root()).toHaveTextContent('Second');
  window.dispatchEvent(new Event('afterprint'));
  expect(root()).toBeNull();
});

test('the print root is marked light even when the app is dark', () => {
  vi.stubGlobal('print', vi.fn());
  document.documentElement.classList.add('dark');
  printView(<p>Card</p>);
  expect(root()).toHaveClass('light');
});

// Read from disk: vitest blanks CSS imports unless CSS processing is on.
const css = readFileSync(`${process.cwd()}/src/index.css`, 'utf8');
const printCss = css.slice(css.indexOf('/* Print root'));

test('only the print root prints, on white paper with light colours', () => {
  expect(printCss).toMatch(/#print-root\s*{\s*display:\s*none/);
  expect(printCss).toMatch(/body > :not\(#print-root\)\s*{\s*display:\s*none !important/);
  expect(printCss).toMatch(/color-scheme:\s*light/);
  expect(printCss).toMatch(/background:\s*#fff/);
});

test('dark utilities do not apply inside the print root', () => {
  expect(css).toContain('@custom-variant dark (&:where(.dark, .dark *):not(:where(.light, .light *)))');
});

test('the old stylesheets are gone; index.css is the only one', () => {
  for (const f of ['style.css', 'legacy.css']) expect(existsSync(`${process.cwd()}/src/${f}`)).toBe(false);
});
