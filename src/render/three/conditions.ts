// Conditions for Clocktower Common: four times of day and three weathers,
// independent of each other (a clear night and a noon blizzard both exist).
// The preset drives sky/fog colour, sun or moon light direction and colour,
// sky-body visibility and the workshop windows; weather drives fog reach and
// the snow particle field. Everything here is plain data plus a THREE.Points
// snow field, so it builds and steps headlessly in tests.

import * as THREE from 'three';

export type TimeOfDay = 'morning' | 'noon' | 'dusk' | 'night';
export type Weather = 'clear' | 'lightsnow' | 'blizzard';

export const TIMES: readonly TimeOfDay[] = ['morning', 'noon', 'dusk', 'night'];
export const WEATHERS: readonly Weather[] = ['clear', 'lightsnow', 'blizzard'];

export interface SkyPreset {
  /** Sky, fog and horizon share one colour so the far bank melts into it. */
  bg: number;
  /** Hemisphere light: sky tint, ground bounce, strength. */
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** The key light (sun by day, moon by night). */
  keyColor: number;
  keyIntensity: number;
  /** Light position; low values give long morning/dusk shadows. */
  keyPos: [number, number, number];
  /** Which sky bodies show: a warm sun disc, a moon, stars. */
  sun: boolean;
  moon: boolean;
  stars: boolean;
  /** Workshop window glow: bright at night, dim in daylight. */
  windowColor: number;
  /** Shared fir tints: the cap is snow in every preset; dusk and night cool
   *  it so the caps catch the rim and moon light instead of turning brown. */
  firLow: number;
  firTop: number;
}

export const TIME_PRESETS: Record<TimeOfDay, SkyPreset> = {
  // Low warm sunlight from the east: long shadows across the snow.
  morning: {
    bg: 0xc9d4e8,
    hemiSky: 0x9db4d8, hemiGround: 0x4a4668, hemiIntensity: 0.7,
    keyColor: 0xffd9a8, keyIntensity: 1.15,
    keyPos: [-130, 38, -40],
    sun: true, moon: false, stars: false,
    windowColor: 0x8a6430,
    firLow: 0x1f4a2c, firTop: 0xdde8f4,
  },
  // High bright sun: short shadows, the snow reads almost white.
  noon: {
    bg: 0xa9c9ec,
    hemiSky: 0xbcd2ee, hemiGround: 0x565278, hemiIntensity: 0.85,
    keyColor: 0xfff6e8, keyIntensity: 1.5,
    keyPos: [10, 150, 40],
    sun: true, moon: false, stars: false,
    windowColor: 0x6e5228,
    firLow: 0x1f4a2c, firTop: 0xf0f6fc,
  },
  // Orange rim light that catches the snow caps; sky goes violet.
  // The key stays brighter than it looks so the dark firs read as silhouettes
  // with lit caps rather than black cut-outs.
  dusk: {
    bg: 0x6a4a74,
    hemiSky: 0x8a5f95, hemiGround: 0x3a3055, hemiIntensity: 0.9,
    keyColor: 0xff9a5c, keyIntensity: 1.35,
    keyPos: [-120, 40, 30],
    sun: true, moon: false, stars: false,
    windowColor: 0xd98f38,
    firLow: 0x24422a, firTop: 0xcfd6e6,
  },
  // The original moonlit pond: cool blue key, moon and stars.
  night: {
    bg: 0x0d1128,
    hemiSky: 0x39406e, hemiGround: 0x141830, hemiIntensity: 0.85,
    keyColor: 0xbfd2ff, keyIntensity: 1.1,
    keyPos: [-60, 90, -70],
    sun: false, moon: true, stars: true,
    windowColor: 0xffb84d,
    firLow: 0x12271a, firTop: 0xa8b8d0,
  },
};

export interface WeatherPreset {
  /** Fog reach. Blizzard pulls the far bank in close; the peppermints and
   *  boost strip still sit well inside the near view so a line stays pickable. */
  fogNear: number;
  fogFar: number;
  /** Active snow particles; zero for clear. */
  snowCount: number;
  /** Flake size in screen pixels (no attenuation: close flakes must not
   *  balloon into screen-filling squares). */
  snowSize: number;
  /** Snow velocity in world units/second: fall plus wind. */
  fallSpeed: number;
  windSpeed: number;
}

export const WEATHER_PRESETS: Record<Weather, WeatherPreset> = {
  clear: { fogNear: 140, fogFar: 460, snowCount: 0, snowSize: 0, fallSpeed: 0, windSpeed: 0 },
  lightsnow: { fogNear: 100, fogFar: 380, snowCount: 420, snowSize: 2.6, fallSpeed: 7, windSpeed: 2.5 },
  blizzard: { fogNear: 55, fogFar: 235, snowCount: 1300, snowSize: 3.4, fallSpeed: 11, windSpeed: 42 },
};

/**
 * Snow field around the camera. Particles live in a box centred on the
 * origin; the whole Points object is parked at the camera each frame, so
 * flurries follow the sled and wrap seamlessly. Blizzard wind blows the
 * field across the track; light snow just drifts past it.
 */
export class Snowfall {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly mat: THREE.PointsMaterial;
  private weather: Weather = 'clear';
  private readonly box = { x: 80, y: 34, z: 80 };

  constructor() {
    const max = WEATHER_PRESETS.blizzard.snowCount;
    this.pos = new Float32Array(max * 3);
    // Deterministic scatter so tests can assert on stable positions.
    let s = 20261225 >>> 0;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 4294967296);
    for (let i = 0; i < max * 3; i += 3) {
      this.pos[i] = (rnd() - 0.5) * this.box.x * 2;
      this.pos[i + 1] = (rnd() - 0.5) * this.box.y * 2;
      this.pos[i + 2] = (rnd() - 0.5) * this.box.z * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xffffff, size: 2.6, sizeAttenuation: false,
      transparent: true, opacity: 0.85, fog: false, depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.setWeather('clear');
  }

  setWeather(w: Weather): void {
    this.weather = w;
    const p = WEATHER_PRESETS[w];
    this.points.geometry.setDrawRange(0, p.snowCount);
    this.points.visible = p.snowCount > 0;
    this.mat.size = p.snowSize;
  }

  /** Advance the field and park it on the camera. dt is seconds (clamped). */
  update(dt: number, camPos: THREE.Vector3): void {
    if (this.weather === 'clear') return;
    const p = WEATHER_PRESETS[this.weather];
    const step = Math.min(dt, 0.1);
    const { x: bx, y: by, z: bz } = this.box;
    for (let i = 0; i < p.snowCount * 3; i += 3) {
      this.pos[i] -= p.windSpeed * step;
      this.pos[i + 1] -= p.fallSpeed * step;
      // Wrap into the camera-centred box; negative mod handles overshoot.
      this.pos[i] = ((((this.pos[i] + bx) % (bx * 2)) + bx * 2) % (bx * 2)) - bx;
      this.pos[i + 1] = ((((this.pos[i + 1] + by) % (by * 2)) + by * 2) % (by * 2)) - by;
      this.pos[i + 2] = ((((this.pos[i + 2] + bz) % (bz * 2)) + bz * 2) % (bz * 2)) - bz;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.points.position.copy(camPos);
  }
}