// Display layer: owns the nearest-neighbour logical buffer and routes each
// frame to the chase views. Solo gets one full-width view; Two Players gets
// two simultaneous views of the SAME simulation, side by side, each with its
// own camera, HUD line, candy count and item slot.

import { VIEW_W, VIEW_H } from '../game/track';
import type { Sim } from '../game/sim';
import { ChaseView } from './chaseview';
import { characterById } from '../game/roster';
import { drawSledSprite, PALETTE } from './scene';

export interface DrawState {
  /** Wall-clock seconds for idle animations. */
  now: number;
  /** Seconds since the bell, for the midnight banner. */
  sinceBell: number | null;
  /**
   * Render interpolation: fraction (0..1) of one sim step into the current
   * step, so the sleds move smoothly between fixed 1/60 s sim ticks.
   */
  alpha: number;
}

const SPLIT_GAP = 2;

export class Renderer {
  private display: CanvasRenderingContext2D;
  private logical: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private views: ChaseView[] = [];
  private splitMode: boolean | null = null;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(private canvas: HTMLCanvasElement, private track: import('../game/track').Track) {
    const dctx = canvas.getContext('2d');
    if (!dctx) throw new Error('no 2d context');
    this.display = dctx;
    this.logical = document.createElement('canvas');
    this.logical.width = VIEW_W;
    this.logical.height = VIEW_H;
    const lctx = this.logical.getContext('2d');
    if (!lctx) throw new Error('no 2d context');
    this.lctx = lctx;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || VIEW_W;
    const h = this.canvas.clientHeight || VIEW_H;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    // Nearest-neighbour scaling of the logical buffer.
    this.scale = Math.min(this.canvas.width / VIEW_W, this.canvas.height / VIEW_H);
    this.offsetX = (this.canvas.width - VIEW_W * this.scale) / 2;
    this.offsetY = (this.canvas.height - VIEW_H * this.scale) / 2;
    this.display.imageSmoothingEnabled = false;
  }

  draw(sim: Sim, state: DrawState): void {
    const ctx = this.lctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    // Views follow the human lineup: one for Solo, two for Two Players.
    const humans = sim.racers.filter((r) => r.isHuman).sort((a, b) => a.slot - b.slot);
    const split = humans.length > 1;
    if (this.splitMode !== split) {
      this.splitMode = split;
      const vw = split ? (VIEW_W - SPLIT_GAP) / 2 : VIEW_W;
      this.views = split
        ? [new ChaseView(this.track, vw, VIEW_H), new ChaseView(this.track, vw, VIEW_H)]
        : [new ChaseView(this.track, vw, VIEW_H)];
    }

    humans.forEach((racer, i) => {
      const view = this.views[i];
      if (!view) return;
      const vw = split ? (VIEW_W - SPLIT_GAP) / 2 : VIEW_W;
      ctx.save();
      // Each view draws in its own viewport-local coordinates.
      ctx.translate(split ? i * ((VIEW_W + SPLIT_GAP) / 2) : 0, 0);
      ctx.beginPath();
      ctx.rect(0, 0, vw, VIEW_H);
      ctx.clip();
      view.draw(ctx, sim, racer, state.now, 1 / 60, state.alpha);
      ctx.restore();
    });

    // Split divider.
    if (split) {
      ctx.fillStyle = '#0b0e1d';
      ctx.fillRect((VIEW_W - SPLIT_GAP) / 2, 0, SPLIT_GAP, VIEW_H);
    }

    if (sim.phase === 'countdown') this.drawCountdown(ctx, sim);
    if (state.sinceBell !== null) this.drawMidnight(ctx, state.sinceBell);

    // Blit.
    const d = this.display;
    d.fillStyle = '#0b0e1d';
    d.fillRect(0, 0, this.canvas.width, this.canvas.height);
    d.imageSmoothingEnabled = false;
    d.drawImage(this.logical, this.offsetX, this.offsetY, VIEW_W * this.scale, VIEW_H * this.scale);
  }

  private drawCountdown(ctx: CanvasRenderingContext2D, sim: Sim): void {
    const n = Math.ceil(sim.countdownLeft);
    const frac = sim.countdownLeft - Math.floor(sim.countdownLeft);
    ctx.fillStyle = 'rgba(10, 14, 30, 0.35)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 12px monospace';
    ctx.fillText('GET READY', VIEW_W / 2, VIEW_H / 2 - 34);
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    const pop = 1 + (1 - frac) * 0.15;
    ctx.scale(pop, pop);
    ctx.font = 'bold 44px monospace';
    ctx.fillStyle = n <= 1 ? '#7fe07f' : PALETTE.hudText;
    ctx.fillText(String(Math.max(1, n)), 0, 16);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  private drawMidnight(ctx: CanvasRenderingContext2D, sinceBell: number): void {
    const alpha = Math.min(1, sinceBell * 3);
    ctx.fillStyle = `rgba(10, 14, 30, ${0.45 * alpha})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('MIDNIGHT!', VIEW_W / 2, VIEW_H / 2 - 4);
    ctx.font = '11px monospace';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('THE BELL RINGS — STANDINGS FROZEN', VIEW_W / 2, VIEW_H / 2 + 16);
    ctx.textAlign = 'left';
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
