// World-space sprite painters for the chase view: trees, landmarks,
// pickups, puffs and rival sleds. Each painter takes the projected ground
// point and scale from ChaseCam.project, so everything shares one camera.

import { Track, HALF_W, BANK } from '../game/track';
import { characterById } from '../game/roster';
import type { Racer, Sim } from '../game/sim';
import type { Projected } from './chase';
import { drawSledRear } from './sprites3d';

export interface TreeSpot {
  s: number;
  lat: number;
  size: number;
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Deterministic firs flanking the course, derived from the track. */
export function makeTrees(track: Track): TreeSpot[] {
  const rng = seededRng(20261224);
  const trees: TreeSpot[] = [];
  const n = 30;
  for (let i = 0; i < n; i++) {
    const s = ((i + rng() * 0.7) / n) * track.length;
    const side = i % 2 === 0 ? -1 : 1;
    const lat = side * (HALF_W + BANK + 10 + rng() * 26);
    trees.push({ s, lat, size: 10 + rng() * 8 });
  }
  return trees;
}

/** One fir as a sparse triangle billboard anchored at its ground point. */
export function drawTree(ctx: CanvasRenderingContext2D, t: TreeSpot, p: Projected): void {
  const h = t.size * p.k * 2.2;
  const w = h * 0.55;
  if (h < 2) return;
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(p.x - w * 0.06, p.y - h * 0.12, w * 0.12, h * 0.12);
  ctx.fillStyle = '#173420';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h);
  ctx.lineTo(p.x - w / 2, p.y - h * 0.1);
  ctx.lineTo(p.x + w / 2, p.y - h * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1f4a2c';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h);
  ctx.lineTo(p.x - w * 0.28, p.y - h * 0.42);
  ctx.lineTo(p.x + w * 0.28, p.y - h * 0.42);
  ctx.closePath();
  ctx.fill();
  if (h > 14) {
    ctx.fillStyle = '#f4f7ff';
    ctx.fillRect(p.x - w * 0.06, p.y - h, w * 0.12, h * 0.05);
  }
}

/** The clocktower: dark silhouette, one amber face, on the horizon. */
export function drawClocktower(ctx: CanvasRenderingContext2D, p: Projected): void {
  const h = 95 * p.k;
  const w = 30 * p.k;
  if (h < 4) return;
  ctx.fillStyle = '#2a2440';
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h);
  ctx.lineTo(p.x, p.y - h * 1.22);
  ctx.lineTo(p.x + w * 0.62, p.y - h);
  ctx.closePath();
  ctx.fill();
  if (h > 10) {
    // One amber face fixes the village.
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath();
    ctx.arc(p.x, p.y - h * 0.82, w * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241f33';
    ctx.lineWidth = Math.max(1, p.k);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h * 0.82);
    ctx.lineTo(p.x, p.y - h * 0.82 - w * 0.2);
    ctx.moveTo(p.x, p.y - h * 0.82);
    ctx.lineTo(p.x + w * 0.16, p.y - h * 0.82 + w * 0.06);
    ctx.stroke();
  }
}

/** The toy workshop: low warm-lit building beside the top straight. */
export function drawWorkshop(ctx: CanvasRenderingContext2D, p: Projected): void {
  const w = 58 * p.k;
  const h = 20 * p.k;
  if (h < 3) return;
  ctx.fillStyle = '#5d4331';
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = '#3a2b1e';
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.56, p.y - h);
  ctx.lineTo(p.x, p.y - h * 1.4);
  ctx.lineTo(p.x + w * 0.56, p.y - h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f7ff';
  ctx.fillRect(p.x - w * 0.56, p.y - h - h * 0.06, w * 1.12, h * 0.08);
  if (h > 8) {
    ctx.fillStyle = '#ffb84d';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(p.x - w * 0.32 + i * w * 0.28, p.y - h * 0.66, w * 0.14, h * 0.34);
    }
  }
}

/** A peppermint disc or mystery present at its projected spot. */
export function drawPickup(
  ctx: CanvasRenderingContext2D, kind: 'candy' | 'present', p: Projected, now: number, seed: number,
): void {
  const bob = Math.sin(now * 3 + seed) * 1.2 * p.k;
  if (kind === 'candy') {
    const r = 6 * p.k;
    if (r < 1) return;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y - r - 2 * p.k + bob * 0.3, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d63c3c';
    ctx.lineWidth = Math.max(1, r * 0.28);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(p.x, p.y - r - 2 * p.k + bob * 0.3, r * (0.33 + i * 0.26), now * 2 + i * 2.1, now * 2 + i * 2.1 + 2.2);
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.beginPath();
    ctx.arc(p.x, p.y - r - 2 * p.k + bob * 0.3, r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const w = 12 * p.k;
    const h = 10 * p.k;
    if (w < 2) return;
    const y = p.y - h + bob * 0.4;
    ctx.fillStyle = '#d64545';
    ctx.fillRect(p.x - w / 2, y, w, h);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(p.x - w * 0.12, y, w * 0.24, h);
    ctx.fillRect(p.x - w / 2, y + h * 0.36, w, h * 0.28);
    ctx.beginPath();
    ctx.arc(p.x - w * 0.16, y - h * 0.14, w * 0.16, 0, Math.PI * 2);
    ctx.arc(p.x + w * 0.16, y - h * 0.14, w * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A snow puff on the course. */
export function drawPuffCloud(ctx: CanvasRenderingContext2D, p: Projected, age: number): void {
  const alpha = Math.max(0.15, 1 - age / 3);
  const r = 7 * p.k;
  if (r < 1) return;
  ctx.fillStyle = `rgba(240, 244, 255, ${alpha})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y - r, r, 0, Math.PI * 2);
  ctx.arc(p.x - r * 0.7, p.y - r * 0.5, r * 0.7, 0, Math.PI * 2);
  ctx.arc(p.x + r * 0.7, p.y - r * 0.55, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
}

/** One non-focused racer with its effects, projected through the camera. */
export function drawRacer3d(
  ctx: CanvasRenderingContext2D, r: Racer, sim: Sim, p: Projected, now: number,
): void {
  const char = characterById(r.character);
  const h = 14 * p.k;
  if (h < 2) return;

  // Boost glow on the snow behind the runners.
  if (sim.time < r.boostUntil) {
    ctx.fillStyle = 'rgba(255, 176, 32, 0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, h * 0.6, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Slowed by a puff: a cold haze around the sled.
  if (sim.time < r.slowUntil) {
    ctx.fillStyle = 'rgba(120, 160, 230, 0.3)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - h * 0.4, h * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  drawSledRear(ctx, char, { h, wave: now * 6 + r.id * 2 });
  ctx.restore();

  // Shield ring.
  if (sim.time < r.shieldUntil) {
    const pulse = 0.7 + Math.sin(now * 8) * 0.3;
    ctx.strokeStyle = `rgba(255, 210, 63, ${pulse})`;
    ctx.lineWidth = Math.max(1, 2 * p.k);
    ctx.beginPath();
    ctx.arc(p.x, p.y - h * 0.42, h * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Human markers: contrasting pennant so rivals stay identifiable.
  if (r.isHuman) {
    const color = r.slot === 0 ? '#ffd23f' : '#41d6ff';
    const px = p.x + h * 0.5;
    const py = p.y - h * 1.15;
    ctx.strokeStyle = '#3a3f55';
    ctx.lineWidth = Math.max(1, p.k);
    ctx.beginPath();
    ctx.moveTo(px, py + h * 0.3);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + h * 0.4, py + h * 0.1);
    ctx.lineTo(px, py + h * 0.2);
    ctx.closePath();
    ctx.fill();
  }
}