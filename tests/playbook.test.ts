import { describe, expect, test } from 'vitest';
import { canonical, emptyPlaybook, parsePlaybook, serializePlaybook } from '../src/core/playbook';
import type { Play, Playbook, SavedFormation } from '../src/types';

const play = (id: string, over: Partial<Play> = {}): Play => ({
  id, name: `Play ${id}`, formation: 'Deuce', strength: 'R', source: { kind: 'custom' },
  tags: [], assignments: [], exchanges: [], launch: 'Quick',
  read: { preSnap: '', progression: [] }, category: '', situations: [], beats: [], weakVs: [], coachingPoints: '',
  ...over,
});

describe('serializePlaybook', () => {
  test('is stable: serialize → parse → serialize gives identical text', () => {
    const pb: Playbook = { ...emptyPlaybook(), plays: [play('b'), play('a')] };
    const once = serializePlaybook(pb);
    const parsed = parsePlaybook(once);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(serializePlaybook(parsed.playbook)).toBe(once);
  });

  test('sorts plays by id and ends with a newline, 2-space indent', () => {
    const text = serializePlaybook({ ...emptyPlaybook(), plays: [play('b'), play('a')] });
    expect(text.indexOf('"id": "a"')).toBeLessThan(text.indexOf('"id": "b"'));
    expect(text.endsWith('}\n')).toBe(true);
  });

  test('serializes with schemaVersion 2', () => {
    const text = serializePlaybook(emptyPlaybook());
    expect(text).toContain('\n  "schemaVersion": 2');
  });

  test('key order is fixed regardless of insertion order', () => {
    const a = play('a');
    const shuffled = Object.fromEntries(Object.entries(a).reverse()) as unknown as Play;
    const pb1: Playbook = { ...emptyPlaybook(), plays: [a] };
    const pb2: Playbook = { ...emptyPlaybook(), plays: [shuffled] };
    expect(serializePlaybook(pb2)).toBe(serializePlaybook(pb1));
    expect(serializePlaybook(pb1).indexOf('"id"')).toBeLessThan(serializePlaybook(pb1).indexOf('"name"'));
  });

  test('orders formations after plays, and end, carrier, path after custom', () => {
    const text = JSON.stringify(canonical({
      log: [], defense: [], formations: [], plays: [], schemaVersion: 2,
      note: '', path: [], carrier: 'X', end: 'route', custom: [],
    }));
    expect(Object.keys(JSON.parse(text))).toEqual([
      'schemaVersion', 'plays', 'formations', 'defense', 'log', 'custom', 'end', 'carrier', 'path', 'note',
    ]);
  });

  test('rounds coordinates to 0.1 yd and never writes -0', () => {
    const p = play('a', { assignments: [{ player: 'X', custom: [{ x: 1.2345, y: -0.01 }] }] });
    const text = serializePlaybook({ ...emptyPlaybook(), plays: [p] });
    expect(text).toContain('"x": 1.2');
    expect(text).not.toContain('-0,');
    expect(text).not.toContain('-0\n');
  });

  test('does not mutate its input', () => {
    const pb: Playbook = { ...emptyPlaybook(), plays: [play('b'), play('a')] };
    serializePlaybook(pb);
    expect(pb.plays.map((p) => p.id)).toEqual(['b', 'a']);
  });
});

describe('parsePlaybook', () => {
  test('accepts an empty playbook', () => {
    expect(parsePlaybook(serializePlaybook(emptyPlaybook())).ok).toBe(true);
  });
  test('rejects invalid JSON', () => {
    const r = parsePlaybook('{nope');
    expect(r.ok).toBe(false);
  });
  test('rejects a wrong structure', () => {
    expect(parsePlaybook('{"schemaVersion":1,"plays":"x"}').ok).toBe(false);
    expect(parsePlaybook('[]').ok).toBe(false);
  });
  test('rejects duplicate play ids', () => {
    const text = JSON.stringify({ ...emptyPlaybook(), plays: [play('a'), play('a')] });
    expect(parsePlaybook(text).ok).toBe(false);
  });
  test('emptyPlaybook is version 2', () => {
    expect(emptyPlaybook().schemaVersion).toBe(2);
  });
  test('parses a version 1 file and upgrades it to 2', () => {
    const plays = [play('a'), play('b', { name: 'Other' })];
    const r = parsePlaybook(JSON.stringify({ ...emptyPlaybook(), schemaVersion: 1, plays }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.playbook.schemaVersion).toBe(2);
      expect(r.playbook.plays).toEqual(plays);
    }
  });
  test('opens version 3 read-only', () => {
    const r = parsePlaybook(JSON.stringify({ ...emptyPlaybook(), schemaVersion: 3 }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.readOnly).toBe(true);
      expect(r.error).toMatch(/newer/i);
    }
  });
});

describe('saved formations in the file', () => {
  const players = {
    Q: { x: 0, y: -4 }, C: { x: 0, y: 0 }, X: { x: -11, y: 0 }, Y: { x: 5, y: 0 }, Z: { x: 11, y: 0 },
  };
  const saved = (name: string): SavedFormation => ({ name, players });
  const concept = { kind: 'concept', conceptId: 'x' } as unknown as Play['source'];
  const parse = (over: Partial<Playbook>) => parsePlaybook(JSON.stringify({ ...emptyPlaybook(), ...over }));
  const errorOf = (over: Partial<Playbook>): string | null => {
    const r = parse(over);
    return r.ok ? null : r.error;
  };

  test('accepts valid saved formations and plays that use them', () => {
    expect(errorOf({
      formations: [saved('Empty'), saved('Spread')],
      plays: [play('a', { formation: 'Empty', source: concept }), play('b', { source: concept })],
    })).toBeNull();
  });
  test('rejects formations that is not a list', () => {
    expect(errorOf({ formations: {} as unknown as SavedFormation[] })).not.toBeNull();
  });
  test('rejects a formation with a missing or non-numeric player', () => {
    const { Z: _z, ...four } = players;
    expect(errorOf({ formations: [{ name: 'Empty', players: four } as unknown as SavedFormation] })).not.toBeNull();
    const bad = { ...players, Y: { x: '5', y: 0 } } as unknown as SavedFormation['players'];
    expect(errorOf({ formations: [{ name: 'Empty', players: bad }] })).not.toBeNull();
  });
  test('rejects a formation with a bad or reserved name', () => {
    expect(errorOf({ formations: [saved('empty wide')] })).not.toBeNull();
    expect(errorOf({ formations: [saved('Deuce')] })).not.toBeNull();
    expect(errorOf({ formations: [{ players } as unknown as SavedFormation] })).not.toBeNull();
  });
  test('rejects duplicate formation names, case-insensitive', () => {
    expect(errorOf({ formations: [saved('Empty'), saved('EMPTY')] })).not.toBeNull();
  });
  test('rejects a concept play on an unknown formation', () => {
    expect(errorOf({ plays: [play('a', { formation: 'Empty', source: concept })] }))
      .toBe('Play a uses an unknown formation: Empty');
  });
  test('treats a play with a missing source as not drawn', () => {
    const p = { ...play('a', { formation: 'Empty' }), source: undefined } as unknown as Play;
    expect(errorOf({ plays: [p] })).toBe('Play a uses an unknown formation: Empty');
  });
  test('accepts a drawn play on an unknown formation', () => {
    expect(errorOf({ plays: [play('a', { formation: 'Empty', source: { kind: 'custom' } })] })).toBeNull();
  });
});
