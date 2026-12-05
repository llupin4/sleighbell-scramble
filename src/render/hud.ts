// Race HUD drawn on the 2D overlay canvas above the WebGL scene: per-player
// bars in split-screen, the countdown and the race-bell banner. Pure 2D canvas
// calls, so the existing stub-ctx tests can assert on it without a GPU.

import type { Sim, Racer } from '../game/sim';
import { characterById } from '../game/roster';
import { PALETTE } from './scene';

export const P_COLORS = ['#ffd23f', '#41d6ff'];

function ordinal(n: number): string {
  const s = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${s}`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * One player's HUD bar at the top of viewport rect (x, y, w). Uses actual
 * race state: place, lap, the six-candy cap and the held item.
 */
export function drawHudBar(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  focus: Racer,
  x: number,
  y: number,
  w: number,
): void {
  const color = P_COLORS[focus.slot] ?? P_COLORS[0];
  ctx.fillStyle = 'rgba(20, 26, 53, 0.85)';
  ctx.fillRect(x, y, w, 30);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(x, y + 29, w, 1);

  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(`P${focus.slot + 1}`, x + 8, y + 12);
  ctx.fillStyle = '#f2f4ff';
  ctx.fillText(characterById(focus.character).name.split(' ')[0].toUpperCase(), x + 8, y + 24);

  const urgent = sim.timeLeft <= 10 && sim.phase === 'racing';
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = urgent ? '#ff6b6b' : '#f2f4ff';
  ctx.fillText(formatClock(sim.timeLeft), x + w / 2, y + 13);
  ctx.font = 'bold 10px monospace';
  ctx.fillText(`${ordinal(focus.place)}  LAP ${Math.min(focus.laps + 1, 99)}`, x + w / 2, y + 25);

  // Candy dots up to the six-disc cap, right side.
  const dotR = 2.6;
  const x0 = x + w - 8 - 5 * 7;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(x0 + i * 7, y + 10, dotR, 0, Math.PI * 2);
    if (i < focus.candy) {
      ctx.fillStyle = '#ff6b81';
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(242,244,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // Held item box.
  const ix = x + w - 20;
  ctx.strokeStyle = 'rgba(242,244,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(ix + 0.5, y + 16.5, 12, 11);
  if (focus.item === 'puff') {
    ctx.fillStyle = '#eef3fb';
    ctx.beginPath();
    ctx.arc(ix + 4, y + 23, 2.2, 0, Math.PI * 2);
    ctx.arc(ix + 8, y + 22, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (focus.item === 'shield') {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(ix + 6, y + 21, 3, Math.PI, 0);
    ctx.lineTo(ix + 9, y + 24);
    ctx.lineTo(ix + 3, y + 24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.textAlign = 'left';
}

/** GET READY + countdown number, spanning the whole canvas. */
export function drawCountdown(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim): void {
  const n = Math.ceil(sim.countdownLeft);
  const frac = sim.countdownLeft - Math.floor(sim.countdownLeft);
  ctx.fillStyle = 'rgba(10, 14, 30, 0.35)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px monospace';
  ctx.fillText('GET READY', w / 2, h / 2 - 34);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const pop = 1 + (1 - frac) * 0.15;
  ctx.scale(pop, pop);
  ctx.font = 'bold 44px monospace';
  ctx.fillStyle = n <= 1 ? '#7fe07f' : PALETTE.hudText;
  ctx.fillText(String(Math.max(1, n)), 0, 16);
  ctx.restore();
  ctx.textAlign = 'left';
}

/** TIME'S UP! banner after the bell. */
export function drawBellBanner(ctx: CanvasRenderingContext2D, w: number, h: number, sinceBell: number): void {
  const alpha = Math.min(1, sinceBell * 3);
  ctx.fillStyle = `rgba(10, 14, 30, ${0.45 * alpha})`;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 28px monospace';
  ctx.fillText("TIME'S UP!", w / 2, h / 2 - 4);
  ctx.font = '11px monospace';
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('THE BELL RINGS — STANDINGS FROZEN', w / 2, h / 2 + 16);
  ctx.textAlign = 'left';
}
