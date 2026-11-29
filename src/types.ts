export type Id = 'Q' | 'C' | 'X' | 'Y' | 'Z';
/** Yards. x: 0 = ball, + = right. y: 0 = line of scrimmage, + = downfield. */
export type Pt = { x: number; y: number };
export type Side = 'R' | 'L';
export type Modifier = 'Tight' | 'Wide';
export type Players = Record<Id, Pt>;
