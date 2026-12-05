// Fixed-step race simulation. No DOM access here: movement, timed effects,
// gates, standings, items and the race clock all live in this module so lap
// validation and scoring can be tested headlessly.

import { Track, segmentsCross, HALF_W, BANK } from './track';
import {
  SIM, RACE, SLED, BOOST, CANDY, PRESENT, PUFF, SHIELD, SLING, COOKIE, HOLLY, BELL, BOT, SCORE,
  COLLIDE, DYNAMIC, GRADE,
} from './constants';

export type Phase = 'countdown' | 'racing' | 'finished';
export type ItemKind = 'puff' | 'shield' | 'sling' | 'cookie' | 'holly' | 'bell';
export type Mode = 'solo' | 'coop';

export interface RacerConfig {
  character: string;
  isHuman: boolean;
  /** 0 or 1 for humans, -1 for bots. */
  slot: number;
}

export interface StepInput {
  steer: number; // -1 left, 0, +1 right
  brake: boolean;
  /** Fresh press only; the simulation consumes it exactly once. */
  boost: boolean;
  /** Fresh press only. */
  item: boolean;
}

export const NO_INPUT: StepInput = { steer: 0, brake: false, boost: false, item: false };

export interface Racer {
  id: number;
  gridOrder: number;
  character: string;
  isHuman: boolean;
  slot: number;

  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  hintIndex: number;

  /** State before the latest step; the renderer lerps toward the current
   *  state by the accumulator residual so motion is smooth between steps. */
  prevX: number;
  prevY: number;
  prevHeading: number;

  laps: number;
  /** Number of sector gates cleared this lap (0..3). */
  sectorsDone: number;
  /** Arc length of the last checkpoint crossed (start line initially). */
  lastGateS: number;
  /** Current signed distance along the current sector. */
  sectorDist: number;

  candy: number;
  item: ItemKind | null;
  /** Race-time when the held item became usable by bots. */
  itemReadyAt: number;

  /** Race time when the target laps were completed; -1 while racing. */
  finishedAt: number;
  /** Finishing position among all racers; 0 until finished. */
  finishPlace: number;

  boostUntil: number;
  slowUntil: number;
  /** Speed loss factor that slowUntil was set with (puff or snowball). */
  slowFactor: number;
  /** Race time until which a cookie hit slides the sled sideways. */
  slideUntil: number;
  /** Which way the slide pushes: +1 right of the heading, -1 left. */
  slideSide: number;
  /** Race time until which Holly Runners carry the sled through deep snow. */
  hollyUntil: number;
  /** Set once the holly jingle has fired for the expired effect. */
  hollyEnded: boolean;
  shieldUntil: number;
  stuckTime: number;

  // Bot personality.
  laneBase: number;
  lanePhase: number;
  speedMult: number;

  /** Computed each step. */
  place: number;
  /** Progress key used for ranking; see rankKey(). */
  rank: number;
}

export interface Puff {
  x: number;
  y: number;
  owner: number;
  bornAt: number;
}

/** A Snowball Sling shot: ground position plus a lob height, one bounce, then
 *  it bursts on a rival or on the next landing. */
export interface Sling {
  x: number;
  y: number;
  /** Height above the snow; the renderer draws the shadow at x/y. */
  z: number;
  vz: number;
  heading: number;
  owner: number;
  bornAt: number;
  /** Landings so far; the one after SLING.bounces bursts it. */
  bounces: number;
}

/** One gingerbread cookie dropped by a Cookie Tin. */
export interface Cookie {
  x: number;
  y: number;
  owner: number;
  bornAt: number;
  /** Shared by the three cookies of one tin: a racer slips once per tin. */
  group: number;
  /** Side of the fan this cookie sits on, for the slide direction. */
  side: number;
}

/** One Dinner Bell pulse: the renderer expands a ring to exactly BELL.radius. */
export interface BellRing {
  x: number;
  y: number;
  bornAt: number;
}

export interface SpotState {
  kind: 'candy' | 'present';
  x: number;
  y: number;
  /** Race time when it respawns; -1 while available. */
  respawnAt: number;
  /** Roaming spots relocate to a new random place on respawn. */
  dynamic?: boolean;
}

