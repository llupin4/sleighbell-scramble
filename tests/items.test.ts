// Items, boosts and the effects they cause.

import { describe, expect, it } from 'vitest';
import { makeSim, noInputs, stepTimes, mulberry32 } from './helpers';
import type { Sim } from '../src/game/sim';
import { BOOST, CANDY, PUFF, SHIELD, SLED, DYNAMIC } from '../src/game/constants';
import { HALF_W } from '../src/game/track';

describe('candy and boost', () => {
  it('one press spends three candy exactly once', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    r.candy = 3;
    sim.step([{ steer: 0, brake: false, boost: true, item: false }, ...noInputs(sim).slice(1)]);
    expect(r.candy).toBe(0);
    expect(r.boostUntil).toBeGreaterThan(sim.time);

    // No repeated spend while the press is not fresh.
    stepTimes(sim, 5);
    expect(r.candy).toBe(0);

    // A fresh press with insufficient candy does nothing.
    sim.step([{ steer: 0, brake: false, boost: true, item: false }, ...noInputs(sim).slice(1)]);
    expect(r.candy).toBe(0);
  });

  it('boost raises top speed by the configured factor', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    r.candy = 3;
    // Straight-line run with boost.
    sim.step([{ steer: 0, brake: false, boost: true, item: false }, ...noInputs(sim).slice(1)]);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      stepTimes(sim, 1);
      top = Math.max(top, Math.hypot(r.vx, r.vy));
    }
    expect(top).toBeGreaterThan(SLED.topSpeed * 1.2);
    expect(top).toBeLessThanOrEqual(SLED.topSpeed * BOOST.mult + 1);
  });

  it('candy is capped at six and discs return after four seconds', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    const spot = sim.spots.find((s) => s.kind === 'candy')!;

    r.candy = 0;
    r.x = spot.x;
    r.y = spot.y;
    r.vx = 0;
    r.vy = 0;
    r.hintIndex = -1;
    sim.step(noInputs(sim));
    expect(r.candy).toBe(1);
    expect(spot.respawnAt).toBeGreaterThan(sim.time);

    // Cap: a full sled leaves the disc available.
    r.candy = CANDY.cap;
    spot.respawnAt = -1;
    r.x = spot.x;
    r.y = spot.y;
    sim.step(noInputs(sim));
    expect(r.candy).toBe(CANDY.cap);
    expect(spot.respawnAt).toBe(-1);

    // Respawn timing.
    r.candy = 0;
    spot.respawnAt = sim.time + CANDY.respawn;
    r.x = spot.x + 200; // parked far away
    stepTimes(sim, Math.ceil((CANDY.respawn + 0.2) / (1 / 60)));
    expect(spot.respawnAt).toBe(-1);
  });

  it('strip overlap refreshes the boost duration', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    const strip = sim.track.boostStrip;
    const mid = sim.track.sampleAt((strip.s0 + strip.s1) / 2);
    // Sit on the strip centreline and hold still-ish there for a moment.
    r.x = mid.x + mid.nx * strip.lat;
    r.y = mid.y + mid.ny * strip.lat;
    r.heading = Math.atan2(mid.ty, mid.tx);
    r.vx = mid.tx * 20;
    r.vy = mid.ty * 20;
    r.hintIndex = -1;
    r.stuckTime = 0;
    stepTimes(sim, 30);
    expect(r.boostUntil).toBeGreaterThan(sim.time);
  });
});

describe('roaming coins and presents', () => {
  const fixedCount = 3 + 1; // track's fixed candy + present spots

  it('start hidden and appear on random timers inside the road', () => {
    const sim = makeSim(1, mulberry32(7));
    const dyn = sim.spots.slice(fixedCount);
    const candy = dyn.filter((s) => s.kind === 'candy').length;
    const present = dyn.filter((s) => s.kind === 'present').length;
    expect(candy).toBeGreaterThanOrEqual(DYNAMIC.candy[0]);
    expect(candy).toBeLessThanOrEqual(DYNAMIC.candy[1]);
    expect(present).toBeGreaterThanOrEqual(DYNAMIC.present[0]);
    expect(present).toBeLessThanOrEqual(DYNAMIC.present[1]);
    for (const s of dyn) {
      expect(s.respawnAt).toBeGreaterThan(0);
      const proj = sim.track.project(s.x, s.y, -1);
      expect(Math.abs(proj.lat)).toBeLessThanOrEqual(HALF_W - 8 + 0.001);
    }
  });

  it('roaming spots appear once their first window elapses', () => {
    const sim = makeSim(1, mulberry32(3));
    stepTimes(sim, Math.ceil((DYNAMIC.candyAppear[1] + 0.5) * 60));
    const candy = sim.spots.filter((s) => s.dynamic && s.kind === 'candy');
    expect(candy.every((s) => s.respawnAt < 0)).toBe(true);
  });

  it('rolls the roaming counts inside their ranges across seeds', () => {
    let sawTopCandy = false;
    let sawLowPresent = false;
    for (let seed = 1; seed <= 24; seed++) {
      const sim = makeSim(1, mulberry32(seed));
      const dyn = sim.spots.slice(fixedCount);
      const candy = dyn.filter((s) => s.kind === 'candy').length;
      const present = dyn.filter((s) => s.kind === 'present').length;
      expect(candy).toBeGreaterThanOrEqual(DYNAMIC.candy[0]);
      expect(candy).toBeLessThanOrEqual(DYNAMIC.candy[1]);
      expect(present).toBeGreaterThanOrEqual(DYNAMIC.present[0]);
      expect(present).toBeLessThanOrEqual(DYNAMIC.present[1]);
      sawTopCandy ||= candy === DYNAMIC.candy[1];
      sawLowPresent ||= present === DYNAMIC.present[0];
    }
    expect(sawTopCandy).toBe(true);
    expect(sawLowPresent).toBe(true);
  });

  it('a collected roaming coin returns somewhere else', () => {
    const sim = makeSim(1, mulberry32(11));
    const r = sim.racers[0];
    const spot = sim.spots[fixedCount];
    spot.respawnAt = -1;
    r.candy = 0;
    r.x = spot.x;
    r.y = spot.y;
    r.vx = 0;
    r.vy = 0;
    r.hintIndex = -1;
    sim.step(noInputs(sim));
    expect(r.candy).toBe(1);
    expect(spot.respawnAt).toBeGreaterThan(sim.time);
    const before = { x: spot.x, y: spot.y };
    // Long enough for the jittered respawn plus a fresh appear window.
    stepTimes(sim, Math.ceil((CANDY.respawn * DYNAMIC.jitter[1] + DYNAMIC.candyAppear[1] + 1) * 60));
    expect(spot.x === before.x && spot.y === before.y).toBe(false);
  });

  it('is seeded: same seed same places, different seed different places', () => {
    const a = makeSim(1, mulberry32(5));
    const b = makeSim(1, mulberry32(5));
    const c = makeSim(1, mulberry32(6));
    const pick = (s: Sim) => s.spots.slice(fixedCount).map((sp) => [sp.x, sp.y, sp.respawnAt]);
    expect(pick(b)).toEqual(pick(a));
    const ca = pick(a).map((p) => [p[0], p[1]]);
    const cc = pick(c).map((p) => [p[0], p[1]]);
    expect(cc).not.toEqual(ca);
  });
});

