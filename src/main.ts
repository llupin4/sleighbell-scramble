// Sleighbell Scramble — entry point and game state machine.
// The simulation steps at a fixed rate; rendering runs on requestAnimationFrame.

import './style.css';
import { Sim, NO_INPUT, type RacerConfig, type StepInput } from './game/sim';
import { Track, TRACKS, trackById } from './game/track';
import { SIM, SLED, BOOST } from './game/constants';
import { InputManager } from './input';
import { AudioBus } from './audio';
import { Renderer } from './render/renderer';
import { Ui, type Screen } from './ui';
import { dealCards, raceLineup, type Character } from './game/roster';
import { TIMES, WEATHERS, type TimeOfDay, type Weather } from './render/three/conditions';
import { newRaceId, saveScore, browserStore } from './game/scores';

const screenEl = document.getElementById('screen') as HTMLElement;
const uiRoot = document.getElementById('ui') as HTMLElement;
const toastEl = document.getElementById('toast') as HTMLElement;

class Game {
  private mode: 'solo' | 'coop' = 'solo';
  /**
   * The course being raced and shown behind the menus. Public because capture
   * scripts read it back off window.__sleighbell.
   */
  track: Track = new Track();
  /** Conditions for the race; the night pond is the default look. */
  private timeOfDay: TimeOfDay = 'night';
  private weather: Weather = 'clear';
  private screen: Screen = 'title';
  private backStack: Screen[] = [];

  private sim: Sim | null = null;
  /** Menu background race: bots only, dropped on the first Start Race. */
  private attractSim: Sim | null = null;
  /** The chosen lineup, kept stable for Race Again. */
  private lineup: RacerConfig[] = [];
  private raceId = '';
  /** Laps per race, picked on the conditions screen; the course's own default. */
  private raceLaps: number = this.track.def.laps.def;

  private deal: Character[] = [];
  private dealPhase: 'p1' | 'p2' = 'p1';
  private picked: string[] = [];

  private paused = false;
  /** Seconds since the race bell, for the banner and results delay. */
  private sinceBell: number | null = null;
  private resultsShown = false;

  /** Course ids on offer, for capture scripts that pick one. */
  get courses(): string[] {
    return TRACKS.map((t) => t.id);
  }

  private input = new InputManager();
  private audio = new AudioBus();
  private renderer: Renderer;
  private ui: Ui;
  private lastT = -1;
  private acc = 0;

