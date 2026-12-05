// Race HUD drawn on the 2D overlay canvas above the WebGL scene: per-player
// bars in split-screen, the countdown and the race-bell banner. Pure 2D canvas
// calls, so the existing stub-ctx tests can assert on it without a GPU.

import type { Sim, Racer } from '../game/sim';
import { characterById } from '../game/roster';
import { CANDY } from '../game/constants';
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

  drawPickupCluster(ctx, focus, x, y, w);
}

/** Width of a key cap for a label at the HUD's 7px bold monospace. */
function capWidth(label: string): number {
  return label.length * 4.4 + 7;
}

/** A small bordered key cap, e.g. [W] or [SHIFT]. */
function drawKeyCap(ctx: CanvasRenderingContext2D, cx: number, cy: number, label: string, hot: boolean): number {
  const cw = capWidth(label);
  ctx.fillStyle = hot ? 'rgba(255,210,63,0.16)' : 'rgba(242,244,255,0.08)';
  ctx.fillRect(cx, cy - 6, cw, 10);
  ctx.strokeStyle = hot ? 'rgba(255,210,63,0.85)' : 'rgba(242,244,255,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx + 0.5, cy - 5.5, cw - 1, 9);
  ctx.fillStyle = hot ? '#ffd23f' : 'rgba(242,244,255,0.6)';
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx + cw / 2, cy + 2);
  ctx.textAlign = 'left';
  return cw;
}

/**
 * Right-hand cluster: what the candy dots buy, which key spends them, which
 * item is held and which key uses it. Two labelled rows so the bar reads
 * "BOOST [W] 6 dots" over "PUFF [SHIFT]" without guessing.
 */
export function drawPickupCluster(
  ctx: CanvasRenderingContext2D,
  focus: Racer,
  x: number,
  y: number,
  w: number,
): void {
  const boostKey = focus.slot === 0 ? 'W' : '↑';
  const itemKey = focus.slot === 0 ? 'SHIFT' : 'ENTER';
  const ready = focus.candy >= CANDY.cost;
  const dotR = 2.6;
  const dotsW = 5 * 7;
  const boostW = 26; // 'BOOST' at bold 8px monospace

  // Row 1: dots, BOOST label, boost key cap.
  let cx = x + w - 6 - capWidth(boostKey);
  const cy1 = y + 11;
  drawKeyCap(ctx, cx, cy1, boostKey, ready);
  cx -= 4 + boostW;
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = ready ? '#ffd23f' : 'rgba(242,244,255,0.55)';
  ctx.fillText(`BOOST ${focus.candy}/${CANDY.cost}`, cx - boostW + 4, cy1 + 3);
  cx -= 4 + dotsW;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(cx + 3 + i * 7, cy1, dotR, 0, Math.PI * 2);
    if (i < focus.candy) {
      ctx.fillStyle = '#ff6b81';
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(242,244,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Row 2: held item icon, name and its key cap.
  cx = x + w - 6 - capWidth(itemKey);
  const cy2 = y + 24;
  drawKeyCap(ctx, cx, cy2, itemKey, focus.item !== null);
  const name = focus.item === 'puff' ? 'PUFF' : focus.item === 'shield' ? 'SHIELD' : 'NO ITEM';
  const nameW = name.length * 4.8;
  cx -= 4 + nameW;
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = focus.item === null ? 'rgba(242,244,255,0.4)' : focus.item === 'shield' ? '#ffd23f' : '#eef3fb';
  ctx.fillText(name, cx, cy2 + 3);
  cx -= 4 + 12;
  ctx.strokeStyle = focus.item === null ? 'rgba(242,244,255,0.3)' : 'rgba(242,244,255,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx + 0.5, cy2 - 5.5, 12, 10);
  if (focus.item === 'puff') {
    ctx.fillStyle = '#eef3fb';
    ctx.beginPath();
    ctx.arc(cx + 4, cy2, 2.2, 0, Math.PI * 2);
    ctx.arc(cx + 8, cy2 - 1, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (focus.item === 'shield') {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(cx + 6, cy2 - 2, 3, Math.PI, 0);
    ctx.lineTo(cx + 9, cy2 + 2);
    ctx.lineTo(cx + 3, cy2 + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.textAlign = 'left';
}

/**
 * Brief centre-of-view toast after a pickup or a spend, so a player learns
 * what the item does at the moment they get it.
 */
export function drawItemToast(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  // Estimated width keeps the toast drawable on the stub ctx in tests.
  const wBox = text.length * 6.6 + 20;
  ctx.fillStyle = 'rgba(10, 14, 30, 0.75)';
  ctx.fillRect(cx - wBox / 2, cy - 10, wBox, 18);
  ctx.strokeStyle = 'rgba(255,210,63,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - wBox / 2 + 0.5, cy - 9.5, wBox - 1, 17);
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(text, cx, cy + 3);
  ctx.restore();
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