describe('presents, puffs and shields', () => {
  it('a present fills one empty slot; a full slot leaves it available', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    const spot = sim.spots.find((s) => s.kind === 'present')!;

    r.item = null;
    r.x = spot.x;
    r.y = spot.y;
    r.vx = 0;
    r.vy = 0;
    r.hintIndex = -1;
    sim.step(noInputs(sim));
    expect(r.item === 'puff' || r.item === 'shield').toBe(true);
    expect(spot.respawnAt).toBeGreaterThan(sim.time);

    // Full slot: the present stays put.
    spot.respawnAt = -1;
    r.item = 'puff';
    r.x = spot.x;
    r.y = spot.y;
    sim.step(noInputs(sim));
    expect(r.item).toBe('puff');
    expect(spot.respawnAt).toBe(-1);
  });

  it('a puff slows the first rival through it, once', () => {
    const sim = makeSim(2);
    const [victim, thrower] = sim.racers;
    victim.x = 300;
    victim.y = 200;
    victim.vx = 0;
    victim.vy = 0;
    sim.puffs.push({ x: 300, y: 200, owner: thrower.id, bornAt: sim.time });
    sim.step(noInputs(sim));
    expect(victim.slowUntil).toBeCloseTo(sim.time + PUFF.slowTime, 5);
    expect(sim.puffs.length).toBe(0); // consumed by the first rival
  });

  it('a shield blocks one puff for up to five seconds', () => {
    const sim = makeSim(2);
    const [victim, thrower] = sim.racers;
    victim.x = 300;
    victim.y = 200;
    victim.vx = 0;
    victim.vy = 0;
    victim.shieldUntil = sim.time + SHIELD.duration;
    sim.puffs.push({ x: 300, y: 200, owner: thrower.id, bornAt: sim.time });
    sim.step(noInputs(sim));
    expect(victim.shieldUntil).toBe(0); // consumed
    expect(victim.slowUntil).toBeLessThan(0); // no slow applied
    expect(sim.puffs.length).toBe(0);
  });

  it('puffs expire after three seconds', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    sim.puffs.push({ x: r.x + 100, y: r.y, owner: (r.id + 1) % 6, bornAt: sim.time - PUFF.life - 0.1 });
    sim.step(noInputs(sim));
    expect(sim.puffs.length).toBe(0);
  });
});

describe('recovery', () => {
  it('returns a stranded racer to its last gate without awarding progress', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    r.laps = 1;
    r.sectorsDone = 2;
    r.lastGateS = sim.track.gates[2].s;
    r.x = 300;
    r.y = 200;
    r.vx = 0;
    r.vy = 0;
    r.stuckTime = 3.5; // one step past the threshold
    sim.step(noInputs(sim));
    expect(sim.events.some((e) => e.type === 'recover')).toBe(true);
    const sm = sim.track.sampleAt(r.lastGateS);
    expect(Math.hypot(r.x - sm.x, r.y - sm.y)).toBeLessThan(0.01);
    expect(r.laps).toBe(1);
    expect(r.sectorsDone).toBe(2);
  });

  it('pins the render interpolation across a recovery teleport', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    r.stuckTime = 3.5;
    sim.step(noInputs(sim));
    expect(sim.events.some((e) => e.type === 'recover')).toBe(true);
    // prev must equal current, or the sled smears across the frame for one
    // render frame.
    expect(r.prevX).toBe(r.x);
    expect(r.prevY).toBe(r.y);
    expect(r.prevHeading).toBe(r.heading);
  });
});

describe('render interpolation snapshots', () => {
  it('keeps prev at the pre-step state while the racer moves', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    const x0 = r.x;
    const y0 = r.y;
    sim.step(noInputs(sim));
    // After one step prev is the start state and the racer has moved on.
    expect(r.prevX).toBe(x0);
    expect(r.prevY).toBe(y0);
    expect(Math.hypot(r.x - r.prevX, r.y - r.prevY)).toBeGreaterThan(0);
  });
});