// Race HUD drawn on the 2D overlay canvas above the WebGL scene: per-player
// bars in split-screen, the countdown and the race-bell banner. Pure 2D canvas
// calls, so the existing stub-ctx tests can assert on it without a GPU.

import type { Sim, Racer } from '../game/sim';
import type { ItemKind } from '../game/sim';
import { characterById } from '../game/roster';
import { CANDY } from '../game/constants';
import { drawSledSprite } from './scene';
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

// ---- Wrapped racer HUD ----------------------------------------------------
// The menus' look carried onto the race: slanted plates with a hard offset
// shadow, a plum outline like the rider art and a ribbon stripe on the
// leading edge. Text sits upright inside the slant so it reads at speed.

const PLUM = '#3a2440';
const RIBBON = '#d63c3c';
const RIBBON2 = '#23733a';
const PLATE = 'rgba(16, 20, 44, 0.86)';
const INK = '#f2f4ff';
const INK_DIM = '#aab3d9';
const GOLD = '#ffd23f';
/** Horizontal shift of a plate's top edge per unit of height: the slant. */
const SLANT = 0.22;

/**
 * A slanted plate: parallelogram fill with a plum outline, a hard shadow
 * offset down-right and an optional stripe down its leading (left) edge.
 */
function drawPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: number,
  fill: string,
  stripe: string | null,
  outline = PLUM,
): void {
  const k = h * SLANT;
  const path = (ox: number, oy: number): void => {
    ctx.beginPath();
    ctx.moveTo(x + k + ox, y + oy);
    ctx.lineTo(x + w + ox, y + oy);
    ctx.lineTo(x + w - k + ox, y + h + oy);
    ctx.lineTo(x + ox, y + h + oy);
    ctx.closePath();
  };
  path(3 * s, 3 * s);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fill();
  path(0, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stripe) {
    const sw = 6 * s;
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + k + sw, y);
    ctx.lineTo(x + sw, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = stripe;
    ctx.fill();
  }
  path(0, 0);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2 * s;
  ctx.stroke();
}

/** Text with a hard two-step shadow, red then dark, like the menu titles. */
function racerText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  s: number,
): void {
  ctx.font = font(800, size);
  ctx.fillStyle = 'rgba(11, 14, 29, 0.85)';
  ctx.fillText(text, x + 2.5 * s, y + 2.5 * s);
  ctx.fillStyle = RIBBON;
  ctx.fillText(text, x + 1.25 * s, y + 1.25 * s);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Last place seen per racer, so a pass makes the place plate pop. */
const placeSeen = new WeakMap<Racer, { place: number; at: number }>();

function placePop(focus: Racer, now: number): { scale: number; gained: boolean } {
  const seen = placeSeen.get(focus);
  if (!seen || seen.place !== focus.place) {
    const gained = seen !== undefined && focus.place < seen.place;
    placeSeen.set(focus, { place: focus.place, at: seen ? now : -10 });
    return { scale: seen ? 1.35 : 1, gained };
  }
  const t = now - seen.at;
  return { scale: t < 0.35 ? 1 + 0.35 * (1 - t / 0.35) : 1, gained: false };
}

/** Speed streaks down both edges of the view while a boost runs. */
function drawBoostStreaks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  now: number,
  s: number,
): void {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2 * s;
  for (let i = 0; i < 14; i++) {
    // Fixed lanes, moving phase: cheap and stable, no per-frame randomness.
    const side = i % 2 === 0 ? 0 : 1;
    const lane = ((i * 37) % 100) / 100;
    const phase = (now * (2.2 + (i % 5) * 0.35) + lane) % 1;
    const len = (40 + (i % 4) * 18) * s;
    const yy = y + phase * (h + len) - len;
    const inset = (6 + lane * 46) * s;
    const xx = side === 0 ? x + inset : x + w - inset;
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.lineTo(xx - len * SLANT * (side === 0 ? -1 : 1), yy + len);
    ctx.stroke();
  }
}

