// The single sim→world conversion for the Three.js renderer.
//
// The simulation lives in a 640x360 logical pixel space (+x right, +y down).
// The 3D course is a Y-up world: sim x maps to world X, sim y maps to world
// Z, and the ground plane is Y=0. Everything else — road ribbon, banks,
// pickups, gates, sprite placement, camera poses — goes through these two
// functions so gameplay positions and rendered positions can never drift.

import * as THREE from 'three';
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

/** World X → logical x. */
export function ux(x: number): number {
  return x / S + VIEW_W / 2;
}

/** World Z → logical y. */
export function uy(z: number): number {
  return z / S + VIEW_H / 2;
}

/**
 * How far the snow ridge stays at full course height before it fades down to
 * the plain. Wide enough that a banked turn's inside leg stays on the hill,
 * short enough that a hairpin's two legs never merge into one plateau.
 */
export const RIDGE = { full: 78, fade: 250 };

/** Grid spacing of the terrain patch, in logical px. */
export const TERRAIN_STEP = 10;

/**
 * Height of the snow field at a logical-space point.
 *
 * Height is a property of the *nearest* bit of course, not of arc length: a
 * tree at the side of the road stands on the hill beside it. Inside the ridge
 * that is the course's own elevation; beyond it the ridge fades back to the
 * plain over RIDGE.fade.
 */
function makeTerrainSampler(track: Track): (x: number, y: number) => number {
  const pts: Array<{ x: number; y: number; h: number }> = [];
  const n = track.samples.length;
  // Subsample the centreline: every sample is a distance check per vertex and
  // four samples apart still resolves the ridge far finer than the mesh grid.
  for (let i = 0; i < n; i += 4) pts.push({ x: track.samples[i].x, y: track.samples[i].y, h: track.heights[i] });
  const last = track.samples[n - 1];
  if (pts[pts.length - 1].x !== last.x) pts.push({ x: last.x, y: last.y, h: track.heights[n - 1] });
  // Width of the gaussian that blends nearby legs of the course together.
  // Wide enough to erase the cliff a hard nearest-leg pick leaves where two
  // legs pass close (loop interiors, a peanut waist), narrow enough that a
  // leg still owns the snow under its own road.
  const BLEND = 30;
  return (x: number, y: number): number => {
    let best = Infinity;
    for (const p of pts) {
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < best) best = d;
    }
    const dist = Math.sqrt(best);
    if (dist > RIDGE.fade) return 0;
    let wsum = 0;
    let hsum = 0;
    for (const p of pts) {
      const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      const w = Math.exp(-d2 / (BLEND * BLEND));
      wsum += w;
      hsum += w * p.h;
    }
    const bh = hsum / wsum;
    if (dist <= RIDGE.full) return bh;
    const t = Math.min(1, (dist - RIDGE.full) / (RIDGE.fade - RIDGE.full));
    return bh * (1 - t * t * (3 - 2 * t));
  };
}

/**
 * The snow field as the mesh that draws it: a grid of world-unit heights.
 *
 * A course hill is steeper than one grid cell can represent, so the smooth
 * profile and the drawn surface disagree by a pixel or two. The road reads
 * the grid rather than the profile, which is what keeps it from sinking into
 * its own bank; buildTerrain reads the same grid, so there is one surface.
 */
export interface GroundGrid {
  x0: number;
  y0: number;
  step: number;
  cols: number;
  rows: number;
  /** World-unit heights, row-major, already in world units. */
  h: Float32Array;
}

const groundCache = new WeakMap<Track, { smooth: (x: number, y: number) => number; grid: GroundGrid }>();

function groundOf(track: Track): { smooth: (x: number, y: number) => number; grid: GroundGrid } {
  let g = groundCache.get(track);
  if (g) return g;
  const smooth = makeTerrainSampler(track);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const step = TERRAIN_STEP;
  const x0 = Math.floor((minX - RIDGE.fade) / step) * step;
  const x1 = Math.ceil((maxX + RIDGE.fade) / step) * step;
  const y0 = Math.floor((minY - RIDGE.fade) / step) * step;
  const y1 = Math.ceil((maxY + RIDGE.fade) / step) * step;
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((y1 - y0) / step) + 1;
  const h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      h[j * cols + i] = ws(smooth(x0 + i * step, y0 + j * step));
    }
  }
  g = { smooth, grid: { x0, y0, step, cols, rows, h } };
  groundCache.set(track, g);
  return g;
}

/** The shared snow-field grid, in world units. */
export function groundGrid(track: Track): GroundGrid {
  return groundOf(track).grid;
}

/** Height of the snow field at a logical-space point, in logical px. */
export function groundL(track: Track, x: number, y: number): number {
  return groundOf(track).smooth(x, y);
}

/**
 * World height of the snow *mesh* under a world-space XZ position. buildTerrain
 * draws each grid cell as two triangles sharing the anti-diagonal, so this
 * interpolates the same two triangles: bilinear would disagree with the drawn
 * snow by the cell twist, and anything riding this (road, sleds, chase camera)
 * would sit on a surface the player never sees.
 */
export function groundY(track: Track, worldX: number, worldZ: number): number {
  const { x0, y0, step, cols, rows, h } = groundOf(track).grid;
  const fx = (ux(worldX) - x0) / step;
  const fz = (uy(worldZ) - y0) / step;
  const i = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(rows - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - i));
  const tz = Math.max(0, Math.min(1, fz - j));
  // Cell corners as buildTerrain indexes them: a, b, d, e.
  const a = h[j * cols + i];
  const b = h[j * cols + i + 1];
  const d = h[(j + 1) * cols + i];
  const e = h[(j + 1) * cols + i + 1];
  // Triangle (a, d, b) covers tx + tz <= 1, triangle (b, d, e) the rest.
  return tx + tz <= 1
    ? a + (b - a) * tx + (d - a) * tz
    : e + (d - e) * (1 - tx) + (b - e) * (1 - tz);
}

/**
 * Normal of the drawn snow at a world-space XZ position, for laying flat
 * props (boost chevrons) on slopes instead of pinning them to one height.
 */
export function groundNormal(track: Track, worldX: number, worldZ: number, eps = 2): THREE.Vector3 {
  const dx = groundY(track, worldX + eps, worldZ) - groundY(track, worldX - eps, worldZ);
  const dz = groundY(track, worldX, worldZ + eps) - groundY(track, worldX, worldZ - eps);
  return new THREE.Vector3(-dx / (2 * eps), 1, -dz / (2 * eps)).normalize();
}

/**
 * World height of the snow under a sim-space point. Everything the renderer
 * drops on the course — sleds, clouds, cookies, roaming pickups — sits on
 * this rather than on a flat Y=0, so a crest carries it up with it.
 */
export function surfaceY(track: Track, x: number, y: number): number {
  return groundY(track, wx(x), wz(y));
}

/**
 * World position of a point on the track at arc length s with signed lateral
 * offset lat (positive = right of travel, matching Track's normal).
 */
export function trackPoint(track: Track, s: number, lat = 0, y = 0): { x: number; y: number; z: number } {
  const f = track.frameAt(s);
  return { x: wx(f.x + f.nx * lat), y, z: wz(f.y + f.ny * lat) };
}
