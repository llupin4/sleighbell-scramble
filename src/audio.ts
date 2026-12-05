// Tiny WebAudio synth for event sounds. No audio assets are bundled; every
// sound is generated. The context is created lazily on the first user
// gesture so autoplay policies are satisfied.

export class AudioBus {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Call from a user gesture (click/keydown). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  /** Shared white-noise buffer for whooshes, bells and the runner loop. */
  private noiseBuffer: AudioBuffer | null = null;

  private noise(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  /** Filtered-noise burst; the basis for whooshes and sleigh-bell ticks. */
  private noiseBurst(
    dur: number,
    gain: number,
    filter: BiquadFilterType,
    freqFrom: number,
    freqTo: number,
    when = 0,
    q = 1,
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const buf = this.noise();
    if (!buf) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = filter;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(freqFrom, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slide = 0): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  countdown(n: number): void {
    this.tone(n <= 1 ? 660 : 440, 0.15, 'square', 0.25);
  }

  gun(): void {
    this.tone(880, 0.3, 'square', 0.3);
    this.tone(1320, 0.25, 'square', 0.15, 0.05);
  }

  candy(): void {
    this.tone(988, 0.08, 'triangle', 0.3);
    this.tone(1319, 0.12, 'triangle', 0.3, 0.07);
  }

  present(): void {
    // Bright little jingle.
    this.tone(784, 0.09, 'triangle', 0.28);
    this.tone(988, 0.09, 'triangle', 0.28, 0.08);
    this.tone(1175, 0.16, 'triangle', 0.28, 0.16);
  }

  boost(): void {
    this.tone(220, 0.35, 'sawtooth', 0.2, 0, 660);
    this.whoosh();
  }

  /** Airy snow whoosh, rising then falling: used by boosts and drops. */
  whoosh(gain = 0.16, dur = 0.4): void {
    this.noiseBurst(dur, gain, 'bandpass', 400, 2400, 0, 1.2);
    this.noiseBurst(dur, gain * 0.7, 'bandpass', 2400, 500, dur * 0.45, 1.2);
  }

  puffDrop(): void {
    this.tone(300, 0.2, 'sine', 0.25, 0, -180);
    this.whoosh(0.1, 0.3);
  }

  shieldUp(): void {
    this.tone(660, 0.12, 'sine', 0.25);
    this.tone(990, 0.2, 'sine', 0.25, 0.1);
  }

  /** Snowball Sling: the lob leaving the hand. */
  slingWhoosh(): void {
    this.noiseBurst(0.22, 0.12, 'bandpass', 900, 300, 0, 1.5);
  }

  /** Cookie Tin: biscuits landing on snow. */
  cookieCrunch(): void {
    this.noiseBurst(0.1, 0.14, 'lowpass', 1400, 300);
    this.noiseBurst(0.08, 0.1, 'lowpass', 900, 200, 0.09);
  }

  /** Holly Runners: a soft chime as the leaves lash on. */
  hollyChime(): void {
    this.tone(523.25, 0.14, 'triangle', 0.1);
    this.tone(659.25, 0.18, 'triangle', 0.1, 0.08);
  }

  /** Dinner Bell: the pulse leaving the sled. */
  bellDing(): void {
    this.tone(880, 0.3, 'triangle', 0.12);
    this.tone(1320, 0.22, 'sine', 0.06, 0.02);
  }

  /** The short jingle that marks Holly Runners letting go of the snow. */
  hollyJingle(): void {
    this.tone(659.25, 0.12, 'triangle', 0.12);
    this.tone(783.99, 0.12, 'triangle', 0.12, 0.1);
    this.tone(1046.5, 0.22, 'triangle', 0.14, 0.2);
    this.noiseBurst(0.18, 0.05, 'highpass', 6000, 9000, 0.2, 2);
  }

  puffHit(blocked: boolean): void {
    if (blocked) {
      this.tone(520, 0.15, 'square', 0.2);
    } else {
      this.tone(400, 0.25, 'square', 0.25, 0, -220);
    }
  }

  bump(force: number): void {
    // Muffled thud; louder and lower for harder hits, with a snow-scrape edge.
    const strength = Math.min(1, force / 60);
    this.tone(110 - 30 * strength, 0.12, 'sine', 0.18 + 0.22 * strength, 0, -40);
    this.tone(240, 0.05, 'triangle', 0.1 + 0.1 * strength);
    this.noiseBurst(0.12, 0.06 + 0.12 * strength, 'bandpass', 900, 300, 0, 0.8);
  }

  // ---- continuous runner (sled-on-snow) sound -----------------------------

  private runnerSrc: AudioBufferSourceNode | null = null;
  private runnerGain: GainNode | null = null;
  private runnerFilter: BiquadFilterNode | null = null;

  /** Start the looping runner hiss. Safe to call repeatedly; no-ops without
   *  an unlocked context, so callers may fire it from the gun event. */
  startRunner(): void {
    if (!this.ctx || !this.master || this.runnerSrc) return;
    const buf = this.noise();
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 400;
    filt.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filt).connect(gain).connect(this.master);
    src.start();
    this.runnerSrc = src;
    this.runnerGain = gain;
    this.runnerFilter = filt;
  }

  /** intensity 0..1: sled speed relative to the fastest it can go. */
  setRunner(intensity: number): void {
    if (!this.ctx || !this.runnerGain || !this.runnerFilter) return;
    const t = this.ctx.currentTime;
    const k = Math.max(0, Math.min(1, intensity));
    const level = this.muted ? 0 : 0.015 + 0.09 * k;
    this.runnerGain.gain.setTargetAtTime(level, t, 0.08);
    // Faster runners hiss brighter; boost adds a raw edge.
    this.runnerFilter.frequency.setTargetAtTime(300 + 1100 * k, t, 0.08);
  }

  stopRunner(): void {
    if (this.runnerSrc) {
      try {
        this.runnerSrc.stop();
      } catch {
        // Already stopped.
      }
      this.runnerSrc.disconnect();
      this.runnerSrc = null;
    }
    this.runnerGain?.disconnect();
    this.runnerFilter?.disconnect();
    this.runnerGain = null;
    this.runnerFilter = null;
  }

  // ---- music ---------------------------------------------------------------

  /**
   * Tiny 8-bar jingle-bells loop (melody + bass + sleigh-bell ticks),
   * scheduled a little ahead of the clock so timing never depends on the
   * timer firing punctually.
   */
  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextNoteAt = 0;

  private static readonly STEP = 0.21; // seconds per eighth note (~143bpm)
  private static readonly MENU_STEP = 0.42; // the menu loop runs at half tempo
  /** Which loop the music timer is playing. */
  private musicMode: 'race' | 'menu' = 'race';
  /** 0 = rest. Public-domain chorus melody on an eighth-note grid. */
  private static readonly MELODY = [
    659, 0, 659, 0, 659, 0, 784, 0,
    523, 0, 587, 0, 659, 0, 0, 0,
    698, 0, 698, 0, 698, 659, 659, 0,
    659, 0, 587, 0, 587, 0, 0, 0,
  ];
  /** One bass root per bar (32 steps = 4 bars of 8; repeated an octave up). */
  private static readonly BASS = [131, 131, 131, 131, 131, 131, 98, 131];

  startMusic(mode: 'race' | 'menu' = 'race'): void {
    if (!this.ctx) return;
    if (this.musicTimer !== null && this.musicMode === mode) return;
    this.stopMusic();
    this.musicMode = mode;
    this.musicStep = 0;
    this.nextNoteAt = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 90);
  }

