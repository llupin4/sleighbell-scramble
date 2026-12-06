// Track geometry invariants and the character deal.

import { describe, expect, it } from 'vitest';
import {
  Track, HALF_W, VIEW_W, VIEW_H, TRACKS, CLOCKTOWER_COMMON, trackById,
} from '../src/game/track';
import { SLED } from '../src/game/constants';
import { dealCards, shuffle, ROSTER } from '../src/game/roster';
import { mulberry32 } from './helpers';

/**
 * How far a course keeps its centreline from the view edge. The old rule kept
 * the whole bank and wall inside 640x360, which came from the 2D renderer that
 * drew the entire circuit. Nothing draws the whole course any more: the chase
 * camera follows the sled and the course map scales itself to the course's own
 * bounds, so only the centreline has to stay in the logical view.
 */
const MARGIN = 12;

/**
 * Closest approach between two parts of the course that are far apart around
 * the lap. The groomed ribbon is 2*HALF_W wide, so two lanes must stay further
 * apart than that or they overlap; 100 leaves a clear snow gap between them.
 */
const MIN_PASS = 100;

/** Two samples this far apart around the lap count as different parts. */
const FAR_APART = 0.22;

function tightestPass(track: Track): number {
  const s = track.samples;
  let near = Infinity;
  for (let i = 0; i < s.length; i += 2) {
    for (let j = i + 2; j < s.length; j += 2) {
      if (Math.abs(track.delta(s[i].s, s[j].s)) < FAR_APART * track.length) continue;
      near = Math.min(near, Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y));
    }
  }
  return near;
}

/** Smallest radius of curvature, from the circumradius of three samples. */
function tightestCorner(track: Track): number {
  const s = track.samples;
  let rMin = Infinity;
  for (let i = 0; i < s.length; i++) {
    const a = s[(i - 4 + s.length) % s.length];
    const b = s[i];
    const c = s[(i + 4) % s.length];
    const ab = Math.hypot(b.x - a.x, b.y - a.y);
    const bc = Math.hypot(c.x - b.x, c.y - b.y);
    const ca = Math.hypot(c.x - a.x, c.y - a.y);
    const area = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
    if (area > 1e-6) rMin = Math.min(rMin, (ab * bc * ca) / (4 * area));
  }
  return rMin;
}

describe('track catalogue', () => {
  it('lists every course with a unique id and a race length pick', () => {
    expect(TRACKS.length).toBeGreaterThanOrEqual(1);
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(TRACKS.length);
    for (const def of TRACKS) {
      expect(trackById(def.id)).toBe(def);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.blurb.length).toBeGreaterThan(0);
      expect(def.control.length).toBeGreaterThanOrEqual(6);
      expect(def.laps.options).toContain(def.laps.def);
      // Four sector gates: the finish plus three, spread around the loop.
      const gates = def.gates ?? [0, 0.28, 0.55, 0.78];
      expect(gates[0]).toBe(0);
      expect(gates.length).toBe(4);
      for (let i = 1; i < gates.length; i++) expect(gates[i]).toBeGreaterThan(gates[i - 1]);
    }
  });

  it('defaults to Clocktower Common', () => {
    expect(new Track().def).toBe(CLOCKTOWER_COMMON);
    expect(new Track().length).toBe(new Track(CLOCKTOWER_COMMON).length);
  });
});

