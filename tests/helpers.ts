// Shared helpers for headless simulation tests.

import { Sim, NO_INPUT, type Racer, type StepInput } from '../src/game/sim';
import { Track } from '../src/game/track';
import { SIM } from '../src/game/constants';

export function makeTrack(): Track {
  return new Track();
}

export function makeSim(
  count: number,
  rng: () => number = Math.random,
): Sim {
  const sim = new Sim(
    makeTrack(),
    Array.from({ length: count }, (_, i) => ({
      character: 'santa',
      isHuman: i === 0,
      slot: i === 0 ? 0 : -1,
    })),
    rng,
  );
  // Tests drive the physics directly; skip the countdown.
  sim.phase = 'racing';
  return sim;
}

export function noInputs(sim: Sim): StepInput[] {
  return sim.racers.map(() => ({ ...NO_INPUT }));
}

/** Place a racer `back` px before a gate, facing along the racing direction. */
export function placeBeforeGate(sim: Sim, racer: Racer, gateIdx: number, back = 8): void {
  const g = sim.track.gates[gateIdx];
  const sm = sim.track.sampleAt(g.s);
  racer.x = sm.x - sm.tx * back;
  racer.y = sm.y - sm.ty * back;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = Math.cos(racer.heading) * 30;
  racer.vy = Math.sin(racer.heading) * 30;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

/** Put every racer one lap short of the target, just before the finish line,
 *  staggered like the grid so they do not stack on one point. */
export function stageFinalLap(sim: Sim): void {
  sim.racers.forEach((r, i) => {
    r.laps = sim.lapsTarget - 1;
    r.sectorsDone = 3;
    const row = Math.floor(i / 2);
    const col = i % 2;
    placeBeforeGate(sim, r, 0, 6 + row * 6);
    const sm = sim.track.sampleAt(sim.track.gates[0].s);
    const lat = col === 0 ? -9 : 9;
    r.x += sm.nx * lat;
    r.y += sm.ny * lat;
  });
}

/** Place a racer `ahead` px past a gate, facing backwards (reverse crossing). */
export function placePastGateFacingBack(sim: Sim, racer: Racer, gateIdx: number, ahead = 8): void {
  const g = sim.track.gates[gateIdx];
  const sm = sim.track.sampleAt(g.s);
  racer.x = sm.x + sm.tx * ahead;
  racer.y = sm.y + sm.ty * ahead;
  racer.heading = Math.atan2(-sm.ty, -sm.tx);
  racer.vx = -sm.tx * 30;
  racer.vy = -sm.ty * 30;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

export function placeAtS(sim: Sim, racer: Racer, s: number): void {
  const sm = sim.track.sampleAt(s);
  racer.x = sm.x;
  racer.y = sm.y;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = 0;
  racer.vy = 0;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

export function stepTimes(sim: Sim, n: number, input?: StepInput): void {
  for (let i = 0; i < n; i++) {
    sim.step(input ? sim.racers.map((_, idx) => (idx === 0 ? input : { ...NO_INPUT })) : noInputs(sim));
  }
}

/** Deterministic rng for repeatable races. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { SIM };