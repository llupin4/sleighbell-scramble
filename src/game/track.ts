// Track geometry: the one place a course is defined.
//
// A course is a TrackDef — control points, where the boost strip and the
// pickups sit, where the sector gates fall and which landmarks stand beside
// it. The Track class turns one def into a dense sampled centreline; the
// road mesh, the bot routes, the gates, the pickup spots and the course map
// all read that sample set, so the course you drive is the course that
// scores. Adding a course means adding a def, never a second code path.
//
// Logical view is 640x360. Screen coordinates: +x right, +y down. Racing runs
// clockwise on screen: bottom straight westbound, up the left sweeper, top
// straight eastbound, then down the right-hand side back to the start. The
// sampled centreline stays a 12px margin inside the view; the bank and wall
// may overhang the border, which the chase camera and course map cover.

export const VIEW_W = 640;
export const VIEW_H = 360;
export const HUD_H = 48;

/** Half width of the groomed course, in logical pixels. */
export const HALF_W = 24;
/** Depth of the snow bank that guides a wayward sled back. */
export const BANK = 34;
/** Hard wall just beyond the bank: the course must keep this clear of edges. */
export const WALL = HALF_W + BANK + 16;

export interface Pt {
  x: number;
  y: number;
}

/** A landmark standing beside the course. The course builder draws the kinds
 *  it knows; a course may carry none, one or several. */
export type Scenery =
  | { kind: 'pond'; x: number; y: number; rx: number; ry: number }
  | { kind: 'tower'; x: number; y: number; faceX: number; faceY: number }
  | { kind: 'workshop'; x: number; y: number };

/** One height control point of a course's elevation profile. */
export interface ElevPoint {
  /** Fraction of the lap, 0..1. Points must be listed in this order. */
  at: number;
  /** Height above the plain, in logical pixels. */
  h: number;
}

/** A pickup spot, given as a fraction of the lap and a lateral offset. */
export interface SpotDef {
  /** Fraction of the lap, 0..1. */
  at: number;
  /** Signed lateral offset in logical px (positive = right of travel). */
  lat: number;
}

export interface TrackDef {
  /** Stable id: recorded on scores and used by the course screen. */
  id: string;
  name: string;
  /** One line for the course card. */
  blurb: string;
  /**
   * Control points of the closed centreline spline, in racing order. Index 0
   * sits on the start/finish line. The sampled centreline must stay a MARGIN
   * (12px) inside the logical view; the bank and wall may overhang the border
   * now that the chase camera and the auto-fitting course map cover the edges.
   */
  control: Pt[];
  /** Chevron boost strip, as lap fractions and a lateral offset. */
  boost: { s0: number; s1: number; lat: number };
  /** Candy discs, usually on the longer line of a committed corner. */
  candy: SpotDef[];
  /** Mystery presents. */
  presents: SpotDef[];
  /** Sector gate lap fractions. Index 0 is always the finish at s=0. */
  gates?: number[];
  /** Landmarks beside the course, for the 3D scenery. */
  scenery?: Scenery[];
  /**
   * Elevation profile: a height at fractions of the lap. Heights are logical
   * pixels above the plain and the profile wraps, so the last point blends
   * into the first. Omit it for a flat course; the profile only decides the
   * shape of the hills, the driving cost of a climb lives in GRADE.
   */
  elev?: ElevPoint[];
  /** Race length choices; the race stays near two minutes per course. */
  laps: { options: number[]; def: number };
}

