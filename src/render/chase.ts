// Pseudo-3D chase camera: pure projection math, no DOM.
//
// The camera is anchored to the track, not to free space: its arc position
// trails the focused racer along the centreline and its lateral offset and
// yaw are exponentially smoothed. That gives one place to fix the three
// cases where a free camera snaps: drifting (smoothed yaw), the lap wrap
// (all arc math goes through Track.delta/sampleAt, which wrap) and recovery
// teleports (an explicit jump test re-seeds the smoothing state).

import { Track, HALF_W, BANK } from '../game/track';

export const CHASE = {
  /** Camera trails the racer by this much arc length. */
  camBack: 26,
  /** Perspective focal length in logical pixels. */
  focal: 140,
  /** Camera height above the snow, in logical pixels. */
  camH: 20,
  /** Near clip: anything closer than this is not projected. */
  near: 12,
  /** How far ahead of the camera the road is drawn. */
  drawDist: 300,
  /** Horizon line as a fraction of viewport height. */
  horizonFrac: 0.42,
  /** Road cross-sections every this many arc-length pixels. */
  roadStep: 8,
  /** Exponential smoothing rates (per second) for lateral and yaw. */
  latSmooth: 6,
  yawSmooth: 5,
  /** A racer arc jump beyond this is a recovery teleport: snap, do not glide. */
  snapJump: 80,
};

export interface Projected {
  /** Screen x. */
  x: number;
  /** Screen y of the ground point. */
  y: number;
  /** Pixel scale: multiply world sizes by this. */
  k: number;
  /** Forward distance in front of the camera. */
  fwd: number;
}

/** Shortest signed angle from a to b, in (-PI, PI]. */
export function shortestAngleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface ChaseState {
  /** Arc position of the camera on the centreline. */
  s: number;
  /** Smoothed lateral offset of the camera (positive = right of travel). */
  lat: number;
  /** Smoothed camera yaw, radians, world frame. */
  yaw: number;
}

export class ChaseCam {
  state: ChaseState = { s: 0, lat: 0, yaw: 0 };
  private lastRS = NaN;
  private vw: number;
  private vh: number;

  constructor(vw: number, vh: number) {
    this.vw = vw;
    this.vh = vh;
  }

  resize(vw: number, vh: number): void {
    this.vw = vw;
    this.vh = vh;
  }

  get horizonY(): number {
    return this.vh * CHASE.horizonFrac;
  }

  get cx(): number {
    return this.vw / 2;
  }

  /** Target camera state that follows a racer position. */
  target(track: Track, x: number, y: number): { s: number; lat: number; yaw: number } {
    // projectFine keeps s continuous; the quantised project() would make
    // the camera crawl-then-lurch once per ~2px centreline sample.
    const proj = track.projectFine(x, y);
    const s = proj.s - CHASE.camBack;
    const sm = track.sampleAt(s);
    return { s, lat: proj.lat, yaw: Math.atan2(sm.ty, sm.tx) };
  }

  /**
   * Advance the smoothing state toward the racer. `dt` is seconds.
   * Returns true when the state was re-seeded (first frame or recovery).
   */
  update(track: Track, racer: { x: number; y: number }, dt: number): boolean {
    const t = this.target(track, racer.x, racer.y);
    // Compare racer arc positions (pre-camBack) so a recovery teleport is
    // the only thing that can exceed the snap threshold.
    const racerS = t.s + CHASE.camBack;
    const jump = Number.isFinite(this.lastRS)
      ? Math.abs(track.delta(this.lastRS, racerS))
      : Infinity;
    const snap = !Number.isFinite(this.state.yaw) || jump > CHASE.snapJump;
    if (snap) {
      this.state.s = t.s;
      this.state.lat = t.lat;
      this.state.yaw = t.yaw;
    } else {
      const kl = Math.min(1, dt * CHASE.latSmooth);
      const ky = Math.min(1, dt * CHASE.yawSmooth);
      this.state.lat += (t.lat - this.state.lat) * kl;
      this.state.yaw += shortestAngleDiff(this.state.yaw, t.yaw) * ky;
      this.state.s = t.s;
    }
    this.lastRS = racerS;
    return snap;
  }

  /** World camera position from the current state. */
  camPos(track: Track): { x: number; y: number } {
    const f = track.frameAt(this.state.s);
    return {
      x: f.x + f.nx * this.state.lat,
      y: f.y + f.ny * this.state.lat,
    };
  }

  /**
   * Project a world point into the viewport. Returns null when the point is
   * behind the near plane; callers must not draw it.
   */
  project(track: Track, x: number, y: number): Projected | null {
    const cam = this.camPos(track);
    const cos = Math.cos(this.state.yaw);
    const sin = Math.sin(this.state.yaw);
    const dx = x - cam.x;
    const dy = y - cam.y;
    const fwd = dx * cos + dy * sin;
    if (fwd < CHASE.near) return null;
    const lat = -dx * sin + dy * cos;
    const k = CHASE.focal / fwd;
    return { x: this.cx + lat * k, y: this.horizonY + CHASE.camH * k, k, fwd };
  }

  /** Project a point at an arc offset ahead of the camera, with a lateral shift. */
  projectAhead(track: Track, ahead: number, lat: number): Projected | null {
    const f = track.frameAt(this.state.s + ahead);
    return this.project(track, f.x + f.nx * lat, f.y + f.ny * lat);
  }
}

/**
 * Spectate picks, in racer-id order of the frozen standings.
 *
 * The default view after the bell rides the sled right behind the human:
 * the race is over, so the interesting sled is the one that just missed
 * them. A human who took last has no sled behind, so fall back to the one
 * ahead rather than cutting to nothing.
 */
export function spectateDefault(standings: number[], humanId: number): number | null {
  const i = standings.indexOf(humanId);
  if (i < 0) return null;
  return standings[i + 1] ?? standings[i - 1] ?? null;
}

/** Step `dir` places through the standings, wrapping at both ends. */
export function cycleStandings(standings: number[], current: number, dir: number): number {
  const i = standings.indexOf(current);
  if (i < 0 || standings.length === 0) return standings[0];
  const n = standings.length;
  return standings[(i + dir + n) % n];
}

/** Road cross-section lateral bounds, in track-normal units. */
export const ROAD_EDGES = {
  bank: HALF_W + BANK,
  course: HALF_W,
};