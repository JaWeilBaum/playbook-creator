import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

test('cn joins classes and lets later Tailwind classes win', () => {
  expect(cn('px-2 py-1', false && 'hidden', undefined, 'px-4')).toBe('py-1 px-4');
  expect(cn('text-sm', { 'font-bold': true, italic: false })).toBe('text-sm font-bold');
});

test('Button renders a button with variant classes and handles clicks', async () => {
  const onClick = vi.fn();
  render(<Button variant="outline" size="sm" className="extra" onClick={onClick}>Save</Button>);
  const btn = screen.getByRole('button', { name: 'Save' });
  expect(btn).toHaveAttribute('data-slot', 'button');
  expect(btn.className).toContain('border');
  expect(btn.className).toContain('extra');
  await userEvent.click(btn);
  expect(onClick).toHaveBeenCalledOnce();
});

test('Button defaults to type="button" so it never submits a form by accident', () => {
  render(<Button>Go</Button>);
  expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute('type', 'button');
});
