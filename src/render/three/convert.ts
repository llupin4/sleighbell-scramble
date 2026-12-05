// The single sim→world conversion for the Three.js renderer.
//
// The simulation lives in a 640x360 logical pixel space (+x right, +y down).
// The 3D course is a Y-up world: sim x maps to world X, sim y maps to world
// Z, and the ground plane is Y=0. Everything else — road ribbon, banks,
// pickups, gates, sprite placement, camera poses — goes through these two
// functions so gameplay positions and rendered positions can never drift.

import { VIEW_W, VIEW_H, Track } from '../../game/track';

/** World units per logical pixel. */
export const S = 0.5;

export function wx(x: number): number {
  return (x - VIEW_W / 2) * S;
}

export function wz(y: number): number {
  return (y - VIEW_H / 2) * S;
}

/** Logical pixel position → world XZ (ground plane). */
export function toWorld(x: number, y: number): { x: number; z: number } {
  return { x: wx(x), z: wz(y) };
}

/** Logical pixel length → world units. */
export function ws(len: number): number {
  return len * S;
}

/**
 * World position of a point on the track at arc length s with signed lateral
 * offset lat (positive = right of travel, matching Track's normal).
 */
export function trackPoint(track: Track, s: number, lat = 0, y = 0): { x: number; y: number; z: number } {
  const f = track.frameAt(s);
  return { x: wx(f.x + f.nx * lat), y, z: wz(f.y + f.ny * lat) };
}
