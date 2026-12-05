// Sled-on-sled collisions: separation, momentum transfer and bump events.

import { describe, expect, it } from 'vitest';
import { makeSim, makeTrack, noInputs, mulberry32 } from './helpers';
import { Sim, type Phase } from '../src/game/sim';
import { COLLIDE } from '../src/game/constants';

const MIN = COLLIDE.radius * 2;

/** Put two racers nose-to-tail on the start straight, `gap` apart. */
function placeOnStraight(sim: ReturnType<typeof makeSim>, gap: number) {
  const [a, b] = sim.racers;
  const sm = sim.track.sampleAt(sim.track.length - 40);
  const heading = Math.atan2(sm.ty, sm.tx);
  for (const r of [a, b]) {
    r.heading = heading;
    r.hintIndex = -1;
    r.stuckTime = 0;
  }
  a.x = sm.x;
  a.y = sm.y;
  b.x = sm.x + sm.tx * gap;
  b.y = sm.y + sm.ty * gap;
  return sm;
}

describe('sled collisions', () => {
  it('overlapping sleds are pushed apart, never left sunk in each other', () => {
    const sim = makeSim(2);
    const [a, b] = sim.racers;
    // Start stacked on the same point.
    b.x = a.x;
    b.y = a.y;
    sim.step(noInputs(sim));
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(MIN - 1e-6);
  });

  it('a fast sled transfers speed to the one it hits', () => {
    const sim = makeSim(2);
    // One pixel of overlap so contact happens inside the first step.
    const sm = placeOnStraight(sim, MIN - 1);
    const [a, b] = sim.racers;
    a.vx = sm.tx * 50;
    a.vy = sm.ty * 50;

    sim.step(noInputs(sim));

    // They stayed apart and the struck sled was shoved forward while the
    // striker shed speed.
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(MIN - 1e-6);
    expect(a.vx * sm.tx + a.vy * sm.ty).toBeLessThan(50);
    expect(b.vx * sm.tx + b.vy * sm.ty).toBeGreaterThan(1);
    expect(sim.events.some((e) => e.type === 'bump')).toBe(true);
  });

  it('slow contact is silent, hard contact reports a bump', () => {
    const sim = makeSim(2);
    const sm = placeOnStraight(sim, MIN - 1);
    const a = sim.racers[0];

    // Gentle creep: contact, but below bumpSpeed.
    a.vx = sm.tx * 4;
    a.vy = sm.ty * 4;
    sim.step(noInputs(sim));
    expect(sim.events.some((e) => e.type === 'bump')).toBe(false);
    sim.events.length = 0;

    // Real closing speed: a bump fires with a reported force.
    a.vx = sm.tx * 50;
    a.vy = sm.ty * 50;
    sim.step(noInputs(sim));
    const bump = sim.events.find((e) => e.type === 'bump');
    expect(bump).toBeDefined();
    expect(bump && bump.type === 'bump' && bump.force).toBeGreaterThan(COLLIDE.bumpSpeed);
  });

  it('a full six-sled race keeps every pair apart after each step', () => {
    // All-bot field: a lap-based race only ends when everyone takes the
    // line, and an idle human never would.
    const sim = new Sim(
      makeTrack(),
      Array.from({ length: 6 }, () => ({ character: 'santa', isHuman: false, slot: -1 })),
      mulberry32(42),
    );
    sim.phase = 'racing';
    // Six laps at the 18-24s clean-lap target, plus a wide stall margin.
    for (let i = 0; i < 60 * 200 && (sim.phase as Phase) !== 'finished'; i++) {
      sim.step(noInputs(sim));
      sim.events.length = 0;
      for (let p = 0; p < sim.racers.length; p++) {
        for (let q = p + 1; q < sim.racers.length; q++) {
          const a = sim.racers[p];
          const b = sim.racers[q];
          // Half-pixel tolerance: a sled pinned against a hard bank wall
          // cannot always be pushed clear, and the overlap stays invisible.
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(MIN - 0.5);
        }
      }
    }
    expect(sim.phase).toBe('finished');
  });
});