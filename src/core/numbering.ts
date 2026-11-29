import type { Id, Players, Side } from '../types';

export type ReceiverLabels = Partial<Record<'X' | 'Y' | 'Z', string>>;

/**
 * S1.. = strength side, B1.. = backside, numbered by |x| from largest to smallest.
 * Ties: the player nearer the line (larger y) is first. Backfield players count
 * on the side of their x; a receiver at x = 0 joins the strength side.
 * Pass the set alignment (before motion): motion never changes numbers.
 */
export function numberReceivers(players: Players, strength: Side): ReceiverLabels {
  const strong: Id[] = [];
  const back: Id[] = [];
  for (const id of ['X', 'Y', 'Z'] as const) {
    const x = players[id].x;
    const onStrength = x === 0 || (strength === 'R' ? x > 0 : x < 0);
    (onStrength ? strong : back).push(id);
  }
  const order = (a: Id, b: Id): number =>
    Math.abs(players[b].x) - Math.abs(players[a].x) || players[b].y - players[a].y;

  const out: ReceiverLabels = {};
  strong.sort(order).forEach((id, i) => (out[id as 'X'] = `S${i + 1}`));
  back.sort(order).forEach((id, i) => (out[id as 'X'] = `B${i + 1}`));
  return out;
}
