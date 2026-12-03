import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import script from '../public/theme-init.js?raw';
import html from '../index.html?raw';
import { THEME_KEY } from '@/hooks/useTheme';

// public/theme-init.js runs as a classic script before the app; run its text the same way.
const run = () => new Function(script)();
const systemDark = (dark: boolean) => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: dark })));
const isDark = () => document.documentElement.classList.contains('dark');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});
afterEach(() => vi.unstubAllGlobals());

test('no stored theme follows the OS preference', () => {
  systemDark(true);
  run();
  expect(isDark()).toBe(true);
  document.documentElement.classList.remove('dark');
  systemDark(false);
  run();
  expect(isDark()).toBe(false);
});

test('a stored light or dark theme wins over the OS', () => {
  systemDark(true);
  localStorage.setItem(THEME_KEY, 'light');
  run();
  expect(isDark()).toBe(false);
  systemDark(false);
  localStorage.setItem(THEME_KEY, 'dark');
  run();
  expect(isDark()).toBe(true);
});

test('stored "system" follows the OS', () => {
  systemDark(true);
  localStorage.setItem(THEME_KEY, 'system');
  run();
  expect(isDark()).toBe(true);
});

test('index.html loads it as an external script before the app module (CSP: no inline script)', () => {
  const init = html.indexOf('<script src="./theme-init.js"></script>');
  const app = html.indexOf('<script type="module"');
  expect(init).toBeGreaterThan(-1);
  expect(init).toBeLessThan(app);
  expect(html.slice(0, html.indexOf('</head>'))).toContain('theme-init.js');
  expect(html).not.toMatch(/<script>(?!<\/script>)/);
});
