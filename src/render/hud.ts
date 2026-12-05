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

/**
 * HUD scale relative to the viewport: designed at 960x540, so a 1920x1080
 * window draws every panel and letter twice as large. Clamped so split-screen
 * halves stay readable and giant windows stay sane.
 */
export function hudScale(w: number, h: number): number {
  return Math.max(0.6, Math.min(w / 960, h / 540, 3));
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
export function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke: string,
  lw = 1.5,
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
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** The held-item glyph, centred on (cx, cy), about 14*s px tall. */
function drawItemIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, item: ItemKind, s = 1): void {
  switch (item) {
    case 'puff':
      ctx.fillStyle = '#eef3fb';
      ctx.beginPath();
      ctx.arc(cx - 2 * s, cy + 1 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.arc(cx + 2.5 * s, cy - 1 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'sling': {
      // Icy ball on a lob arc, with its ground shadow underneath.
      ctx.strokeStyle = 'rgba(238,243,251,0.5)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(cx - 6 * s, cy + 3 * s);
      ctx.quadraticCurveTo(cx - 1 * s, cy - 7 * s, cx + 4 * s, cy + 3 * s);
      ctx.stroke();
      ctx.fillStyle = '#dfe9f5';
      ctx.beginPath();
      ctx.arc(cx + 4 * s, cy + 0.5 * s, 3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(11,14,29,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx + 4 * s, cy + 5.5 * s, 2.6 * s, 1 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cookie': {
      ctx.fillStyle = '#9c6b30';
      ctx.beginPath();
      ctx.arc(cx, cy, 5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f6f1e4';
      for (const [dx, dy] of [
        [-1.6, -1],
        [1.4, -0.4],
        [-0.2, 1.8],
      ]) {
        ctx.beginPath();
        ctx.arc(cx + dx * s, cy + dy * s, 1 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'holly': {
      ctx.fillStyle = '#2f7d32';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + side * 3 * s, cy - 1 * s, 3.4 * s, 1.8 * s, side * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#d23b2e';
      ctx.beginPath();
      ctx.arc(cx, cy + 1.5 * s, 1.6 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bell': {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(cx, cy - 1 * s, 4.2 * s, Math.PI, 0);
      ctx.lineTo(cx + 5 * s, cy + 3 * s);
      ctx.lineTo(cx - 5 * s, cy + 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a6a14';
      ctx.beginPath();
      ctx.arc(cx, cy + 4.2 * s, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'shield': {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(cx, cy - 2 * s, 4.4 * s, Math.PI, 0);
      ctx.lineTo(cx + 4.4 * s, cy + 2 * s);
      ctx.lineTo(cx, cy + 6 * s);
      ctx.lineTo(cx - 4.4 * s, cy + 2 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

/**
 * One player's HUD inside viewport rect (x, y, w, h): a place-and-clock
 * banner top middle, the racer's card top right, the held item bottom left
 * and three peppermint boost icons bottom middle. Themed rounded panels in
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
  const s = hudScale(w, h);

  // Top middle: clock over place and lap.
  const bw = 148 * s;
  const bh = 40 * s;
  const bx = x + w / 2 - bw / 2;
  const by = y + 6 * s;
  drawPanel(ctx, bx, by, bw, bh, 9 * s, 'rgba(16, 20, 44, 0.82)', 'rgba(255, 210, 63, 0.4)', 1.5 * s);
  // Lap-based race: the clock counts up and the sub-line flips to the
  // finishing position once the sled has taken the line.
  ctx.textAlign = 'center';
  ctx.font = font(800, 20 * s);
  ctx.fillStyle = '#f2f4ff';
  ctx.fillText(formatClock(sim.time), bx + bw / 2, by + 22 * s);
  ctx.font = font(600, 10 * s);
  ctx.fillStyle = '#aab3d9';
  ctx.fillText(
    focus.finishPlace > 0
      ? `FINISHED · ${ordinal(focus.finishPlace).toUpperCase()}`
      : `${ordinal(focus.place)} · LAP ${Math.min(focus.laps + 1, 99)}`,
    bx + bw / 2,
    by + 34 * s,
  );

  // Top right: the racer's card with a front-facing bust.
  const cs = 46 * s;
  const cx = x + w - cs - 8 * s;
  const cy = y + 6 * s;
  drawPanel(ctx, cx, cy, cs, cs, 9 * s, 'rgba(16, 20, 44, 0.82)', color, 1.5 * s);
  // No clip: the sprite is scaled to sit inside the card, and the stub ctx
  // in tests has no clip.
  ctx.save();
  ctx.translate(cx + cs / 2, cy + cs / 2 + 3 * s);
  ctx.rotate(-Math.PI / 2); // face up, like the menu portraits
  drawSledSprite(ctx, characterById(focus.character), {
    speed01: 0.2,
    scarfWave: 1.2 + 0.3 * Math.sin(now * 2),
    scale: 1.35 * s,
  });
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.font = font(800, 9 * s);
  ctx.fillStyle = color;
  ctx.fillText(`P${focus.slot + 1}`, cx + 4 * s, cy + 11 * s);

  // Bottom left: the held item, its name and its key.
  const itemKey = focus.slot === 0 ? 'SHIFT' : 'ENTER';
  const iw = 128 * s;
  const ih = 38 * s;
  const ix = x + 8 * s;
  const iy = y + h - ih - 8 * s;
  drawPanel(
    ctx,
    ix,
    iy,
    iw,
    ih,
    9 * s,
    'rgba(16, 20, 44, 0.82)',
    focus.item === null ? 'rgba(242,244,255,0.25)' : 'rgba(242,244,255,0.6)',
    1.5 * s,
  );
  drawItemIcon(ctx, ix + 14 * s, iy + ih / 2, focus.item ?? 'puff', s);
  if (focus.item === null) ctx.globalAlpha = 0.55;
  ctx.font = font(800, 11 * s);
  ctx.fillStyle = focus.item === null ? 'rgba(242,244,255,0.6)' : focus.item === 'shield' ? '#ffd23f' : '#eef3fb';
  ctx.fillText(focus.item === null ? 'NO ITEM' : focus.item.toUpperCase(), ix + 26 * s, iy + ih / 2 + 4 * s);
  ctx.globalAlpha = 1;
  drawKeyCap(ctx, ix + iw - capWidth(itemKey, s) - 6 * s, iy + ih / 2 + 3 * s, itemKey, focus.item !== null, s);

  // Bottom middle: three peppermints toward the boost, flashing when ready.
  const boostKey = focus.slot === 0 ? 'W' : '↑';
  const ready = focus.candy >= CANDY.cost;
  const icon = 20 * s;
  const gap = 4 * s;
  const capW = capWidth(boostKey, s);
  const clusterW = 3 * icon + 2 * gap + 6 * s + capW;
  const bxr = x + w / 2 - clusterW / 2;
  const byr = y + h - ih - 8 * s;
  if (ready) {
    // Gentle flash so an affordable boost never waits to be noticed.
    const pulse = 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(now * 5));
    drawPanel(ctx, bxr, byr, clusterW, ih, 9 * s, `rgba(255, 210, 63, ${pulse.toFixed(3)})`, 'rgba(255, 210, 63, 0.85)', 1.5 * s);
  }
  const filled = Math.min(focus.candy, CANDY.cost);
  for (let i = 0; i < CANDY.cost; i++) {
    ctx.save();
    ctx.translate(bxr + 6 * s + i * (icon + gap), byr + (ih - icon) / 2);
    if (i >= filled) ctx.globalAlpha = 0.25;
    drawPeppermint2D(ctx, icon);
    ctx.restore();
  }
  drawKeyCap(ctx, bxr + 6 * s + 3 * (icon + gap) + 2 * s, byr + ih / 2 + 3 * s, boostKey, ready, s);
  ctx.textAlign = 'left';
}

/** Width of a key cap for a label at the HUD's 8*s px fun font. */
function capWidth(label: string, s = 1): number {
  return (label.length * 5.2 + 8) * s;
}

/** A small bordered key cap, e.g. [W] or [SHIFT]. */
function drawKeyCap(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  hot: boolean,
  s = 1,
): void {
  const cw = capWidth(label, s);
  // Solid dark fill so the cap stays readable over the flashing boost panel.
  ctx.fillStyle = hot ? 'rgba(16,20,44,0.9)' : 'rgba(242,244,255,0.08)';
  ctx.fillRect(cx, cy - 7 * s, cw, 12 * s);
  ctx.strokeStyle = hot ? 'rgba(255,210,63,0.85)' : 'rgba(242,244,255,0.3)';
  ctx.lineWidth = s;
  ctx.strokeRect(cx + 0.5, cy - 6.5 * s, cw - 1, 11 * s);
  ctx.fillStyle = hot ? '#ffd23f' : 'rgba(242,244,255,0.6)';
  ctx.font = font(800, 8 * s);
  ctx.textAlign = 'center';
  ctx.fillText(label, cx + cw / 2, cy + 2 * s);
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
  s = 1,
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = font(800, 12 * s);
  ctx.textAlign = 'center';
  // Estimated width keeps the toast drawable on the stub ctx in tests.
  const wBox = (text.length * 7.2 + 20) * s;
  ctx.fillStyle = 'rgba(10, 14, 30, 0.75)';
  ctx.fillRect(cx - wBox / 2, cy - 10 * s, wBox, 18 * s);
  ctx.strokeStyle = 'rgba(255,210,63,0.7)';
  ctx.lineWidth = s;
  ctx.strokeRect(cx - wBox / 2 + 0.5, cy - 9.5 * s, wBox - 1, 17 * s);
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(text, cx, cy + 3 * s);
  ctx.restore();
  ctx.textAlign = 'left';
}

/** GET READY + countdown number, spanning the whole canvas. */
export function drawCountdown(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim): void {
  const n = Math.ceil(sim.countdownLeft);
  const frac = sim.countdownLeft - Math.floor(sim.countdownLeft);
  const s = hudScale(w, h);
  ctx.fillStyle = 'rgba(10, 14, 30, 0.35)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = font(800, 13 * s);
  ctx.fillText('GET READY', w / 2, h / 2 - 34 * s);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const pop = 1 + (1 - frac) * 0.15;
  ctx.scale(pop, pop);
  ctx.font = font(800, 46 * s);
  ctx.fillStyle = n <= 1 ? '#7fe07f' : PALETTE.hudText;
  ctx.fillText(String(Math.max(1, n)), 0, 16 * s);
  ctx.restore();
  ctx.textAlign = 'left';
}

/** The bell banner once the last sled takes the line. */
export function drawBellBanner(ctx: CanvasRenderingContext2D, w: number, h: number, sinceBell: number): void {
  const alpha = Math.min(1, sinceBell * 3);
  const s = hudScale(w, h);
  ctx.fillStyle = `rgba(10, 14, 30, ${0.45 * alpha})`;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = font(800, 30 * s);
  ctx.fillText('THE BELL RINGS!', w / 2, h / 2 - 4 * s);
  ctx.font = font(600, 12 * s);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('STANDINGS FROZEN — RESULTS ON THEIR WAY', w / 2, h / 2 + 16 * s);
  ctx.textAlign = 'left';
}