export interface TrackSample {
  x: number;
  y: number;
  /** Unit tangent, direction of travel. */
  tx: number;
  ty: number;
  /** Unit normal pointing to the RIGHT of travel. */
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

/** Four sector gates, spread around the loop when a def does not say. */
const DEFAULT_GATES = [0, 0.28, 0.55, 0.78];

/**
 * Clocktower Common: the original millpond circuit. A wide rounded rectangle,
 * flat all the way round, with the pond inside the right-hand sweeper.
 */
export const CLOCKTOWER_COMMON: TrackDef = {
  id: 'clocktower-common',
  name: 'Clocktower Common',
  blurb: 'The millpond loop: a flat sweep past the workshop and the tower.',
  control: [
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
  ],
  // The sweeper spans roughly s in [0.66L, 0.92L]: boost strip on the inside
  // (+lat) exit, candy on the outside (-lat) long line.
  boost: { s0: 0.855, s1: 0.9, lat: HALF_W * 0.5 },
  candy: [
    { at: 0.72, lat: -HALF_W * 0.55 },
    { at: 0.79, lat: -HALF_W * 0.55 },
    { at: 0.86, lat: -HALF_W * 0.55 },
  ],
  // Mystery present on the top straight, just past the workshop.
  presents: [{ at: 0.56, lat: 0 }],
  gates: DEFAULT_GATES,
  // Flat: the Common is a millpond loop, so its hills are the snow banks.
  elev: [],
  // Buildings stand wholly outside HALF_W + BANK, the surface a sled rides;
  // tests/three.test.ts measures every drawn footprint against it. The pond
  // is flat ice tucked under the bank, so it may hug the sweeper.
  scenery: [
    { kind: 'pond', x: 445, y: 204, rx: 55, ry: 46 },
    { kind: 'tower', x: 606, y: 112, faceX: 455, faceY: 150 },
    { kind: 'workshop', x: 274, y: 54 },
  ],
  laps: { options: [3, 6, 9], def: 6 },
};

/**
 * Ridgeline Relay: a long mountain switchback. A climbing straight along the
 * bottom, a hairpin at each end, and a wavy top edge with two crests and a
 * valley between them. Elevation puts a crest on the climb and on each
 * hairpin and gives the height back on the straights: three climbs, each
 * paid for on a descent, so the course reads as a ridgeline from the air.
 */
export const RIDGELINE_RELAY: TrackDef = {
  id: 'ridgeline-relay',
  name: 'Ridgeline Relay',
  blurb: 'A mountain switchback: three crests, two hairpins and one long climb.',
  control: [
    { x: 500, y: 292 }, // 0 start/finish, bottom climbing straight
    { x: 380, y: 297 },
    { x: 250, y: 297 },
    { x: 140, y: 289 },
    { x: 94, y: 240 }, // left hairpin
    { x: 94, y: 175 },
    { x: 130, y: 130 }, // up onto the west crest
    { x: 205, y: 100 },
    { x: 285, y: 180 }, // the valley between the crests
    { x: 365, y: 190 },
    { x: 445, y: 112 }, // up onto the east crest
    { x: 515, y: 100 },
    { x: 556, y: 175 }, // right hairpin
    { x: 556, y: 240 },
  ],
  // Boost on the inside of the left hairpin exit; candy on the outside line
  // through the valley, where the committed corner rewards a clean line.
  boost: { s0: 0.3, s1: 0.34, lat: HALF_W * 0.5 },
  candy: [
    { at: 0.46, lat: -HALF_W * 0.55 },
    { at: 0.52, lat: -HALF_W * 0.55 },
    { at: 0.58, lat: -HALF_W * 0.55 },
  ],
  presents: [{ at: 0.12, lat: 0 }],
  gates: DEFAULT_GATES,
  // Three crests: one early on the climbing straight, then one at each
  // hairpin. The straights in between give the height back, which is what
  // makes the hairpins read as the turns of a switchback rather than crests.
  elev: [
    { at: 0.0, h: 10 },
    { at: 0.12, h: 60 }, // crest on the climbing straight
    { at: 0.24, h: 20 }, // given back on the straight before the hairpin
    { at: 0.38, h: 75 }, // crest at the left hairpin
    { at: 0.5, h: 25 }, // given back down the west slope
    { at: 0.76, h: 20 }, // across the top edge, still low
    { at: 0.9, h: 45 }, // crest climbing into the right hairpin
  ],
  // The valley floor is too narrow for a building — banks on both legs of
  // the dip and firs between them — so the workshop stands in the saddle
  // above the valley, between the crests, clear of road and bank.
  scenery: [{ kind: 'workshop', x: 332, y: 80 }],
  laps: { options: [3, 6], def: 3 },
};

/**
 * Twin Lanterns: a peanut. Two round lobes joined by a pinched waist, and the
 * waist carries a chicane: the centreline snakes north then south through the
 * neck on one side and mirrors that on the other, so the pinch is something
 * you drive, not just something you see. Gentle rollers ride over the waist.
 * The pond sits in one lobe and the workshop in the other, so the two
 * landmarks read as the two lanterns of the name.
 */
export const TWIN_LANTERNS: TrackDef = {
  id: 'twin-lanterns',
  name: 'Twin Lanterns',
  blurb: 'Two lantern-lit lobes joined by a pinched waist: a peanut in the snow.',
  // The waist chicane is symmetric under a 180-degree turn about (320,180):
  // every bottom-side point mirrors a top-side point, so both lobes stay
  // round and both waist crossings feel the same.
  control: [
    { x: 580, y: 180 }, // 0 start/finish, east point of the right lobe
    { x: 544, y: 231 },
    { x: 461, y: 260 },
    { x: 390, y: 260 },
    { x: 340, y: 230 }, // chicane: pinch north into the waist
    { x: 300, y: 240 }, // chicane: back south through the neck
    { x: 250, y: 260 },
    { x: 179, y: 258 },
    { x: 96, y: 231 },
    { x: 60, y: 180 }, // west point of the left lobe
    { x: 96, y: 129 },
    { x: 179, y: 100 },
    { x: 250, y: 100 },
    { x: 300, y: 130 }, // mirrored chicane through the waist
    { x: 340, y: 120 },
    { x: 390, y: 100 },
    { x: 461, y: 100 },
    { x: 544, y: 129 },
  ],
  // Boost on the inside of the right lobe's exit sweeper; candy on the outside
  // long line through the same sweeper.
  boost: { s0: 0.1, s1: 0.14, lat: HALF_W * 0.5 },
  candy: [
    { at: 0.86, lat: -HALF_W * 0.55 },
    { at: 0.92, lat: -HALF_W * 0.55 },
    { at: 0.98, lat: -HALF_W * 0.55 },
  ],
  presents: [{ at: 0.4, lat: 0 }],
  gates: DEFAULT_GATES,
  // Gentle rollers over the waist: two soft humps, no real climb.
  elev: [
    { at: 0.0, h: 8 },
    { at: 0.25, h: 30 }, // first roller
    { at: 0.5, h: 10 }, // the waist
    { at: 0.75, h: 30 }, // second roller
  ],
  scenery: [
    { kind: 'pond', x: 480, y: 180, rx: 48, ry: 40 },
    // Left-lobe middle: far enough in that no bank of the lobe reaches it.
    { kind: 'workshop', x: 170, y: 180 },
  ],
  laps: { options: [3, 6, 9], def: 6 },
};

/**
 * Starlight Point: a rounded triangle with three tight points. The longest lap
 * in the catalogue, and each point is a climb: the profile peaks at every
 * corner, so you launch off a crest each time you turn.
 */
export const STARLIGHT_POINT: TrackDef = {
  id: 'starlight-point',
  name: 'Starlight Point',
  blurb: 'A rounded triangle of three tight points, each one a climb to the summit.',
  control: [
    { x: 596, y: 180 }, // 0 start/finish, east point
    { x: 556, y: 228 },
    { x: 476, y: 254 },
    { x: 405, y: 270 },
    { x: 344, y: 295 },
    { x: 260, y: 318 }, // south-west point
    { x: 162, y: 312 },
    { x: 104, y: 270 },
    { x: 99, y: 218 },
    { x: 110, y: 180 },
    { x: 99, y: 142 },
    { x: 104, y: 90 },
    { x: 162, y: 48 }, // north-west point
    { x: 260, y: 42 },
    { x: 344, y: 65 },
    { x: 405, y: 80 },
    { x: 476, y: 106 },
    { x: 556, y: 132 },
  ],
  // Boost on the straight between two points; candy on the outside line of the
  // first corner, where the climb wants a committed exit.
  boost: { s0: 0.24, s1: 0.28, lat: HALF_W * 0.5 },
  candy: [
    { at: 0.33, lat: -HALF_W * 0.55 },
    { at: 0.39, lat: -HALF_W * 0.55 },
    { at: 0.45, lat: -HALF_W * 0.55 },
  ],
  presents: [{ at: 0.62, lat: 0 }],
  gates: DEFAULT_GATES,
  // A peak at each of the three points, with a descent between them: every
  // corner is a climb out of a valley and down onto the next straight.
  elev: [
    { at: 0.0, h: 55 }, // east point
    { at: 0.17, h: 15 },
    { at: 0.33, h: 60 }, // south-west point
    { at: 0.5, h: 15 },
    { at: 0.67, h: 60 }, // north-west point
    { at: 0.83, h: 15 },
  ],
  scenery: [{ kind: 'pond', x: 320, y: 180, rx: 60, ry: 50 }],
  laps: { options: [3, 6], def: 3 },
};

/** The catalogue. Order is the order the course screen offers them. */
export const TRACKS: TrackDef[] = [
  CLOCKTOWER_COMMON,
  RIDGELINE_RELAY,
  TWIN_LANTERNS,
  STARLIGHT_POINT,
];

export function trackById(id: string): TrackDef | undefined {
  return TRACKS.find((t) => t.id === id);
}

export class Track {
  /** The definition this course was built from. */
  readonly def: TrackDef;
  /** Dense samples of the closed centreline. */
  readonly samples: TrackSample[] = [];
  /** Total centreline length. */
  readonly length: number;
  /** Sector gates in racing order; the finish line is gate index 0. */
  readonly gates: Gate[] = [];
  /** Chevron boost strip on the inside of its corner. */
  readonly boostStrip: { s0: number; s1: number; lat: number };
  /** Candy discs on the committed corner's longer line. */
  readonly candySpots: FeatureSpot[] = [];
  /** Mystery presents on their straights. */
  readonly presentSpots: FeatureSpot[] = [];
  /** Landmarks beside the course. */
  readonly scenery: Scenery[];
  /** Height above the plain at every sample, in logical pixels. */
  readonly heights: number[] = [];

