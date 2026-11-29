export const FIELD_WIDTH = 25;
export const FIELD_LENGTH = 50;
export const END_ZONE = 10;
export const NO_RUN_DEPTH = 5;

/** y is measured from the line of scrimmage; d = yards from the ball to the attacked goal line. */
export function noRunZones(d: number): { attacked: [number, number]; own: [number, number] } {
  return {
    attacked: [d - NO_RUN_DEPTH, d],
    own: [d - FIELD_LENGTH, d - FIELD_LENGTH + NO_RUN_DEPTH],
  };
}

export function fieldBounds(d: number): { yMin: number; yMax: number; halfWidth: number } {
  return { yMin: d - FIELD_LENGTH - END_ZONE, yMax: d + END_ZONE, halfWidth: FIELD_WIDTH / 2 };
}
