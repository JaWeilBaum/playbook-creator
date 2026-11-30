/** Advice table from spec §13: what the defense shows, what to call, where it is weak. */
export interface AdviceItem {
  label: string;
  /** Clicking applies the concept, run or formation to the play in the designer. */
  concept?: string;
  run?: string;
  formation?: string;
}
export interface AdviceRow {
  id: string;
  shows: string;
  suggest: AdviceItem[];
  weak: string;
  /** Play "beats" tags (as used by the concepts) that answer this look. */
  beats: string[];
}

export const ADVICE: AdviceRow[] = [
  { id: 'man', shows: 'Man / Cover 0', beats: ['man'], weak: 'No help, little time',
    suggest: [{ label: 'mesh', concept: 'mesh' }, { label: 'slant', concept: 'slant' }, { label: 'drive', concept: 'drive' }, { label: 'bunch', formation: 'Bunch' }, { label: 'stack', formation: 'Stack' }, { label: 'double moves' }] },
  { id: 'cover1', shows: 'Cover 1', beats: ['c1'], weak: 'Crossers, 1-on-1 outside',
    suggest: [{ label: 'mesh', concept: 'mesh' }, { label: 'drive', concept: 'drive' }, { label: 'outs' }, { label: 'double moves away from safety' }] },
  { id: 'cover2', shows: 'Cover 2', beats: ['c2'], weak: 'Sideline hole at 12–15 yd, deep middle',
    suggest: [{ label: 'smash', concept: 'smash' }, { label: 'scissors', concept: 'scissors' }, { label: 'verts', concept: 'verts' }, { label: 'flood', concept: 'flood' }] },
  { id: 'cover3', shows: 'Cover 3 / 1-3-1 / no rush', beats: ['c3', '1-3-1', 'zone', 'norush'], weak: 'Flats, seams',
    suggest: [{ label: 'flood', concept: 'flood' }, { label: 'snag', concept: 'snag' }, { label: 'stick', concept: 'stick' }, { label: 'dagger', concept: 'dagger' }, { label: 'curl', concept: 'curl' }] },
  { id: 'cover4', shows: 'Cover 4', beats: ['c4'], weak: 'Underneath',
    suggest: [{ label: 'stick', concept: 'stick' }, { label: 'levels', concept: 'levels' }, { label: 'jet', run: 'jet' }, { label: 'toss', run: 'toss' }] },
  { id: 'box', shows: '2-2 Box', beats: ['box'], weak: 'Middle',
    suggest: [{ label: 'levels', concept: 'levels' }, { label: 'drive', concept: 'drive' }, { label: 'verts', concept: 'verts' }] },
  { id: 'tri', shows: 'Tri (3-1)', beats: [], weak: 'Deep outside',
    suggest: [{ label: 'spread formations' }, { label: 'verts', concept: 'verts' }] },
  { id: 'blitz2', shows: '2 blitzers', beats: ['blitz'], weak: 'Space behind the rush',
    suggest: [{ label: 'slant', concept: 'slant' }, { label: 'hitch' }, { label: 'jet', run: 'jet' }, { label: 'sprint away' }, { label: 'C hot' }] },
];

export const MOTION_TEST = {
  man: 'A defender follows the motion man: man coverage.',
  zone: 'Defenders bump over as the motion man crosses: zone coverage.',
};

export const QB_CHECKLIST = [
  'Count deep: how many safeties?',
  'Count hands: how many rushers?',
  'Check leverage: inside or outside?',
  'Check motion: does anyone follow?',
  'Confirm on the key defender.',
  'Throw it, or throw away.',
];
