// Hill grades. A course's elevation profile is shape; the driving side has to
// pay for it. These tests keep both halves honest: the profile wraps and stays
// smooth, a flat course stays untouched, and a climb costs speed while a drop
// gives a little back — inside GRADE's bounds, so a hill can never stall a
// sled or launch one.

import { describe, expect, it } from 'vitest';
import { Sim, NO_INPUT, gradeMult } from '../src/game/sim';
import { Track, CLOCKTOWER_COMMON } from '../src/game/track';
import { GRADE, SLED } from '../src/game/constants';
import { mulberry32, placeAtS } from './helpers';

/**
 * A long rounded rectangle for grade tests: two straights 400px long, so a
 * sled released on one stays on the road for the whole coast. Test-only — the
 * catalogue's own courses keep their bounds rules.
 */
function testTrack(elev: Track['def']['elev']): Track {
  return new Track({
    ...CLOCKTOWER_COMMON,
    id: 'test-hills',
    control: [
      { x: 120, y: 160 },
      { x: 520, y: 160 },
      { x: 520, y: 320 },
      { x: 120, y: 320 },
    ],
    elev,
  });
}

/** Half the lap climbs, half it drops back: the steepest grade sits mid-segment. */
const RAMP = [{ at: 0, h: 0 }, { at: 0.5, h: 40 }, { at: 1, h: 0 }];

/**
 * Speed a lone sled settles at after being released at s and left to run,
 * with the sled's own top speed. Every racer spawns with a small speed spread,
 * so the comparison has to be against that sled's ceiling, not SLED.topSpeed.
 */
function coastSpeed(track: Track, frac: number): { v: number; ceiling: number } {
  const sim = new Sim(track, [{ character: 'santa', isHuman: true, slot: 0 }], mulberry32(7));
  sim.phase = 'racing';
  const r = sim.racers[0];
  const ceiling = SLED.topSpeed * r.speedMult;
  placeAtS(sim, r, frac * track.length);
  // 1.5s is well past the grip time constant, so this is the steady speed.
  let v = 0;
  for (let i = 0; i < 90; i++) {
    sim.step([{ ...NO_INPUT }]);
    v = Math.hypot(r.vx, r.vy);
  }
  return { v, ceiling };
}

describe('elevation profile', () => {
  const track = testTrack(RAMP);

  it('wraps the last control point back onto the first', () => {
    expect(track.elevAt(0)).toBeCloseTo(track.elevAt(track.length), 3);
    expect(track.elevAt(track.length * 0.5)).toBeCloseTo(40, 1);
    // Steepest between two control points, not at one: a crest is a crest.
    expect(track.gradeAt(track.length * 0.5)).toBeCloseTo(0, 3);
    expect(Math.abs(track.gradeAt(track.length * 0.25))).toBeGreaterThan(0.05);
  });

  it('leaves a flat course flat, and its grades alone', () => {
    const flat = new Track();
    for (let s = 0; s < flat.length; s += 13) {
      expect(flat.elevAt(s)).toBe(0);
      expect(flat.gradeAt(s)).toBe(0);
    }
    expect(flat.heights.every((h) => h === 0)).toBe(true);
    expect(gradeMult(0)).toBe(1);
  });

  it('bounds the grade multiplier inside GRADE', () => {
    expect(gradeMult(1)).toBe(GRADE.minMult);
    expect(gradeMult(-1)).toBe(GRADE.maxMult);
    expect(gradeMult(0.2)).toBeCloseTo(1 - 0.2 * GRADE.effect, 6);
  });

  it('costs a climb and gives a little back on the drop', () => {
    // Both points sit on the long straights, so each sled coasts straight.
    const up = coastSpeed(track, 0.05);
    const down = coastSpeed(track, 0.55);
    expect(up.v).toBeLessThan(up.ceiling * 0.99);
    expect(down.v).toBeGreaterThan(down.ceiling);
    expect(down.v).toBeGreaterThan(up.v);
    // A descent is not a boost strip.
    expect(down.v).toBeLessThanOrEqual(down.ceiling * GRADE.maxMult + 0.01);
  });
});