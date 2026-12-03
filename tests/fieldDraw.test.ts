import { describe, expect, test } from 'vitest';
import {
  defenderTriangle, exchangeLabel, exchangeText, fieldView, pathD, routeEnd, screenToField, starAt, yardLines, zigzag,
} from '../src/core/fieldDraw';

describe('screenToField', () => {
  test('applies the inverse screen matrix and flips y back to field yards', () => {
    // identity: screen (3, -10) is svg (3, -10) = field (3, 10)
    expect(screenToField({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, 3, -10)).toEqual({ x: 3, y: 10 });
  });
  test('scale and offset', () => {
    // 1 px = 0.1 yd, svg origin at screen (200, 300)
    const inv = { a: 0.1, b: 0, c: 0, d: 0.1, e: -20, f: -30 };
    expect(screenToField(inv, 250, 200)).toEqual({ x: 5, y: 10 });
  });
});

describe('pathD', () => {
  test('draws field y at -y', () => {
    expect(pathD([{ x: 0, y: 0 }, { x: 2, y: 5 }, { x: -1, y: 7 }])).toBe('M0 0 L2 -5 L-1 -7');
  });
  test('a single point is just a move', () => {
    expect(pathD([{ x: 1, y: 1 }])).toBe('M1 -1');
  });
});

describe('zigzag', () => {
  test('keeps the corners and wobbles sideways once per yard', () => {
    const out = zigzag([{ x: 0, y: 0 }, { x: 0, y: 4 }]);
    expect(out).toHaveLength(5);
    expect(out[0]).toEqual({ x: 0, y: 0 });
    expect(out[4]).toEqual({ x: 0, y: 4 });
    // straight up: the normal points left (-x), alternating
    expect(out[1]).toEqual({ x: -0.4, y: 1 });
    expect(out[2]).toEqual({ x: 0.4, y: 2 });
    expect(out[3]).toEqual({ x: -0.4, y: 3 });
  });
  test('a short segment has no wobble', () => {
    expect(zigzag([{ x: 0, y: 0 }, { x: 0.3, y: 0 }])).toEqual([{ x: 0, y: 0 }, { x: 0.3, y: 0 }]);
  });
});

describe('routeEnd', () => {
  test('arrow: a triangle whose tip is the last point (svg coords)', () => {
    const e = routeEnd([{ x: 0, y: 0 }, { x: 0, y: 5 }], 'arrow');
    expect(e?.kind).toBe('arrow');
    const pts = (e as { points: string }).points.split(' ').map((p) => p.split(',').map(Number));
    expect(pts[0]).toEqual([0, -5]);
    expect(pts[1]![1]).toBeCloseTo(-3.9);
    expect(pts[2]![1]).toBeCloseTo(-3.9);
    expect(Math.abs(pts[1]![0]!)).toBeCloseTo(0.55);
  });
  test('stop: a cross bar through the last point', () => {
    const e = routeEnd([{ x: 0, y: 0 }, { x: 0, y: 5 }], 'stop');
    expect(e?.kind).toBe('stop');
    const s = e as { x1: number; y1: number; x2: number; y2: number };
    expect(s.y1).toBeCloseTo(-5);
    expect(s.y2).toBeCloseTo(-5);
    expect(Math.abs(s.x1 - s.x2)).toBeCloseTo(1.6);
  });
  test('no end for a single point', () => {
    expect(routeEnd([{ x: 0, y: 0 }], 'arrow')).toBeUndefined();
  });
});

test('exchange label and text', () => {
  expect(exchangeLabel('handoff')).toBe('H');
  expect(exchangeLabel('backward')).toBe('B');
  expect(exchangeLabel('forward')).toBe('F');
  expect(exchangeLabel('fake')).toBe('K');
  expect(exchangeLabel('other')).toBe('?');
  expect(exchangeText({ type: 'handoff', from: 'Q', to: 'C', order: 1 })).toBe('1. Handoff Q → C');
  expect(exchangeText({ type: 'fake', from: 'Q', to: null, order: 2 })).toBe('2. Fake Q');
});

test('fieldView shows 9 yd behind to 24 yd downfield', () => {
  expect(fieldView(25)).toEqual({ x: -12.5, y: -24, width: 25, height: 33, viewBox: '-12.5 -24 25 33' });
  // near the goal: the end zone limits the top
  expect(fieldView(5).y).toBe(-15);
});

test('yardLines: 5-yd marks from the attacked goal line, midfield thicker', () => {
  const lines = yardLines(25);
  expect(lines).toHaveLength(9);
  expect(lines[0]).toEqual({ y: 20, width: 0.08 });
  expect(lines[4]).toEqual({ y: 0, width: 0.2 });
});

test('starAt sits beside the route end, left of it near the right sideline', () => {
  expect(starAt({ x: 0, y: 10 })).toEqual({ x: 1, y: -10.6 });
  expect(starAt({ x: 10, y: 10 })).toEqual({ x: 6.8, y: -10.6 });
});

test('defenderTriangle points down at the defender spot', () => {
  expect(defenderTriangle({ x: 0, y: 5 })).toBe('-1,-5.8 1,-5.8 0,-4');
});
