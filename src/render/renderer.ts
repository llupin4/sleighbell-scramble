// Display layer for the Moonlit Pond Bend milestone: one Three.js scene, one
// WebGLRenderer and one simulation, rendered through one perspective camera
// per human. Solo gets a full-canvas view; Two Players gets two simultaneous
// scissored viewports of the SAME scene — sprites are billboarded per camera
// right before each render, so neither player's viewpoint can change how a
// rival faces the other. The HUD stays a 2D overlay canvas in the same
// letterboxed rectangle.

import { VIEW_W, VIEW_H } from '../game/track';
import { surfaceY, wx, wz, ws, groundY } from './three/convert';
import type { Track } from '../game/track';
import type { Sim, Racer, ItemKind } from '../game/sim';
import * as THREE from 'three';
import { ChaseCam, cycleStandings, spectateDefault } from './chase';
import { interpRacer } from './three/racers3d';
import { characterById } from '../game/roster';
import { drawSledSprite, PALETTE } from './scene';
import { drawHudBar, drawCountdown, drawBellBanner, drawItemToast, hudScale } from './hud';
import { drawMinimap, MAP_W, MAP_H } from './minimap';
import { buildCourse, buildSky, buildLights, yawToCamera, makePickupMesh, type CourseRefs } from './three/course';
import {
  TIME_PRESETS, WEATHER_PRESETS, Snowfall, type TimeOfDay, type Weather,
} from './three/conditions';
import { RacerSprites, PuffClouds, SlingBalls, CookieCrumbs, BellRings } from './three/racers3d';
import { makeCharacterSprites, type FrameName } from './three/spriteart';
import { CharacterArt, DRAWN_ART_CHARACTERS } from './three/character-art';
import { chasePose, CAM3D } from './three/camera3d';

export interface DrawState {
  /** Wall-clock seconds for idle animations. */
  now: number;
  /** Seconds since the bell, for the time's-up banner. */
  sinceBell: number | null;
  /**
   * Render interpolation: fraction (0..1) of one sim step into the current
   * step, so the sleds move smoothly between fixed 1/60 s sim ticks.
   */
  alpha: number;
}

/** Viewport rectangles for n humans inside a w×h canvas (CSS pixels). */
export function splitRects(w: number, h: number, n: number): Array<{ x: number; y: number; w: number; h: number }> {
  if (n <= 1) return [{ x: 0, y: 0, w, h }];
  const gap = 2;
  const vw = (w - gap) / 2;
  return [
    { x: 0, y: 0, w: vw, h },
    { x: vw + gap, y: 0, w: vw, h },
  ];
}

const SPLIT_GAP = 2;

/**
 * Free a built course before it is swapped out: geometries, materials and the
 * canvas textures on them. Three does not do this for you on remove(), and a
 * session changes course between races.
 */
function disposeSubtree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const holder = o as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    holder.geometry?.dispose();
    const mat = holder.material;
    if (Array.isArray(mat)) mat.forEach(disposeMaterial);
    else if (mat) disposeMaterial(mat);
  });
}

function disposeMaterial(m: THREE.Material): void {
  (m as THREE.MeshBasicMaterial).map?.dispose();
  m.dispose();
}

interface View {
  cam: THREE.PerspectiveCamera;
  chase: ChaseCam;
  rect: { x: number; y: number; w: number; h: number };
}

/** What the held item does, spelled out in the pickup toast. */
const ITEM_VERBS: Record<ItemKind, string> = {
  puff: 'TO THROW',
  sling: 'TO LOB',
  cookie: 'TO DROP',
  holly: 'TO RUN ON SNOW',
  bell: 'TO RING',
  shield: 'TO BLOCK A PUFF',
};

