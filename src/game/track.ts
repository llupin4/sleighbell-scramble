// Clocktower Common — the one place track geometry is defined.
// Rendering, bot routes, gates and progress are all derived from this module.
//
// Logical view is 640x360 with a HUD strip reserved above the circuit.
// Screen coordinates: +x right, +y down. The racing direction runs
// clockwise on screen: bottom straight westbound, up the left sweeper,
// top straight eastbound past the workshop, then a right-hand sweeper
// down around the millpond and back to the clocktower straight.

export const VIEW_W = 640;
export const VIEW_H = 360;
export const HUD_H = 48;

/** Half width of the groomed course, in logical pixels. */
export const HALF_W = 24;
/** Depth of the snow bank that guides a wayward sled back. */
export const BANK = 34;

export interface Pt {
  x: number;
  y: number;
}

/**
 * Control points of the closed centreline spline, in racing order.
 * Index 0 sits on the lower straight just past the start/finish line,
 * which faces left (west) under the brass bell.
 */
const CONTROL: Pt[] = [
  { x: 470, y: 281 }, // 0  start/finish, lower straight
  { x: 330, y: 285 },
  { x: 190, y: 281 },
  { x: 118, y: 244 }, // left sweeper climbing between the firs
  { x: 96, y: 180 },
  { x: 118, y: 150 },
  { x: 200, y: 128 },
  { x: 330, y: 124 }, // top straight past the toy workshop
  { x: 455, y: 128 },
  { x: 540, y: 156 }, // pond sweeper begins
  { x: 562, y: 212 },
  { x: 536, y: 256 }, // pond sweeper exit, chevrons on the inside
];

// The course must stay clear of the HUD strip (y < HUD_H) and the view edges
// even at the hard wall (HALF_W + BANK + bankExtra = 74px from the centreline).
// Control points above keep 74px inside every edge: top y>=122, bottom y<=286,
// left x>=74, right x<=566.

export interface TrackSample {
  x: number;
  y: number;
  /** Unit tangent, direction of travel. */
  tx: number;
  ty: number;
  /** Unit normal pointing to the RIGHT of travel (toward the pond side). */
  nx: number;
  ny: number;
  /** Arc length from the start/finish line. */
  s: number;
}

export interface Gate {
  /** Arc length position of the gate line. */
  s: number;
  /** Gate endpoints (perpendicular to the centreline). */
  a: Pt;
  b: Pt;
  /** Unit tangent through the gate, direction of a legal crossing. */
  tx: number;
  ty: number;
}

export interface FeatureSpot {
  x: number;
  y: number;
  s: number;
  /** Signed lateral offset used to place the spot (positive = right of travel). */
  lat: number;
}