export type SimEvent =
  | { type: 'countdown'; n: number }
  | { type: 'gun' }
  | { type: 'candy'; racer: number }
  | { type: 'present'; racer: number; item: ItemKind }
  | { type: 'presentFull'; racer: number }
  | { type: 'boost'; racer: number; source: 'strip' | 'candy' }
  | { type: 'puffDrop'; racer: number }
  | { type: 'shieldUp'; racer: number }
  | { type: 'puffHit'; racer: number; blocked: boolean }
  | { type: 'slingFire'; racer: number }
  | { type: 'slingHit'; racer: number; blocked: boolean }
  | { type: 'slingBurst'; racer: number }
  | { type: 'cookieDrop'; racer: number }
  | { type: 'cookieHit'; racer: number; blocked: boolean }
  | { type: 'hollyStart'; racer: number }
  | { type: 'hollyEnd'; racer: number }
  | { type: 'ringOut'; racer: number }
  | { type: 'ringHit'; racer: number; blocked: boolean }
  | { type: 'bump'; a: number; b: number; force: number }
  | { type: 'lap'; racer: number; laps: number }
  | { type: 'recover'; racer: number }
  | { type: 'finished'; racer: number; place: number }
  | { type: 'bell' };

export interface RaceResult {
  racerId: number;
  place: number;
  laps: number;
  points: number;
  character: string;
  isHuman: boolean;
  slot: number;
}

/** Pure scoring rule: 100 per completed lap plus the finish bonus. */
export function pointsFor(laps: number, place: number): number {
  return SCORE.perLap * laps + (SCORE.placeBonus[place - 1] ?? 0);
}

export class Sim {
  readonly track: Track;
  readonly mode: Mode;
  racers: Racer[] = [];
  puffs: Puff[] = [];
  slings: Sling[] = [];
  cookies: Cookie[] = [];
  rings: BellRing[] = [];
  /** Racer ids already slipped (or shield-blocked) by each tin. */
  private cookieHits = new Map<number, Set<number>>();
  private nextCookieGroup = 1;
  spots: SpotState[] = [];
  events: SimEvent[] = [];
  phase: Phase = 'countdown';
  /** Elapsed race time, used for effect timestamps and the HUD clock. */
  time = 0;
  countdownLeft = RACE.countdown;
  results: RaceResult[] = [];
  /** Laps each racer must complete; the race ends when all of them have. */
  readonly lapsTarget: number;

  private rng: () => number;
  private lastCountdownBeep = -1;
  private finishedCount = 0;

  constructor(
    track: Track,
    configs: RacerConfig[],
    rng: () => number = Math.random,
    laps: number = RACE.laps,
  ) {
    this.track = track;
    this.mode = configs.filter((c) => c.isHuman).length > 1 ? 'coop' : 'solo';
    this.rng = rng;
    this.lapsTarget = laps;
    this.setupGrid(configs);
    for (const c of track.candySpots) this.spots.push({ kind: 'candy', x: c.x, y: c.y, respawnAt: -1 });
    for (const p of track.presentSpots) this.spots.push({ kind: 'present', x: p.x, y: p.y, respawnAt: -1 });
    // Roaming coins and presents: hidden at the gun, they appear at random
    // places on random timers and move again after every collection.
    // How many roam is itself random, inside the DYNAMIC ranges.
    for (let i = 0, n = this.pickCount(DYNAMIC.candy); i < n; i++) {
      this.spots.push(this.newDynamicSpot('candy'));
    }
    for (let i = 0, n = this.pickCount(DYNAMIC.present); i < n; i++) {
      this.spots.push(this.newDynamicSpot('present'));
    }
  }

  /** Inclusive random integer from a range, drawn from the sim rng. */
  private pickCount([lo, hi]: readonly [number, number]): number {
    return lo + Math.floor(this.rng() * (hi - lo + 1));
  }

