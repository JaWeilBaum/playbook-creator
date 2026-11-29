import { expect, test } from 'vitest';
import { parseRoute } from '../src/router';

test('parses known routes', () => {
  expect(parseRoute('#/defense')).toBe('defense');
  expect(parseRoute('#/history')).toBe('history');
});

test('empty and unknown routes fall back to designer', () => {
  expect(parseRoute('')).toBe('designer');
  expect(parseRoute('#/nope')).toBe('designer');
});
