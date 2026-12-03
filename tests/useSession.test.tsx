import { act, render, renderHook, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { useSession } from '@/hooks/useSession';
import { emptyPlaybook, serializePlaybook } from '@/core/playbook';
import { Session } from '@/state/session';
import type { Play } from '@/types';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

const play = (id: string): Play => ({
  id, name: id, formation: 'Deuce', strength: 'R', source: { kind: 'custom' },
  tags: [], assignments: [], exchanges: [], launch: 'Quick',
  read: { preSnap: '', progression: [] }, category: '', situations: [], beats: [], weakVs: [], coachingPoints: '',
});

function setup() {
  const gh = new FakeGithub();
  const s = new Session({ fetch: gh.fetch, storage: memoryStorage() });
  s.connect({ owner: 'me', repo: 'data', branch: 'main', token: 'ghp_x' }, false);
  return { gh, s };
}

function Status({ session }: { session: Session }) {
  const { dirty, readOnly, playbook } = useSession(session);
  return <p>{readOnly ? 'read-only' : dirty ? 'unsaved' : 'clean'} · {playbook.plays.length} plays</p>;
}

test('a component re-renders when the session becomes dirty', () => {
  const { s } = setup();
  render(<Status session={s} />);
  expect(screen.getByText('clean · 0 plays')).toBeInTheDocument();
  act(() => s.edit((pb) => ({ ...pb, plays: [play('a')] })));
  expect(screen.getByText('unsaved · 1 plays')).toBeInTheDocument();
});

test('a component re-renders when the session becomes read-only', async () => {
  const { gh, s } = setup();
  gh.set('{ not valid json');
  render(<Status session={s} />);
  await act(async () => { await s.load(); });
  expect(screen.getByText(/^read-only/)).toBeInTheDocument();
});

test('returns the session itself and a new snapshot after each change', () => {
  const { s } = setup();
  const { result } = renderHook(() => useSession(s));
  const first = result.current;
  expect(first.session).toBe(s);
  act(() => s.edit((pb) => ({ ...pb, plays: [play('a')] })));
  expect(result.current).not.toBe(first);
  expect(result.current.version).toBeGreaterThan(first.version);
});

test('snapshot is stable between renders without changes', () => {
  const { s } = setup();
  const { result, rerender } = renderHook(() => useSession(s));
  const first = result.current;
  rerender();
  expect(result.current).toBe(first);
  expect(serializePlaybook(first.playbook)).toBe(serializePlaybook(emptyPlaybook()));
});