/**
 * One player's HUD inside viewport rect (x, y, w, h): place top left, clock
 * and lap top middle, the racer's card top right, the held item bottom left
 * and the peppermint meter bottom middle. The course map sits bottom right
 * (drawn by the renderer).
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
  const finished = focus.finishPlace > 0;

  if (!finished && sim.time < focus.boostUntil) drawBoostStreaks(ctx, x, y, w, h, now, s);

  // Top left: the place, big. The one number a racer checks most.
  const place = finished ? focus.finishPlace : focus.place;
  const pop = placePop(focus, now);
  const pw = 132 * s;
  const ph = 50 * s;
  const px = x + 10 * s;
  const py = y + 8 * s;
  drawPlate(ctx, px, py, pw, ph, s, PLATE, color);
  ctx.save();
  ctx.translate(px + 22 * s, py + ph - 12 * s);
  ctx.scale(pop.scale, pop.scale);
  ctx.textAlign = 'left';
  const word = ordinal(place).toUpperCase();
  racerText(ctx, word, 0, 0, 34 * s, place === 1 ? GOLD : INK, s);
  ctx.restore();
  ctx.textAlign = 'right';
  ctx.font = font(700, 12 * s);
  ctx.fillStyle = INK_DIM;
  ctx.fillText(`/${sim.racers.length}`, px + pw - 16 * s, py + ph - 13 * s);

  // Top middle: clock over the lap count out of the race's laps. The last
  // lap swaps to a red ribbon plate so it cannot be missed.
  const bw = 150 * s;
  const bh = 44 * s;
  const bx = x + w / 2 - bw / 2;
  const by = y + 8 * s;
  const lap = Math.min(focus.laps + 1, sim.lapsTarget);
  const finalLap = !finished && lap === sim.lapsTarget;
  drawPlate(ctx, bx, by, bw, bh, s, finalLap ? RIBBON : PLATE, finalLap ? GOLD : RIBBON2);
  ctx.textAlign = 'center';
  ctx.font = font(800, 21 * s);
  ctx.fillStyle = INK;
  ctx.fillText(formatClock(sim.time), bx + bw / 2, by + 22 * s);
  ctx.font = font(800, 10.5 * s);
  ctx.fillStyle = finalLap ? GOLD : INK_DIM;
  const flash = finalLap && Math.sin(now * 8) > -0.3;
  ctx.fillText(
    finished
      ? `FINISHED · ${ordinal(focus.finishPlace).toUpperCase()}`
      : finalLap
        ? flash ? `FINAL LAP · ${lap}/${sim.lapsTarget}` : ''
        : `LAP ${lap}/${sim.lapsTarget}`,
    bx + bw / 2,
    by + 36 * s,
  );

  // Top right: the racer's card, a small present with the rider on it.
  const cs = 48 * s;
  const cx = x + w - cs - 10 * s;
  const cy = y + 8 * s;
  drawPlate(ctx, cx, cy, cs, cs, s, PLATE, null, color);
  ctx.save();
  ctx.translate(cx + cs / 2, cy + cs / 2 + 4 * s);
  ctx.rotate(-Math.PI / 2); // face up, like the menu portraits
  drawSledSprite(ctx, characterById(focus.character), {
    speed01: 0.2,
    scarfWave: 1.2 + 0.3 * Math.sin(now * 2),
    scale: 1.35 * s,
  });
  ctx.restore();
  ctx.textAlign = 'left';
  racerText(ctx, `P${focus.slot + 1}`, cx + 10 * s, cy + 12 * s, 10 * s, color, s);

  // Bottom left: the held item as a gift tag, with its key.
  const itemKey = focus.slot === 0 ? 'SHIFT' : 'ENTER';
  const iw = 140 * s;
  const ih = 38 * s;
  const ix = x + 10 * s;
  const iy = y + h - ih - 10 * s;
  const has = focus.item !== null;
  drawPlate(ctx, ix, iy, iw, ih, s, PLATE, has ? RIBBON : 'rgba(242,244,255,0.2)');
  if (!has) ctx.globalAlpha = 0.45;
  drawItemIcon(ctx, ix + 24 * s, iy + ih / 2, focus.item ?? 'puff', s * (has ? 1.15 : 1));
  ctx.globalAlpha = 1;
  ctx.font = font(800, 12 * s);
  ctx.fillStyle = has ? (focus.item === 'shield' ? GOLD : INK) : 'rgba(242,244,255,0.55)';
  ctx.fillText(has ? (focus.item as string).toUpperCase() : 'NO ITEM', ix + 36 * s, iy + ih / 2 + 4 * s);
  drawKeyCap(ctx, ix + iw - capWidth(itemKey, s) - 14 * s, iy + ih / 2 + 3 * s, itemKey, has, s);

  // Bottom middle: the whole candy cap as two boosts' worth of peppermints,
  // so a player can see a second boost banked, not only the first.
  const boostKey = focus.slot === 0 ? 'W' : '↑';
  const ready = focus.candy >= CANDY.cost;
  const icon = 18 * s;
  const gap = 3 * s;
  const groupGap = 9 * s;
  const capW = capWidth(boostKey, s);
  const mintsW = CANDY.cap * icon + (CANDY.cap - 2) * gap + groupGap;
  const clusterW = mintsW + 30 * s + capW;
  const mx = x + w / 2 - clusterW / 2;
  const my = y + h - ih - 10 * s;
  const pulse = ready ? 0.5 + 0.5 * Math.sin(now * 6) : 0;
  drawPlate(
    ctx, mx, my, clusterW, ih, s,
    ready ? `rgba(60, 46, 20, ${(0.85 + 0.1 * pulse).toFixed(3)})` : PLATE,
    ready ? GOLD : RIBBON2,
    ready ? GOLD : PLUM,
  );
  let ox = mx + 16 * s;
  for (let i = 0; i < CANDY.cap; i++) {
    if (i === CANDY.cost) ox += groupGap - gap;
    ctx.save();
    // A full set bounces in time with the pulse; empty slots are ghosts.
    const lift = i < focus.candy && ready ? -2 * s * pulse : 0;
    ctx.translate(ox, my + (ih - icon) / 2 + lift);
    if (i >= focus.candy) ctx.globalAlpha = 0.22;
    drawPeppermint2D(ctx, icon);
    ctx.restore();
    ox += icon + gap;
  }
  // Drawn last: the tests read the final font set as the key cap's.
  drawKeyCap(ctx, mx + clusterW - capW - 14 * s, my + ih / 2 + 3 * s, boostKey, ready, s);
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
  const wBox = (text.length * 7.2 + 28) * s;
  drawPlate(ctx, cx - wBox / 2, cy - 11 * s, wBox, 20 * s, s, 'rgba(10, 14, 30, 0.85)', RIBBON);
  ctx.font = font(800, 12 * s);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(text, cx, cy + 3 * s);
  ctx.restore();
  ctx.textAlign = 'left';
}

/** GET READY + countdown number, spanning the whole canvas. The numbers
 *  run through the ribbon colours: red, green, then gold for the last. */
