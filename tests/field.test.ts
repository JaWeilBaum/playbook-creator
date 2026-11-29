import { expect, test } from 'vitest';
import { fieldBounds, noRunZones } from '../src/core/field';

test('noRunZones at midfield', () => {
  expect(noRunZones(25)).toEqual({ attacked: [20, 25], own: [-25, -20] });
});

test('noRunZones follows the ball spot', () => {
  expect(noRunZones(8)).toEqual({ attacked: [3, 8], own: [-42, -37] });
});

test('fieldBounds covers both end zones', () => {
  expect(fieldBounds(25)).toEqual({ yMin: -35, yMax: 35, halfWidth: 12.5 });
  expect(fieldBounds(8)).toEqual({ yMin: -52, yMax: 18, halfWidth: 12.5 });
});
