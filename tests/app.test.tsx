import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { Session } from '@/state/session';
import { FakeGithub, memoryStorage } from './helpers/fakeGithub';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
});

const session = () => new Session({ fetch: new FakeGithub().fetch, storage: memoryStorage() });

test('renders the app title and the session status', () => {
  render(<App session={session()} />);
  expect(screen.getByRole('heading', { name: 'Playbook Creator' })).toBeInTheDocument();
  expect(screen.getByTestId('session-status')).toHaveTextContent('');
});

test('the theme button switches to dark and back', async () => {
  render(<App session={session()} />);
  await userEvent.click(screen.getByRole('button', { name: /dark theme/i }));
  expect(document.documentElement).toHaveClass('dark');
  await userEvent.click(screen.getByRole('button', { name: /light theme/i }));
  expect(document.documentElement).not.toHaveClass('dark');
});