  private newDynamicSpot(kind: 'candy' | 'present'): SpotState {
    const spot: SpotState = { kind, x: 0, y: 0, respawnAt: 0, dynamic: true };
    this.relocateDynamicSpot(spot);
    // Hidden until the first random appear window elapses.
    const [lo, hi] = kind === 'candy' ? DYNAMIC.candyAppear : DYNAMIC.presentAppear;
    spot.respawnAt = this.time + lo + this.rng() * (hi - lo);
    return spot;
  }

  /** Put a roaming spot at a random on-course place with a random delay. */
  private relocateDynamicSpot(spot: SpotState): void {
    const s = this.rng() * this.track.length;
    const sm = this.track.sampleAt(s);
    // Stay inside the road margins so the disc is always collectable.
    const lat = (this.rng() * 2 - 1) * (HALF_W - 8);
    spot.x = sm.x + sm.nx * lat;
    spot.y = sm.y + sm.ny * lat;
  }

  private setupGrid(configs: RacerConfig[]) {
    // Two columns of three, staged just behind the finish line so the grid
    // release crossing earns nothing (no sector gates cleared yet).
    const L = this.track.length;
    configs.forEach((cfg, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const s = L - 16 - row * 18;
      const lat = col === 0 ? -9 : 9;
      const sm = this.track.sampleAt(s);
      const racer: Racer = {
        id: i,
        gridOrder: i,
        character: cfg.character,
        isHuman: cfg.isHuman,
        slot: cfg.slot,
        x: sm.x + sm.nx * lat,
        y: sm.y + sm.ny * lat,
        vx: 0,
        vy: 0,
        heading: Math.atan2(sm.ty, sm.tx),
        hintIndex: -1,
        prevX: sm.x + sm.nx * lat,
        prevY: sm.y + sm.ny * lat,
        prevHeading: Math.atan2(sm.ty, sm.tx),
        laps: 0,
        sectorsDone: 0,
        lastGateS: s,
        sectorDist: 0,
        candy: 0,
        item: null,
        itemReadyAt: 0,
        finishedAt: -1,
        finishPlace: 0,
        boostUntil: -1,
        slowUntil: -1,
        slowFactor: 1,
        slideUntil: -1,
        slideSide: 1,
        hollyUntil: -1,
        hollyEnded: true,
        shieldUntil: -1,
        stuckTime: 0,
        laneBase: (this.rng() - 0.5) * 14,
        lanePhase: this.rng() * Math.PI * 2,
        speedMult: 1 - BOT.speedSpread / 2 + this.rng() * BOT.speedSpread,
        place: i + 1,
        rank: 0,
      };
      this.racers.push(racer);
    });
    this.updateStandings();
  }

  /** Advance the simulation by one fixed step. */
  step(inputs: StepInput[]): void {
    if (this.phase === 'finished') return;

    if (this.phase === 'countdown') {
      this.countdownLeft -= SIM.dt;
      const n = Math.ceil(this.countdownLeft);
      if (n !== this.lastCountdownBeep && n > 0) {
        this.lastCountdownBeep = n;
        this.events.push({ type: 'countdown', n });
      }
      if (this.countdownLeft <= 0) {
        this.phase = 'racing';
        this.events.push({ type: 'gun' });
      }
      return;
    }

    this.time += SIM.dt;

    this.racers.forEach((r, i) => this.stepRacer(r, inputs[i] ?? NO_INPUT));
    this.resolveCollisions();
    this.stepSpots();
    this.stepPuffs();
    this.stepSlings();
    this.stepCookies();
    this.stepRings();
    this.updateStandings();

    // Lap-based race: the bell falls when the last sled takes the line.
    if (this.racers.every((r) => r.finishPlace > 0)) {
      this.phase = 'finished';
      this.events.push({ type: 'bell' });
      this.results = this.racers.map((r) => ({
        racerId: r.id,
        place: r.finishPlace,
        laps: r.laps,
        points: pointsFor(r.laps, r.finishPlace),
        character: r.character,
        isHuman: r.isHuman,
        slot: r.slot,
      }));
    }
  }

