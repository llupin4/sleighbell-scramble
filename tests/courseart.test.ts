// The figures a course card prints. They are derived from the course itself,
// so the card cannot promise a corner, a landmark or a hill that is not there.

import { describe, expect, it } from 'vitest';
import { Track, TRACKS, HALF_W, BANK } from '../src/game/track';
import { SLED } from '../src/game/constants';
import {
  thumbFit, lapSeconds, landmarkNames, reliefWord, cataloguePeak, PROFILE_H,
} from '../src/render/courseart';

/** Card art box in logical pixels, minus the profile strip along the bottom. */
const CARD_W = 176;
const CARD_H = 116;
const ART_H = CARD_H - PROFILE_H;

describe('course card art', () => {
  it('fits a whole course, banks and all, inside the card', () => {
    for (const def of TRACKS) {
      const track = new Track(def);
      const { k, ox, oy } = thumbFit(track, CARD_W, ART_H);
      expect(k).toBeGreaterThan(0);
      const off = HALF_W + BANK;
      for (const p of track.samples) {
        // Every edge of the ribbon, on both sides, must land inside the card.
        for (const side of [1, -1]) {
          const x = (p.x + p.nx * off * side) * k + ox;
          const y = (p.y + p.ny * off * side) * k + oy;
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(CARD_W);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(ART_H);
        }
      }
    }
  });

  it('keeps the profile strip out of the silhouette', () => {
    expect(PROFILE_H).toBeGreaterThan(0);
    expect(PROFILE_H).toBeLessThan(CARD_H);
  });

  it('shares one elevation scale across the catalogue', () => {
    // A flat catalogue still divides cleanly: the peak floors at 1.
    expect(cataloguePeak()).toBeGreaterThanOrEqual(1);
    const peak = cataloguePeak();
    for (const def of TRACKS) {
      for (const p of def.elev ?? []) expect(p.h / peak).toBeLessThanOrEqual(1);
    }
  });
});

describe('course card copy', () => {
  it('estimates a lap from the samples and the sled ceiling', () => {
    for (const def of TRACKS) {
      const track = new Track(def);
      expect(lapSeconds(track)).toBeCloseTo(track.length / SLED.topSpeed, 9);
      // The design targets an 18-24 second clean lap; the estimate is the
      // optimistic edge of that band, since it ignores corners.
      expect(lapSeconds(track)).toBeGreaterThanOrEqual(18);
      expect(lapSeconds(track)).toBeLessThanOrEqual(24);
    }
  });

  it('names the landmarks beside the course without repeating a kind', () => {
    for (const def of TRACKS) {
      const names = landmarkNames(new Track(def));
      expect(new Set(names).size).toBe(names.length);
      for (const n of names) expect(n.length).toBeGreaterThan(0);
    }
    // Clocktower Common keeps its three landmarks.
    expect(landmarkNames(new Track(TRACKS[0]))).toEqual(['Millpond', 'Clocktower', 'Workshop']);
  });

  it('calls a flat course flat and prices a climb the way the sled does', () => {
    expect(reliefWord(new Track(TRACKS[0]))).toBe('Flat');
    // A 0.2 climb costs 7% of top speed: hilly, not rolling.
    const hilly = new Track({
      ...TRACKS[0],
      id: 'test-hills',
      elev: [{ at: 0, h: 0 }, { at: 0.25, h: 60 }, { at: 0.5, h: 0 }, { at: 0.75, h: 60 }],
    });
    expect(reliefWord(hilly)).not.toBe('Flat');
    // A gentle rise over half the lap is only rolling.
    const gentle = new Track({
      ...TRACKS[0],
      id: 'test-gentle',
      elev: [{ at: 0, h: 0 }, { at: 0.5, h: 8 }, { at: 0.75, h: 0 }],
    });
    expect(reliefWord(gentle)).toBe('Rolling');
  });
});