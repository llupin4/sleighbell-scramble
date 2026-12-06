// Top-left course map overlay for the HUD. Reuses the original top-down
// canvas design from the pre-Three.js renderer (snow shoulder, groomed
// ribbon, centreline, start line, gates, boost strip, pond) scaled to fit a
// small themed panel, plus live dots for racers and available pickups.

import type { Track } from '../game/track';
import { HALF_W } from '../game/track';
import type { Sim, Racer } from '../game/sim';
import { PALETTE } from './scene';
import { drawPanel, P_COLORS } from './hud';

export const MAP_W = 150;
export const MAP_H = 100;

function edgePath(ctx: CanvasRenderingContext2D, track: Track, side: 1 | -1): void {
  // Standalone stroke use starts its own path; ring fills stack contours on
  // one path instead, so the contour builder must not reset it.
  ctx.beginPath();
  edgeContour(ctx, track, HALF_W, side);
}

/** One edge of the ribbon at a normal offset, as a closed contour. */
function edgeContour(ctx: CanvasRenderingContext2D, track: Track, off: number, side: 1 | -1): void {
  const s = track.samples;
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    const x = p.x + p.nx * off * side;
    const y = p.y + p.ny * off * side;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** The original top-down scenery, drawn in track coordinates. */
function drawScenery(ctx: CanvasRenderingContext2D, track: Track): void {
  // Pond beside the course, when this course has one.
  const p = track.sceneryOf('pond');
  if (p) {
    ctx.fillStyle = '#f4f7ff';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx + 5, p.ry + 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ice;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.iceEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Snow bank shoulder, then the groomed ribbon. Both are rings: the two
  // edge contours filled with evenodd keep the middle of the loop clear so
  // the dark panel shows through.
  for (const [off, color] of [
    [HALF_W + 2, '#e9edf8'],
    [HALF_W, PALETTE.track],
  ] as Array<[number, string]>) {
    ctx.beginPath();
    edgeContour(ctx, track, off, 1);
    edgeContour(ctx, track, off, -1);
    ctx.fillStyle = color;
    ctx.fill('evenodd');
  }
  ctx.strokeStyle = PALETTE.trackEdge;
  ctx.lineWidth = 2;
  edgePath(ctx, track, 1);
  ctx.stroke();
  edgePath(ctx, track, -1);
  ctx.stroke();

  // Centreline grooves.
  ctx.strokeStyle = PALETTE.groove;
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  track.samples.forEach((q, i) => {
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Boost strip: dark band with amber chevrons.
  const { s0, s1, lat } = track.boostStrip;
  const L = track.length;
  const span = ((s1 - s0) % L + L) % L;
  ctx.beginPath();
  const steps = Math.ceil(span / 4);
  for (let i = 0; i <= steps; i++) {
    const q = track.sampleAt(s0 + (span * i) / steps);
    const x = q.x + q.nx * (lat + 11);
    const y = q.y + q.ny * (lat + 11);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const q = track.sampleAt(s0 + (span * i) / steps);
    ctx.lineTo(q.x + q.nx * (lat - 11), q.y + q.ny * (lat - 11));
  }
  ctx.closePath();
  ctx.fillStyle = '#3d3a55';
  ctx.fill();
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 2.5;
  const chevrons = Math.floor(span / 14);
  for (let c = 0; c < chevrons; c++) {
    const q = track.sampleAt(s0 + 6 + c * 14);
    ctx.beginPath();
    ctx.moveTo(q.x - q.tx * 3 + q.nx * 7, q.y - q.ty * 3 + q.ny * 7);
    ctx.lineTo(q.x + q.tx * 5, q.y + q.ty * 5);
    ctx.lineTo(q.x - q.tx * 3 - q.nx * 7, q.y - q.ty * 3 - q.ny * 7);
    ctx.stroke();
  }

  // Start line: checker band plus the brass bell gantry.
  const g = track.gates[0];
  const sm = track.sampleAt(0);
  const sq = 6;
  const cols = Math.floor((HALF_W * 2) / sq);
  ctx.save();
  ctx.translate(g.a.x, g.a.y);
  ctx.rotate(Math.atan2(sm.ty, sm.tx));
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (row + c) % 2 === 0 ? '#2a2f45' : '#f2f4ff';
      ctx.fillRect(row * sq - sq, c * sq - HALF_W, sq, sq);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#d9a441';
  ctx.beginPath();
  ctx.arc(sm.x, sm.y, 5, 0, Math.PI * 2);
  ctx.fill();

  // Gate lines, faint.
  ctx.strokeStyle = 'rgba(150, 140, 200, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 4]);
  for (let i = 1; i < track.gates.length; i++) {
    const gate = track.gates[i];
    ctx.beginPath();
    ctx.moveTo(gate.a.x, gate.a.y);
    ctx.lineTo(gate.b.x, gate.b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/**
 * Themed course map at (x, y), 150x100 at scale s: scenery from the original
 * canvas renderer plus a dot per racer and per available pickup. The focused
 * racer gets a white ring so the map reads at a glance in split-screen.
 */
export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  track: Track,
  focus: Racer,
  x: number,
  y: number,
  s = 1,
): void {
  const w = MAP_W * s;
  const h = MAP_H * s;
  drawPanel(ctx, x, y, w, h, 6 * s, 'rgba(16, 20, 44, 0.78)', 'rgba(255, 210, 63, 0.35)', 1.5 * s);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x - HALF_W - 6);
    maxX = Math.max(maxX, p.x + HALF_W + 6);
    minY = Math.min(minY, p.y - HALF_W - 6);
    maxY = Math.max(maxY, p.y + HALF_W + 6);
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  const k = Math.min((w - 8 * s) / bw, (h - 8 * s) / bh);
  ctx.save();
  ctx.translate(x + (w - bw * k) / 2 - minX * k, y + (h - bh * k) / 2 - minY * k);
  ctx.scale(k, k);

  drawScenery(ctx, track);

  // Available pickups: peppermints pink, presents gold.
  for (const spot of sim.spots) {
    if (spot.respawnAt >= 0) continue;
    if (spot.kind === 'candy') {
      ctx.fillStyle = '#ff6b81';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 3 / k, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(spot.x - 2.5 / k, spot.y - 2.5 / k, 5 / k, 5 / k);
    }
  }

  // Racers: player colours for humans, grey for bots, white ring on focus.
  for (const r of sim.racers) {
    ctx.fillStyle = r.isHuman ? (P_COLORS[r.slot] ?? P_COLORS[0]) : '#8b94bd';
    ctx.beginPath();
    ctx.arc(r.x, r.y, 4 / k, 0, Math.PI * 2);
    ctx.fill();
    if (r === focus) {
      ctx.strokeStyle = '#f2f4ff';
      ctx.lineWidth = 1.5 / k;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 6 / k, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}