export class Renderer {
  private host: HTMLElement;
  private glCanvas: HTMLCanvasElement;
  private hudCanvas: HTMLCanvasElement;
  private hudCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private course: CourseRefs;
  private sky: THREE.Group;
  private lights: THREE.Group;
  private snow = new Snowfall();
  private lastNow = -1;
  /** Per-slot "you just picked this up" toast, keyed by human slot. */
  private itemFlash: Array<{ text: string; until: number }> = [];
  private lastItem: Array<string | null> = [];
  /** Billboards for the sim's roaming spots, matched by index. */
  private dynamicMeshes: THREE.Mesh[] = [];
  private dynamicKinds: ('candy' | 'present')[] = [];
  /** Attract mode: bots-only race behind the menus, no HUD. */
  private attract = false;
  /** Last conditions applied, so a course swap can put them back on. */
  private cond: { time: TimeOfDay; weather: Weather } = { time: 'night', weather: 'clear' };
  private attractFocus = 0;
  private attractUntil = 0;
  /**
   * Manual spectate picks, one racer id per view. Null means "follow the
   * default": the sled behind the human, recomputed until someone presses.
   */
  private spectateFocus: Array<number | null> = [];
  private sprites: RacerSprites;
  private puffs: PuffClouds;
  private slingBalls: SlingBalls;
  private cookieCrumbs: CookieCrumbs;
  private bellRings: BellRings;
  private views: View[] = [];
  private viewCount = -1;
  private lastSim: Sim | null = null;
  private textureCache = new Map<string, Record<FrameName, THREE.Texture>>();
  private charArt = new Map<string, CharacterArt>();
  private artSwapPending = false;
  private cssW = VIEW_W;
  private cssH = VIEW_H;

