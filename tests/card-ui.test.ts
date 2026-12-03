// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { createPlay } from '../src/core/play';
import { emptyPlaybook } from '../src/core/playbook';
import { renderPlayCard } from '../src/ui/card';

const mk = (id: string, text: string, extra: object = {}) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), ...extra };
};

test('the play card carries everything the spec lists', () => {
  const play = mk('p001', 'Deuce Right – Mesh', { wristband: 21, category: 'man', coachingPoints: 'Rub the corner.', weakVs: ['zone'] });
  const pb = { ...emptyPlaybook(), plays: [play], log: [{ playId: 'p001', down: 1, distance: 10, result: 'complete' as const, yards: 8 }] };
  const card = renderPlayCard(play, pb).textContent!;
  for (const s of ['21', 'Deuce Right – Mesh', 'man', 'Rub the corner.', 'zone', 'Z (S1): corner', 'Scramble', 'C sit', '1 calls, 100% complete']) {
    expect(card).toContain(s);
  }
  expect(card).toContain('Corner, then the open crosser');
});
