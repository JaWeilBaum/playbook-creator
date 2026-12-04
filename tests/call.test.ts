import { afterEach, describe, expect, test } from 'vitest';
import { formatCall, parseCall, spokenWords } from '../src/core/call';
import { setSavedFormations } from '../src/core/formation';

describe('parseCall', () => {
  test('Deuce Right – Mesh', () => {
    expect(parseCall('Deuce Right – Mesh')).toEqual({
      ok: true,
      call: { formation: 'Deuce', strength: 'R', source: { kind: 'concept', id: 'mesh' }, tags: [] },
    });
  });
  test('Trips Left – Jet – Flood – C Wheel (motion, concept, tag)', () => {
    const r = parseCall('Trips Left – Jet – Flood – C Wheel');
    expect(r).toEqual({
      ok: true,
      call: {
        formation: 'Trips', strength: 'L', motion: { type: 'Jet', player: 'Y' },
        source: { kind: 'concept', id: 'flood' }, tags: [{ player: 'C', routeId: 'wheel' }],
      },
    });
  });
  test('Bunch Right – 6-2-9 (digits are not split)', () => {
    expect(parseCall('Bunch Right – 6-2-9')).toMatchObject({
      ok: true, call: { source: { kind: 'digits', x: 6, y: 2, z: 9 } },
    });
  });
  test('tempo, modifier, plain hyphens and any case', () => {
    const r = parseCall('go - deuce tight right - x zip - smash');
    expect(r).toMatchObject({
      ok: true,
      call: { tempo: 'Go', formation: 'Deuce', modifier: 'Tight', strength: 'R', motion: { type: 'Zip', player: 'X' }, source: { id: 'smash' } },
    });
  });
  test.each([
    ['Nope Right – Mesh', /formation/i],
    ['Deuce – Mesh', /right or left/i],
    ['Bunch Tight Right – Mesh', /not allowed/i],
    ['Deuce Right – Nonsense', /nonsense/i],
    ['Deuce Right', /play/i],
    ['Deuce Right – Mesh – Stick', /one play/i],
    ['Deuce Right – 6-2-10', /./],
    ['', /./],
  ])('rejects %j', (text, msg) => {
    const r = parseCall(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });
});

describe('formatCall', () => {
  test('round-trips parsed calls', () => {
    for (const text of ['Deuce Right – Mesh', 'Trips Left – Jet – Flood – C Wheel', 'Bunch Right – 6-2-9', 'Go – Deuce Tight Right – X Zip – Smash']) {
      const r = parseCall(text);
      expect(r.ok).toBe(true);
      if (r.ok) expect(formatCall(r.call)).toBe(text);
    }
  });
});

describe('spokenWords', () => {
  test('counts words; digits count one each', () => {
    expect(spokenWords('Deuce Right – Mesh')).toBe(3);
    expect(spokenWords('Trips Left – Jet – Flood – C Wheel')).toBe(6);
    expect(spokenWords('Bunch Right – 6-2-9')).toBe(5);
    expect(spokenWords('Go – Deuce Tight Right – X Zip – Smash – C Wheel')).toBe(9);
  });
});

describe('run calls', () => {
  test.each([
    ['Gun Right – Toss', { kind: 'run', id: 'toss' }],
    ['Deuce Right – Jet Pass', { kind: 'run', id: 'jetpass' }],
    ['Gun Right – QB Return', { kind: 'run', id: 'qbreturn' }],
    ['Bunch Right – Flea Flicker', { kind: 'run', id: 'fleaflicker' }],
  ])('parses %s', (text, source) => {
    expect(parseCall(text)).toMatchObject({ ok: true, call: { source } });
  });
  test('a lone "Jet" is the Jet run; with another play it is the motion', () => {
    expect(parseCall('Deuce Right – Jet')).toMatchObject({ ok: true, call: { source: { kind: 'run', id: 'jet' }, motion: { type: 'Jet', player: 'Y' } } });
    expect(parseCall('Deuce Right – Jet – Reverse')).toMatchObject({ ok: true, call: { source: { id: 'reverse' }, motion: { type: 'Jet' } } });
    expect(parseCall('Trips Left – Jet – Flood')).toMatchObject({ ok: true, call: { source: { kind: 'concept', id: 'flood' } } });
  });
  test('formats run calls and leaves out the Jet that the name already implies', () => {
    for (const text of ['Gun Right – Toss', 'Deuce Right – Jet', 'Deuce Right – Jet Pass', 'Deuce Right – Jet – Reverse', 'Gun Right – QB Return']) {
      const r = parseCall(text);
      expect(r.ok).toBe(true);
      if (r.ok) expect(formatCall(r.call)).toBe(text);
    }
  });
});

describe('saved formations in calls', () => {
  afterEach(() => setSavedFormations(undefined));
  const empty = {
    name: 'Empty',
    players: { Q: { x: 0, y: -4 }, C: { x: 0, y: 0 }, X: { x: -12, y: 0 }, Y: { x: 6, y: 0 }, Z: { x: 12, y: 0 } },
  };

  test('parses "Empty Right – Mesh" when Empty is saved', () => {
    setSavedFormations([empty]);
    expect(parseCall('Empty Right – Mesh')).toEqual({
      ok: true,
      call: { formation: 'Empty', strength: 'R', source: { kind: 'concept', id: 'mesh' }, tags: [] },
    });
  });

  test('rejects "Empty Wide Right – Mesh"', () => {
    setSavedFormations([empty]);
    const r = parseCall('Empty Wide Right – Mesh');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/not allowed/i);
  });
});