  constructor(host: HTMLElement, private track: Track) {
    this.host = host;
    this.glCanvas = document.createElement('canvas');
    this.hudCanvas = document.createElement('canvas');
    this.glCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    this.hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    host.appendChild(this.glCanvas);
    host.appendChild(this.hudCanvas);
    const ctx = this.hudCanvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context for HUD');
    this.hudCtx = ctx;

    this.renderer = new THREE.WebGLRenderer({ canvas: this.glCanvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap was removed in three r182+; PCF is the soft option now.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;

    this.scene.background = new THREE.Color(0x0d1128);
    this.scene.fog = new THREE.Fog(0x0d1128, 140, 460);
    this.course = buildCourse(track);
    this.sky = buildSky();
    this.lights = buildLights();
    this.scene.add(this.course.group, this.sky, this.lights, this.snow.points);
    // Roaming coins and presents get their own billboard pool, rebuilt per
    // race in ensureDynamicPool: the sim owns where they are and how many
    // roam, the renderer only draws them.
    this.sprites = new RacerSprites(this.scene);
    this.puffs = new PuffClouds(this.scene);
    this.slingBalls = new SlingBalls(this.scene);
    this.cookieCrumbs = new CookieCrumbs(this.scene);
    this.bellRings = new BellRings(this.scene);
    for (const id of DRAWN_ART_CHARACTERS) {
      const art = new CharacterArt(id);
      art.onReady = () => {
        this.artSwapPending = true;
      };
      art.load();
      this.charArt.set(id, art);
    }
    // Default look: the night pond. Game.startRace applies the player's pick.
    this.applyConditions('night', 'clear');
    this.resize();
  }

  /**
   * Draw a different course. The menu changes course before a race, and the
   * scene keeps one WebGL context for the whole session, so the course group
   * is swapped rather than the renderer rebuilt.
   */
  setTrack(track: Track): void {
    if (track === this.track) return;
    this.track = track;
    this.scene.remove(this.course.group);
    disposeSubtree(this.course.group);
    this.course = buildCourse(track);
    this.scene.add(this.course.group);
    // Fresh meshes arrive unlit and untinted: re-apply the standing look.
    this.applyConditions(this.cond.time, this.cond.weather);
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.host.clientWidth || VIEW_W;
    const h = this.host.clientHeight || VIEW_H;
    this.cssW = w;
    this.cssH = h;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.hudCanvas.width = Math.floor(w * dpr);
    this.hudCanvas.height = Math.floor(h * dpr);
    this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layoutViews();
  }

  private textures(characterId: string): Record<FrameName, THREE.Texture> | null {
    const cached = this.textureCache.get(characterId);
    if (cached) return cached;
    const char = characterById(characterId);
    const frames = makeCharacterSprites(char);
    const tex = {} as Record<FrameName, THREE.Texture> & { rear34?: THREE.Texture; rearCustom?: boolean };
    for (const name of ['rear', 'front', 'sideL', 'sideR'] as FrameName[]) {
      const t = new THREE.CanvasTexture(frames[name]);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 2;
      tex[name] = t;
    }
    // Drawn SVG frames per character; procedural art stays the fallback
    // until the files land, and for any frame that fails to load.
    const art = this.charArt.get(characterId);
    if (art) {
      if (art.has('rear34')) {
        tex.rear34 = art.texture('rear34')!;
      }
      if (art.has('rear')) {
        tex.rear = art.texture('rear', false) ?? tex.rear;
        tex.rearCustom = true;
      }
      if (art.has('front')) tex.front = art.texture('front') ?? tex.front;
      if (art.has('side')) {
        // The drawn side view faces left, so it is the left-travel frame;
        // mirror it for the right-travel direction.
        tex.sideL = art.texture('side') ?? tex.sideL;
        tex.sideR = art.texture('side', true) ?? tex.sideR;
      }
    }
    this.textureCache.set(characterId, tex as Record<FrameName, THREE.Texture>);
    return tex;
  }

  /** (Re)build cameras when the human lineup size changes or the canvas resizes. */
  private layoutViews(): void {
    const humans = this.lastSim ? this.humans(this.lastSim) : [];
    const n = Math.max(1, humans.length);
    if (this.viewCount !== n) {
      this.viewCount = n;
      this.views = splitRects(this.cssW, this.cssH, n).map((rect) => ({
        cam: new THREE.PerspectiveCamera(CAM3D.fov, rect.w / rect.h, CAM3D.near, CAM3D.far),
        chase: new ChaseCam(rect.w, rect.h),
        rect,
      }));
    } else {
      const rects = splitRects(this.cssW, this.cssH, n);
      this.views.forEach((v, i) => {
        v.rect = rects[i];
        v.cam.aspect = rects[i].w / rects[i].h;
        v.cam.updateProjectionMatrix();
        v.chase.resize(rects[i].w, rects[i].h);
      });
    }
  }

  /** Racer ids in race order: live places while racing, frozen places after the bell. */
  private orderIds(sim: Sim): number[] {
    if (sim.phase === 'finished') {
      return [...sim.results].sort((a, b) => a.place - b.place).map((r) => r.racerId);
    }
    return [...sim.racers].sort((a, b) => a.place - b.place || a.gridOrder - b.gridOrder).map((r) => r.id);
  }

  /**
   * Manual spectate switch for one view: cut the chase camera to the next
   * (or previous) sled in race order. No-op until that view's player has
   * finished, while there is still a human sled to chase.
   */
  cycleSpectate(view: number, dir: number, sim: Sim): void {
    const human = this.humans(sim)[view];
    if (!human || human.finishPlace === 0) return;
    const order = this.orderIds(sim);
    if (order.length < 2) return;
    const current = this.spectateFocus[view] ?? spectateDefault(order, human.id);
    if (current == null) return;
    this.spectateFocus[view] = cycleStandings(order, current, dir);
  }

  /** Menu background mode: one full-canvas chase view of a bot sled. */
  setAttract(on: boolean): void {
    if (this.attract === on) return;
    this.attract = on;
    this.attractFocus = 0;
    this.attractUntil = 0;
    this.viewCount = -1;
  }

  private humans(sim: Sim): Racer[] {
    if (this.attract) {
      // The cinematic view follows one bot at a time; switching focus cuts
      // the chase camera to the next sled, like an arcade attract reel.
      const n = sim.racers.length;
      if (this.attractFocus >= n) this.attractFocus = 0;
      return [sim.racers[this.attractFocus]];
    }
    return sim.racers.filter((r) => r.isHuman).sort((a, b) => a.slot - b.slot);
  }

  draw(sim: Sim, state: DrawState): void {
    // New race: rebuild sprites and re-seed the cameras instead of gliding.
    if (sim !== this.lastSim) {
      this.lastSim = sim;
      this.sprites.setLineup(sim, (id) => this.textures(id));
      this.viewCount = -1;
      this.spectateFocus = [];
    }
    this.layoutViews();

    // Drawn SVG frames can land after the first draw (menu-to-race is
    // usually long enough, but not guaranteed); rebuild the lineup once.
    if (this.artSwapPending) {
      this.artSwapPending = false;
      this.textureCache.clear();
      this.sprites.setLineup(sim, (id) => this.textures(id));
    }

    // Attract reel: every few seconds cut to a different sled so the menu
    // background keeps moving without anyone driving.
    if (this.attract && state.now >= this.attractUntil) {
      this.attractUntil = state.now + 6 + Math.random() * 4;
      const n = sim.racers.length;
      let next = this.attractFocus;
      while (n > 1 && next === this.attractFocus) next = Math.floor(Math.random() * n);
      this.attractFocus = next;
    }
    const humans = this.humans(sim);
    // The moment a player's sled crosses the line the camera leaves them and
    // goes spectating, so the rest of the field stays on screen instead of the
    // view parking on the AI-driven sled. The default pick is frozen at the
    // finish: the sled right behind the finishing position. A manual pick
    // wins from then on.
    const order = this.orderIds(sim);
    // Advance each view's chase camera and place its camera.
    this.views.forEach((view, i) => {
      let focus = humans[i];
      if (!focus) return;
      if (focus.finishPlace > 0) {
        if (this.spectateFocus[i] == null) {
          this.spectateFocus[i] = spectateDefault(order, focus.id);
        }
        const spectated = sim.racers.find((r) => r.id === this.spectateFocus[i]);
        if (spectated) focus = spectated;
      }
      const f = interpRacer(focus, state.alpha);
      view.chase.update(this.track, f, 1 / 60);
      const pose = chasePose(this.track, view.chase.state);
      view.cam.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
      view.cam.lookAt(pose.target.x, pose.target.y, pose.target.z);
      if (this.attract) {
        // Push the focused sled out from behind the menu card: shifting the
        // projection window rides it left or right of centre, alternating so
        // consecutive cuts don't all land on the same side.
        const side = this.attractFocus % 2 === 0 ? 0.22 : -0.22;
        view.cam.setViewOffset(this.cssW, this.cssH, side * view.rect.w, 0, view.rect.w, view.rect.h);
      }
      view.cam.updateMatrixWorld();
    });

    // The shadow box is fixed at +/-160 world units, so it has to travel with
    // the sled the camera follows: pinned to the world origin, a course that
    // fills the view outruns the box and shadows pop out at its edges. Light
    // and target slide together, lifted by the sled's snow height, so the sun
    // direction stays exactly the preset's and the light never sinks into a
    // crest. With two humans far apart the box follows the first slot.
    const shadowFocus = humans[0];
    if (shadowFocus) {
      const { key } = this.lights.userData.lights as { key: THREE.DirectionalLight };
      const f = interpRacer(shadowFocus, state.alpha);
      const x = wx(f.x);
      const z = wz(f.y);
      const gy = groundY(this.track, x, z);
      const base = TIME_PRESETS[this.cond.time].keyPos;
      key.position.set(base[0] + x, base[1] + gy, base[2] + z);
      key.target.position.set(x, gy, z);
    }

    this.updateWorld(sim, state.now, state.alpha);

    // Render: clear once, then one scissored pass per viewport. Billboards
    // are re-oriented for each camera immediately before its render.
    const gl = this.renderer;
    gl.setScissorTest(false);
    gl.clear(true, true, true);
    gl.setScissorTest(true);
    this.views.forEach((view, i) => {
      const focus = humans[i];
      if (!focus) return;
      const { x, y, w, h } = view.rect;
      // WebGL viewports are y-up from the bottom-left.
      gl.setViewport(x, this.cssH - y - h, w, h);
      gl.setScissor(x, this.cssH - y - h, w, h);
      this.sprites.faceAll(view.cam, sim, state.alpha);
      // Pickups are flat 2D projections: yaw them to the camera about to
      // render so neither viewport changes how a coin faces the other.
      this.course.spots.forEach(({ mesh }) => yawToCamera(mesh, view.cam));
      this.dynamicMeshes.forEach((mesh) => yawToCamera(mesh, view.cam));
      gl.render(this.scene, view.cam);
    });
    gl.setScissorTest(false);

    this.drawHud(sim, humans, state);
  }

  /**
   * Apply a time of day and a weather. The two are independent: lighting
   * comes from the time preset, fog reach and snow from the weather preset.
   */
  applyConditions(time: TimeOfDay, weather: Weather): void {
    this.cond = { time, weather };
    const t = TIME_PRESETS[time];
    const w = WEATHER_PRESETS[weather];
    (this.scene.background as THREE.Color).set(t.bg);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(t.bg);
    fog.near = w.fogNear;
    fog.far = w.fogFar;
    const { hemi, key } = this.lights.userData.lights as {
      hemi: THREE.HemisphereLight; key: THREE.DirectionalLight;
    };
    hemi.color.set(t.hemiSky);
    hemi.groundColor.set(t.hemiGround);
    hemi.intensity = t.hemiIntensity;
    key.color.set(t.keyColor);
    key.intensity = t.keyIntensity;
    key.position.set(t.keyPos[0], t.keyPos[1], t.keyPos[2]);
    const sky = this.sky.userData.sky as { moon: THREE.Object3D; sun: THREE.Object3D; stars: THREE.Object3D };
    sky.sun.visible = t.sun;
    sky.moon.visible = t.moon;
    sky.stars.visible = t.stars;
    for (const mat of this.course.windows) mat.color.set(t.windowColor);
    this.course.firs.low.color.set(t.firLow);
    this.course.firs.top.color.set(t.firTop);
    this.snow.setWeather(weather);
  }

  /**
   * Match the billboard pool to the sim's roaming spots. Race counts are
   * random per race, so the pool is rebuilt whenever the kinds differ; the
   * sim lists dynamic candy first, then presents, which the pool follows.
   */
  private ensureDynamicPool(sim: Sim): void {
    const want: ('candy' | 'present')[] = [];
    for (const s of sim.spots) if (s.dynamic) want.push(s.kind);
    if (
      want.length === this.dynamicKinds.length &&
      want.every((kind, i) => kind === this.dynamicKinds[i])
    ) {
      return;
    }
    for (const mesh of this.dynamicMeshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    this.dynamicMeshes = [];
    this.dynamicKinds = want;
    for (const kind of want) this.addDynamicMesh(kind);
  }

  private addDynamicMesh(kind: 'candy' | 'present'): void {
    const mesh = makePickupMesh(kind);
    mesh.userData.baseY = kind === 'candy' ? ws(4.6) : ws(4.5);
    mesh.visible = false;
    this.scene.add(mesh);
    this.dynamicMeshes.push(mesh);
  }

  private updateWorld(sim: Sim, now: number, alpha: number): void {
    // Snow follows the first viewport's camera; dt is clamped so a stall
    // cannot teleport the flurries past the wrap box.
    const dt = this.lastNow < 0 ? 1 / 60 : Math.min(0.1, now - this.lastNow);
    this.lastNow = now;
    const cam = this.views[0]?.cam;
    if (cam) this.snow.update(dt, cam.position);
    // Boost strip pulse: legible against the snow, strongest contrast stays
    // on the riders and the race decision.
    this.course.boostMat.opacity = 0.55 + 0.35 * Math.sin(now * 8);
    // The tower dial tracks the race leader: the minute hand makes one turn
    // per lap and the hour hand half a turn over the whole distance, so the
    // hands separate as the race runs and land together on the bell. Only a
    // course with a tower has a dial to drive.
    if (this.course.clock) {
      let lead = 0;
      for (const r of sim.racers) {
        lead = Math.max(lead, r.laps + r.sectorsDone / 4);
      }
      // Viewed from the south the dial runs clockwise, which is negative z.
      this.course.clock.minute.rotation.z = -((lead % 1) * Math.PI * 2);
      this.course.clock.hour.rotation.z = -(((lead / sim.lapsTarget) * 0.5) * Math.PI * 2);
    }
    // Fixed pickups follow the sim's respawn state. Sim spots are built in
    // track order (candy first, then presents), so indices align.
    const fixedCount = this.track.candySpots.length + this.track.presentSpots.length;
    this.course.spots.forEach(({ mesh, spot }, i) => {
      const simSpot = sim.spots[i];
      const available = !simSpot || simSpot.respawnAt < 0;
      mesh.visible = available;
      if (!available) return;
      // Orientation is per-camera billboarding, not a spin.
      const baseY = (mesh.userData.baseY as number) ?? mesh.position.y;
      mesh.position.y = baseY + Math.sin(now * 3 + spot.x) * 0.25;
    });
    // Roaming spots: hidden until their appear timer, then parked at the
    // sim's random place and bobbing like the fixed discs.
    this.ensureDynamicPool(sim);
    this.dynamicMeshes.forEach((mesh, k) => {
      const spot = sim.spots[fixedCount + k];
      const available = !!spot && spot.respawnAt < 0;
      mesh.visible = available;
      if (!available || !spot) return;
      const baseY = mesh.userData.baseY as number;
      mesh.position.set(
        wx(spot.x),
        baseY + surfaceY(this.track, spot.x, spot.y) + Math.sin(now * 3 + spot.x) * 0.25,
        wz(spot.y),
      );
    });
    this.sprites.update(sim, alpha, now);
    this.puffs.update(sim);
    this.slingBalls.update(sim);
    this.cookieCrumbs.update(sim);
    this.bellRings.update(sim);
  }

  private drawHud(sim: Sim, humans: Racer[], state: DrawState): void {
    const ctx = this.hudCtx;
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    // Attract mode leaves the canvas to the menus: no HUD, map or countdown.
    if (this.attract) return;
    const rects = splitRects(this.cssW, this.cssH, Math.max(1, humans.length));
    humans.forEach((focus, i) => {
      const r = rects[i];
      if (!r) return;
      drawHudBar(ctx, sim, focus, r.x, r.y, r.w, r.h, state.now);
      // Course map bottom right, on the same viewport scale as the rest of
      // the HUD, clear of the held item and the peppermint meter.
      const hs = hudScale(r.w, r.h);
      drawMinimap(
        ctx,
        sim,
        this.track,
        focus,
        r.x + r.w - MAP_W * hs - 8 * hs,
        r.y + r.h - MAP_H * hs - 8 * hs,
        hs,
      );
      // A toast when the held item changes, so the key and the effect are
      // learned at pickup time, not only from the controls screen.
      const slot = focus.slot;
      const prev = this.lastItem[slot] ?? null;
      const nowItem = focus.item ?? null;
      if (prev !== nowItem) {
        if (nowItem) {
          const key = slot === 0 ? 'SHIFT' : 'ENTER';
          const verb = ITEM_VERBS[nowItem];
          this.itemFlash[slot] = { text: `${nowItem.toUpperCase()}! ${key} ${verb}`, until: state.now + 2.6 };
        }
        this.lastItem[slot] = nowItem;
      }
      const flash = this.itemFlash[slot];
      if (flash && state.now < flash.until) {
        drawItemToast(ctx, r.x + r.w / 2, r.y + r.h - 66 * hs, flash.text, (flash.until - state.now) / 0.5, hs);
      }
    });
    if (humans.length > 1) {
      ctx.fillStyle = '#0b0e1d';
      ctx.fillRect(rects[0].w, 0, SPLIT_GAP, this.cssH);
    }
    if (sim.phase === 'countdown') drawCountdown(ctx, this.cssW, this.cssH, sim);
    if (state.sinceBell !== null) drawBellBanner(ctx, this.cssW, this.cssH, state.sinceBell);
  }
}

/** Draw a large character bust for menu cards. */
export function drawPortrait(canvas: HTMLCanvasElement, characterId: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const char = characterById(characterId);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Backdrop.
  ctx.fillStyle = '#1c2342';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(203, 196, 233, 0.25)';
  ctx.beginPath();
  ctx.ellipse(canvas.width / 2, canvas.height * 0.82, canvas.width * 0.4, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2 + 4);
  ctx.rotate(-Math.PI / 2); // face up
  drawSledSprite(ctx, char, { speed01: 0.2, scarfWave: 1.2, scale: 3 });
  ctx.restore();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(char.name.toUpperCase(), canvas.width / 2, canvas.height - 6);
  ctx.textAlign = 'left';
}
