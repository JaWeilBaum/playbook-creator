/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { emptyPlaybook } from '@/core/playbook';

// Read from disk: vitest blanks CSS imports (even ?raw) unless CSS processing is on.
const css = readFileSync(`${process.cwd()}/src/index.css`, 'utf8');

/** Custom properties declared in the first block that starts with `selector {`. */
function tokens(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(`${selector} {`);
  if (start < 0) return {};
  const body = source.slice(start + selector.length + 2, source.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}
const printBlock = css.slice(css.indexOf('@media print'));
const light = tokens(css, ':root');
const dark = tokens(css, '.dark');

const PLAYERS = ['q', 'c', 'x', 'y', 'z'] as const;
const FIELD = ['--field-turf', '--field-endzone', '--field-line', '--field-goal-line', '--field-los', '--field-no-run', '--field-no-run-own', '--field-star'];
const DEFENSE = ['--defense-blitz', '--defense-man', '--defense-zone', '--defense-spy'];
const SHADCN = ['--background', '--foreground', '--primary', '--primary-foreground', '--muted', '--border', '--input', '--ring', '--destructive', '--radius'];

test('uses Tailwind v4 with a class-based dark variant', () => {
  expect(css).toContain('@import "tailwindcss"');
  expect(css).toContain('@custom-variant dark (&:where(.dark, .dark *):not(:where(.light, .light *)))');
});

test('light player colours match the default playbook colours', () => {
  const colours = emptyPlaybook().settings.colours;
  for (const p of PLAYERS) expect(light[`--player-${p}`]?.toLowerCase()).toBe(colours[p.toUpperCase() as 'Q'].toLowerCase());
});

test('every shadcn, field, defense and player token has a light and a dark value', () => {
  const names = [...SHADCN, ...FIELD, ...DEFENSE, ...PLAYERS.map((p) => `--player-${p}`), '--player-ink'];
  for (const n of names) {
    expect(light[n], `light ${n}`).toBeDefined();
    if (n !== '--radius') expect(dark[n], `dark ${n}`).toBeDefined();
  }
});

test('Q is light on the dark field', () => {
  expect(dark['--player-q']).not.toBe(light['--player-q']);
  expect(dark['--player-q']).toMatch(/#f4f4f5|#fafafa|#e4e4e7/i);
});

test('print forces the light tokens even in dark mode', () => {
  const forced = tokens(printBlock, '.dark');
  for (const [name, value] of Object.entries(light)) expect(forced[name], `print ${name}`).toBe(value);
});

test('Inter is self-hosted (no CDN URLs)', () => {
  expect(css).toContain('@import "@fontsource-variable/inter"');
  expect(css).not.toMatch(/https?:\/\//);
});
