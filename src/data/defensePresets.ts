import type { Rush } from '../core/defense';

export interface PresetCall {
  rush: Rush;
  coverage: string;
  /** Pressure presets are tags the builder understands: Mike, Edge, Green Dog (and the labels Double Dog, Sim). */
  tags?: string[];
  /** Shown next to the call, e.g. "early" or "when close". */
  when?: string;
}
export interface DefensePreset { id: string; label: string; group: 'pressure' | 'situation'; note: string; calls: PresetCall[] }

/** Pressure presets and situation presets from spec §12. */
export const DEFENSE_PRESETS: DefensePreset[] = [
  { id: 'mike', label: 'Mike', group: 'pressure', note: 'One rusher up the middle, three deep behind.', calls: [{ rush: 'Solo', coverage: '3', tags: ['Mike'] }] },
  { id: 'edge', label: 'Edge', group: 'pressure', note: 'One rusher off the edge.', calls: [{ rush: 'Solo', coverage: '3', tags: ['Edge'] }] },
  { id: 'doubledog', label: 'Double Dog', group: 'pressure', note: 'Two rushers, the rest in man.', calls: [{ rush: 'Duo', coverage: 'Man', tags: ['Double Dog'] }] },
  { id: 'greendog', label: 'Green Dog', group: 'pressure', note: 'The defender on C starts 7+ yd off and rushes, unsignalled, if C stays in.', calls: [{ rush: 'Solo', coverage: 'Man', tags: ['Green Dog'] }] },
  { id: 'sim', label: 'Sim', group: 'pressure', note: 'Three defenders show depth before the snap; one rushes.', calls: [{ rush: 'Solo', coverage: '3', tags: ['Sim'] }] },

  { id: 'own5', label: 'Opponent at own 5', group: 'situation', note: 'Man or 1.', calls: [{ rush: 'Solo', coverage: 'Man' }, { rush: 'Solo', coverage: '1' }] },
  { id: 'short', label: '3rd / 4th short', group: 'situation', note: 'Duo Man or Duo 2.', calls: [{ rush: 'Duo', coverage: 'Man' }, { rush: 'Duo', coverage: '2' }] },
  { id: 'long', label: '3rd / 4th long', group: 'situation', note: '3 or Tri.', calls: [{ rush: 'Solo', coverage: '3' }, { rush: 'Solo', coverage: 'Tri' }] },
  { id: 'noRunOnePt', label: 'No-run zone and 1-pt try', group: 'situation', note: '4, or Man with a robber (the free safety).', calls: [{ rush: 'Solo', coverage: '4' }, { rush: 'Hold', coverage: 'Man' }] },
  { id: 'twoPt', label: '2-pt try', group: 'situation', note: 'Contain plus a match zone.', calls: [{ rush: 'Solo', coverage: 'Box' }] },
  { id: 'endHalf', label: 'End of half', group: 'situation', note: '3 or 4.', calls: [{ rush: 'Hold', coverage: '3' }, { rush: 'Hold', coverage: '4' }] },
  { id: 'overtime', label: 'Overtime', group: 'situation', note: 'Pressure early, zone when close.', calls: [{ rush: 'Duo', coverage: 'Man', when: 'early' }, { rush: 'Solo', coverage: '3', when: 'when close' }] },
];
export const presetById = (id: string): DefensePreset | undefined => DEFENSE_PRESETS.find((p) => p.id === id);
