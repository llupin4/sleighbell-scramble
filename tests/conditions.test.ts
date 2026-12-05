// Conditions tests, headless: every time of day and weather combination has
// a preset, the lighting tells the time (low morning sun, high noon sun,
// glowing workshop windows at night), and the snow field stays finite and
// bounded while the blizzard blows across the camera box.

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  TIMES, WEATHERS, TIME_PRESETS, WEATHER_PRESETS, Snowfall,
} from '../src/render/three/conditions';

describe('time of day presets', () => {
  it('covers all four times with finite values', () => {
    expect(TIMES).toEqual(['morning', 'noon', 'dusk', 'night']);
    for (const t of TIMES) {
      const p = TIME_PRESETS[t];
      for (const v of [p.bg, p.hemiSky, p.hemiGround, p.keyColor, p.windowColor]) {
        expect(Number.isInteger(v)).toBe(true);
      }
      expect(p.hemiIntensity).toBeGreaterThan(0);
      expect(p.keyIntensity).toBeGreaterThan(0);
      for (const c of p.keyPos) expect(Number.isFinite(c)).toBe(true);
    }
  });

  it('lets the light tell the time', () => {
    // Morning sun sits low for long shadows; noon sun is high overhead.
    expect(TIME_PRESETS.morning.keyPos[1]).toBeLessThan(TIME_PRESETS.noon.keyPos[1]);
    expect(TIME_PRESETS.noon.keyPos[1]).toBeGreaterThan(100);
    expect(TIME_PRESETS.morning.keyPos[1]).toBeLessThan(50);
    // Every fir cap is snow: cool white in every preset (red < green < blue),
    // so no scene can tint the tips brown or gold.
    for (const preset of Object.values(TIME_PRESETS)) {
      const top = preset.firTop;
      const r = (top >> 16) & 0xff;
      const g = (top >> 8) & 0xff;
      const b = top & 0xff;
      expect(r).toBeLessThan(g);
      expect(g).toBeLessThan(b);
    }
    // Noon is the brightest key light.
    expect(TIME_PRESETS.noon.keyIntensity).toBeGreaterThan(TIME_PRESETS.morning.keyIntensity);
    expect(TIME_PRESETS.noon.keyIntensity).toBeGreaterThan(TIME_PRESETS.dusk.keyIntensity);
    expect(TIME_PRESETS.noon.keyIntensity).toBeGreaterThan(TIME_PRESETS.night.keyIntensity);
  });

  it('shows the moon and stars only at night, a sun disc by day', () => {
    expect(TIME_PRESETS.night.moon).toBe(true);
    expect(TIME_PRESETS.night.stars).toBe(true);
    expect(TIME_PRESETS.night.sun).toBe(false);
    for (const t of ['morning', 'noon', 'dusk'] as const) {
      expect(TIME_PRESETS[t].sun).toBe(true);
      expect(TIME_PRESETS[t].moon).toBe(false);
      expect(TIME_PRESETS[t].stars).toBe(false);
    }
  });

  it('stands the workshop windows out against the snow at night', () => {
    // Night windows glow full amber; daylight presets dim them.
    expect(TIME_PRESETS.night.windowColor).toBe(0xffb84d);
    for (const t of ['morning', 'noon'] as const) {
      const c = TIME_PRESETS[t].windowColor;
      const r = (c >> 16) & 0xff;
      const g = (c >> 8) & 0xff;
      const b = c & 0xff;
      expect(r + g + b).toBeLessThan(0xff + 0xb8 + 0x4d);
    }
  });
});

describe('weather presets', () => {
  it('covers clear, light snow and blizzard', () => {
    expect(WEATHERS).toEqual(['clear', 'lightsnow', 'blizzard']);
    expect(WEATHER_PRESETS.clear.snowCount).toBe(0);
    expect(WEATHER_PRESETS.lightsnow.snowCount).toBeGreaterThan(0);
    expect(WEATHER_PRESETS.blizzard.snowCount).toBeGreaterThan(WEATHER_PRESETS.lightsnow.snowCount);
  });

  it('blizzard pulls the far bank in but keeps the course readable', () => {
    expect(WEATHER_PRESETS.blizzard.fogFar).toBeLessThan(WEATHER_PRESETS.clear.fogFar);
    expect(WEATHER_PRESETS.lightsnow.fogFar).toBeLessThan(WEATHER_PRESETS.clear.fogFar);
    // Even a noon blizzard must reach past the boost strip sightline.
    expect(WEATHER_PRESETS.blizzard.fogFar).toBeGreaterThanOrEqual(200);
    expect(WEATHER_PRESETS.blizzard.windSpeed).toBeGreaterThan(WEATHER_PRESETS.lightsnow.windSpeed);
  });
});

describe('Snowfall', () => {
  it('stays hidden on a clear night', () => {
    const s = new Snowfall();
    expect(s.points.visible).toBe(false);
    s.update(1 / 60, new THREE.Vector3(10, 5, 0));
    expect(s.points.position.length()).toBe(0);
  });

  it('drifts light snow past the sled', () => {
    const s = new Snowfall();
    s.setWeather('lightsnow');
    expect(s.points.visible).toBe(true);
    const cam = new THREE.Vector3(30, 6, -20);
    for (let i = 0; i < 120; i++) s.update(1 / 60, cam);
    expect(s.points.position.x).toBe(30);
    const pos = s.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < WEATHER_PRESETS.lightsnow.snowCount * 3; i++) {
      expect(Number.isFinite(pos.array[i])).toBe(true);
    }
  });

  it('keeps the blizzard bounded through a long stall-sized step', () => {
    const s = new Snowfall();
    s.setWeather('blizzard');
    // A 5-second stall must not throw the wrap math into NaN or overflow.
    s.update(5, new THREE.Vector3(0, 5, 0));
    const pos = s.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = WEATHER_PRESETS.blizzard.snowCount;
    for (let i = 0; i < n; i++) {
      expect(Number.isFinite(pos.getX(i))).toBe(true);
      expect(Number.isFinite(pos.getY(i))).toBe(true);
      expect(Number.isFinite(pos.getZ(i))).toBe(true);
      expect(Math.abs(pos.getX(i))).toBeLessThanOrEqual(80.001);
      expect(Math.abs(pos.getY(i))).toBeLessThanOrEqual(34.001);
      expect(Math.abs(pos.getZ(i))).toBeLessThanOrEqual(80.001);
    }
  });
});