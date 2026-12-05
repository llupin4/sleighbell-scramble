// Track geometry invariants and the character deal.

import { describe, expect, it } from 'vitest';
import {
  Track, HALF_W, BANK, HUD_H, VIEW_W, VIEW_H, TRACKS, CLOCKTOWER_COMMON, trackById,
} from '../src/game/track';
import { SLED } from '../src/game/constants';
import { dealCards, shuffle, ROSTER } from '../src/game/roster';
import { mulberry32 } from './helpers';

describe('track catalogue', () => {
  it('lists every course with a unique id and a race length pick', () => {
    expect(TRACKS.length).toBeGreaterThanOrEqual(1);
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(TRACKS.length);
    for (const def of TRACKS) {
      expect(trackById(def.id)).toBe(def);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.blurb.length).toBeGreaterThan(0);
      expect(def.control.length).toBeGreaterThanOrEqual(6);
      expect(def.laps.options).toContain(def.laps.def);
      // Four sector gates: the finish plus three, spread around the loop.
      const gates = def.gates ?? [0, 0.28, 0.55, 0.78];
      expect(gates[0]).toBe(0);
      expect(gates.length).toBe(4);
      for (let i = 1; i < gates.length; i++) expect(gates[i]).toBeGreaterThan(gates[i - 1]);
    }
  });

  it('defaults to Clocktower Common', () => {
    expect(new Track().def).toBe(CLOCKTOWER_COMMON);
    expect(new Track().length).toBe(new Track(CLOCKTOWER_COMMON).length);
  });
});

describe('Clocktower Common geometry', () => {
  const track = new Track();

  it('keeps the whole course, including banks and wall, inside the view', () => {
    const wall = HALF_W + BANK + SLED.bankExtra;
    for (const p of track.samples) {
      // Axis-aligned check is stricter than the true normal-direction wall.
      expect(p.y - wall).toBeGreaterThanOrEqual(HUD_H - 0.5);
      expect(p.y + wall).toBeLessThanOrEqual(VIEW_H + 0.5);
      expect(p.x - wall).toBeGreaterThanOrEqual(-0.5);
      expect(p.x + wall).toBeLessThanOrEqual(VIEW_W + 0.5);
    }
  });

  it('has a lap length that supports an ~18-24s clean lap', () => {
    expect(track.length).toBeGreaterThan(900);
    expect(track.length).toBeLessThan(1300);
  });

  it('orders sector gates around the loop and squares them to the track', () => {
    const s = track.gates.map((g) => g.s);
    expect(s[0]).toBe(0);
    expect(s[1]).toBeGreaterThan(s[0]);
    expect(s[2]).toBeGreaterThan(s[1]);
    expect(s[3]).toBeGreaterThan(s[2]);
    for (const g of track.gates) {
      const gx = g.b.x - g.a.x;
      const gy = g.b.y - g.a.y;
      const dot = (gx * g.tx + gy * g.ty) / Math.hypot(gx, gy);
      expect(Math.abs(dot)).toBeLessThan(0.05);
    }
  });

  it('puts candy on the outside line and the boost strip on the inside', () => {
    for (const c of track.candySpots) expect(c.lat).toBeLessThan(0);
    expect(track.boostStrip.lat).toBeGreaterThan(0);
    expect(track.candySpots.length).toBe(3);
    expect(track.presentSpots.length).toBe(1);
  });

  it('projects sample points back onto themselves', () => {
    for (const frac of [0, 0.13, 0.37, 0.52, 0.68, 0.91]) {
      const p = track.sampleAt(frac * track.length);
      const proj = track.project(p.x, p.y);
      const d = Math.abs(track.delta(proj.s, p.s));
      expect(d).toBeLessThan(3);
    }
  });
});

describe('character deal', () => {
  it('deals four distinct characters, stable per deal', () => {
    const rng = mulberry32(9);
    const deal = dealCards(rng);
    expect(deal.length).toBe(4);
    const ids = new Set(deal.map((c) => c.id));
    expect(ids.size).toBe(4);
    for (const c of deal) expect(ROSTER.some((r) => r.id === c.id)).toBe(true);
  });

  it('shuffle keeps every element', () => {
    const out = shuffle(ROSTER, mulberry32(3));
    expect(out.length).toBe(ROSTER.length);
    expect(new Set(out.map((c) => c.id)).size).toBe(ROSTER.length);
  });
});