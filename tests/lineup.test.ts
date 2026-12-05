// The grid is always six sleds: picked riders plus AI fillers, and a
// six-lap finish scores the design's exact totals.

import { describe, expect, it } from 'vitest';
import { raceLineup, ROSTER } from '../src/game/roster';
import { Sim, pointsFor } from '../src/game/sim';
import { Track } from '../src/game/track';
import { RACERS_PER_RACE } from '../src/game/constants';
import { mulberry32, noInputs, stageFinalLap, stepTimes } from './helpers';

describe('race grid', () => {
  it('is exactly six sleds in solo and in coop', () => {
    const solo = raceLineup(['santa'], false, mulberry32(1));
    const coop = raceLineup(['santa', 'pip'], true, mulberry32(2));
    expect(solo).toHaveLength(RACERS_PER_RACE);
    expect(coop).toHaveLength(RACERS_PER_RACE);
    expect(solo.filter((c) => c.isHuman)).toHaveLength(1);
    const humans = coop.filter((c) => c.isHuman);
    expect(humans).toHaveLength(2);
    expect(humans.map((c) => c.slot)).toEqual([0, 1]);
  });

  it('keeps picks, fills with unused roster and benches one member', () => {
    const lineup = raceLineup(['axl', 'santa'], true, mulberry32(3));
    const ids = lineup.map((c) => c.character);
    expect(new Set(ids).size).toBe(RACERS_PER_RACE);
    expect(ids).toContain('axl');
    expect(ids).toContain('santa');
    // Seven characters on the roster, six on the grid: someone sits out.
    expect(ROSTER.length).toBe(RACERS_PER_RACE + 1);
    expect(ids.filter((id) => !ROSTER.some((c) => c.id === id))).toHaveLength(0);
  });

  it('gives six racers six finite results at the bell', () => {
    const sim = new Sim(new Track(), raceLineup(['santa'], false, mulberry32(4)));
    expect(sim.racers).toHaveLength(RACERS_PER_RACE);
    // A six-lap finish: clear the countdown, stage the final lap, and let
    // the bell fall as the last sled takes the line.
    stepTimes(sim, 240);
    stageFinalLap(sim);
    for (let i = 0; i < 90 && sim.phase !== 'finished'; i++) sim.step(noInputs(sim));
    expect(sim.phase).toBe('finished');
    expect(sim.results).toHaveLength(RACERS_PER_RACE);
    const expected = [1000, 850, 750, 690, 650, 620];
    for (const res of sim.results) {
      expect(Number.isFinite(res.points)).toBe(true);
      expect(res.points).toBe(pointsFor(res.laps, res.place));
    }
    const byPlace = [...sim.results].sort((a, b) => a.place - b.place);
    expect(byPlace.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(byPlace.map((r) => r.points)).toEqual(expected);
  });
});