// End-to-end simulation checks: countdown timing, a full headless race and
// the tuning guard that a clean lap stays near the 18-24s target.

import { describe, expect, it } from 'vitest';
import { Sim, NO_INPUT, pointsFor, type Phase } from '../src/game/sim';
import { makeSim, makeTrack, mulberry32, noInputs, placeBeforeGate, stageFinalLap, stepTimes } from './helpers';
import { HALF_W, TRACKS, Track } from '../src/game/track';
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
    expect(sim.time).toBe(0);

    for (let i = 0; i < 100; i++) sim.step([NO_INPUT, NO_INPUT]);
    expect(sim.phase).toBe('racing');
    expect(sim.time).toBeGreaterThan(0);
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
    // Six laps at the 18-24s clean-lap target, plus a wide stall margin.
    const maxSteps = Math.ceil((RACE.laps * 30 + RACE.countdown + 5) * 60);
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

    // Every racer stays on a valid course state and takes the line.
    for (const r of sim.racers) {
      expect(Number.isFinite(r.x)).toBe(true);
      expect(Number.isFinite(r.y)).toBe(true);
      expect(r.laps).toBe(sim.lapsTarget);
      expect(r.finishPlace).toBeGreaterThan(0);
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

describe('every course in the catalogue', () => {
  // The catalogue verification pass: a full six-bot race on each course, checked
  // for the four things a course has to get right: everybody finishes, the lap
  // times stay in the tuning band, nobody gets stuck and is recovered off
  // course, and the sector gates are crossed in order.
  for (const [index, def] of TRACKS.entries()) {
    it(`runs a clean six-bot race on ${def.id}`, () => {
      const sim = new Sim(
        new Track(def),
        Array.from({ length: 6 }, () => ({
          character: 'santa',
          isHuman: false,
          slot: -1,
        })),
        mulberry32(100 + index),
        def.laps.def,
      );
      sim.phase = 'racing';

      const lapTimes: number[] = [];
      const lastLapAt = new Map<number, number>();
      const lastSector = sim.racers.map(() => 0);
      let recovers = 0;
      let guard = 0;
      // The course's own lap count at the 30s stall margin per lap.
      const maxSteps = Math.ceil((def.laps.def * 30 + RACE.countdown + 5) * 60);
      while ((sim.phase as Phase) !== 'finished' && guard++ < maxSteps) {
        sim.step(sim.racers.map(() => ({ ...NO_INPUT })));
        for (const ev of sim.events) {
          if (ev.type === 'recover') recovers++;
          if (ev.type === 'lap') {
            lapTimes.push(sim.time - (lastLapAt.get(ev.racer) ?? 0));
            lastLapAt.set(ev.racer, sim.time);
          }
        }
        // Sector gates advance one at a time: 0->1->2->3, then the lap wraps
        // back to 0. Any other jump would mean a gate skipped or repeated.
        sim.racers.forEach((r, i) => {
          if (r.sectorsDone !== lastSector[i]) {
            expect((r.sectorsDone - lastSector[i] + 4) % 4).toBe(1);
            lastSector[i] = r.sectorsDone;
          }
        });
        sim.events.length = 0;
      }

      expect(sim.phase).toBe('finished');
      expect(sim.results.length).toBe(6);
      for (const r of sim.racers) expect(r.laps).toBe(sim.lapsTarget);
      expect(recovers).toBe(0);

      // Tuning band: 18-24s is the clean-lap target and bots wander, so every
      // completed lap still has to land inside the wider guard band the
      // Clocktower race above uses.
      expect(lapTimes.length).toBe(6 * def.laps.def);
      for (const t of lapTimes) {
        expect(t).toBeGreaterThanOrEqual(15);
        expect(t).toBeLessThanOrEqual(30);
      }
    });
  }
});

describe('lap-based finish', () => {
  it('ends only when every racer takes the line', () => {
    const sim = makeSim(6, mulberry32(7));
    stageFinalLap(sim);
    for (let i = 0; i < 90 && sim.phase !== 'finished'; i++) sim.step(noInputs(sim));
    expect(sim.phase).toBe('finished');
    expect(sim.results.map((r) => r.place).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('hands a finished human sled to the bot brain', () => {
    const sim = makeSim(2, mulberry32(8));
    const human = sim.racers[0];
    human.laps = sim.lapsTarget - 1;
    human.sectorsDone = 3;
    placeBeforeGate(sim, human, 0, 6);
    for (let i = 0; i < 90 && human.finishPlace === 0; i++) sim.step(noInputs(sim));
    expect(human.finishPlace).toBeGreaterThan(0);

    // Hard steering and braking must not move a finished sled off the road:
    // from here the bot brain owns the input.
    for (let i = 0; i < 120; i++) {
      sim.step(
        sim.racers.map((_, idx) =>
          idx === 0 ? { steer: 1, brake: true, boost: false, item: false } : { ...NO_INPUT },
        ),
      );
    }
    const proj = sim.track.project(human.x, human.y, human.hintIndex);
    expect(Math.abs(proj.lat)).toBeLessThan(HALF_W);
  });

  it('honours a configurable lap count', () => {
    const sim = new Sim(
      makeTrack(),
      [{ character: 'santa', isHuman: true, slot: 0 }],
      mulberry32(9),
      3,
    );
    expect(sim.lapsTarget).toBe(3);
    stepTimes(sim, 240);
    stageFinalLap(sim);
    for (let i = 0; i < 90 && sim.phase !== 'finished'; i++) sim.step(noInputs(sim));
    expect(sim.phase).toBe('finished');
    expect(sim.results.every((r) => r.laps === 3)).toBe(true);
  });
});