describe('every course geometry', () => {
  for (const def of TRACKS) {
    describe(def.id, () => {
      const track = new Track(def);

      it('keeps its centreline inside the logical view', () => {
        for (const p of track.samples) {
          expect(p.x).toBeGreaterThanOrEqual(MARGIN);
          expect(p.x).toBeLessThanOrEqual(VIEW_W - MARGIN);
          expect(p.y).toBeGreaterThanOrEqual(MARGIN);
          expect(p.y).toBeLessThanOrEqual(VIEW_H - MARGIN);
        }
      });

      it('has a lap length that supports an ~18-24s clean lap', () => {
        expect(track.length).toBeGreaterThan(900);
        expect(track.length).toBeLessThan(1300);
      });

      it('keeps two parts of the course far enough apart to read as two', () => {
        expect(tightestPass(track)).toBeGreaterThanOrEqual(MIN_PASS);
      });

      // Below this radius the sled cannot hold the corner at full throttle:
      // topSpeed / turn is its tightest turn, and braking only widens it.
      it('has no corner tighter than the sled can turn', () => {
        expect(tightestCorner(track)).toBeGreaterThanOrEqual(SLED.topSpeed / SLED.turn);
      });

      it('orders sector gates around the loop and squares them to the track', () => {
        const s = track.gates.map((g) => g.s);
        expect(s[0]).toBe(0);
        for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
        for (const g of track.gates) {
          const gx = g.b.x - g.a.x;
          const gy = g.b.y - g.a.y;
          const dot = (gx * g.tx + gy * g.ty) / Math.hypot(gx, gy);
          expect(Math.abs(dot)).toBeLessThan(0.05);
        }
      });

      it('projects sample points back onto themselves', () => {
        for (const frac of [0, 0.13, 0.37, 0.52, 0.68, 0.91]) {
          const p = track.sampleAt(frac * track.length);
          const proj = track.project(p.x, p.y);
          expect(Math.abs(track.delta(proj.s, p.s))).toBeLessThan(3);
        }
      });

      it('keeps its pickups and boost strip on the course', () => {
        for (const spot of [...track.candySpots, ...track.presentSpots]) {
          expect(Math.abs(spot.lat)).toBeLessThanOrEqual(HALF_W);
        }
        expect(track.boostStrip.lat).toBeGreaterThan(0);
      });
    });
  }
});

/**
 * The lap-length and crest claims the course designs make. Encoded here so a
 * later geometry edit has to consciously re-promise them, not drift past
 * them: Ridgeline is the serpentine with three crests, Twin Lanterns sits
 * between the short common and the long courses, and Starlight is the longest
 * lap of the four.
 */
describe('catalogue promises', () => {
  const lengthOf = (id: string): number => new Track(trackById(id)!).length;

  it('orders the lap lengths the designs promise', () => {
    const common = lengthOf('clocktower-common');
    const twin = lengthOf('twin-lanterns');
    const ridge = lengthOf('ridgeline-relay');
    const star = lengthOf('starlight-point');
    expect(twin).toBeGreaterThan(common);
    expect(ridge).toBeGreaterThan(twin);
    expect(star).toBeGreaterThan(ridge);
  });

  it('gives the serpentine and the triangle their promised crests', () => {
    // A crest is an elevation point higher than both neighbours around the
    // loop. Ridgeline promises three (the climb and each hairpin); Starlight
    // promises one climb out of each of its three points.
    const crests = (id: string): number => {
      const pts = trackById(id)!.elev!;
      return pts.filter(
        (p, i, arr) => p.h > arr[(i - 1 + arr.length) % arr.length].h && p.h >= arr[(i + 1) % arr.length].h,
      ).length;
    };
    expect(crests('ridgeline-relay')).toBe(3);
    expect(crests('starlight-point')).toBe(3);
  });
});

describe('Clocktower Common features', () => {
  const track: Track = new Track();

  it('puts candy on the outside line and the boost strip on the inside', () => {
    for (const c of track.candySpots) expect(c.lat).toBeLessThan(0);
    expect(track.boostStrip.lat).toBeGreaterThan(0);
    expect(track.candySpots.length).toBe(3);
    expect(track.presentSpots.length).toBe(1);
  });
});

describe('character deal', () => {
  it('deals four distinct characters, stable per deal', () => {
    const rng = mulberry32(9);
    const deal = dealCards(rng);
    expect(deal.length).toBe(4);
    const ids = new Set(deal.map((c) => c.id));
    expect(ids.size).toBe(4);
    for (const c of deal) expect(ROSTER.some((r) => r.id === c.id)).toBe(true);
  });

  it('shuffle keeps every element', () => {
    const out = shuffle(ROSTER, mulberry32(3));
    expect(out.length).toBe(ROSTER.length);
    expect(new Set(out.map((c) => c.id)).size).toBe(ROSTER.length);
  });
});
