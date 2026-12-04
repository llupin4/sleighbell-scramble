// Lap validation: gates in order, forward crossings only, and the standings
// rules that follow from them.

import { describe, expect, it } from 'vitest';
import { makeSim, noInputs, placeBeforeGate, placePastGateFacingBack, stepTimes } from './helpers';

describe('lap validation', () => {
  it('awards a lap only after every sector gate in order, then the finish', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];

    // Cross the finish with no gates cleared: nothing.
    placeBeforeGate(sim, r, 0);
    stepTimes(sim, 20);
    expect(r.laps).toBe(0);
    expect(r.sectorsDone).toBe(0);

    // Cross the gates out of order: the finish does not count, and gate 2
    // cannot be taken before gate 1.
    placeBeforeGate(sim, r, 2);
    stepTimes(sim, 20);
    expect(r.sectorsDone).toBe(0);

    // Now in order: 1, 2, 3, finish.
    placeBeforeGate(sim, r, 1);
    stepTimes(sim, 20);
    expect(r.sectorsDone).toBe(1);
    placeBeforeGate(sim, r, 2);
    stepTimes(sim, 20);
    expect(r.sectorsDone).toBe(2);
    placeBeforeGate(sim, r, 3);
    stepTimes(sim, 20);
    expect(r.sectorsDone).toBe(3);
    placeBeforeGate(sim, r, 0);
    stepTimes(sim, 20);
    expect(r.laps).toBe(1);
    expect(r.sectorsDone).toBe(0);
  });

  it('gains nothing by reversing across the finish line', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];

    // Complete a lap legitimately first.
    for (const g of [1, 2, 3, 0]) {
      placeBeforeGate(sim, r, g);
      stepTimes(sim, 20);
    }
    expect(r.laps).toBe(1);

    // Rock back over the line: no lap lost, no lap gained.
    placePastGateFacingBack(sim, r, 0);
    stepTimes(sim, 20);
    expect(r.laps).toBe(1);

    // Cross forward again without gates: still no lap.
    placeBeforeGate(sim, r, 0);
    stepTimes(sim, 20);
    expect(r.laps).toBe(1);
  });

  it('a rocking racer over the start line earns nothing', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];

    // Forward, back, forward across the line with zero gates cleared.
    placeBeforeGate(sim, r, 0);
    stepTimes(sim, 20);
    placePastGateFacingBack(sim, r, 0, 4);
    stepTimes(sim, 12);
    placeBeforeGate(sim, r, 0, 4);
    stepTimes(sim, 20);
    expect(r.laps).toBe(0);
    expect(r.sectorsDone).toBe(0);
  });

  it('the grid release crossing earns nothing', () => {
    // Racers start just behind the line; the start-gun crossing must not count.
    const sim = makeSim(1);
    const r = sim.racers[0];
    stepTimes(sim, 240); // four seconds of auto-accelerate from the grid
    expect(r.laps).toBe(0);
    expect(r.sectorsDone).toBe(0);
  });

  it('racing backwards through gates clears nothing', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    placePastGateFacingBack(sim, r, 1);
    stepTimes(sim, 25);
    expect(r.sectorsDone).toBe(0);
  });
});

describe('standings', () => {
  it('ranks a lapped racer correctly', () => {
    const sim = makeSim(2);
    const [a, b] = sim.racers;
    // A is three laps up; B is two laps up but far along its sector.
    a.laps = 3;
    a.sectorsDone = 0;
    b.laps = 2;
    b.sectorsDone = 3;
    b.sectorDist = 900;
    sim.step(noInputs(sim));
    expect(a.place).toBe(1);
    expect(b.place).toBe(2);
  });

  it('ranks by laps, then cleared sectors, then sector distance', () => {
    const sim = makeSim(3);
    const [a, b, c] = sim.racers;
    // sectorDist is derived from lastGateS and the projected position, so
    // inject it through lastGateS: distance behind the last checkpoint.
    const setup = (r: typeof a, laps: number, sectors: number, dist: number) => {
      r.laps = laps;
      r.sectorsDone = sectors;
      const proj = sim.track.project(r.x, r.y);
      r.lastGateS = proj.s - dist;
    };
    setup(a, 1, 0, 10);
    setup(b, 1, 2, 5);
    setup(c, 1, 2, 500);
    sim.step(noInputs(sim));
    expect(a.rank).toBeLessThan(b.rank);
    expect(b.rank).toBeLessThan(c.rank);
    expect(c.place).toBe(1);
    expect(a.place).toBe(3);
  });

  it('resolves an exact tie by original grid order', () => {
    const sim = makeSim(2);
    const [a, b] = sim.racers;
    const s = sim.track.length - 20;
    // Identical state for both racers.
    for (const r of [a, b]) {
      r.laps = 0;
      r.sectorsDone = 0;
      r.lastGateS = s;
    }
    const sm = sim.track.sampleAt(s);
    a.x = sm.x; a.y = sm.y; a.vx = 0; a.vy = 0; a.heading = Math.atan2(sm.ty, sm.tx);
    b.x = sm.x; b.y = sm.y; b.vx = 0; b.vy = 0; b.heading = Math.atan2(sm.ty, sm.tx);
    sim.step(noInputs(sim));
    expect(a.place).toBe(1);
    expect(b.place).toBe(2);
  });
});