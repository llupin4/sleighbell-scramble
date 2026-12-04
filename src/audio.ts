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
  }

  puffDrop(): void {
    this.tone(300, 0.2, 'sine', 0.25, 0, -180);
  }

  shieldUp(): void {
    this.tone(660, 0.12, 'sine', 0.25);
    this.tone(990, 0.2, 'sine', 0.25, 0.1);
  }

  puffHit(blocked: boolean): void {
    if (blocked) {
      this.tone(520, 0.15, 'square', 0.2);
    } else {
      this.tone(400, 0.25, 'square', 0.25, 0, -220);
    }
  }

  lap(): void {
    this.tone(1047, 0.1, 'triangle', 0.22);
  }

  bell(): void {
    // Midnight bell: layered partials with a long decay.
    this.tone(660, 1.6, 'sine', 0.4);
    this.tone(1320, 1.2, 'sine', 0.18);
    this.tone(1980, 0.8, 'sine', 0.08);
    this.tone(660, 1.6, 'sine', 0.35, 0.9);
    this.tone(1320, 1.2, 'sine', 0.15, 0.9);
  }
}