  private stepRacer(r: Racer, input: StepInput): void {
    const t = this.track;

    // Snapshot for render interpolation, before anything moves.
    r.prevX = r.x;
    r.prevY = r.y;
    r.prevHeading = r.heading;

    // --- Bot control produces the same StepInput shape as humans. ---
    // A human who has taken the line hands the sled to the bot brain for the
    // rest of the race, so the field keeps racing after they finish.
    if (!r.isHuman || r.finishPlace > 0) {
      input = this.botInput(r);
    } else if (this.phase !== 'racing') {
      input = NO_INPUT;
    }

    // Steering. Braking tightens turns; velocity lags the heading via grip.
    const braking = input.brake;
    const turnRate = SLED.turn * (braking ? SLED.brakeTurnMult : 1);
    r.heading += input.steer * turnRate * SIM.dt;

    // Surface: deep snow off the groomed course, banks push back.
    const proj = t.project(r.x, r.y, r.hintIndex);
    r.hintIndex = proj.index;
    r.sectorDist = t.delta(r.lastGateS, proj.s);
    const absLat = Math.abs(proj.lat);
    const inSnow = absLat > HALF_W;

    // Target speed from all active effects. The hill under the sled comes
    // first: a climb costs top speed, a descent gives a little back.
    let target = SLED.topSpeed * r.speedMult * gradeMult(t.gradeAt(proj.s));
    if (this.time < r.boostUntil) target *= BOOST.mult;
    if (braking) target *= SLED.brakeSpeedMult;
    // Holly Runners cancel the deep-snow drag; nothing else does.
    if (inSnow && this.time >= r.hollyUntil) target *= SLED.snowMult;
    if (this.time < r.slowUntil) target *= r.slowFactor;

    // Velocity follows the target along the heading.
    const desX = Math.cos(r.heading) * target;
    const desY = Math.sin(r.heading) * target;
    const k = 1 - Math.exp(-SLED.grip * SIM.dt);
    r.vx += (desX - r.vx) * k;
    r.vy += (desY - r.vy) * k;

    // A cookie hit slides the sled wide for a moment; steering still works.
    if (this.time < r.slideUntil) {
      r.vx += -Math.sin(r.heading) * r.slideSide * COOKIE.slideAccel * SIM.dt;
      r.vy += Math.cos(r.heading) * r.slideSide * COOKIE.slideAccel * SIM.dt;
    }

    // The holly jingle marks the moment the runners let go of the snow.
    if (!r.hollyEnded && r.hollyUntil > 0 && this.time >= r.hollyUntil) {
      r.hollyEnded = true;
      this.events.push({ type: 'hollyEnd', racer: r.id });
    }

    // Bank spring: the outer banks guide a wayward sled home.
    if (absLat > HALF_W + BANK) {
      const sm = t.sampleAt(proj.s);
      const toward = -Math.sign(proj.lat);
      r.vx += sm.nx * toward * SLED.bankPush * SIM.dt;
      r.vy += sm.ny * toward * SLED.bankPush * SIM.dt;
      // Hard wall beyond the bank.
      const wall = HALF_W + BANK + SLED.bankExtra;
      if (absLat > wall) {
        const over = absLat - wall;
        r.x -= sm.nx * Math.sign(proj.lat) * over;
        r.y -= sm.ny * Math.sign(proj.lat) * over;
        r.vx *= 0.6;
        r.vy *= 0.6;
      }
    }

    const px = r.x;
    const py = r.y;
    r.x += r.vx * SIM.dt;
    r.y += r.vy * SIM.dt;

    this.checkGates(r, px, py);
    this.checkStrip(r);
    this.checkSpots(r);

    // Fresh presses: each press is consumed exactly once.
    if (input.boost && r.candy >= CANDY.cost) {
      r.candy -= CANDY.cost;
      r.boostUntil = this.time + BOOST.duration;
      this.events.push({ type: 'boost', racer: r.id, source: 'candy' });
    }
    if (input.item && r.item) {
      this.useItem(r);
    }

    // Stuck detection and recovery.
    const speed = Math.hypot(r.vx, r.vy);
    if (speed < SLED.stuckSpeed) {
      r.stuckTime += SIM.dt;
      if (r.stuckTime > SLED.stuckTime) this.recover(r);
    } else {
      r.stuckTime = 0;
    }
  }

