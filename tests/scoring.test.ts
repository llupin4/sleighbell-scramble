// Scoring arithmetic and persistent score records.

import { describe, expect, it } from 'vitest';
import { pointsFor } from '../src/game/sim';
import {
  loadScores, saveScore, sortScores, type KeyValueStore, type ScoreRecord,
} from '../src/game/scores';
import { STORAGE_KEY } from '../src/game/constants';

function memStore(initial?: Record<string, string>): KeyValueStore {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

function rec(over: Partial<ScoreRecord> = {}): ScoreRecord {
  return {
    id: 'r1:0',
    raceId: 'r1',
    date: 1000,
    points: 4350,
    character: 'santa',
    slot: 0,
    mode: 'coop',
    laps: 4,
    place: 2,
    ...over,
  };
}

describe('podium arithmetic', () => {
  it('matches the design examples', () => {
    // 100 a lap plus the 400/250/150/90/50/20 finish bonuses.
    expect(pointsFor(4, 2)).toBe(650);
    expect(pointsFor(5, 6)).toBe(520);
    expect(pointsFor(0, 1)).toBe(400);
    expect(pointsFor(3, 3)).toBe(450);
    expect(pointsFor(2, 4)).toBe(290);
  });

  it('scores a six-lap finish 1,000 / 850 / 750 / 690 / 650 / 620', () => {
    const expected = [1000, 850, 750, 690, 650, 620];
    for (let place = 1; place <= 6; place++) {
      expect(pointsFor(6, place)).toBe(expected[place - 1]);
    }
  });

  it('never returns NaN, even for an out-of-range place', () => {
    expect(pointsFor(3, 7)).toBe(300);
    expect(pointsFor(3, 0)).toBe(300);
  });
});

describe('score records', () => {
  it('keeps one record per human per race (upsert, no duplicates)', () => {
    const store = memStore();
    expect(saveScore(store, rec({ points: 100 }))).toBe(true);
    // Same race, same player slot: replaced, not appended.
    expect(saveScore(store, rec({ points: 200 }))).toBe(true);
    const all = loadScores(store);
    expect(all.length).toBe(1);
    expect(all[0].points).toBe(200);

    // Both humans in a shared race each get a row.
    expect(saveScore(store, rec({ id: 'r1:1', slot: 1, points: 300 }))).toBe(true);
    expect(loadScores(store).length).toBe(2);

    // A fresh race adds rows without touching older ones.
    expect(saveScore(store, rec({ id: 'r2:0', raceId: 'r2', points: 900 }))).toBe(true);
    expect(loadScores(store).length).toBe(3);
  });

  it('preserves valid older entries and drops corrupt ones', () => {
    const good = JSON.stringify([rec(), rec({ id: 'r2:0', raceId: 'r2', slot: 0 })]);
    const store = memStore({ [STORAGE_KEY]: good });
    expect(loadScores(store).length).toBe(2);

    // Corrupt JSON loads as empty without throwing.
    const broken = memStore({ [STORAGE_KEY]: '{not json' });
    expect(loadScores(broken)).toEqual([]);

    // Mixed array: valid entries survive, invalid ones are dropped.
    const mixed = JSON.stringify([rec(), { junk: true }, null, 42]);
    const mixedStore = memStore({ [STORAGE_KEY]: mixed });
    expect(loadScores(mixedStore).length).toBe(1);
  });

  it('names the course, and reads a record from before courses existed', () => {
    const store = memStore();
    expect(saveScore(store, rec({ track: 'clocktower-common' }))).toBe(true);
    expect(loadScores(store)[0].track).toBe('clocktower-common');

    // A record written before the catalogue had no course field: it still
    // loads, and the table shows it as the first course.
    const legacy = { ...rec({ id: 'old:0', raceId: 'old' }) } as Partial<ScoreRecord>;
    delete legacy.track;
    const legacyStore = memStore({ [STORAGE_KEY]: JSON.stringify([legacy]) });
    const all = loadScores(legacyStore);
    expect(all.length).toBe(1);
    expect(all[0].track).toBeUndefined();

    // A non-string course field is corrupt, like any other bad field.
    const bad = memStore({ [STORAGE_KEY]: JSON.stringify([{ ...rec(), track: 7 }]) });
    expect(loadScores(bad).length).toBe(0);
  });

  it('reports save failure without throwing', () => {
    const hostile: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveScore(hostile, rec())).toBe(false);
  });

  it('sorts by points desc, then better place, then earlier entry', () => {
    const records = [
      rec({ id: 'a', points: 100, place: 2, date: 50 }),
      rec({ id: 'b', points: 100, place: 1, date: 90 }),
      rec({ id: 'c', points: 300, place: 4, date: 10 }),
      rec({ id: 'd', points: 100, place: 1, date: 20 }),
    ];
    const sorted = sortScores(records).map((r) => r.id);
    expect(sorted).toEqual(['c', 'd', 'b', 'a']);
  });
});