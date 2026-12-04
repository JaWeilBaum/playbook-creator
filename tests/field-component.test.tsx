import { fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Field } from '@/components/field/Field';
import { pathD, zigzag } from '@/core/fieldDraw';
import type { PlayGeometry } from '@/core/geometry';
import type { DefPlayer, Id, Players } from '@/types';

const players: Players = {
  Q: { x: 0, y: -5 }, C: { x: 0, y: 0 }, X: { x: -10, y: 0 }, Y: { x: 5, y: 0 }, Z: { x: 10, y: 0 },
};

const geometry: PlayGeometry = {
  players,
  motion: { player: 'Y', path: [{ x: 5, y: 0 }, { x: 3, y: -1 }] },
  routes: {
    Q: { points: [{ x: 0, y: -5 }, { x: 2, y: -3 }], end: 'stop', custom: false, carrier: false },
    C: { points: [{ x: 0, y: 0 }, { x: 0, y: 4 }], end: 'arrow', custom: false, carrier: true },
    X: { points: [{ x: -10, y: 0 }, { x: -10, y: 10 }, { x: -6, y: 12 }], end: 'arrow', custom: false, carrier: false },
    Y: {
      points: [{ x: 3, y: 0 }, { x: 3, y: 6 }], end: 'arrow', custom: false, carrier: false,
      branches: [{ label: 'man', points: [{ x: 3, y: 6 }, { x: 0, y: 9 }] }, { label: 'zone', points: [{ x: 3, y: 6 }, { x: 3, y: 5 }] }],
    },
    Z: { points: [{ x: 10, y: 0 }, { x: 10, y: 8 }], end: 'stop', custom: true, carrier: false },
  },
  exchanges: [{ type: 'handoff', from: 'Q', to: 'C', at: { x: 0, y: -3 }, order: 1 }],
};

const defenders: DefPlayer[] = [
  { label: 'R', at: { x: 0, y: 7 }, job: 'blitz' },
  { label: 'M', at: { x: -9, y: 5 }, job: 'man', manTarget: 'X' },
  { label: 'S', at: { x: 0, y: 15 }, job: 'zone', zone: [{ x: -5, y: 10 }, { x: 5, y: 20 }] },
];

const ids: Id[] = ['Q', 'C', 'X', 'Y', 'Z'];

/** jsdom has no layout: give the svg an identity screen matrix (client px = svg units). */
function identityCtm(svg: SVGSVGElement) {
  const inv = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  (svg as unknown as { getScreenCTM: () => unknown }).getScreenCTM = () => ({ inverse: () => inv });
}

