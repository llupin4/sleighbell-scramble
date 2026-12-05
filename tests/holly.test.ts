// Holly Runners: normal racing speed through deep snow for three seconds,
// the jingle at expiry, and banks / wall / gates that keep applying.

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Racer, Sim, StepInput } from '../src/game/sim';
import { HOLLY, SLED, SIM } from '../src/game/constants';
import { HALF_W, BANK } from '../src/game/track';

const USE: StepInput = { steer: 0, brake: false, boost: false, item: true };

/** Park a racer on the start/finish straight at arc length `s`, lateral `lat`. */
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

function speed(r: Racer): number {
  return Math.hypot(r.vx, r.vy);
}

function stepN(sim: Sim, n: number): void {
  for (let i = 0; i < n; i++) sim.step(noInputs(sim));
}

describe('holly runners', () => {
  it('deep snow drags a sled unless the runners carry it', () => {
    const sim = makeSim(2, mulberry32(3));
    const me = sim.racers[0];
    place(sim, me, 60, HALF_W + 10); // deep snow, inside the bank spring
    stepN(sim, 150);
    expect(speed(me)).toBeLessThan(SLED.topSpeed * 0.6);

    me.item = 'holly';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    stepN(sim, 150);
    expect(speed(me)).toBeGreaterThan(SLED.topSpeed * 0.9);
  });

  it('the runners hold three seconds, jingle once, then drag again', () => {
    const sim = makeSim(2, mulberry32(3));
    const me = sim.racers[0];
    place(sim, me, 60, HALF_W + 10);
    me.item = 'holly';
    sim.step([USE, ...noInputs(sim).slice(1)]);

    // Mid-effect: still fast on the shoulder.
    stepN(sim, Math.round(1.5 / SIM.dt));
    expect(speed(me)).toBeGreaterThan(SLED.topSpeed * 0.9);

    // Ride out the effect: exactly one jingle, then the snow takes over.
    let jingles = 0;
    const hold = Math.ceil((HOLLY.duration + 0.6) / SIM.dt);
    for (let i = 0; i < hold; i++) {
      sim.step(noInputs(sim));
      for (const e of sim.events) if (e.type === 'hollyEnd') jingles++;
      sim.events.length = 0;
    }
    expect(jingles).toBe(1);
    stepN(sim, 150);
    expect(speed(me)).toBeLessThan(SLED.topSpeed * 0.6);
  });

  it('banks and the wall still hold a holly sled', () => {
    const sim = makeSim(2, mulberry32(3));
    const me = sim.racers[0];
    const lat0 = HALF_W + BANK + 6;
    place(sim, me, 60, lat0);
    me.item = 'holly';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    let maxLat = lat0;
    for (let i = 0; i < 120; i++) {
      sim.step(noInputs(sim));
      maxLat = Math.max(maxLat, sim.track.project(me.x, me.y, -1).lat);
    }
    const endLat = sim.track.project(me.x, me.y, -1).lat;
    expect(Math.abs(endLat)).toBeLessThan(lat0); // bank spring pushes home
    expect(maxLat).toBeLessThanOrEqual(HALF_W + BANK + SLED.bankExtra + 0.5);
  });

  it('gates still gate: holly earns nothing out of order', () => {
    const sim = makeSim(2, mulberry32(3));
    const me = sim.racers[0];
    me.item = 'holly';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    const g1 = sim.track.gates[1];
    place(sim, me, g1.s + 6, 0); // past gate 1 with gate 0 never taken
    stepN(sim, 60);
    expect(me.sectorsDone).toBe(0);
    expect(me.hollyUntil).toBeGreaterThan(sim.time); // effect untouched by gates
  });
});