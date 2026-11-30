import { describe, expect, test } from 'vitest';
import { parseCall } from '../src/core/call';
import { adviceFor, playsThatBeat } from '../src/core/advice';
import { ADVICE, MOTION_TEST, QB_CHECKLIST } from '../src/data/advice';
import { conceptById } from '../src/core/concept';
import { formationNames } from '../src/core/formation';
import { createPlay } from '../src/core/play';
import { runById } from '../src/core/runs';
import { emptyPlaybook } from '../src/core/playbook';
import type { DefenseCall } from '../src/types';

const call = (rush: DefenseCall['rush'], coverage: string): DefenseCall => ({ rush, coverage, tags: [], players: [], situations: [] });
const mk = (id: string, text: string, beats: string[]) => {
  const r = parseCall(text);
  if (!r.ok) throw new Error(r.error);
  return { ...createPlay(id, r.call), beats };
};

describe('advice table (spec §13)', () => {
  test('has the eight rows', () => {
    expect(ADVICE.map((a) => a.id)).toEqual(['man', 'cover1', 'cover2', 'cover3', 'cover4', 'box', 'tri', 'blitz2']);
  });
  test('rows carry the suggestions and weak spots from the spec', () => {
    const row = (id: string) => ADVICE.find((a) => a.id === id)!;
    expect(row('cover2').suggest.map((s) => s.label)).toEqual(['smash', 'scissors', 'verts', 'flood']);
    expect(row('cover2').weak).toBe('Sideline hole at 12–15 yd, deep middle');
    expect(row('cover4').weak).toBe('Underneath');
    expect(row('blitz2').suggest.map((s) => s.label)).toContain('C hot');
  });
  test('every actionable suggestion points at something that exists', () => {
    for (const a of ADVICE) for (const s of a.suggest) {
      if (s.concept) expect(conceptById(s.concept), `${a.id} ${s.label}`).toBeDefined();
      if (s.run) expect(runById(s.run), `${a.id} ${s.label}`).toBeDefined();
      if (s.formation) expect(formationNames()).toContain(s.formation);
    }
  });
  test('the motion test and the QB checklist are there', () => {
    expect(QB_CHECKLIST).toHaveLength(6);
    expect(QB_CHECKLIST[0]).toMatch(/count deep/i);
    expect(QB_CHECKLIST.at(-1)).toMatch(/throw away/i);
    expect(MOTION_TEST.man).toMatch(/follows/i);
    expect(MOTION_TEST.zone).toMatch(/bump/i);
  });
});

describe('adviceFor a defense call', () => {
  test('coverage picks the row', () => {
    expect(adviceFor(call('Solo', 'Man'))).toEqual(['man']);
    expect(adviceFor(call('Solo', '1'))).toEqual(['cover1']);
    expect(adviceFor(call('Solo', '2'))).toEqual(['cover2']);
    expect(adviceFor(call('Solo', '4'))).toEqual(['cover4']);
    expect(adviceFor(call('Solo', 'Box'))).toEqual(['box']);
    expect(adviceFor(call('Solo', 'Tri'))).toEqual(['tri']);
  });
  test('two rushers add the blitz row; no rush adds the Cover 3 / no-rush row', () => {
    expect(adviceFor(call('Duo', 'Man'))).toEqual(['man', 'blitz2']);
    expect(adviceFor(call('Hold', '2'))).toEqual(['cover2', 'cover3']);
    expect(adviceFor(call('Hold', '3'))).toEqual(['cover3']);
  });
});

describe('playsThatBeat', () => {
  const pb = { ...emptyPlaybook(), plays: [mk('a', 'Deuce Right – Mesh', ['man', 'c1']), mk('b', 'Trips Left – Flood', ['c3', 'zone']), mk('c', 'Deuce Right – Slant', ['blitz'])] };
  test('finds the plays whose "beats" match the row', () => {
    expect(playsThatBeat(pb, 'man').map((p) => p.id)).toEqual(['a']);
    expect(playsThatBeat(pb, 'cover1').map((p) => p.id)).toEqual(['a']);
    expect(playsThatBeat(pb, 'cover3').map((p) => p.id)).toEqual(['b']);
    expect(playsThatBeat(pb, 'blitz2').map((p) => p.id)).toEqual(['c']);
    expect(playsThatBeat(pb, 'tri')).toEqual([]);
  });
});
