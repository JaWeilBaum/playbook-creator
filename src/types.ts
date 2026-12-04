export type Id = 'Q' | 'C' | 'X' | 'Y' | 'Z';
/** Yards. x: 0 = ball, + = right. y: 0 = line of scrimmage, + = downfield. */
export type Pt = { x: number; y: number };
export type Side = 'R' | 'L';
export type Modifier = 'Tight' | 'Wide';
export type Players = Record<Id, Pt>;

// ---- Playbook file model (spec §3) ----
export interface Route { id: string; digit?: number; path: [number, number][]; end: 'arrow' | 'stop'; depthEditable: boolean }
/** `flip` mirrors the route's inside/outside (e.g. C's flat toward strength). Added beyond spec §3. */
export interface Assignment { player: Id; routeId?: string; depth?: number; flip?: boolean; custom?: Pt[]; note?: string; end?: 'arrow' | 'stop'; carrier?: boolean }
export interface Exchange { type: 'handoff' | 'fake' | 'backward' | 'forward'; from: Id; to: Id | null; at: Pt; order: number }

export interface Play {
  id: string; wristband?: number; name: string;
  tempo?: 'Go' | 'Normal' | 'Freeze'; cadence?: string;
  formation: string; modifier?: Modifier; strength: Side; qDepth?: number; // qDepth added beyond spec §3
  /** Hand-moved set positions (added beyond spec §3). Routes start from these; "Reset" clears them. */
  alignment?: Partial<Record<Id, Pt>>;
  motion?: { type: string; player: Id; path?: Pt[] };
  source: { kind: 'concept'; id: string } | { kind: 'digits'; x: number; y: number; z: number } | { kind: 'run'; id: string } | { kind: 'custom' };
  tags: { player: Id; routeId: string }[];
  assignments: Assignment[]; exchanges: Exchange[];
  launch: 'Quick' | 'Drop' | 'Sprint' | 'Boot'; launchSide?: Side;
  read: { preSnap: string; progression: Id[]; hot?: Id; escape?: Side };
  category: string; situations: string[]; beats: string[]; weakVs: string[];
  killPairId?: string; counterId?: string; coachingPoints: string;
}
export interface DefPlayer { label: string; at: Pt; job: 'blitz' | 'man' | 'zone' | 'spy'; manTarget?: Id; zone?: [Pt, Pt] }
export interface DefenseCall { rush: 'Hold' | 'Solo' | 'Duo'; coverage: string; tags: string[]; players: DefPlayer[]; situations: string[] }
export interface ScoutEntry { playId: string; down: number; distance: number; result: 'complete' | 'incomplete' | 'int' | 'sack' | 'run'; yards: number; coverage?: string }
export interface Settings { teamName: string; routeDepths: Record<string, number>; hotAt: 1 | 2; colours: Record<Id, string> }
/** A formation the coach saved by name. Positions are for strength Right. */
export interface SavedFormation { name: string; players: Record<Id, Pt> }
export interface Playbook {
  schemaVersion: 2; settings: Settings; plays: Play[];
  /** Saved formations; the key is absent when there are none. */
  formations?: SavedFormation[];
  defense: DefenseCall[]; log: ScoutEntry[];
}