beforeEach(() => {
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

describe('<Field> drawing', () => {
  test('an svg in yard units showing the play window', () => {
    const { container } = render(<Field players={players} d={25} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('-12.5 -24 25 33');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Field diagram');
  });

  test('turf, end zones, no-run zones and lines use the field tokens', () => {
    const { container } = render(<Field players={players} d={25} />);
    const fills = [...container.querySelectorAll('rect')].map((r) => r.getAttribute('fill'));
    expect(fills).toContain('var(--field-turf)');
    expect(fills.filter((f) => f === 'var(--field-endzone)')).toHaveLength(2);
    expect(fills).toContain('var(--field-no-run)');
    expect(fills).toContain('var(--field-no-run-own)');
    const strokes = [...container.querySelectorAll('line')].map((l) => l.getAttribute('stroke'));
    expect(strokes.filter((s) => s === 'var(--field-line)')).toHaveLength(9);
    expect(strokes.filter((s) => s === 'var(--field-goal-line)')).toHaveLength(2);
    const los = container.querySelector('[data-los]')!;
    expect(los.getAttribute('stroke')).toBe('var(--field-los)');
    expect(los.getAttribute('y1')).toBe('0');
  });

  test('five players in their colour, labelled in ink, at -y', () => {
    const { container } = render(<Field players={players} d={25} />);
    for (const id of ids) {
      const g = container.querySelector(`g[data-player="${id}"]`)!;
      const circle = g.querySelector('circle')!;
      expect(circle.getAttribute('fill')).toBe(`var(--player-${id.toLowerCase()})`);
      expect(circle.getAttribute('cx')).toBe(String(players[id].x));
      expect(circle.getAttribute('cy')).toBe(String(-players[id].y));
      expect(g.querySelector('text')!.textContent).toBe(id);
      expect(g.querySelector('text')!.getAttribute('fill')).toBe('var(--player-ink)');
    }
  });

  test('one solid route per player in its colour, plus dashed motion and branches', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} />);
    for (const id of ids) {
      const solid = [...container.querySelectorAll(`path[data-route="${id}"]`)].filter((p) => !p.getAttribute('stroke-dasharray'));
      expect(solid, id).toHaveLength(1);
      expect(solid[0]!.getAttribute('stroke')).toBe(`var(--player-${id.toLowerCase()})`);
    }
    expect(container.querySelector('path[data-route="X"]')!.getAttribute('d')).toBe('M-10 0 L-10 -10 L-6 -12');
    // Y: motion + 2 branches are dashed
    const dashedY = [...container.querySelectorAll('path[data-route="Y"]')].filter((p) => p.getAttribute('stroke-dasharray'));
    expect(dashedY).toHaveLength(3);
    expect(container.querySelector('[data-branch="man"]')!.textContent).toBe('man');
    expect(container.querySelector('[data-branch="zone"]')!.textContent).toBe('zone');
  });

  test('the ball carrier runs a zig-zag', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} />);
    expect(container.querySelector('path[data-route="C"]')!.getAttribute('d')).toBe(pathD(zigzag(geometry.routes.C!.points)));
    expect(pathD(zigzag(geometry.routes.C!.points))).not.toBe(pathD(geometry.routes.C!.points));
  });

  test('arrow and stop ends', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} />);
    expect(container.querySelectorAll('polygon[data-end="arrow"]')).toHaveLength(3); // C, X, Y
    expect(container.querySelectorAll('line[data-end="stop"]')).toHaveLength(2); // Q, Z
    expect(container.querySelector('polygon[data-end="arrow"]')!.getAttribute('fill')).toMatch(/^var\(--player-/);
  });

  test('exchanges show a letter and the exchange text', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} />);
    const g = container.querySelector('[data-exchange="1"]')!;
    expect(g.querySelector('text')!.textContent).toBe('H');
    expect(g.querySelector('title')!.textContent).toBe('1. Handoff Q → C');
  });

  test('progression stars numbered at the route ends', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} progression={['X', 'Z']} />);
    const s1 = container.querySelector('[data-star="1"]')!;
    expect(s1.textContent).toBe('★1');
    expect(s1.getAttribute('x')).toBe('-5');
    expect(s1.getAttribute('y')).toBe('-12.6');
    expect(s1.getAttribute('fill')).toBe('var(--field-star)');
    expect(container.querySelector('[data-star="2"]')!.textContent).toBe('★2');
  });

  test('defense: triangles with labels, zones as dashed boxes, man coverage as dotted lines', () => {
    const { container } = render(<Field players={players} d={25} defense={{ players: defenders, swap: [{ label: 'R', at: { x: 2, y: 2 }, job: 'spy' }] }} />);
    const defs = container.querySelectorAll('[data-defender]');
    expect(defs).toHaveLength(4);
    const r = container.querySelector('[data-defender="R"]:not([opacity="0.45"])')!;
    expect(r.querySelector('polygon')!.getAttribute('points')).toBe('-1,-7.8 1,-7.8 0,-6');
    expect(r.querySelector('polygon')!.getAttribute('fill')).toBe('var(--defense-blitz)');
    expect(r.querySelector('text')!.textContent).toBe('R');
    const zone = container.querySelector('[data-zone="S"]')!;
    expect(zone.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(zone.getAttribute('stroke')).toBe('var(--defense-zone)');
    expect([zone.getAttribute('x'), zone.getAttribute('y'), zone.getAttribute('width'), zone.getAttribute('height')]).toEqual(['-5', '-20', '10', '10']);
    const man = container.querySelector('[data-man="M"]')!;
    expect([man.getAttribute('x2'), man.getAttribute('y2')]).toEqual(['-10', '0']);
    expect(man.getAttribute('stroke-dasharray')).toBeTruthy();
    // swap players are ghosts: faded, outline only
    const ghost = container.querySelector('[data-defender="R"][opacity="0.45"]')!;
    expect(ghost.querySelector('polygon')!.getAttribute('fill')).toBe('none');
  });

  test('no hard-coded hex colours', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} progression={['X']} defense={{ players: defenders }} onPointMove={() => {}} onPlayerMove={() => {}} />);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  test('className reaches the svg', () => {
    const { container } = render(<Field players={players} d={25} className="w-24" />);
    expect(container.querySelector('svg')!.getAttribute('class')).toContain('w-24');
  });
});

