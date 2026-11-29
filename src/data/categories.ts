/** Play families and their wristband ranges (spec §14). Each range holds ten numbers. */
export const CATEGORIES = [
  { id: 'base', label: 'Openers / base', start: 10 },
  { id: 'man', label: 'Man beaters', start: 20 },
  { id: 'zone', label: 'Zone beaters', start: 30 },
  { id: 'run', label: 'Runs', start: 40 },
  { id: 'redzone', label: 'No-run zone / red zone / 1-pt', start: 50 },
  { id: 'twopt', label: '2-pt and goal line', start: 60 },
  { id: 'hurry', label: 'Hurry-up', start: 70 },
  { id: 'trick', label: 'Tricks', start: 80 },
  { id: 'hot', label: 'Hot plays', start: 90 },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Game situations a play can be tagged with; the call sheet groups plays by these. */
export const SITUATIONS = [
  { id: 'script', label: 'Script (first 6–8)' },
  { id: 'own-to-mid', label: 'Own 5 to midfield' },
  { id: 'fourth-mid', label: '4th down at midfield' },
  { id: 'score', label: 'Score phase' },
  { id: 'overtime-series', label: 'Overtime: 4-play series' },
  { id: 'overtime-try', label: 'Overtime: tries' },
] as const;

export const categoryLabel = (id: string): string => CATEGORIES.find((c) => c.id === id)?.label ?? '';
