import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { THEME_KEY, useTheme } from '@/hooks/useTheme';

/** A controllable stand-in for matchMedia('(prefers-color-scheme: dark)'). */
function mockSystemDark(initial: boolean) {
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const mql = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => listeners.delete(fn),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mql));
  return {
    set(dark: boolean) {
      mql.matches = dark;
      listeners.forEach((fn) => fn({ matches: dark } as MediaQueryListEvent));
    },
    listenerCount: () => listeners.size,
  };
}

const isDark = () => document.documentElement.classList.contains('dark');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});
afterEach(() => vi.unstubAllGlobals());

test('defaults to system and follows prefers-color-scheme', () => {
  mockSystemDark(true);
  const { result } = renderHook(() => useTheme());
  expect(result.current.theme).toBe('system');
  expect(result.current.resolvedTheme).toBe('dark');
  expect(isDark()).toBe(true);
});

test('in system mode reacts when the OS preference changes', () => {
  const sys = mockSystemDark(false);
  const { result } = renderHook(() => useTheme());
  expect(result.current.resolvedTheme).toBe('light');
  expect(isDark()).toBe(false);
  act(() => sys.set(true));
  expect(result.current.resolvedTheme).toBe('dark');
  expect(isDark()).toBe(true);
});

test('setTheme persists the choice and overrides the OS preference', () => {
  const sys = mockSystemDark(true);
  const { result } = renderHook(() => useTheme());
  act(() => result.current.setTheme('light'));
  expect(localStorage.getItem(THEME_KEY)).toBe('light');
  expect(result.current.theme).toBe('light');
  expect(result.current.resolvedTheme).toBe('light');
  expect(isDark()).toBe(false);
  act(() => sys.set(true));
  expect(result.current.resolvedTheme).toBe('light');
  act(() => result.current.setTheme('dark'));
  expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  expect(isDark()).toBe(true);
});

test('reads a stored theme and ignores garbage', () => {
  mockSystemDark(false);
  localStorage.setItem(THEME_KEY, 'dark');
  expect(renderHook(() => useTheme()).result.current.theme).toBe('dark');
  expect(isDark()).toBe(true);
  localStorage.setItem(THEME_KEY, 'purple');
  expect(renderHook(() => useTheme()).result.current.theme).toBe('system');
});

test('switching back to system stores it and follows the OS again', () => {
  mockSystemDark(true);
  localStorage.setItem(THEME_KEY, 'light');
  const { result } = renderHook(() => useTheme());
  expect(isDark()).toBe(false);
  act(() => result.current.setTheme('system'));
  expect(localStorage.getItem(THEME_KEY)).toBe('system');
  expect(result.current.resolvedTheme).toBe('dark');
  expect(isDark()).toBe(true);
});

test('removes its media-query listener on unmount', () => {
  const sys = mockSystemDark(false);
  const { unmount } = renderHook(() => useTheme());
  expect(sys.listenerCount()).toBeGreaterThan(0);
  unmount();
  expect(sys.listenerCount()).toBe(0);
});