describe('<Field> dragging', () => {
  test('one handle per route point after the start', () => {
    const { container } = render(<Field players={players} d={25} geometry={geometry} onPointMove={() => {}} />);
    expect(container.querySelectorAll('.handle')).toHaveLength(1 + 1 + 2 + 1 + 1);
    expect(container.querySelector('.handle[data-player="X"][data-index="2"]')).not.toBeNull();
  });

  test('dragging a route handle reports field coordinates', () => {
    const onPointMove = vi.fn();
    const { container } = render(<Field players={players} d={25} geometry={geometry} onPointMove={onPointMove} />);
    identityCtm(container.querySelector('svg')!);
    const handle = container.querySelector('.handle[data-player="X"][data-index="1"]')!;
    fireEvent.pointerDown(handle, { pointerId: 7, clientX: -10, clientY: -10 });
    expect(handle.setPointerCapture).toHaveBeenCalledWith(7);
    fireEvent.pointerMove(handle, { pointerId: 7, clientX: -8, clientY: -14 });
    expect(onPointMove).toHaveBeenLastCalledWith('X', 1, { x: -8, y: 14 });
    fireEvent.pointerUp(handle, { pointerId: 7 });
    onPointMove.mockClear();
    fireEvent.pointerMove(handle, { pointerId: 7, clientX: 0, clientY: 0 });
    expect(onPointMove).not.toHaveBeenCalled();
  });

  test('calls onDragStart once on pointer down and onDragEnd on pointer up', () => {
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    const { container } = render(
      <Field players={players} d={25} geometry={geometry} onPointMove={() => {}} onDragStart={onDragStart} onDragEnd={onDragEnd} />,
    );
    identityCtm(container.querySelector('svg')!);
    const handle = container.querySelector('.handle[data-player="X"][data-index="1"]')!;
    fireEvent.pointerDown(handle, { pointerId: 4, clientX: -10, clientY: -10 });
    expect(onDragStart).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(handle, { pointerId: 4, clientX: -9, clientY: -11 });
    fireEvent.pointerMove(handle, { pointerId: 4, clientX: -8, clientY: -12 });
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(onDragEnd).not.toHaveBeenCalled();
    fireEvent.pointerUp(handle, { pointerId: 4 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(handle, { pointerId: 5 });
    fireEvent.pointerCancel(handle, { pointerId: 5 });
    expect(onDragStart).toHaveBeenCalledTimes(2);
    expect(onDragEnd).toHaveBeenCalledTimes(2);
  });

  test('moving over a handle without pressing does nothing', () => {
    const onPointMove = vi.fn();
    const { container } = render(<Field players={players} d={25} geometry={geometry} onPointMove={onPointMove} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerMove(container.querySelector('.handle')!, { clientX: 1, clientY: 1 });
    expect(onPointMove).not.toHaveBeenCalled();
  });

  test('dragging a player reports its new spot; Q stays put', () => {
    const onPlayerMove = vi.fn();
    const { container } = render(<Field players={players} d={25} onPlayerMove={onPlayerMove} />);
    identityCtm(container.querySelector('svg')!);
    const z = container.querySelector('g[data-player="Z"] circle')!;
    fireEvent.pointerDown(z, { pointerId: 1, clientX: 10, clientY: 0 });
    fireEvent.pointerMove(z, { pointerId: 1, clientX: 11, clientY: -2 });
    expect(onPlayerMove).toHaveBeenLastCalledWith('Z', { x: 11, y: 2 });
    fireEvent.pointerUp(z, { pointerId: 1 });

    const q = container.querySelector('g[data-player="Q"] circle')!;
    fireEvent.pointerDown(q, { pointerId: 2, clientX: 0, clientY: 5 });
    fireEvent.pointerMove(q, { pointerId: 2, clientX: 1, clientY: 1 });
    expect(onPlayerMove).toHaveBeenCalledTimes(1);
  });

  test('readOnly draws no handles and ignores drags', () => {
    const onPlayerMove = vi.fn();
    const { container } = render(
      <Field players={players} d={25} geometry={geometry} onPointMove={() => {}} onPlayerMove={onPlayerMove} readOnly />,
    );
    expect(container.querySelectorAll('.handle')).toHaveLength(0);
    identityCtm(container.querySelector('svg')!);
    const x = container.querySelector('g[data-player="X"] circle')!;
    fireEvent.pointerDown(x, { pointerId: 1, clientX: -10, clientY: 0 });
    fireEvent.pointerMove(x, { pointerId: 1, clientX: -9, clientY: 0 });
    expect(onPlayerMove).not.toHaveBeenCalled();
  });

  test('the dragged handle survives re-renders with new geometry', () => {
    const onPointMove = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onPointMove={onPointMove} />);
    identityCtm(container.querySelector('svg')!);
    const handle = container.querySelector('.handle[data-player="Z"][data-index="1"]')!;
    fireEvent.pointerDown(handle, { pointerId: 3, clientX: 10, clientY: -8 });
    const moved = { ...geometry, routes: { ...geometry.routes, Z: { ...geometry.routes.Z!, points: [{ x: 10, y: 0 }, { x: 9, y: 9 }] } } };
    rerender(<Field players={players} d={25} geometry={moved} onPointMove={onPointMove} />);
    const same = container.querySelector('.handle[data-player="Z"][data-index="1"]')!;
    expect(same).toBe(handle);
    expect(same.getAttribute('cy')).toBe('-9');
    fireEvent.pointerMove(same, { pointerId: 3, clientX: 8, clientY: -10 });
    expect(onPointMove).toHaveBeenLastCalledWith('Z', 1, { x: 8, y: 10 });
  });
});

describe('<Field> tapping', () => {
  const hit = (c: HTMLElement) => c.querySelector('[data-field-hit]')!;
  const tap = (el: Element, x: number, y: number, id = 1) => {
    fireEvent.pointerDown(el, { pointerId: id, clientX: x, clientY: y });
    fireEvent.pointerUp(el, { pointerId: id, clientX: x, clientY: y });
  };

  test('a tap calls onFieldTap with field coordinates', () => {
    const onFieldTap = vi.fn();
    const { container } = render(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(hit(container), { pointerId: 1, clientX: 3, clientY: -7 });
    fireEvent.pointerMove(hit(container), { pointerId: 1, clientX: 3.1, clientY: -7.1 });
    fireEvent.pointerUp(hit(container), { pointerId: 1, clientX: 3.1, clientY: -7.1 });
    expect(onFieldTap).toHaveBeenCalledTimes(1);
    expect(onFieldTap).toHaveBeenCalledWith({ x: 3, y: 7 });
  });

  test('a drag does not call onFieldTap', () => {
    const onFieldTap = vi.fn();
    const { container } = render(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(hit(container), { pointerId: 1, clientX: 3, clientY: -7 });
    fireEvent.pointerMove(hit(container), { pointerId: 1, clientX: 3.5, clientY: -7 });
    fireEvent.pointerUp(hit(container), { pointerId: 1, clientX: 3.5, clientY: -7 });
    expect(onFieldTap).not.toHaveBeenCalled();
  });

  test('a tap on a player calls onPlayerTap (also on Q, and without onPlayerMove), not onFieldTap', () => {
    const onFieldTap = vi.fn();
    const onPlayerTap = vi.fn();
    const { container } = render(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} onPlayerTap={onPlayerTap} />);
    identityCtm(container.querySelector('svg')!);
    tap(container.querySelector('g[data-player="Z"] circle')!, 10, 0);
    tap(container.querySelector('g[data-player="Q"] circle')!, 0, 5);
    expect(onPlayerTap.mock.calls).toEqual([['Z'], ['Q']]);
    expect(onFieldTap).not.toHaveBeenCalled();
  });

  test('a tap on a handle calls onPointTap and moves nothing; a drag of it never taps', () => {
    const onPointTap = vi.fn();
    const onPointMove = vi.fn();
    const onDragEnd = vi.fn();
    const { container } = render(<Field players={players} d={25} geometry={geometry} onPointMove={onPointMove} onPointTap={onPointTap} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    const handle = container.querySelector('.handle[data-player="X"][data-index="2"]')!;
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: -6, clientY: -12 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: -6.1, clientY: -12 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: -6.1, clientY: -12 });
    expect(onPointTap).toHaveBeenCalledWith('X', 2, { x: -6, y: 12 });
    expect(onPointMove).not.toHaveBeenCalled();
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    onPointTap.mockClear();
    fireEvent.pointerDown(handle, { pointerId: 2, clientX: -6, clientY: -12 });
    fireEvent.pointerMove(handle, { pointerId: 2, clientX: -5, clientY: -12 });
    fireEvent.pointerUp(handle, { pointerId: 2, clientX: -5, clientY: -12 });
    expect(onPointMove).toHaveBeenCalledWith('X', 2, { x: -5, y: 12 });
    expect(onPointTap).not.toHaveBeenCalled();
  });

  test('the selected player gets a ring; the selected handle is filled', () => {
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onPointMove={() => {}} selected={{ player: 'Z' }} />);
    expect(container.querySelector('g[data-player="Z"] [data-selected]')).not.toBeNull();
    expect(container.querySelectorAll('[data-selected]')).toHaveLength(1);
    rerender(<Field players={players} d={25} geometry={geometry} onPointMove={() => {}} selected={{ player: 'X', index: 2 }} />);
    const handle = container.querySelector('.handle[data-player="X"][data-index="2"]')!;
    expect(handle.getAttribute('fill-opacity')).toBe('1');
    expect(handle.hasAttribute('data-selected')).toBe(true);
    expect(container.querySelector('.handle[data-player="X"][data-index="1"]')!.getAttribute('fill-opacity')).toBe('0.25');
  });
});

describe('<Field> drags that lose their handle', () => {
  test('editing turned off mid-drag ends the drag', () => {
    const onDragEnd = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onPointMove={() => {}} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('.handle[data-player="X"][data-index="1"]')!, { pointerId: 1, clientX: -10, clientY: -10 });
    rerender(<Field players={players} d={25} geometry={geometry} onDragEnd={onDragEnd} />);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  test('unmounting mid-drag ends the drag', () => {
    const onDragEnd = vi.fn();
    const { container, unmount } = render(<Field players={players} d={25} onPlayerMove={() => {}} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('g[data-player="Z"] circle')!, { pointerId: 1, clientX: 10, clientY: 0 });
    unmount();
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  test('a lost pointer capture ends the drag once', () => {
    const onDragEnd = vi.fn();
    const { container } = render(<Field players={players} d={25} onPlayerMove={() => {}} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    const z = container.querySelector('g[data-player="Z"] circle')!;
    fireEvent.pointerDown(z, { pointerId: 1, clientX: 10, clientY: 0 });
    fireEvent.lostPointerCapture(z, { pointerId: 1 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(z, { pointerId: 1 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
});

describe('<Field> one pointer at a time', () => {
  test('a second pointer is ignored while a drag is open; the drag still ends once', () => {
    const onDragEnd = vi.fn();
    const onDragStart = vi.fn();
    const onFieldTap = vi.fn();
    const onPointMove = vi.fn();
    const { container } = render(
      <Field players={players} d={25} geometry={geometry} onPointMove={onPointMove} onDragStart={onDragStart} onDragEnd={onDragEnd} onFieldTap={onFieldTap} />,
    );
    identityCtm(container.querySelector('svg')!);
    const handle = container.querySelector('.handle[data-player="X"][data-index="1"]')!;
    const field = container.querySelector('[data-field-hit]')!;
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: -10, clientY: -10 });
    fireEvent.pointerDown(field, { pointerId: 2, clientX: 3, clientY: -7 });
    fireEvent.pointerUp(field, { pointerId: 2, clientX: 3, clientY: -7 });
    expect(onFieldTap).not.toHaveBeenCalled();
    expect(onDragEnd).not.toHaveBeenCalled();
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: -8, clientY: -12 });
    expect(onPointMove).toHaveBeenLastCalledWith('X', 1, { x: -8, y: 12 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: -8, clientY: -12 });
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
});

describe('<Field> presses whose target goes away', () => {
  const tap = (el: Element, x: number, y: number, id = 1) => {
    fireEvent.pointerDown(el, { pointerId: id, clientX: x, clientY: y });
    fireEvent.pointerUp(el, { pointerId: id, clientX: x, clientY: y });
  };

  test('a field press whose hit area goes away is cleared by the release on the window, without a tap', () => {
    const onFieldTap = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('[data-field-hit]')!, { pointerId: 1, clientX: 3, clientY: -7 });
    rerender(<Field players={players} d={25} geometry={geometry} />);
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(onFieldTap).not.toHaveBeenCalled();
    rerender(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} />);
    tap(container.querySelector('[data-field-hit]')!, 2, -5, 2);
    expect(onFieldTap).toHaveBeenCalledTimes(1);
    expect(onFieldTap).toHaveBeenCalledWith({ x: 2, y: 5 });
  });

  test('a field press is cleared as soon as its hit area goes away', () => {
    const onFieldTap = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('[data-field-hit]')!, { pointerId: 1, clientX: 3, clientY: -7 });
    rerender(<Field players={players} d={25} geometry={geometry} />); // the release never arrives
    rerender(<Field players={players} d={25} geometry={geometry} onFieldTap={onFieldTap} />);
    tap(container.querySelector('[data-field-hit]')!, 2, -5, 2);
    expect(onFieldTap).toHaveBeenCalledTimes(1);
  });

  test('a player tap press whose target stops being tappable does not block later presses', () => {
    const onPlayerTap = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} onPlayerTap={onPlayerTap} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('g[data-player="Z"] circle')!, { pointerId: 1, clientX: 10, clientY: 0 });
    rerender(<Field players={players} d={25} />);
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(onPlayerTap).not.toHaveBeenCalled();
    rerender(<Field players={players} d={25} onPlayerTap={onPlayerTap} />);
    tap(container.querySelector('g[data-player="X"] circle')!, -10, 0, 2);
    expect(onPlayerTap).toHaveBeenCalledWith('X');
  });

  test('a pointercancel on the window clears a press', () => {
    const onPlayerTap = vi.fn();
    const { container } = render(<Field players={players} d={25} onPlayerTap={onPlayerTap} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('g[data-player="Z"] circle')!, { pointerId: 1, clientX: 10, clientY: 0 });
    fireEvent.pointerCancel(window, { pointerId: 1 });
    tap(container.querySelector('g[data-player="X"] circle')!, -10, 0, 2);
    expect(onPlayerTap.mock.calls).toEqual([['X']]);
  });
});

describe('<Field> motion handles', () => {
  const motionHandles = (c: HTMLElement) => c.querySelectorAll('.motion-handle');

  test('drawn only with onMotionPointMove: one per motion point after the set position, dashed', () => {
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onPointMove={() => {}} />);
    expect(motionHandles(container)).toHaveLength(0);
    rerender(<Field players={players} d={25} geometry={geometry} onMotionPointMove={() => {}} />);
    expect(motionHandles(container)).toHaveLength(1);
    const h = container.querySelector('.motion-handle[data-motion-index="1"]')!;
    expect(h.getAttribute('cx')).toBe('3');
    expect(h.getAttribute('cy')).toBe('1');
    expect(h.getAttribute('stroke-dasharray')).not.toBeNull();
    expect(container.querySelectorAll('.handle')).toHaveLength(0); // no route handles without onPointMove
    rerender(<Field players={players} d={25} geometry={geometry} onMotionPointMove={() => {}} readOnly />);
    expect(motionHandles(container)).toHaveLength(0);
  });

  test('dragging a motion handle reports its index and field coordinates, as one drag', () => {
    const onMotionPointMove = vi.fn();
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    const { container } = render(
      <Field players={players} d={25} geometry={geometry} onMotionPointMove={onMotionPointMove} onDragStart={onDragStart} onDragEnd={onDragEnd} />,
    );
    identityCtm(container.querySelector('svg')!);
    const h = container.querySelector('.motion-handle[data-motion-index="1"]')!;
    fireEvent.pointerDown(h, { pointerId: 1, clientX: 3, clientY: 1 });
    expect(onDragStart).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(h, { pointerId: 1, clientX: 1, clientY: 2 });
    expect(onMotionPointMove).toHaveBeenLastCalledWith(1, { x: 1, y: -2 });
    fireEvent.pointerUp(h, { pointerId: 1, clientX: 1, clientY: 2 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  test('a tap on a motion handle calls onMotionPointTap, moves nothing and taps nothing else; a drag never taps', () => {
    const onMotionPointMove = vi.fn();
    const onMotionPointTap = vi.fn();
    const onFieldTap = vi.fn();
    const onPointTap = vi.fn();
    const { container } = render(
      <Field players={players} d={25} geometry={geometry} onMotionPointMove={onMotionPointMove} onMotionPointTap={onMotionPointTap} onFieldTap={onFieldTap} onPointTap={onPointTap} />,
    );
    identityCtm(container.querySelector('svg')!);
    const h = container.querySelector('.motion-handle')!;
    fireEvent.pointerDown(h, { pointerId: 1, clientX: 3, clientY: 1 });
    fireEvent.pointerMove(h, { pointerId: 1, clientX: 3.1, clientY: 1 });
    fireEvent.pointerUp(h, { pointerId: 1, clientX: 3.1, clientY: 1 });
    expect(onMotionPointTap).toHaveBeenCalledWith(1, { x: 3, y: -1 });
    expect(onMotionPointMove).not.toHaveBeenCalled();
    expect(onFieldTap).not.toHaveBeenCalled();
    expect(onPointTap).not.toHaveBeenCalled();
    onMotionPointTap.mockClear();
    fireEvent.pointerDown(h, { pointerId: 2, clientX: 3, clientY: 1 });
    fireEvent.pointerMove(h, { pointerId: 2, clientX: 2, clientY: 1 });
    fireEvent.pointerUp(h, { pointerId: 2, clientX: 2, clientY: 1 });
    expect(onMotionPointMove).toHaveBeenCalledWith(1, { x: 2, y: -1 });
    expect(onMotionPointTap).not.toHaveBeenCalled();
  });

  test('a motion drag ends when its handles go away', () => {
    const onDragEnd = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={geometry} onMotionPointMove={() => {}} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(container.querySelector('.motion-handle')!, { pointerId: 1, clientX: 3, clientY: 1 });
    rerender(<Field players={players} d={25} geometry={geometry} onPointMove={() => {}} onDragEnd={onDragEnd} />);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
});

describe('<Field> exchange markers', () => {
  const two: PlayGeometry = {
    ...geometry,
    exchanges: [
      { type: 'handoff', from: 'Q', to: 'C', at: { x: 0, y: -3 }, order: 1 },
      { type: 'forward', from: 'C', to: 'X', at: { x: -4, y: 2 }, order: 2 },
    ],
  };
  const marker = (c: HTMLElement, order: number) => c.querySelector(`[data-exchange="${order}"]`)!;

  test('draggable only with onExchangeMove (not read-only); they keep their letter and text', () => {
    const { container, rerender } = render(<Field players={players} d={25} geometry={two} />);
    expect(marker(container, 1).getAttribute('style') ?? '').not.toMatch(/grab/);
    rerender(<Field players={players} d={25} geometry={two} onExchangeMove={() => {}} onFieldTap={() => {}} />);
    const g = marker(container, 2);
    expect(g.getAttribute('style')).toMatch(/grab/);
    expect(g.closest('[pointer-events="none"]')).toBeNull(); // above the field hit area, pressable
    expect(g.querySelector('text')!.textContent).toBe('F');
    expect(g.querySelector('title')!.textContent).toBe('2. Forward pass C → X');
    rerender(<Field players={players} d={25} geometry={two} onExchangeMove={() => {}} readOnly />);
    expect(marker(container, 2).getAttribute('style') ?? '').not.toMatch(/grab/);
  });

  test('dragging a marker reports its order and field coordinates, as one drag; it never taps the field', () => {
    const onExchangeMove = vi.fn();
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    const onFieldTap = vi.fn();
    const { container } = render(
      <Field players={players} d={25} geometry={two} onExchangeMove={onExchangeMove} onDragStart={onDragStart} onDragEnd={onDragEnd} onFieldTap={onFieldTap} />,
    );
    identityCtm(container.querySelector('svg')!);
    const g = marker(container, 2);
    fireEvent.pointerDown(g, { pointerId: 1, clientX: -4, clientY: -2 });
    expect(onDragStart).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(g, { pointerId: 1, clientX: -6, clientY: -5 });
    expect(onExchangeMove).toHaveBeenLastCalledWith(2, { x: -6, y: 5 });
    fireEvent.pointerUp(g, { pointerId: 1, clientX: -6, clientY: -5 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(g, { pointerId: 2, clientX: -4, clientY: -2 });
    fireEvent.pointerUp(g, { pointerId: 2, clientX: -4, clientY: -2 });
    expect(onFieldTap).not.toHaveBeenCalled();
    expect(onExchangeMove).toHaveBeenCalledTimes(1);
  });

  test('a marker drag ends when markers stop being draggable', () => {
    const onDragEnd = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={two} onExchangeMove={() => {}} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(marker(container, 1), { pointerId: 1, clientX: 0, clientY: 3 });
    rerender(<Field players={players} d={25} geometry={two} onDragEnd={onDragEnd} />);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  test('a press on a marker whose exchange is removed does not get stuck', () => {
    const onDragEnd = vi.fn();
    const onExchangeMove = vi.fn();
    const { container, rerender } = render(<Field players={players} d={25} geometry={two} onExchangeMove={onExchangeMove} onDragEnd={onDragEnd} />);
    identityCtm(container.querySelector('svg')!);
    fireEvent.pointerDown(marker(container, 2), { pointerId: 1, clientX: -4, clientY: -2 });
    const one = { ...two, exchanges: two.exchanges.slice(0, 1) };
    rerender(<Field players={players} d={25} geometry={one} onExchangeMove={onExchangeMove} onDragEnd={onDragEnd} />);
    expect(onDragEnd).toHaveBeenCalledTimes(1); // the release never arrives
    const g = marker(container, 1);
    fireEvent.pointerDown(g, { pointerId: 2, clientX: 0, clientY: 3 });
    fireEvent.pointerMove(g, { pointerId: 2, clientX: 1, clientY: 3 });
    expect(onExchangeMove).toHaveBeenCalledWith(1, { x: 1, y: -3 });
  });
});

describe('<Field> exchange markers under players and route handles', () => {
  // jsdom has no hit testing: the later sibling is drawn on top and wins the press, so check document order.
  const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const onQ: PlayGeometry = { ...geometry, exchanges: [{ type: 'handoff', from: 'Q', to: 'C', at: { x: 0, y: -5 }, order: 1 }] };

  test('draggable markers sit above the field hit area but below players and route handles', () => {
    const { container } = render(
      <Field players={players} d={25} geometry={onQ} onExchangeMove={() => {}} onFieldTap={() => {}} onPointMove={() => {}} onPlayerTap={() => {}} />,
    );
    const m = container.querySelector('[data-exchange="1"]')!;
    expect(before(container.querySelector('[data-field-hit]')!, m)).toBe(true);
    for (const id of ids) expect(before(m, container.querySelector(`g[data-player="${id}"]`)!)).toBe(true);
    for (const h of container.querySelectorAll('.handle, .motion-handle')) expect(before(m, h)).toBe(true);
  });
});
