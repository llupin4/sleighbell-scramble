// Race HUD drawn on the 2D overlay canvas above the WebGL scene: per-player
// bars in split-screen, the countdown and the race-bell banner. Pure 2D canvas
// calls, so the existing stub-ctx tests can assert on it without a GPU.

import type { Sim, Racer } from '../game/sim';
import type { ItemKind } from '../game/sim';
import { characterById } from '../game/roster';
import { CANDY } from '../game/constants';
import { drawSledSprite, PALETTE } from './scene';
import { drawPeppermint2D } from './three/pickupart';

/** The bundled fun font, with a sane fallback until it loads. */
export const HUD_FONT = '"Baloo 2", "Trebuchet MS", monospace';

function font(weight: number, size: number): string {
  return `${weight} ${size}px ${HUD_FONT}`;
}

export const P_COLORS = ['#ffd23f', '#41d6ff'];

function ordinal(n: number): string {
  const s = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${s}`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A rounded themed panel: fill plus border in one path. */
function panel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke: string,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** The held-item glyph, centred on (cx, cy), about 14px tall. */
function drawItemIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, item: ItemKind): void {
  if (item === 'puff') {
    ctx.fillStyle = '#eef3fb';
    ctx.beginPath();
    ctx.arc(cx - 2, cy + 1, 3.4, 0, Math.PI * 2);
    ctx.arc(cx + 2.5, cy - 1, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 4.4, Math.PI, 0);
    ctx.lineTo(cx + 4.4, cy + 2);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx - 4.4, cy + 2);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * One player's HUD inside viewport rect (x, y, w, h): a place-and-clock
 * banner top middle, the racer's card top right, the held item bottom left
 * and three peppermint boost icons bottom right. Themed rounded panels in
 * the bundled fun font instead of the old programmer-art top bar.
 */
export function drawHudBar(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  focus: Racer,
  x: number,
  y: number,
  w: number,
  h: number,
  now: number,
): void {
  const color = P_COLORS[focus.slot] ?? P_COLORS[0];

  // Top middle: clock over place and lap.
  const bw = 148;
  const bh = 40;
  const bx = x + w / 2 - bw / 2;
  const by = y + 6;
  panel(ctx, bx, by, bw, bh, 9, 'rgba(16, 20, 44, 0.82)', 'rgba(255, 210, 63, 0.4)');
  const urgent = sim.timeLeft <= 10 && sim.phase === 'racing';
  ctx.textAlign = 'center';
  ctx.font = font(800, 20);
  ctx.fillStyle = urgent ? '#ff6b6b' : '#f2f4ff';
  ctx.fillText(formatClock(sim.timeLeft), bx + bw / 2, by + 22);
  ctx.font = font(600, 10);
  ctx.fillStyle = '#aab3d9';
  ctx.fillText(`${ordinal(focus.place)} · LAP ${Math.min(focus.laps + 1, 99)}`, bx + bw / 2, by + 34);

  // Top right: the racer's card with a front-facing bust.
  const cs = 46;
  const cx = x + w - cs - 8;
  const cy = y + 6;
  panel(ctx, cx, cy, cs, cs, 9, 'rgba(16, 20, 44, 0.82)', color);
  // No clip: the sprite is scaled to sit inside the card, and the stub ctx
  // in tests has no clip.
  ctx.save();
  ctx.translate(cx + cs / 2, cy + cs / 2 + 3);
  ctx.rotate(-Math.PI / 2); // face up, like the menu portraits
  drawSledSprite(ctx, characterById(focus.character), {
    speed01: 0.2,
    scarfWave: 1.2 + 0.3 * Math.sin(now * 2),
    scale: 1.35,
  });
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.font = font(800, 9);
  ctx.fillStyle = color;
  ctx.fillText(`P${focus.slot + 1}`, cx + 4, cy + 11);

  // Bottom left: the held item, its name and its key.
  const itemKey = focus.slot === 0 ? 'SHIFT' : 'ENTER';
  const iw = 128;
  const ih = 38;
  const ix = x + 8;
  const iy = y + h - ih - 8;
  panel(ctx, ix, iy, iw, ih, 9, 'rgba(16, 20, 44, 0.82)', focus.item === null ? 'rgba(242,244,255,0.25)' : 'rgba(242,244,255,0.6)');
  drawItemIcon(ctx, ix + 14, iy + ih / 2, focus.item ?? 'puff');
  if (focus.item === null) ctx.globalAlpha = 0.55;
  ctx.font = font(800, 11);
  ctx.fillStyle = focus.item === null ? 'rgba(242,244,255,0.6)' : focus.item === 'shield' ? '#ffd23f' : '#eef3fb';
  ctx.fillText(focus.item === null ? 'NO ITEM' : focus.item.toUpperCase(), ix + 26, iy + ih / 2 + 4);
  ctx.globalAlpha = 1;
  drawKeyCap(ctx, ix + iw - capWidth(itemKey) - 6, iy + ih / 2 + 3, itemKey, focus.item !== null);

  // Bottom right: three peppermints toward the boost, flashing when ready.
  const boostKey = focus.slot === 0 ? 'W' : '↑';
  const ready = focus.candy >= CANDY.cost;
  const icon = 20;
  const gap = 4;
  const capW = capWidth(boostKey);
  const clusterW = 3 * icon + 2 * gap + 6 + capW;
  const bxr = x + w - clusterW - 8;
  const byr = y + h - ih - 8;
  if (ready) {
    // Gentle flash so an affordable boost never waits to be noticed.
    const pulse = 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(now * 5));
    panel(ctx, bxr, byr, clusterW, ih, 9, `rgba(255, 210, 63, ${pulse.toFixed(3)})`, 'rgba(255, 210, 63, 0.85)');
  }
  const filled = Math.min(focus.candy, CANDY.cost);
  for (let i = 0; i < CANDY.cost; i++) {
    ctx.save();
    ctx.translate(bxr + 6 + i * (icon + gap), byr + (ih - icon) / 2);
    if (i >= filled) ctx.globalAlpha = 0.25;
    drawPeppermint2D(ctx, icon);
    ctx.restore();
  }
  drawKeyCap(ctx, bxr + 6 + 3 * (icon + gap) + 2, byr + ih / 2 + 3, boostKey, ready);
  ctx.textAlign = 'left';
}

/** Width of a key cap for a label at the HUD's 8px fun font. */
function capWidth(label: string): number {
  return label.length * 5.2 + 8;
}

/** A small bordered key cap, e.g. [W] or [SHIFT]. */
function drawKeyCap(ctx: CanvasRenderingContext2D, cx: number, cy: number, label: string, hot: boolean): void {
  const cw = capWidth(label);
  // Solid dark fill so the cap stays readable over the flashing boost panel.
  ctx.fillStyle = hot ? 'rgba(16,20,44,0.9)' : 'rgba(242,244,255,0.08)';
  ctx.fillRect(cx, cy - 7, cw, 12);
  ctx.strokeStyle = hot ? 'rgba(255,210,63,0.85)' : 'rgba(242,244,255,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx + 0.5, cy - 6.5, cw - 1, 11);
  ctx.fillStyle = hot ? '#ffd23f' : 'rgba(242,244,255,0.6)';
  ctx.font = font(800, 8);
  ctx.textAlign = 'center';
  ctx.fillText(label, cx + cw / 2, cy + 2);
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
  ctx.font = font(800, 12);
  ctx.textAlign = 'center';
  // Estimated width keeps the toast drawable on the stub ctx in tests.
  const wBox = text.length * 7.2 + 20;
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
  ctx.font = font(800, 13);
  ctx.fillText('GET READY', w / 2, h / 2 - 34);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const pop = 1 + (1 - frac) * 0.15;
  ctx.scale(pop, pop);
  ctx.font = font(800, 46);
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
  ctx.font = font(800, 30);
  ctx.fillText("TIME'S UP!", w / 2, h / 2 - 4);
  ctx.font = font(600, 12);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('THE BELL RINGS — STANDINGS FROZEN', w / 2, h / 2 + 16);
  ctx.textAlign = 'left';
}
