// Dynamic layer: sleds, pickups, puffs, effects, HUD and overlays.
// Draws into a 640x360 logical canvas, then blits with nearest-neighbour
// scaling so pixel art stays crisp at any window size.

import { VIEW_W, VIEW_H, HUD_H } from '../game/track';
import { SLED, CANDY } from '../game/constants';
import { characterById } from '../game/roster';
import type { Sim, Racer } from '../game/sim';
import { buildScene, drawSledSprite, PALETTE } from './scene';

const P1_COLOR = '#ffd23f';
const P2_COLOR = '#41d6ff';

export interface DrawState {
  /** Wall-clock seconds for idle animations. */
  now: number;
  /** Seconds since the bell, for the midnight banner. */
  sinceBell: number | null;
}

function ordinal(n: number): string {
  const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Renderer {
  private display: CanvasRenderingContext2D;
  private logical: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private scene: HTMLCanvasElement;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(private canvas: HTMLCanvasElement, track: import('../game/track').Track) {
    const dctx = canvas.getContext('2d');
    if (!dctx) throw new Error('no 2d context');
    this.display = dctx;
    this.logical = document.createElement('canvas');
    this.logical.width = VIEW_W;
    this.logical.height = VIEW_H;
    const lctx = this.logical.getContext('2d');
    if (!lctx) throw new Error('no 2d context');
    this.lctx = lctx;
    this.scene = buildScene(track);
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
    ctx.drawImage(this.scene, 0, 0);

    this.drawSpots(ctx, sim, state.now);
    this.drawPuffs(ctx, sim);
    for (const r of sim.racers) this.drawRacer(ctx, r, sim, state.now);

    this.drawHud(ctx, sim);
    if (sim.phase === 'countdown') this.drawCountdown(ctx, sim);
    if (state.sinceBell !== null) this.drawMidnight(ctx, state.sinceBell);

    // Blit.
    const d = this.display;
    d.fillStyle = '#0b0e1d';
    d.fillRect(0, 0, this.canvas.width, this.canvas.height);
    d.imageSmoothingEnabled = false;
    d.drawImage(this.logical, this.offsetX, this.offsetY, VIEW_W * this.scale, VIEW_H * this.scale);
  }

  private drawSpots(ctx: CanvasRenderingContext2D, sim: Sim, now: number): void {
    for (const spot of sim.spots) {
      if (spot.respawnAt >= 0) continue;
      const bob = Math.sin(now * 3 + spot.x) * 1.2;
      if (spot.kind === 'candy') {
        // Peppermint disc.
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(spot.x, spot.y + bob * 0.3, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d63c3c';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(spot.x, spot.y + bob * 0.3, 2 + i * 1.6, now * 2 + i * 2.1, now * 2 + i * 2.1 + 2.2);
          ctx.stroke();
        }
        ctx.strokeStyle = '#d63c3c';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y + bob * 0.3, 6, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Mystery present.
        const y = spot.y + bob * 0.4;
        ctx.fillStyle = '#d64545';
        ctx.fillRect(spot.x - 6, y - 5, 12, 10);
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(spot.x - 1.5, y - 5, 3, 10);
        ctx.fillRect(spot.x - 6, y - 1.5, 12, 3);
        ctx.beginPath();
        ctx.arc(spot.x - 2, y - 6, 2, 0, Math.PI * 2);
        ctx.arc(spot.x + 2, y - 6, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,20,40,0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(spot.x - 6.5, y - 5.5, 13, 11);
      }
    }
  }

  private drawPuffs(ctx: CanvasRenderingContext2D, sim: Sim): void {
    for (const p of sim.puffs) {
      const age = sim.time - p.bornAt;
      const alpha = Math.max(0.15, 1 - age / 3);
      ctx.fillStyle = `rgba(240, 244, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.arc(p.x - 5, p.y + 3, 5, 0, Math.PI * 2);
      ctx.arc(p.x + 5, p.y + 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(150, 170, 220, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawRacer(ctx: CanvasRenderingContext2D, r: Racer, sim: Sim, now: number): void {
    const char = characterById(r.character);
    const speed = Math.hypot(r.vx, r.vy);
    const speed01 = Math.min(1, speed / SLED.topSpeed);

    ctx.save();
    ctx.translate(r.x, r.y);

    // Snow plumes behind the runners at speed.
    if (speed01 > 0.55) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      const back = -9 - speed01 * 4;
      ctx.beginPath();
      ctx.arc(back + Math.sin(now * 20 + r.id) * 1.5, -5, 2.2, 0, Math.PI * 2);
      ctx.arc(back - 2 + Math.cos(now * 17 + r.id) * 1.5, 5, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boost glow.
    if (sim.time < r.boostUntil) {
      ctx.fillStyle = 'rgba(255, 176, 32, 0.35)';
      ctx.beginPath();
      ctx.ellipse(-6, 0, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-12, -3);
      ctx.lineTo(-18, -3);
      ctx.moveTo(-12, 3);
      ctx.lineTo(-19, 3);
      ctx.stroke();
    }

    // Slowed by a puff: a cold haze.
    if (sim.time < r.slowUntil) {
      ctx.fillStyle = 'rgba(120, 160, 230, 0.3)';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(r.heading);
    drawSledSprite(ctx, char, { speed01, scarfWave: now * 6 + r.id * 2 });
    ctx.restore();

    // Shield ring.
    if (sim.time < r.shieldUntil) {
      const pulse = 0.7 + Math.sin(now * 8) * 0.3;
      ctx.strokeStyle = `rgba(255, 210, 63, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Human markers: contrasting outline and pennant.
    if (r.isHuman) {
      const color = r.slot === 0 ? P1_COLOR : P2_COLOR;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      // Pennant.
      const px = r.x + 8;
      const py = r.y - 8;
      ctx.strokeStyle = '#3a3f55';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py + 6);
      ctx.lineTo(px, py - 5);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(px, py - 5);
      ctx.lineTo(px + 7 + Math.sin(now * 5 + r.id) * 1, py - 3.5);
      ctx.lineTo(px, py - 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#141a35';
      ctx.font = 'bold 5px monospace';
      ctx.fillText(String(r.slot + 1), px + 1.6, py - 2.6);
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D, sim: Sim): void {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, VIEW_W, HUD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, HUD_H - 1, VIEW_W, 1);

    // Centre: time to midnight.
    const urgent = sim.timeLeft <= 10 && sim.phase === 'racing';
    ctx.textAlign = 'center';
    ctx.fillStyle = urgent ? '#ff6b6b' : PALETTE.hudText;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(formatClock(sim.timeLeft), VIEW_W / 2, 26);
    ctx.font = '8px monospace';
    ctx.fillStyle = 'rgba(242, 244, 255, 0.7)';
    ctx.fillText('TO MIDNIGHT', VIEW_W / 2, 40);
    // Little brass bell.
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, 8, 3.4, Math.PI, 0);
    ctx.lineTo(VIEW_W / 2 + 4.4, 10);
    ctx.lineTo(VIEW_W / 2 - 4.4, 10);
    ctx.closePath();
    ctx.fill();

    for (const r of sim.racers) {
      if (!r.isHuman) continue;
      this.drawHumanHud(ctx, r, r.slot === 0 ? 12 : VIEW_W - 12, r.slot === 0 ? 'left' : 'right');
    }
    ctx.textAlign = 'left';
  }

  private drawHumanHud(
    ctx: CanvasRenderingContext2D, r: Racer, x: number, align: 'left' | 'right',
  ): void {
    const color = r.slot === 0 ? P1_COLOR : P2_COLOR;
    ctx.textAlign = align;
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = color;
    ctx.fillText(`P${r.slot + 1}`, x, 14);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 11px monospace';
    ctx.fillText(ordinal(r.place), x + (align === 'left' ? 26 : -26), 14);
    ctx.font = '9px monospace';
    ctx.fillStyle = 'rgba(242, 244, 255, 0.85)';
    ctx.fillText(`LAP ${Math.min(r.laps + 1, 99)}`, x, 27);
    ctx.fillText(`${characterById(r.character).name.split(' ')[0].toUpperCase()}`, x, 39);

    // Candy dots.
    const dotX = align === 'left' ? x + 62 : x - 62 - (CANDY.cap - 1) * 7;
    for (let i = 0; i < CANDY.cap; i++) {
      const dx = dotX + i * 7;
      ctx.beginPath();
      ctx.arc(dx + 3, 24, 2.6, 0, Math.PI * 2);
      if (i < r.candy) {
        ctx.fillStyle = '#ff6b81';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(242,244,255,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Held item slot.
    const ix = align === 'left' ? x + 62 : x - 74;
    ctx.strokeStyle = 'rgba(242,244,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ix + 0.5, 31.5, 12, 12);
    if (r.item === 'puff') {
      ctx.fillStyle = '#eef3fb';
      ctx.beginPath();
      ctx.arc(ix + 4, 39, 2.4, 0, Math.PI * 2);
      ctx.arc(ix + 8, 38, 2.8, 0, Math.PI * 2);
      ctx.arc(ix + 6, 41, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.item === 'shield') {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(ix + 6, 37, 3.4, Math.PI, 0);
      ctx.lineTo(ix + 10, 40);
      ctx.lineTo(ix + 2, 40);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(242,244,255,0.3)';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('–', ix + 6, 40);
      ctx.textAlign = align;
    }
  }

  private drawCountdown(ctx: CanvasRenderingContext2D, sim: Sim): void {
    const n = Math.ceil(sim.countdownLeft);
    const frac = sim.countdownLeft - Math.floor(sim.countdownLeft);
    ctx.fillStyle = 'rgba(10, 14, 30, 0.35)';
    ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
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
    ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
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