  /** Slower, somber holiday loop for the menus and the attract race. */
  startMenuMusic(): void {
    this.startMusic('menu');
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusic(): void {
    if (!this.ctx) return;
    const STEP = this.musicMode === 'menu' ? AudioBus.MENU_STEP : AudioBus.STEP;
    // Catch up (or skip) if the tab was throttled; never burst old notes.
    if (this.nextNoteAt < this.ctx.currentTime - 0.5) {
      this.nextNoteAt = this.ctx.currentTime + 0.05;
    }
    while (this.nextNoteAt < this.ctx.currentTime + 0.35) {
      this.playMusicStep(this.musicStep, this.nextNoteAt - this.ctx.currentTime);
      this.nextNoteAt += STEP;
      this.musicStep = (this.musicStep + 1) % 32;
    }
  }

  private playMusicStep(step: number, when: number): void {
    if (this.muted) return;
    const menu = this.musicMode === 'menu';
    const note = AudioBus.MELODY[step];
    if (note > 0) {
      // The menu variant plays the same chorus an octave down at half tempo:
      // slower and somber, but still recognisably holiday.
      this.tone(menu ? note / 2 : note, menu ? 0.5 : 0.18, 'triangle', menu ? 0.06 : 0.07, when);
    }
    if (menu) {
      // A soft bell shimmer at the top of each bar instead of sleigh ticks.
      if (step % 8 === 0) this.noiseBurst(0.5, 0.012, 'highpass', 7000, 7000, when, 2);
    } else {
      // Sleigh-bell tick every eighth, softer off-beat.
      this.noiseBurst(0.05, step % 2 === 0 ? 0.03 : 0.018, 'highpass', 6000, 6000, when, 2);
    }
    // Bass on the beat: root, fifth under the back half of each bar.
    if (step % 2 === 0) {
      const bar = Math.floor(step / 8) % AudioBus.BASS.length;
      const root = AudioBus.BASS[bar];
      this.tone(menu ? root / 2 : step % 8 === 4 ? root * 1.5 : root, menu ? 0.5 : 0.19, 'triangle', menu ? 0.05 : 0.055, when);
    }
  }

  /**
   * Victory screen: the same public-domain chorus played brighter — faster
   * tempo, a harmony line a major third above, a walking bass and sleigh
   * bells on every eighth — after a short bell fanfare announces the screen.
   */
  private victoryTimer: number | null = null;
  private victoryStep = 0;
  private victoryNextAt = 0;

  private static readonly VICTORY_STEP = 0.185; // seconds per eighth (~162bpm)

  startVictory(): void {
    if (!this.ctx || this.victoryTimer !== null) return;
    // Bell fanfare: C major arpeggio, two octaves of partials on the top.
    [523, 659, 784, 1047].forEach((f, i) => {
      this.tone(f, 0.5, 'triangle', 0.12, i * 0.09);
      this.tone(f * 2, 0.3, 'sine', 0.04, i * 0.09);
    });
    this.victoryStep = 0;
    this.victoryNextAt = this.ctx.currentTime + 0.55;
    this.victoryTimer = window.setInterval(() => this.scheduleVictory(), 90);
  }

  stopVictory(): void {
    if (this.victoryTimer !== null) {
      clearInterval(this.victoryTimer);
      this.victoryTimer = null;
    }
  }

  private scheduleVictory(): void {
    if (!this.ctx) return;
    const STEP = AudioBus.VICTORY_STEP;
    // Catch up (or skip) if the tab was throttled; never burst old notes.
    if (this.victoryNextAt < this.ctx.currentTime - 0.5) {
      this.victoryNextAt = this.ctx.currentTime + 0.05;
    }
    while (this.victoryNextAt < this.ctx.currentTime + 0.35) {
      this.playVictoryStep(this.victoryStep, this.victoryNextAt - this.ctx.currentTime);
      this.victoryNextAt += STEP;
      this.victoryStep = (this.victoryStep + 1) % 32;
    }
  }

  private playVictoryStep(step: number, when: number): void {
    if (this.muted) return;
    const note = AudioBus.MELODY[step];
    if (note > 0) {
      this.tone(note, 0.16, 'triangle', 0.08, when);
      // Harmony a major third above keeps the chorus from sounding solo.
      this.tone(note * 1.26, 0.16, 'triangle', 0.035, when + 0.005);
    }
    // Sleigh bells: tick every eighth, brighter on the beat.
    this.noiseBurst(0.06, step % 2 === 0 ? 0.04 : 0.022, 'highpass', 5200, 5200, when, 2);
    // Walking bass: root on beats 1 and 3, fifth under the back of each bar.
    if (step % 4 === 0) {
      const roots = [131, 131, 98, 131];
      const bar = Math.floor(step / 8) % roots.length;
      this.tone(step % 8 === 4 ? roots[bar] * 1.5 : roots[bar], 0.17, 'triangle', 0.06, when);
    }
  }

  lap(): void {
    this.tone(1047, 0.1, 'triangle', 0.22);
  }

  /** A rider took the line: a short rising chime under the finish callout. */
  finished(): void {
    this.tone(784, 0.16, 'triangle', 0.2);
    this.tone(1047, 0.18, 'triangle', 0.2, 0.11);
    this.tone(1319, 0.26, 'sine', 0.12, 0.22);
  }

  bell(): void {
    // Race bell: layered partials with a long decay, rung when the two
    // minutes are up.
    this.tone(660, 1.6, 'sine', 0.4);
    this.tone(1320, 1.2, 'sine', 0.18);
    this.tone(1980, 0.8, 'sine', 0.08);
    this.tone(660, 1.6, 'sine', 0.35, 0.9);
    this.tone(1320, 1.2, 'sine', 0.15, 0.9);
  }
}