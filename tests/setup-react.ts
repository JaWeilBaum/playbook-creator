import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Unmount rendered trees between tests (vitest globals are off, so RTL can't do it itself).
afterEach(() => cleanup());

// jsdom lacks a few browser APIs that Radix (menus, tooltips) and useIsMobile use.
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

// A light-mode matchMedia by default; tests can stub their own. Reset after each test.
beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  })));
});
afterEach(() => vi.unstubAllGlobals());
