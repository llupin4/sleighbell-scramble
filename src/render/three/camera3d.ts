// Chase camera pose for the 3D renderer: pure math, no DOM and no three.
//
// The arc-length smoothing state (ChaseCam) is reused as-is — it already
// handles drift smoothing, the lap wrap and recovery teleports — but the
// pose it produces is expressed in world units for a THREE.PerspectiveCamera:
// a position above and behind the racer on the centreline, and a look-at
// target further ahead so the bend, the candy line and the inside exit are
// all visible before the route decision.

import { Track } from '../../game/track';
import type { ChaseState } from '../chase';
import { groundY, toWorld, S } from './convert';

export const CAM3D = {
  /** Camera height above the snow, world units. */
  height: 6.5,
  /** How far ahead of the camera the look-at target sits, world units.
   *  Long enough that a sweeper's exit and its candy line are in frame. */
  lookAhead: 26,
  /** Height of the look-at target, world units. */
  lookHeight: 1.4,
  /** Vertical field of view, degrees. */
  fov: 58,
  near: 0.5,
  far: 600,
};

export interface CamPose {
  /** Camera position, world units. */
  pos: { x: number; y: number; z: number };
  /** Look-at target, world units. */
  target: { x: number; y: number; z: number };
}

/**
 * World-space camera pose from a ChaseCam state. `s` is already trailing the
 * racer by CHASE.camBack; the look target reaches further ahead of the racer
 * so the road curves into view.
 */
export function chasePose(track: Track, state: ChaseState): CamPose {
  const pos = trackPointWorld(track, state.s, state.lat, CAM3D.height);
  // Look ahead of the camera, eased back toward the camera's own lateral so
  // the view swings into the bend without throwing the sled off-centre.
  // state.s is in logical pixels, so the world-unit look-ahead converts via S.
  const ahead = state.s + CAM3D.lookAhead / S;
  const target = trackPointWorld(
    track, ahead, state.lat * 0.55, CAM3D.lookHeight,
  );
  // Heights come from the snow field itself, so the camera rides a crest
  // instead of sinking into it and looking up a climb.
  pos.y += groundY(track, pos.x, pos.z);
  target.y += groundY(track, target.x, target.z);
  return { pos, target };
}

function trackPointWorld(
  track: Track, s: number, lat: number, y: number,
): { x: number; y: number; z: number } {
  const f = track.frameAt(s);
  const p = toWorld(f.x + f.nx * lat, f.y + f.ny * lat);
  return { x: p.x, y, z: p.z };
}
