# M1 Field and Formations Implementation Plan

> **For agentic workers:** use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Render a field with a formation chosen by name, strength and modifier, with correct S/B receiver numbering.

**Architecture:** Pure, tested functions in `src/core/` (no DOM); data in `src/data/`; vanilla-TS DOM views in `src/ui/` render SVG. Hash router, one English language file.

**Tech Stack:** TypeScript, Vite, vitest, SVG.

**Spec:** `docs/spec.md` §3, §4, §5, §17.5, §17.6

## Global Constraints
- Coordinates in yards; x: 0 = ball, + = right; y: 0 = line, + = downfield (§3).
- Formation table is the **Right-strength** orientation; Left negates every x (§5).
- Field 25 yd wide, 50 yd long, 10 yd end zones, no-run zone = 5 yd before each goal line (§4).
- Colours: Q black, C grey, X red, Z blue, Y green; always show letters (§4).
- Q depth editable 3–5 yd; under-center off by default (§5).
- All UI text from `src/i18n/en.ts`.

## Review Focus
- Mirroring must not produce `-0` (test: mirror twice deep-equals original).
- Modifier on a formation where it is not allowed is rejected, not silently applied.
- Receiver exactly on x = 0 still gets a side (strength side) and a number.
- Stack tie-break (same |x|) puts the on-the-line player first.
- Q depth outside 3–5 is clamped.

### Task 1: App shell (issue #2)
**Files:** Create `src/router.ts`, `src/i18n/en.ts`, `src/ui/screens.ts`; modify `src/main.ts`; test `tests/router.test.ts`.
**Produces:** `parseRoute(hash: string): ScreenId`, `ScreenId = 'designer'|'playbook'|'defense'|'wristband'|'scout'|'settings'|'history'`, `t(key: keyof typeof en): string`.
- [ ] Test: `parseRoute('#/defense') === 'defense'`; `parseRoute('')` and unknown → `'designer'`.
- [ ] Implement router, nav bar, seven stub screens; run `npm test`; PR.

### Task 2: Formations and resolveFormation (issues #3, #4)
**Files:** Create `src/types.ts` (§3 types), `src/data/formations.json` (§5 block), `src/core/formation.ts`; test `tests/formation.test.ts`.
**Produces:** `resolveFormation(name: string, strength: Side, modifier?: 'Tight'|'Wide', qDepth?: number): Record<Id, Pt>`; `allowedModifiers(name): ('Tight'|'Wide')[]`; `mirror(players): Record<Id, Pt>`.
- [ ] Tests: Deuce R positions match table; Deuce L negates x; `mirror(mirror(p))` toEqual `p` (no −0); Deuce+Tight → Y x=2; Trips+Tight → X x=2; Deuce+Wide → X −11.75, Z 11.75; Bunch+Tight throws; qDepth 9 → Q y = −5, qDepth 1 → −3.
- [ ] Implement; modifiers applied in Right orientation then mirrored.

### Task 3: numberReceivers (issue #5)
**Files:** Create `src/core/numbering.ts`; test `tests/numbering.test.ts`.
**Produces:** `numberReceivers(players: Record<Id, Pt>, strength: Side): Partial<Record<'X'|'Y'|'Z', string>>` (labels `S1..S3`, `B1..B2`).
- [ ] Tests (strength Right): Deuce → Z S1, Y S2, X B1; Trips → Z S1, Y S2, X S3; Stack → Y S1, Z S2, X B1; Gun → Z S1, Y S2, X B1; Crunch → Z S1, X S2, Y S3; Deuce Left → Z B? (mirror: X S1, Y S2, Z B1 for strength Left).
- [ ] Implement: side by sign of x (x=0 → strength side); sort |x| desc, tie → smaller |y| first.

### Task 4: Field and designer panel (issues #6, #7)
**Files:** Create `src/ui/field.ts`, `src/ui/designer.ts`, `src/core/field.ts`; test `tests/field.test.ts`.
**Produces:** `noRunZones(ballToGoal: number): {near:[number,number]; far:[number,number]}` in field y-coordinates; `renderField(opts): SVGSVGElement`.
- [ ] Test `noRunZones` for ball at 25 yd to goal: far zone spans 20–25 yd past the line... (5 yd before goal line).
- [ ] Implement SVG field, ball-spot control, formation/strength/modifier/Q-depth controls with disabled modifiers; verify visually in browser.