function catmullRom(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export class Track {
  /** Dense samples of the closed centreline. */
  readonly samples: TrackSample[] = [];
  /** Total centreline length. */
  readonly length: number;
  /** Sector gates in racing order; the finish line is gate index 0. */
  readonly gates: Gate[] = [];
  /** Chevron boost strip on the inside exit of the pond sweeper. */
  readonly boostStrip: { s0: number; s1: number; lat: number };
  /** Three candy discs on the longer outside line of the pond sweeper. */
  readonly candySpots: FeatureSpot[] = [];
  /** Mystery presents on the top straight by the workshop. */
  readonly presentSpots: FeatureSpot[] = [];
  /** The millpond itself, for rendering. */
  readonly pond: { cx: number; cy: number; rx: number; ry: number };

  constructor() {
    // Sample the closed Catmull-Rom spline densely (~2px steps).
    const n = CONTROL.length;
    const raw: Pt[] = [];
    const STEPS = 48;
    for (let i = 0; i < n; i++) {
      const p0 = CONTROL[(i - 1 + n) % n];
      const p1 = CONTROL[i];
      const p2 = CONTROL[(i + 1) % n];
      const p3 = CONTROL[(i + 2) % n];
      for (let j = 0; j < STEPS; j++) raw.push(catmullRom(p0, p1, p2, p3, j / STEPS));
    }
    // Cumulative arc length.
    let s = 0;
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      const q = raw[(i + 1) % raw.length];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.hypot(dx, dy) || 1e-9;
      this.samples.push({ x: p.x, y: p.y, tx: dx / d, ty: dy / d, nx: -dy / d, ny: dx / d, s });
      s += d;
    }
    this.length = s;

    // Sector gates: finish (s=0) plus three sector lines spread around the
    // loop. The s=0.75L gate sits in the pond sweeper so the inside strip
    // and the outside candy line both cross the same sector gate.
    const gateFracs = [0, 0.28, 0.55, 0.78];
    for (const f of gateFracs) {
      const sm = this.sampleAt(f * this.length);
      this.gates.push({
        s: f * this.length,
        a: { x: sm.x - sm.nx * (HALF_W + 10), y: sm.y - sm.ny * (HALF_W + 10) },
        b: { x: sm.x + sm.nx * (HALF_W + 10), y: sm.y + sm.ny * (HALF_W + 10) },
        tx: sm.tx,
        ty: sm.ty,
      });
    }

    // Pond sweeper spans roughly s in [0.66L, 0.92L]. Boost strip on the
    // inside (+lat) exit; candy on the outside (-lat) long line.
    const L = this.length;
    this.boostStrip = { s0: 0.855 * L, s1: 0.9 * L, lat: HALF_W * 0.5 };
    for (const f of [0.72, 0.79, 0.86]) {
      const sm = this.sampleAt(f * L);
      const lat = -HALF_W * 0.55;
      this.candySpots.push({ x: sm.x + sm.nx * lat, y: sm.y + sm.ny * lat, s: f * L, lat });
    }
    // Mystery present on the top straight, just past the workshop.
    {
      const sm = this.sampleAt(0.56 * L);
      this.presentSpots.push({ x: sm.x, y: sm.y, s: 0.56 * L, lat: 0 });
    }

    this.pond = { cx: 445, cy: 204, rx: 55, ry: 46 };
  }

  sampleAt(s: number): TrackSample {
    return this.samples[this.sampleIdxAt(s)];
  }

  /** Index of the last sample at or before arc length s (wraps). */
  sampleIdxAt(s: number): number {
    const L = this.length;
    const w = ((s % L) + L) % L;
    // Binary search by arc length.
    let lo = 0;
    let hi = this.samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].s <= w) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /**
   * Point on the centreline at arc length s, linearly interpolated between
   * the two bracketing samples. sampleAt() snaps to the ~2px sample grid,
   * which makes anything driven by it (the chase camera) crawl-then-lurch;
   * rendering wants the smooth version.
   */
  pointAt(s: number): { x: number; y: number } {
    const f = this.frameAt(s);
    return { x: f.x, y: f.y };
  }

  /**
   * Smooth track frame at arc length s: position and normal linearly
   * interpolated between the bracketing samples. sampleAt() snaps to the
   * ~2px sample grid, which makes anything driven by it (the chase camera
   * and the road rings) crawl-then-lurch instead of gliding.
   */
  frameAt(s: number): { x: number; y: number; nx: number; ny: number } {
    const L = this.length;
    const w = ((s % L) + L) % L;
    const i = this.sampleIdxAt(w);
    const a = this.samples[i];
    const b = this.samples[(i + 1) % this.samples.length];
    const bs = b.s >= a.s ? b.s : b.s + L;
    const span = bs - a.s;
    const f = span > 0 ? Math.max(0, Math.min(1, (w - a.s) / span)) : 0;
    let nx = a.nx + (b.nx - a.nx) * f;
    let ny = a.ny + (b.ny - a.ny) * f;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx, ny };
  }

  /**
   * Project a world position onto the centreline. Returns arc length and
   * signed lateral offset (positive = right of travel). Uses a local search
   * window around a hint index when provided, falling back to full search.
   */
  project(x: number, y: number, hintIndex = -1): { s: number; lat: number; index: number } {
    const m = this.samples.length;
    let best = -1;
    let bestD = Infinity;
    const scan = (from: number, count: number) => {
      const start = ((from % m) + m) % m;
      for (let k = 0; k < count; k++) {
        const i = (start + k) % m;
        const p = this.samples[i];
        const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    };
    if (hintIndex >= 0) scan(hintIndex - 40, 81);
    if (best < 0 || bestD > 90 * 90) {
      bestD = Infinity;
      best = -1;
      scan(0, m);
    }
    const p = this.samples[best];
    const dx = x - p.x;
    const dy = y - p.y;
    const lat = dx * p.nx + dy * p.ny;
    return { s: p.s, lat, index: best };
  }

  /**
   * Like project(), but refines the arc length by projecting the point onto
   * the two centreline segments adjacent to the nearest sample. The plain
   * result snaps to the ~2px sample grid, which made the chase camera (and
   * everything anchored to it) lurch once per sample instead of gliding.
   * Only used for rendering; lap/gate logic keeps the quantised version.
   */
  projectFine(x: number, y: number, hintIndex = -1): { s: number; lat: number; index: number } {
    const base = this.project(x, y, hintIndex);
    const m = this.samples.length;
    const L = this.length;
    let bestS = base.s;
    let bestLat = base.lat;
    let bestD = Infinity;
    for (const j of [(base.index - 1 + m) % m, base.index]) {
      const a = this.samples[j];
      const b = this.samples[(j + 1) % m];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len2 = ex * ex + ey * ey || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / len2));
      const qx = a.x + t * ex;
      const qy = a.y + t * ey;
      const d = (x - qx) * (x - qx) + (y - qy) * (y - qy);
      if (d < bestD) {
        bestD = d;
        bestS = (((a.s + t * Math.sqrt(len2)) % L) + L) % L;
        bestLat = (x - qx) * a.nx + (y - qy) * a.ny;
      }
    }
    return { s: bestS, lat: bestLat, index: base.index };
  }


  /** Signed shortest arc distance from a to b along the loop, in (-L/2, L/2]. */
  delta(a: number, b: number): number {
    const L = this.length;
    let d = ((b - a) % L + L) % L;
    if (d > L / 2) d -= L;
    return d;
  }
}

/** Segment intersection test used for gate crossings. */
export function segmentsCross(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}