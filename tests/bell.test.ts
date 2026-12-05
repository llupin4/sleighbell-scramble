// Dinner Bell: the short-range pulse, the single outward nudge that keeps
// steering, the shield absorbing it, the wall still holding, and the ring
// visual living exactly as long as its reach.

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Racer, Sim, StepInput } from '../src/game/sim';
import { BELL, SLED } from '../src/game/constants';
import { HALF_W, BANK } from '../src/game/track';

const USE: StepInput = { steer: 0, brake: false, boost: false, item: true };

/** Park a racer at arc length `s`, lateral `lat`, facing along the track. */
function place(sim: Sim, racer: Racer, s: number, lat: number): void {
  const sm = sim.track.sampleAt(s);
  racer.x = sm.x + sm.nx * lat;
  racer.y = sm.y + sm.ny * lat;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = 0;
  racer.vy = 0;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

function ring(sim: Sim, racer: Racer): void {
  racer.item = 'bell';
  sim.step([USE, ...noInputs(sim).slice(1)]);
}

describe('dinner bell', () => {
  it('nudges a rival inside the reach outward, who keeps steering', () => {
    const sim = makeSim(2, mulberry32(5));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    place(sim, me, 60, 0);
    place(sim, rival, 60, 20); // abreast, inside the reach
    ring(sim, me);

    const hit = sim.events.find((e) => e.type === 'ringHit');
    expect(hit && hit.type === 'ringHit' && hit.blocked).toBe(false);
    // Pushed straight away from the ringer...
    const sm = sim.track.sampleAt(60);
    const lateral = rival.vx * sm.nx + rival.vy * sm.ny;
    expect(lateral).toBeGreaterThan(BELL.nudge * 0.9);
    // ...with steering untouched.
    const h0 = rival.heading;
    const inputs = noInputs(sim);
    inputs[1] = { ...inputs[1], steer: 1 };
    sim.step(inputs);
    expect(Math.abs(rival.heading - h0)).toBeGreaterThan(SLED.turn * 0.016 * 0.5);
  });

  it('a rival just outside the reach hears nothing', () => {
    const sim = makeSim(2, mulberry32(5));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    place(sim, me, 60, 0);
    place(sim, rival, 60, BELL.radius + 2);
    ring(sim, me);
    expect(sim.events.some((e) => e.type === 'ringHit')).toBe(false);
    // No outward push: velocity stays along the heading, lateral is ~0.
    const sm = sim.track.sampleAt(60);
    expect(Math.abs(rival.vx * sm.nx + rival.vy * sm.ny)).toBeLessThan(1);
  });

  it('a shield absorbs the pulse and clears', () => {
    const sim = makeSim(2, mulberry32(5));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    rival.shieldUntil = sim.time + 5;
    place(sim, me, 60, 0);
    place(sim, rival, 60, 20);
    ring(sim, me);

    const hit = sim.events.find((e) => e.type === 'ringHit');
    expect(hit && hit.type === 'ringHit' && hit.blocked).toBe(true);
    expect(rival.shieldUntil).toBe(0);
    const sm = sim.track.sampleAt(60);
    expect(Math.abs(rival.vx * sm.nx + rival.vy * sm.ny)).toBeLessThan(1);
  });

  it('beside a snowbank the nudge still respects the wall', () => {
    const sim = makeSim(2, mulberry32(5));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    place(sim, me, 60, HALF_W + BANK + 2); // in the bank spring
    place(sim, rival, 60, HALF_W + BANK + 20); // further out, inside the reach
    ring(sim, me);
    expect(sim.events.some((e) => e.type === 'ringHit' && !e.blocked)).toBe(true);
    let maxLat = 0;
    for (let i = 0; i < 90; i++) {
      sim.step(noInputs(sim));
      maxLat = Math.max(maxLat, sim.track.project(rival.x, rival.y, -1).lat);
    }
    expect(maxLat).toBeLessThanOrEqual(HALF_W + BANK + SLED.bankExtra + 0.5);
  });

  it('the pulse ring lives exactly as long as its reach', () => {
    const sim = makeSim(2, mulberry32(5));
    const me = sim.racers[0];
    place(sim, me, 60, 0);
    ring(sim, me);
    expect(sim.rings.length).toBe(1);
    expect(sim.events.some((e) => e.type === 'ringOut' && e.racer === 0)).toBe(true);
    const steps = Math.ceil(BELL.ringTime / 0.016) + 4;
    for (let i = 0; i < steps; i++) sim.step(noInputs(sim));
    expect(sim.rings.length).toBe(0);
  });

  it('at the pond bend the nudge points away from the ringer in world space', () => {
    const sim = makeSim(2, mulberry32(5));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    const bend = sim.track.length * 0.78;
    place(sim, me, bend, -6);
    place(sim, rival, bend + 10, 6); // diagonal across the sweeper
    ring(sim, me);
    const hit = sim.events.find((e) => e.type === 'ringHit');
    expect(hit && hit.type === 'ringHit' && hit.blocked).toBe(false);
    const dx = rival.x - me.x;
    const dy = rival.y - me.y;
    const outward = rival.vx * dx + rival.vy * dy;
    expect(outward).toBeGreaterThan(0);
  });
});