export function drawCountdown(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim): void {
  const n = Math.max(1, Math.ceil(sim.countdownLeft));
  const frac = sim.countdownLeft - Math.floor(sim.countdownLeft);
  const s = hudScale(w, h);
  ctx.fillStyle = 'rgba(10, 14, 30, 0.35)';
  ctx.fillRect(0, 0, w, h);
  const bw = 170 * s;
  const bh = 24 * s;
  drawPlate(ctx, w / 2 - bw / 2, h / 2 - 66 * s, bw, bh, s, RIBBON2, RIBBON);
  ctx.textAlign = 'center';
  ctx.font = font(800, 14 * s);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GET READY', w / 2, h / 2 - 49 * s);
  ctx.save();
  ctx.translate(w / 2, h / 2 + 22 * s);
  const pop = 1 + (1 - frac) * 0.3;
  ctx.scale(pop, pop);
  const colors = [GOLD, RIBBON2, RIBBON];
  racerText(ctx, String(n), 0, 0, 64 * s, colors[n - 1] ?? INK, s * 1.6);
  ctx.restore();
  ctx.textAlign = 'left';
}

/** The bell banner once the last sled takes the line: a ribbon across the
 *  view with the words on it. */
export function drawBellBanner(ctx: CanvasRenderingContext2D, w: number, h: number, sinceBell: number): void {
  const alpha = Math.min(1, sinceBell * 3);
  const s = hudScale(w, h);
  ctx.fillStyle = `rgba(10, 14, 30, ${0.45 * alpha})`;
  ctx.fillRect(0, 0, w, h);
  // The ribbon slides in from the left as the banner fades up.
  const bw = Math.min(w * 0.8, 460 * s);
  const bh = 64 * s;
  const slide = (1 - alpha) * -w * 0.3;
  ctx.save();
  ctx.globalAlpha = alpha;
  drawPlate(ctx, w / 2 - bw / 2 + slide, h / 2 - 40 * s, bw, bh, s, RIBBON, GOLD);
  ctx.textAlign = 'center';
  racerText(ctx, 'THE BELL RINGS!', w / 2 + slide, h / 2 - 3 * s, 30 * s, GOLD, s);
  ctx.font = font(700, 11 * s);
  ctx.fillStyle = INK;
  ctx.fillText('STANDINGS FROZEN — RESULTS ON THEIR WAY', w / 2 + slide, h / 2 + 15 * s);
  ctx.restore();
  ctx.textAlign = 'left';
}
