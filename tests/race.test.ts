// End-to-end simulation checks: countdown timing, a full headless race and
// the tuning guard that a clean lap stays near the 18-24s target.

import { describe, expect, it } from 'vitest';
import { Sim, NO_INPUT, pointsFor, type Phase } from '../src/game/sim';
import { makeTrack, mulberry32 } from './helpers';
import { RACE } from '../src/game/constants';

describe('race clock', () => {
  it('countdown consumes no race time', () => {
    const sim = new Sim(makeTrack(), [
      { character: 'santa', isHuman: true, slot: 0 },
      { character: 'pip', isHuman: false, slot: -1 },
    ], mulberry32(1));
    expect(sim.phase).toBe('countdown');
    for (let i = 0; i < 100; i++) sim.step([NO_INPUT, NO_INPUT]);
    expect(sim.phase).toBe('countdown');
    expect(sim.timeLeft).toBe(RACE.duration);

    for (let i = 0; i < 100; i++) sim.step([NO_INPUT, NO_INPUT]);
    expect(sim.phase).toBe('racing');
    expect(sim.timeLeft).toBeLessThan(RACE.duration);
  });
});

describe('full headless race', () => {
  it('six bots race 120 seconds and produce valid standings', () => {
    const sim = new Sim(
      makeTrack(),
      Array.from({ length: 6 }, () => ({
        character: 'santa',
        isHuman: false,
        slot: -1,
      })),
      mulberry32(42),
    );
    sim.phase = 'racing';

    const firstLapAt = new Map<number, number>();
    let guard = 0;
    const maxSteps = Math.ceil((RACE.duration + RACE.countdown + 1) * 60);
    while ((sim.phase as Phase) !== 'finished' && guard++ < maxSteps) {
      sim.step(sim.racers.map(() => ({ ...NO_INPUT })));
      for (const ev of sim.events) {
        if (ev.type === 'lap' && !firstLapAt.has(ev.racer)) firstLapAt.set(ev.racer, sim.time);
      }
      sim.events.length = 0;
    }

    expect(sim.phase).toBe('finished');
    expect(sim.results.length).toBe(6);

    // Places are a permutation of 1..6 and points follow the scoring rule.
    const places = sim.results.map((r) => r.place).sort((a, b) => a - b);
    expect(places).toEqual([1, 2, 3, 4, 5, 6]);
    for (const r of sim.results) {
      expect(r.points).toBe(pointsFor(r.laps, r.place));
    }

    // Every racer stays on a valid course state.
    for (const r of sim.racers) {
      expect(Number.isFinite(r.x)).toBe(true);
      expect(Number.isFinite(r.y)).toBe(true);
      expect(r.laps).toBeGreaterThanOrEqual(2);
    }

    // Tuning guard: a bot's first lap should land near the design target of
    // 18-24s for a clean lap; bots wander, so allow a wider band and log the
    // real numbers for tuning.
    const laps = [...firstLapAt.values()];
    const best = Math.min(...laps);
    console.log('first lap times:', laps.map((t) => t.toFixed(1)).join(', '));
    expect(best).toBeGreaterThanOrEqual(15);
    expect(best).toBeLessThanOrEqual(30);
  });
});