// Wiring TODO #18: the six-way present pool and the contextual bot habits
// (Sling with a rival ahead, cookies with someone behind, Holly on a snowy
// line, bell alongside another sled).

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Racer, Sim } from '../src/game/sim';
import { pickPresent, PRESENT_POOL } from '../src/game/sim';
import { HALF_W } from '../src/game/track';

/** Park a racer at arc length `s`, lateral `lat`, facing along the track. */
function place(sim: Sim, racer: Racer, s: number, lat = 0): void {
  const sm = sim.track.sampleAt(s);
  racer.x = sm.x + sm.nx * lat;
  racer.y = sm.y + sm.ny * lat;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = 0;
  racer.vy = 0;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

/** Give the bot racer an item, ready to use. */
function arm(sim: Sim, item: Racer['item']): void {
  const bot = sim.racers[1];
  bot.item = item;
  bot.itemReadyAt = 0;
}

function stepN(sim: Sim, n: number): void {
  for (let i = 0; i < n; i++) sim.step(noInputs(sim));
}

function saw(sim: Sim, type: string): boolean {
  return sim.events.some((e) => e.type === type);
}

describe('race wiring', () => {
  it('the present pool offers all six powerups at equal chance', () => {
    const rng = mulberry32(99);
    const counts = new Map<string, number>();
    for (let i = 0; i < 600; i++) {
      const kind = pickPresent(rng);
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([...PRESENT_POOL].sort());
    for (const kind of PRESENT_POOL) expect(counts.get(kind)!).toBeGreaterThan(60);
  });

  it('a bot fires the Sling with a rival ahead and holds it otherwise', () => {
    const sim = makeSim(2, mulberry32(21));
    place(sim, sim.racers[1], 60);
    place(sim, sim.racers[0], 130); // ahead, inside the lob's reach
    arm(sim, 'sling');
    stepN(sim, 10);
    expect(saw(sim, 'slingFire')).toBe(true);

    const quiet = makeSim(2, mulberry32(22));
    place(sim, quiet.racers[1], 60);
    place(sim, quiet.racers[0], 10); // behind: nothing to lob at
    arm(quiet, 'sling');
    stepN(quiet, 40);
    expect(saw(quiet, 'slingFire')).toBe(false);
    expect(quiet.racers[1].item).toBe('sling');
  });

  it('a bot drops cookies with someone behind', () => {
    const sim = makeSim(2, mulberry32(23));
    place(sim, sim.racers[1], 80);
    place(sim, sim.racers[0], 40); // behind, into the fan
    arm(sim, 'cookie');
    stepN(sim, 10);
    expect(saw(sim, 'cookieDrop')).toBe(true);
    expect(sim.cookies.length).toBe(3);
  });

  it('a bot saves Holly Runners for a snowy line', () => {
    const snowy = makeSim(2, mulberry32(24));
    place(snowy, snowy.racers[1], 60, HALF_W + 8); // on the shoulder
    arm(snowy, 'holly');
    stepN(snowy, 10);
    expect(saw(snowy, 'hollyStart')).toBe(true);

    const onRoad = makeSim(2, mulberry32(25));
    place(onRoad, onRoad.racers[1], 60, 0); // groomed: no need yet
    arm(onRoad, 'holly');
    stepN(onRoad, 40);
    expect(saw(onRoad, 'hollyStart')).toBe(false);
    expect(onRoad.racers[1].item).toBe('holly');
  });

  it('a bot rings the bell alongside another sled', () => {
    const sim = makeSim(2, mulberry32(26));
    place(sim, sim.racers[1], 60, 0);
    place(sim, sim.racers[0], 60, 20); // abreast, in pulse range
    arm(sim, 'bell');
    stepN(sim, 10);
    expect(saw(sim, 'ringOut')).toBe(true);
    expect(saw(sim, 'ringHit')).toBe(true);
  });
});