  /**
   * Equal-mass circle collisions between sleds. Positional correction keeps
   * them from sinking into each other; a restitution impulse along the
   * contact normal makes the bump feel springy. Contact alone is quiet: a
   * bump event (sound) only fires above COLLIDE.bumpSpeed of closing speed,
   * so parked-to-parked rubbing does not spam noise. Several relaxation
   * passes keep a packed six-sled field from pushing a resolved pair back
   * into overlap.
   */
  private resolveCollisions(): void {
    for (let pass = 0; pass < 4; pass++) this.resolveCollisionPass();
  }

  private resolveCollisionPass(): void {
    const minDist = COLLIDE.radius * 2;
    const racers = this.racers;
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist >= minDist) continue;
        if (dist < 1e-6) {
          // Perfectly stacked: pick any separation axis (grid order keeps
          // this deterministic across runs).
          dx = 0;
          dy = 1;
          dist = 1e-6;
        }
        const nx = dx / dist;
        const ny = dy / dist;

        // Push both out of the overlap, half each.
        const push = (minDist - dist) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;

        // Impulse only while they approach each other; a separating pair is
        // left alone so a bump does not glue them back together.
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing <= 0) continue;
        const jImp = ((1 + COLLIDE.bounce) * closing) / 2;
        a.vx -= jImp * nx;
        a.vy -= jImp * ny;
        b.vx += jImp * nx;
        b.vy += jImp * ny;

        if (closing > COLLIDE.bumpSpeed) {
          this.events.push({ type: 'bump', a: a.id, b: b.id, force: closing });
        }
      }
    }
  }

  private checkGates(r: Racer, px: number, py: number): void {
    const gates = this.track.gates;
    // Next required gate: sector gates 1..3 in order, then the finish (0).
    const gi = r.sectorsDone < 3 ? r.sectorsDone + 1 : 0;
    const g = gates[gi];
    if (!segmentsCross(px, py, r.x, r.y, g.a.x, g.a.y, g.b.x, g.b.y)) return;
    // Only forward crossings count; reversing over a line earns nothing.
    const dot = r.vx * g.tx + r.vy * g.ty;
    if (dot <= 0) return;

    if (gi === 0) {
      // Finish crossing. Legal only with every sector gate cleared.
      r.laps += 1;
      r.sectorsDone = 0;
      r.lastGateS = 0;
      this.events.push({ type: 'lap', racer: r.id, laps: r.laps });
      if (r.laps >= this.lapsTarget && r.finishPlace === 0) {
        r.finishedAt = this.time;
        r.finishPlace = ++this.finishedCount;
        this.events.push({ type: 'finished', racer: r.id, place: r.finishPlace });
      }
    } else {
      r.sectorsDone += 1;
      r.lastGateS = g.s;
    }
  }

  private checkStrip(r: Racer): void {
    const proj = this.track.project(r.x, r.y, r.hintIndex);
    const { s0, s1, lat } = this.track.boostStrip;
    const L = this.track.length;
    // Wrap-safe containment inside [s0, s1].
    const d0 = ((proj.s - s0) % L + L) % L;
    const span = ((s1 - s0) % L + L) % L;
    if (d0 <= span && Math.abs(proj.lat - lat) < 13) {
      // Overlap refreshes the burst duration.
      r.boostUntil = this.time + BOOST.duration;
    }
  }

  private checkSpots(r: Racer): void {
    for (const spot of this.spots) {
      if (spot.respawnAt >= 0) continue;
      const d = Math.hypot(r.x - spot.x, r.y - spot.y);
      if (d > 13) continue;
      if (spot.kind === 'candy') {
        if (r.candy >= CANDY.cap) continue; // capped: the disc stays put
        r.candy += 1;
        spot.respawnAt = this.time + CANDY.respawn * this.respawnJitter();
        this.events.push({ type: 'candy', racer: r.id });
      } else {
        if (r.item) continue; // full slot leaves the present available
        const item: ItemKind = pickPresent(this.rng);
        r.item = item;
        r.itemReadyAt = this.time + BOT.itemDelay[0] + this.rng() * (BOT.itemDelay[1] - BOT.itemDelay[0]);
        spot.respawnAt = this.time + PRESENT.respawn * this.respawnJitter();
        this.events.push({ type: 'present', racer: r.id, item });
      }
    }
  }

  private useItem(r: Racer): void {
    if (r.item === 'puff') {
      this.puffs.push({
        x: r.x - Math.cos(r.heading) * PUFF.behind,
        y: r.y - Math.sin(r.heading) * PUFF.behind,
        owner: r.id,
        bornAt: this.time,
      });
      this.events.push({ type: 'puffDrop', racer: r.id });
    } else if (r.item === 'sling') {
      // Muzzle just ahead of the sled so the lob never hits its owner.
      this.slings.push({
        x: r.x + Math.cos(r.heading) * 14,
        y: r.y + Math.sin(r.heading) * 14,
        z: SLING.startZ,
        vz: SLING.launchUp,
        heading: r.heading,
        owner: r.id,
        bornAt: this.time,
        bounces: 0,
      });
      this.events.push({ type: 'slingFire', racer: r.id });
    } else if (r.item === 'cookie') {
      // A fan behind the sled: gaps wide enough to steer through.
      const group = this.nextCookieGroup++;
      for (let i = 0; i < COOKIE.count; i++) {
        const off = (i - (COOKIE.count - 1) / 2) * COOKIE.spread;
        const back = COOKIE.behind + Math.abs(off) * 0.35;
        this.cookies.push({
          // Behind the sled, spread across its right-hand axis.
          x: r.x - Math.cos(r.heading) * back - Math.sin(r.heading) * off,
          y: r.y - Math.sin(r.heading) * back + Math.cos(r.heading) * off,
          owner: r.id,
          bornAt: this.time,
          group,
          side: off === 0 ? 1 : Math.sign(off),
        });
      }
      this.events.push({ type: 'cookieDrop', racer: r.id });
    } else if (r.item === 'holly') {
      r.hollyUntil = this.time + HOLLY.duration;
      r.hollyEnded = false;
      this.events.push({ type: 'hollyStart', racer: r.id });
    } else if (r.item === 'bell') {
      this.rings.push({ x: r.x, y: r.y, bornAt: this.time });
      for (const other of this.racers) {
        if (other.id === r.id) continue;
        const dx = other.x - r.x;
        const dy = other.y - r.y;
        const dist = Math.hypot(dx, dy);
        if (dist > BELL.radius || dist === 0) continue;
        if (this.time < other.shieldUntil) {
          other.shieldUntil = 0;
          this.events.push({ type: 'ringHit', racer: other.id, blocked: true });
          continue;
        }
        // One outward nudge; steering and grip are untouched.
        other.vx += (dx / dist) * BELL.nudge;
        other.vy += (dy / dist) * BELL.nudge;
        this.events.push({ type: 'ringHit', racer: other.id, blocked: false });
      }
      this.events.push({ type: 'ringOut', racer: r.id });
    } else {
      r.shieldUntil = this.time + SHIELD.duration;
      this.events.push({ type: 'shieldUp', racer: r.id });
    }
    r.item = null;
  }

  /** Ring meshes live only as long as the visible expansion. */
  private stepRings(): void {
    this.rings = this.rings.filter((ring) => this.time - ring.bornAt <= BELL.ringTime);
  }

  /** Cookies crumble on the sled they slip; one tin slips a racer once, so
   *  the rest of the fan stays on the snow for everyone else. */
  private stepCookies(): void {
    this.cookies = this.cookies.filter((c) => {
      if (this.time - c.bornAt > COOKIE.life) return false;
      for (const r of this.racers) {
        if (r.id === c.owner) continue;
        if (Math.hypot(r.x - c.x, r.y - c.y) > COOKIE.radius + COLLIDE.radius) continue;
        let hits = this.cookieHits.get(c.group);
        if (!hits) {
          hits = new Set();
          this.cookieHits.set(c.group, hits);
        }
        if (hits.has(r.id)) continue; // this tin already slipped them
        hits.add(r.id);
        if (this.time < r.shieldUntil) {
          r.shieldUntil = 0;
          this.events.push({ type: 'cookieHit', racer: r.id, blocked: true });
          return false; // the shield eats the cookie
        }
        r.slideUntil = this.time + COOKIE.slideTime;
        r.slideSide = c.side;
        this.events.push({ type: 'cookieHit', racer: r.id, blocked: false });
        return false; // that cookie crumbles
      }
      return true;
    });
  }

  /** The lob flies straight at SLING.speed while its height arcs under
   *  gravity. It bounces once; the landing after that bursts it, as does any
   *  rival touched while the snowball is low. A shield absorbs the shot. */
  private stepSlings(): void {
    this.slings = this.slings.filter((s) => {
      if (this.time - s.bornAt > SLING.life) return false;
      s.x += Math.cos(s.heading) * SLING.speed * SIM.dt;
      s.y += Math.sin(s.heading) * SLING.speed * SIM.dt;
      s.z += s.vz * SIM.dt;
      s.vz -= SLING.gravity * SIM.dt;
      if (s.z <= 0) {
        s.bounces += 1;
        if (s.bounces > SLING.bounces) {
          this.events.push({ type: 'slingBurst', racer: s.owner });
          return false;
        }
        s.z = 0;
        s.vz = SLING.launchUp * SLING.bounceKeep;
      }
      if (s.z <= SLING.hitZ) {
        for (const r of this.racers) {
          if (r.id === s.owner) continue;
          if (Math.hypot(r.x - s.x, r.y - s.y) > SLING.radius + COLLIDE.radius) continue;
          if (this.time < r.shieldUntil) {
            r.shieldUntil = 0;
            this.events.push({ type: 'slingHit', racer: r.id, blocked: true });
            return false; // the shield eats the snowball
          }
          // Brief slow and a sideways kick; the rival keeps steering.
          r.slowUntil = this.time + SLING.slowTime;
          r.slowFactor = SLING.slowMult;
          const side = Math.sin(r.heading - s.heading) >= 0 ? 1 : -1;
          const kick = r.heading + (side * Math.PI) / 2;
          r.vx += Math.cos(kick) * SLING.kick;
          r.vy += Math.sin(kick) * SLING.kick;
          this.events.push({ type: 'slingHit', racer: r.id, blocked: false });
          return false; // bursts on contact
        }
      }
      return true;
    });
  }

  /** Random respawn spread so pickups never return in lockstep. */
  private respawnJitter(): number {
    const [lo, hi] = DYNAMIC.jitter;
    return lo + this.rng() * (hi - lo);
  }

  private stepSpots(): void {
    for (const spot of this.spots) {
      if (spot.respawnAt < 0 || this.time < spot.respawnAt) continue;
      // The appear timer elapsed: roaming spots move to a new random place
      // on the way to becoming available; fixed spots simply return.
      if (spot.dynamic) this.relocateDynamicSpot(spot);
      spot.respawnAt = -1;
    }
  }

  private stepPuffs(): void {
    this.puffs = this.puffs.filter((p) => {
      if (this.time - p.bornAt > PUFF.life) return false;
      for (const r of this.racers) {
        if (r.id === p.owner) continue;
        if (Math.hypot(r.x - p.x, r.y - p.y) > PUFF.radius) continue;
        // First rival through it takes the hit. A shield blocks one puff.
        if (this.time < r.shieldUntil) {
          r.shieldUntil = 0;
          this.events.push({ type: 'puffHit', racer: r.id, blocked: true });
        } else {
          r.slowUntil = this.time + PUFF.slowTime;
          r.slowFactor = PUFF.slowMult;
          this.events.push({ type: 'puffHit', racer: r.id, blocked: false });
        }
        return false; // consumed
      }
      return true;
    });
  }

  private recover(r: Racer): void {
    // Return to the last valid gate without awarding progress.
    const sm = this.track.sampleAt(r.lastGateS);
    r.x = sm.x;
    r.y = sm.y;
    r.heading = Math.atan2(sm.ty, sm.tx);
    r.vx = 0;
    r.vy = 0;
    r.stuckTime = 0;
    r.hintIndex = -1;
    // A teleport must not smear across the frame: pin the interpolation.
    r.prevX = r.x;
    r.prevY = r.y;
    r.prevHeading = r.heading;
    this.events.push({ type: 'recover', racer: r.id });
  }

  /** Lap, sector and sector-distance ranking; exact ties break on grid order. */
  private rankKey(r: Racer): number {
    // Combine into one sortable number: laps dominate, then sectors, then
    // distance along the current sector. Distances are small relative to the
    // lap length so this ordering is exact for six racers.
    return r.laps * 1e9 + r.sectorsDone * 1e6 + r.sectorDist * 1e3;
  }

  private updateStandings(): void {
    for (const r of this.racers) r.rank = this.rankKey(r);
    const ordered = [...this.racers].sort((a, b) => b.rank - a.rank || a.gridOrder - b.gridOrder);
    ordered.forEach((r, i) => (r.place = i + 1));
  }

  private botInput(r: Racer): StepInput {
    const t = this.track;
    const proj = t.project(r.x, r.y, r.hintIndex);
    const lane =
      r.laneBase + Math.sin(this.time * BOT.laneFreq + r.lanePhase) * BOT.laneAmp;
    const ahead = t.sampleAt(proj.s + BOT.lookahead);
    const tx = ahead.x + ahead.nx * lane;
    const ty = ahead.y + ahead.ny * lane;
    const desired = Math.atan2(ty - r.y, tx - r.x);
    let diff = desired - r.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, diff * 3));
    const speed = Math.hypot(r.vx, r.vy);
    const brake = Math.abs(diff) > 1.15 && speed > 45;

    let boost = false;
    let item = false;
    if (r.candy >= CANDY.cost && this.rng() < BOT.boostChance * SIM.dt) boost = true;
    if (r.item && this.time >= r.itemReadyAt) item = this.botWantsItem(r);
    return { steer, brake, boost, item };
  }

  /** Each item waits for the moment it pays off: the Sling fires with a
   *  rival ahead, cookies drop with someone behind, Holly Runners carry a
   *  snowy line and the bell rings alongside another sled. Puff and shield
   *  stay on the old "use it when ready" habit. */
  private botWantsItem(r: Racer): boolean {
    const proj = this.track.project(r.x, r.y, r.hintIndex);
    const near = (limit: number, mode: 'ahead' | 'behind' | 'any'): boolean => {
      const fx = Math.cos(r.heading);
      const fy = Math.sin(r.heading);
      for (const o of this.racers) {
        if (o.id === r.id || o.finishPlace > 0) continue;
        const dx = o.x - r.x;
        const dy = o.y - r.y;
        if (Math.hypot(dx, dy) > limit) continue;
        const along = dx * fx + dy * fy;
        if (mode === 'ahead' && along <= 0) continue;
        if (mode === 'behind' && along > 0) continue;
        return true;
      }
      return false;
    };
    switch (r.item) {
      case 'sling':
        return near(140, 'ahead'); // a rival inside the lob's reach
      case 'cookie':
        return near(COOKIE.behind + 20, 'behind'); // someone into the fan
      case 'holly':
        return Math.abs(proj.lat) > HALF_W - 6; // on or nearing deep snow
      case 'bell':
        return near(BELL.radius * 0.8, 'any'); // another sled in pulse range
      default:
        return true;
    }
  }
}

/**
 * Top-speed multiplier for a grade: positive (uphill) costs speed, negative
 * (downhill) gives a little back, both bounded. Exported so the tuning can be
 * tested without running a whole race.
 */
export function gradeMult(grade: number): number {
  const m = 1 - grade * GRADE.effect;
  return Math.max(GRADE.minMult, Math.min(GRADE.maxMult, m));
}

/** The present pool: all six powerups at equal chance. */
export const PRESENT_POOL: ItemKind[] = ['puff', 'shield', 'sling', 'cookie', 'holly', 'bell'];

export function pickPresent(rng: () => number): ItemKind {
  return PRESENT_POOL[Math.floor(rng() * PRESENT_POOL.length) % PRESENT_POOL.length];
}