  constructor() {
    try {
      this.renderer = new Renderer(screenEl, this.track);
    } catch (err) {
      // No WebGL (old GPU blocklist, disabled acceleration): say so plainly
      // instead of leaving a dead black rectangle where the race should be.
      console.error('WebGL unavailable:', err);
      screenEl.innerHTML =
        '<div style="position:absolute;inset:0;display:flex;align-items:center;' +
        'justify-content:center;color:#cfd6ff;font:14px monospace;text-align:center;' +
        'padding:24px">Sleighbell Scramble needs WebGL for the Moonlit Pond.<br/>' +
        'Enable hardware acceleration or try another browser.</div>';
      this.renderer = null as unknown as Renderer;
    }
    this.ui = new Ui(uiRoot, toastEl, {
      onNewGame: () => this.open('mode'),
      onMode: (m) => {
        this.mode = m;
        this.ui.setSolo(m === 'solo');
        this.open('course');
      },
      onCourse: (id) => {
        this.setCourse(id);
        this.open('conditions');
      },
      onConditions: (time, weather, laps) => {
        this.timeOfDay = time;
        this.weather = weather;
        this.raceLaps = laps;
        this.startDeal();
      },
      onPreviewConditions: (time, weather) => {
        this.renderer?.applyConditions(time, weather);
        this.ui.setLight(time);
      },
      onDealPick: (id) => this.dealPick(id),
      onStart: () => this.startRace(),
      onRematch: () => this.startRace(),
      onMenu: () => this.toMenu(),
      onResume: () => this.setPaused(false),
      onQuitToMenu: () => this.toMenu(),
      onBack: () => this.back(),
      onOpenScores: () => this.open('scores'),
      onOpenAbout: () => this.open('about'),
    });
    this.input.attach();
    // The HUD canvas draws with the bundled fun font; kick the load so the
    // first race frames are not stuck on the fallback face.
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.load('800 20px "Baloo 2"').catch(() => {});
      document.fonts.load('600 10px "Baloo 2"').catch(() => {});
    }
    this.input.onBlur = () => {
      // Losing focus clears input (done by InputManager) and pauses the race.
      if (this.sim && this.sim.phase !== 'finished') this.setPaused(true);
    };
    this.input.onAnyKey = () => {
      this.audio.unlock();
      this.applyScreenMusic();
    };
    // Clicking menu buttons is also a user gesture for audio.
    window.addEventListener('pointerdown', () => {
      this.audio.unlock();
      this.applyScreenMusic();
    });
    window.addEventListener('resize', () => this.renderer?.resize());
    this.ui.show('title');
    this.startAttract();
    requestAnimationFrame(this.loop);
    // Test hook: lets headless playtest scripts drive and inspect the race.
    (window as unknown as { __sleighbell?: Game }).__sleighbell = this;
  }

  // ---- screen flow -------------------------------------------------------

  private open(screen: Screen): void {
    this.backStack.push(this.screen);
    this.screen = screen;
    this.ui.show(screen);
    this.applyScreenMusic();
  }

  /** Menus carry the slow somber holiday loop; races carry the bright one.
   *  Only starts: the race and results paths stop or switch the loop. */
  private applyScreenMusic(): void {
    const menus: Screen[] = ['title', 'mode', 'course', 'conditions', 'deal', 'controls', 'scores', 'about'];
    if (menus.includes(this.screen)) this.audio.startMenuMusic();
  }

  private back(): void {
    const prev = this.backStack.pop() ?? 'title';
    this.screen = prev;
    if (prev === 'deal') {
      this.ui.showDeal(this.deal, this.dealPhase, this.picked);
    } else {
      this.ui.show(prev);
    }
    this.applyScreenMusic();
  }

  private toMenu(): void {
    this.audio.stopVictory();
    this.ui.hideFinished();
    this.sim = null;
    this.startAttract();
    this.audio.stopRunner();
    this.paused = false;
    this.sinceBell = null;
    this.backStack = [];
    this.screen = 'title';
    this.ui.show('title');
    this.applyScreenMusic();
  }

  /**
   * Take a course from the catalogue: the scene swaps its course meshes, the
   * menu background starts racing it, and the race length falls back to the
   * course's own default. The Ui owns the pick; this keeps the game in step.
   */
  private setCourse(id: string): void {
    const def = trackById(id) ?? TRACKS[0];
    this.track = new Track(def);
    this.raceLaps = def.laps.def;
    this.renderer?.setTrack(this.track);
    this.startAttract();
  }

  private startDeal(): void {
    // The deal is fixed here so it stays stable during selection.
    this.deal = dealCards();
    this.dealPhase = 'p1';
    this.picked = [];
    this.screen = 'deal';
    this.ui.showDeal(this.deal, 'p1', []);
  }

  private dealPick(id: string): void {
    this.picked.push(id);
    if (this.mode === 'coop' && this.dealPhase === 'p1') {
      this.dealPhase = 'p2';
      this.ui.showDeal(this.deal, 'p2', this.picked);
      return;
    }
    this.buildLineup();
    this.open('controls');
  }

  private buildLineup(): void {
    // Six sleds on the grid: the picked riders plus AI fillers.
    this.lineup = raceLineup(this.picked, this.mode === 'coop');
  }

  /**
   * Menu background: a bots-only race under random conditions, drawn behind
   * the menus with a cinematic chase camera that cuts between sleds.
   */
  private startAttract(): void {
    // No picked riders: six AI sleds for the menu background.
    this.attractSim = new Sim(this.track, raceLineup([], false));
    const time = TIMES[Math.floor(Math.random() * TIMES.length)];
    const weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
    this.renderer?.applyConditions(time, weather);
    this.ui.setLight(time);
    this.renderer?.setAttract(true);
  }

  private startRace(): void {
    this.audio.stopVictory();
    this.attractSim = null;
    this.renderer?.setAttract(false);
    this.raceId = newRaceId();
    this.sim = new Sim(this.track, this.lineup, Math.random, this.raceLaps);
    this.renderer?.applyConditions(this.timeOfDay, this.weather);
    this.ui.setLight(this.timeOfDay);
    this.ui.hideFinished();
    this.paused = false;
    this.sinceBell = null;
    this.resultsShown = false;
    this.acc = 0;
    this.lastT = -1;
    this.screen = 'none';
    this.ui.show('none');
  }

  /** After the bell: Q/E (P1) and , / . (P2) cut the chase camera to another sled. */
  private applySpectateKeys(codes: string[]): void {
    const sim = this.sim;
    // cycleSpectate no-ops until that view's player has finished, so this can
    // run on every stepped frame without a phase check here.
    if (!sim || !this.renderer) return;
    const dir = (next: boolean, prev: boolean): number => (next ? 1 : prev ? -1 : 0);
    const p1 = dir(codes.includes('KeyE'), codes.includes('KeyQ'));
    const p2 = dir(codes.includes('Period'), codes.includes('Comma'));
    // Solo treats both key sets as the single view's; Two Players splits them
    // per viewport, matching the slot order the views follow.
    const solo = !sim.racers.some((r) => r.isHuman && r.slot === 1);
    if (solo) {
      const d = p1 !== 0 ? p1 : p2;
      if (d) this.renderer.cycleSpectate(0, d, sim);
      return;
    }
    if (p1) this.renderer.cycleSpectate(0, p1, sim);
    if (p2) this.renderer.cycleSpectate(1, p2, sim);
  }

  private setPaused(p: boolean): void {
    if (!this.sim || this.sim.phase === 'finished') return;
    if (this.paused === p) return;
    this.paused = p;
    // Music and runner hiss pause with the race.
    if (p) {
      this.audio.stopMusic();
      this.audio.stopRunner();
    } else {
      this.audio.startMusic();
      this.audio.startRunner();
    }
    this.ui.show(p ? 'paused' : 'none');
  }

  // ---- race loop ---------------------------------------------------------

  private loop = (tMs: number): void => {
    requestAnimationFrame(this.loop);
    const now = tMs / 1000;
    if (this.lastT < 0) this.lastT = now;
    let dt = now - this.lastT;
    this.lastT = now;
    // Cap catch-up after stalls (tab-out, GC pause).
    if (dt > SIM.maxCatchUpSteps * SIM.dt) dt = SIM.maxCatchUpSteps * SIM.dt;

    const sim = this.sim;

    // Escape toggles pause whenever a live race exists.
    if (this.input.pauseRequested) {
      this.input.pauseRequested = false;
      if (sim && sim.phase !== 'finished') this.setPaused(!this.paused);
    }

    if (sim && !this.paused) {
      this.acc += dt;
      const { p1, p2 } = this.input.poll();
      const solo = this.mode === 'solo' && !sim.racers.some((r) => r.isHuman && r.slot === 1);
      let steps = 0;
      while (this.acc >= SIM.dt && steps < SIM.maxCatchUpSteps) {
        const fresh = steps === 0; // a press is consumed exactly once
        sim.step(this.buildInputs(sim, p1, p2, solo, fresh));
        this.acc -= SIM.dt;
        steps++;
      }
      // Spectate keys follow the same once-per-sim-step discipline as the
      // sim's own presses: frames that step zero must not re-apply them.
      if (steps > 0) {
        this.applySpectateKeys(this.input.presses());
        this.input.consumePresses();
      }
      this.handleEvents(sim);
      this.updateRunnerSound(sim);

      if (this.sinceBell !== null) {
        this.sinceBell += dt;
        if (this.sinceBell > 2.4 && !this.resultsShown) {
          this.resultsShown = true;
          this.screen = 'results';
          this.ui.showResults(sim.results);
          this.audio.startVictory();
        }
      }
    } else if (!sim && this.attractSim) {
      // Menu background race: bots only and quiet — events are dropped.
      this.acc += dt;
      const inputs = this.attractSim.racers.map(() => NO_INPUT);
      let steps = 0;
      while (this.acc >= SIM.dt && steps < SIM.maxCatchUpSteps) {
        this.attractSim.step(inputs);
        this.acc -= SIM.dt;
        steps++;
      }
      this.attractSim.events.length = 0;
      // The reel loops: a finished attract race is replaced by a fresh one.
      if (this.attractSim.phase === 'finished') {
        this.acc = 0;
        this.startAttract();
      }
    } else {
      // Never let presses pile up while paused or on menus.
      this.input.consumePresses();
    }

    const drawSim = sim ?? this.attractSim;
    if (drawSim) {
      // Residual of the fixed-step accumulator: how far into the next step
      // we are. Feeds render interpolation so motion is smooth between ticks.
      const alpha = this.paused || drawSim.phase === 'countdown' ? 1 : Math.min(1, this.acc / SIM.dt);
      this.renderer?.draw(drawSim, { now, sinceBell: sim ? this.sinceBell : null, alpha });
    }
  };

  private buildInputs(
    sim: Sim,
    p1: { steer: number; brake: boolean; boost: boolean; item: boolean },
    p2: { steer: number; brake: boolean; boost: boolean; item: boolean },
    solo: boolean,
    fresh: boolean,
  ): StepInput[] {
    return sim.racers.map((r) => {
      if (!r.isHuman) return NO_INPUT;
      // In Solo either control set drives P1.
      const src = solo
        ? {
            steer: p1.steer !== 0 ? p1.steer : p2.steer,
            brake: p1.brake || p2.brake,
            boost: p1.boost || p2.boost,
            item: p1.item || p2.item,
          }
        : r.slot === 0 ? p1 : p2;
      return {
        steer: src.steer,
        brake: src.brake,
        boost: fresh && src.boost,
        item: fresh && src.item,
      };
    });
  }

  /** Runner hiss follows the fastest human sled; silent on menus. */
  private updateRunnerSound(sim: Sim): void {
    if (!this.sim || this.paused || this.sim !== sim) return;
    let top = 0;
    for (const r of sim.racers) {
      if (!r.isHuman) continue;
      top = Math.max(top, Math.hypot(r.vx, r.vy));
    }
    this.audio.setRunner(top / (SLED.topSpeed * BOOST.mult));
  }

  private handleEvents(sim: Sim): void {
    for (const ev of sim.events) {
      switch (ev.type) {
        case 'countdown': this.audio.countdown(ev.n); break;
        case 'gun':
          this.audio.gun();
          this.audio.startMusic();
          this.audio.startRunner();
          break;
        case 'candy': this.audio.candy(); break;
        case 'present': this.audio.present(); break;
        case 'boost': this.audio.boost(); break;
        case 'puffDrop': this.audio.puffDrop(); break;
        case 'shieldUp': this.audio.shieldUp(); break;
        case 'puffHit': this.audio.puffHit(ev.blocked); break;
        case 'hollyStart': this.audio.hollyChime(); break;
        case 'hollyEnd':
          // The jingle belongs to the sled whose runners let go.
          if (sim.racers[ev.racer]?.isHuman) this.audio.hollyJingle();
          break;
        case 'slingFire': this.audio.slingWhoosh(); break;
        case 'cookieDrop': this.audio.cookieCrunch(); break;
        case 'ringOut': this.audio.bellDing(); break;
        case 'bump': this.audio.bump(ev.force); break;
        case 'lap': this.audio.lap(); break;
        case 'finished':
          // A human took the line: hand the sled to the bot and call it out.
          // Bots finish silently; the results table tells that story later.
          if (sim.racers[ev.racer]?.isHuman) {
            // Split screen: each player's callout lands on their own half.
            this.ui.showFinished(ev.place, sim.racers[ev.racer].slot);
            this.audio.finished();
          }
          break;
        case 'bell':
          this.audio.bell();
          this.audio.stopMusic();
          this.audio.stopRunner();
          this.sinceBell = 0;
          this.saveScores(sim);
          break;
        default: break;
      }
    }
    sim.events.length = 0;
  }

  private saveScores(sim: Sim): void {
    const store = browserStore();
    for (const res of sim.results) {
      if (!res.isHuman) continue;
      const ok = saveScore(store, {
        id: `${this.raceId}:${res.slot}`,
        raceId: this.raceId,
        date: Date.now(),
        points: res.points,
        character: res.character,
        slot: res.slot,
        mode: sim.mode,
        laps: res.laps,
        place: res.place,
        track: this.track.def.id,
      });
      if (!ok) {
        // Saving failed: keep the score in memory for this session and tell
        // the player briefly.
        this.ui.toast('Score could not be saved — it is kept for this session only.');
      }
    }
  }
}

new Game();