  constructor(def: TrackDef = CLOCKTOWER_COMMON) {
    this.def = def;
    this.scenery = def.scenery ?? [];
    // Sample the closed Catmull-Rom spline densely (~2px steps).
    const n = def.control.length;
    const raw: Pt[] = [];
    const STEPS = 48;
    for (let i = 0; i < n; i++) {
      const p0 = def.control[(i - 1 + n) % n];
      const p1 = def.control[i];
      const p2 = def.control[(i + 1) % n];
      const p3 = def.control[(i + 2) % n];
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
    for (const q of this.samples) this.heights.push(this.elevAtFrac(q.s / s));

    const L = this.length;
    // Sector gates: the finish plus three lines spread around the loop.
    for (const f of def.gates ?? DEFAULT_GATES) {
      const sm = this.sampleAt(f * L);
      this.gates.push({
        s: f * L,
        a: { x: sm.x - sm.nx * (HALF_W + 10), y: sm.y - sm.ny * (HALF_W + 10) },
        b: { x: sm.x + sm.nx * (HALF_W + 10), y: sm.y + sm.ny * (HALF_W + 10) },
        tx: sm.tx,
        ty: sm.ty,
      });
    }

    this.boostStrip = {
      s0: def.boost.s0 * L,
      s1: def.boost.s1 * L,
      lat: def.boost.lat,
    };
    for (const c of def.candy) {
      const sm = this.sampleAt(c.at * L);
      this.candySpots.push({
        x: sm.x + sm.nx * c.lat,
        y: sm.y + sm.ny * c.lat,
        s: c.at * L,
        lat: c.lat,
      });
    }
    for (const p of def.presents) {
      const sm = this.sampleAt(p.at * L);
      this.presentSpots.push({
        x: sm.x + sm.nx * p.lat,
        y: sm.y + sm.ny * p.lat,
        s: p.at * L,
        lat: p.lat,
      });
    }
  }

  /**
   * Height of the elevation profile at a fraction of the lap. Smoothstep
   * between control points: the grade peaks between two crests instead of
   * spiking at each one, so a hill reads as a hill and not a kink.
   */
  private elevAtFrac(f: number): number {
    const pts = this.def.elev;
    if (!pts || pts.length === 0) return 0;
    if (pts.length === 1) return pts[0].h;
    const w = ((f % 1) + 1) % 1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      // The last segment wraps past 1.0 back onto the first control point.
      const bAt = i + 1 < pts.length ? b.at : b.at + 1;
      if (w < a.at || w > bAt) continue;
      const t = bAt === a.at ? 0 : (w - a.at) / (bAt - a.at);
      const u = t * t * (3 - 2 * t);
      return a.h + (b.h - a.h) * u;
    }
    // Before the first control point: hold its height until the profile starts.
    return pts[0].h;
  }

  /** Height above the plain at arc length s, in logical pixels. */
  elevAt(s: number): number {
    return this.elevAtFrac(s / this.length);
  }

  /**
   * Grade along the racing direction at arc length s: rise over run, positive
   * uphill. Central difference over GRADE_SPAN px, so one bumpy sample cannot
   * make a sled lurch.
   */
  gradeAt(s: number): number {
    const span = 6;
    return (this.elevAt(s + span) - this.elevAt(s - span)) / (2 * span);
  }

  /** The first landmark of a kind, when the course has one. */
  sceneryOf<K extends Scenery['kind']>(
    kind: K,
  ): Extract<Scenery, { kind: K }> | undefined {
    return this.scenery.find((sc): sc is Extract<Scenery, { kind: K }> => sc.kind === kind);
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