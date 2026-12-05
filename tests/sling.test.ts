// Snowball Sling: stack, straight piercing shot, spin-out and shield block.

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Sim } from '../src/game/sim';
import type { Racer } from '../src/game/sim';
import { SIM, SLING } from '../src/game/constants';

const FIRE = { steer: 0, brake: false, boost: false, item: true };

/** Park a racer on the back straight at arc length `s`, facing along it. */
function onStraight(sim: Sim, racer: Racer, s: number): void {
  const sm = sim.track.sampleAt(s);
  racer.x = sm.x;
  racer.y = sm.y;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = 0;
  racer.vy = 0;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

/** Step until an event matches, or give up after `steps`. */
function stepUntil(sim: Sim, match: (e: { type: string }) => boolean, steps = 90) {
  for (let i = 0; i < steps; i++) {
    sim.step(noInputs(sim));
    const hit = sim.events.find(match);
    if (hit) return hit;
  }
  return undefined;
}

describe('snowball sling', () => {
  it('fires straight shots and empties the slot only when the stack is spent', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    onStraight(sim, me, sim.track.length - 60);
    me.item = 'sling';
    me.itemCount = SLING.stack;

    for (let n = 0; n < SLING.stack; n++) {
      sim.step([{ ...FIRE }, ...noInputs(sim).slice(1)]);
      expect(sim.slings.length).toBe(n + 1);
      expect(me.itemCount).toBe(SLING.stack - n - 1);
    }
    expect(me.item).toBe(null);

    // Nothing left to fire.
    sim.step([{ ...FIRE }, ...noInputs(sim).slice(1)]);
    expect(sim.slings.length).toBe(SLING.stack);
  });

  it('spins out the rival it reaches and locks their controls', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    // The start/finish straight (s 0-265) is the only truly straight run.
    onStraight(sim, me, 60);
    onStraight(sim, rival, 100);
    me.item = 'sling';
    me.itemCount = 1;
    sim.step([{ ...FIRE }, ...noInputs(sim).slice(1)]);

    const hit = stepUntil(sim, (e) => e.type === 'slingHit');
    expect(hit).toBeDefined();
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(false);
    expect(rival.spinUntil).toBeGreaterThan(sim.time);

    // While spun out the sled pirouettes at a fixed rate, steer ignored.
    const h0 = rival.heading;
    sim.step(noInputs(sim));
    expect(rival.heading - h0).toBeCloseTo(SLING.spinRate * SIM.dt, 6);
    expect(Math.hypot(rival.vx, rival.vy)).toBeLessThan(58);
  });

  it('a shield absorbs the snowball instead of spinning the racer', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    onStraight(sim, me, 60);
    onStraight(sim, rival, 100);
    rival.shieldUntil = sim.time + 5;
    me.item = 'sling';
    me.itemCount = 1;
    sim.step([{ ...FIRE }, ...noInputs(sim).slice(1)]);

    const hit = stepUntil(sim, (e) => e.type === 'slingHit');
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(true);
    expect(rival.shieldUntil).toBe(0);
    expect(rival.spinUntil).toBe(0);
    expect(sim.slings.length).toBe(0);
  });

  it('pierces: one snowball spins out every rival it reaches, once each', () => {
    const sim = makeSim(3, mulberry32(7));
    const me = sim.racers[0];
    const a = sim.racers[1];
    const b = sim.racers[2];
    // Park the victims as idle humans so they hold the snowball's line.
    a.isHuman = true;
    b.isHuman = true;
    onStraight(sim, me, 60);
    onStraight(sim, a, 120);
    onStraight(sim, b, 180);
    me.item = 'sling';
    me.itemCount = 1;
    sim.step([{ ...FIRE }, ...noInputs(sim).slice(1)]);

    stepUntil(sim, (e) => e.type === 'slingHit' && e.racer === a.id);
    stepUntil(sim, (e) => e.type === 'slingHit' && e.racer === b.id);
    expect(a.spinUntil).toBeGreaterThan(0);
    expect(b.spinUntil).toBeGreaterThan(0);
    expect(me.spinUntil).toBe(0); // the owner is never hit by their own shot
    // The snowball is still in flight after both victims.
    expect(sim.slings.length).toBe(1);
    // ...and melts after SLING.life.
    for (let i = 0; i < Math.ceil(SLING.life * 60) + 4; i++) sim.step(noInputs(sim));
    expect(sim.slings.length).toBe(0);
  });
});