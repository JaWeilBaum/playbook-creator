// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { renderDesigner } from '../src/ui/designer';

const playerX = (root: HTMLElement, id: string): number =>
  Number(root.querySelector(`[data-player="${id}"] circle`)!.getAttribute('cx'));

test('renders the five players with letters', () => {
  const root = renderDesigner();
  for (const id of ['Q', 'C', 'X', 'Y', 'Z']) {
    expect(root.querySelector(`[data-player="${id}"] text`)!.textContent).toBe(id);
  }
  expect(root.querySelector('.numbers')!.textContent).toContain('Z = S1');
});

test('switching strength to Left mirrors the field and numbers', () => {
  const root = renderDesigner();
  expect(playerX(root, 'Z')).toBe(11);
  const [, strength] = root.querySelectorAll('select');
  strength!.value = 'L';
  strength!.dispatchEvent(new Event('change'));
  expect(playerX(root, 'Z')).toBe(-11);
});

test('modifier select is disabled for formations without modifiers', () => {
  const root = renderDesigner();
  const [formation, , modifier] = root.querySelectorAll('select');
  expect(modifier!.disabled).toBe(false);
  formation!.value = 'Bunch';
  formation!.dispatchEvent(new Event('change'));
  expect(root.querySelectorAll('select')[2]!.disabled).toBe(true);
});

test('ball spot moves the no-run zone', () => {
  const root = renderDesigner();
  const zoneTop = () => root.querySelector('svg')!.querySelectorAll('rect')[3]!.getAttribute('y');
  expect(zoneTop()).toBe('-25');
  const spot = root.querySelectorAll('input')[1]!;
  spot.value = '8';
  spot.dispatchEvent(new Event('input'));
  expect(zoneTop()).toBe('-8');
});
