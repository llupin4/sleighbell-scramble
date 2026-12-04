// Static scenery for Clocktower Common, pre-rendered once per game.
// Everything is drawn procedurally; no image assets are bundled.

import { Track, HALF_W, BANK, HUD_H, VIEW_W, VIEW_H } from '../game/track';
import type { Character } from '../game/roster';

export const PALETTE = {
  snow: '#e9edf8',
  snowShade: '#cbc4e9',
  track: '#f7f9ff',
  trackEdge: '#a9b3d8',
  groove: '#dde3f4',
  evergreen: '#173420',
  evergreenLight: '#1f4a2c',
  trunk: '#4a3220',
  ice: '#a5c9e8',
  iceEdge: '#7aa5cf',
  iceCrack: '#d9ecfa',
  wall: '#7a5232',
  roof: '#4c3524',
  window: '#ffb84d',
  hud: '#141a35',
  hudText: '#f2f4ff',
};

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Tree {
  x: number;
  y: number;
  size: number;
}

/** Deterministic fir placement: off the course, inside the play view. */
function placeTrees(track: Track): Tree[] {
  const rng = seededRng(20261224);
  const trees: Tree[] = [];
  let guard = 0;
  while (trees.length < 30 && guard++ < 4000) {
    const x = 10 + rng() * (VIEW_W - 20);
    const y = HUD_H + 12 + rng() * (VIEW_H - HUD_H - 24);
    const proj = track.project(x, y);
    if (Math.abs(proj.lat) < HALF_W + BANK + 10) continue;
    const p = track.pond;
    const ex = (x - p.cx) / (p.rx + 14);
    const ey = (y - p.cy) / (p.ry + 14);
    if (ex * ex + ey * ey < 1) continue;
    // Keep buildings clear: workshop band and clocktower corner.
    if (x > 210 && x < 380 && y < 100) continue;
    if (x > 570 && y < 135) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < 16)) continue;
    trees.push({ x, y, size: 9 + rng() * 8 });
  }
  return trees;
}

function drawTree(ctx: CanvasRenderingContext2D, t: Tree): void {
  const { x, y, size } = t;
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(x - 1, y + size * 0.5, 2, 3);
  ctx.fillStyle = PALETTE.evergreen;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x - size * 0.6, y + size * 0.55);
  ctx.lineTo(x + size * 0.6, y + size * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.evergreenLight;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x - size * 0.35, y - size * 0.15);
  ctx.lineTo(x + size * 0.35, y - size * 0.15);
  ctx.closePath();
  ctx.fill();
  // Snow cap.
  ctx.fillStyle = '#f4f7ff';
  ctx.fillRect(x - 1.5, y - size - 1, 3, 2);
}

/** The centerline as one closed path. */
function centerPath(ctx: CanvasRenderingContext2D, track: Track): void {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawTrack(ctx: CanvasRenderingContext2D, track: Track): void {
  // Stroked bands, not offset loops: inward offsets cusp at tight corners,
  // a thick round-join stroke of the centerline cannot self-intersect.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Snow bank shoulder around the whole ribbon.
  centerPath(ctx, track);
  ctx.strokeStyle = '#eef1fa';
  ctx.lineWidth = 2 * (HALF_W + BANK + 2);
  ctx.stroke();

  // Edge colour slightly wider than the ribbon, so 1.5px shows on each side.
  centerPath(ctx, track);
  ctx.strokeStyle = PALETTE.trackEdge;
  ctx.lineWidth = 2 * HALF_W + 3;
  ctx.stroke();

  // The groomed ribbon.
  centerPath(ctx, track);
  ctx.strokeStyle = PALETTE.track;
  ctx.lineWidth = 2 * HALF_W;
  ctx.stroke();

  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';

  // Centreline grooves.
  ctx.strokeStyle = PALETTE.groove;
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx: CanvasRenderingContext2D, track: Track): void {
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
      // Along the gate is the normal direction; the tangent is row depth.
      ctx.fillRect(row * sq - sq, c * sq - HALF_W, sq, sq);
    }
  }
  ctx.restore();

  // Brass bell gantry over the start line.
  const postL = { x: sm.x - sm.nx * (HALF_W + 8), y: sm.y - sm.ny * (HALF_W + 8) };
  const postR = { x: sm.x + sm.nx * (HALF_W + 8), y: sm.y + sm.ny * (HALF_W + 8) };
  ctx.strokeStyle = '#6b5d7a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(postL.x, postL.y);
  ctx.lineTo(postR.x, postR.y);
  ctx.stroke();
  ctx.fillStyle = '#d9a441';
  ctx.beginPath();
  ctx.arc(sm.x, sm.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6a2a';
  ctx.beginPath();
  ctx.arc(sm.x, sm.y + 4, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawGates(ctx: CanvasRenderingContext2D, track: Track): void {
  ctx.strokeStyle = 'rgba(150, 140, 200, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 4]);
  for (let i = 1; i < track.gates.length; i++) {
    const g = track.gates[i];
    ctx.beginPath();
    ctx.moveTo(g.a.x, g.a.y);
    ctx.lineTo(g.b.x, g.b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawBoostStrip(ctx: CanvasRenderingContext2D, track: Track): void {
  const { s0, s1, lat } = track.boostStrip;
  const L = track.length;
  const span = ((s1 - s0) % L + L) % L;
  // Base band.
  ctx.beginPath();
  const steps = Math.ceil(span / 4);
  for (let i = 0; i <= steps; i++) {
    const p = track.sampleAt(s0 + (span * i) / steps);
    const w = 11;
    const x = p.x + p.nx * (lat + w);
    const y = p.y + p.ny * (lat + w);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const p = track.sampleAt(s0 + (span * i) / steps);
    const w = 11;
    ctx.lineTo(p.x + p.nx * (lat - w), p.y + p.ny * (lat - w));
  }
  ctx.closePath();
  ctx.fillStyle = '#3d3a55';
  ctx.fill();
  // Chevrons pointing along the racing line.
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 2.5;
  const chevrons = Math.floor(span / 14);
  for (let c = 0; c < chevrons; c++) {
    const p = track.sampleAt(s0 + 6 + c * 14);
    const tipX = p.x + p.tx * 5;
    const tipY = p.y + p.ty * 5;
    ctx.beginPath();
    ctx.moveTo(p.x - p.tx * 3 + p.nx * 7, p.y - p.ty * 3 + p.ny * 7);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(p.x - p.tx * 3 - p.nx * 7, p.y - p.ty * 3 - p.ny * 7);
    ctx.stroke();
  }
}

function drawPond(ctx: CanvasRenderingContext2D, track: Track): void {
  const p = track.pond;
  ctx.fillStyle = '#f4f7ff';
  ctx.beginPath();
  ctx.ellipse(p.cx, p.cy, p.rx + 5, p.ry + 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ice;
  ctx.beginPath();
  ctx.ellipse(p.cx, p.cy, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.iceEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Cracks and a frozen reed patch.
  ctx.strokeStyle = PALETTE.iceCrack;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(p.cx - 30, p.cy - 10);
  ctx.lineTo(p.cx - 8, p.cy + 2);
  ctx.lineTo(p.cx + 14, p.cy - 6);
  ctx.moveTo(p.cx - 4, p.cy + 20);
  ctx.lineTo(p.cx + 10, p.cy + 8);
  ctx.stroke();
  ctx.fillStyle = 'rgba(122, 165, 207, 0.5)';
  ctx.beginPath();
  ctx.ellipse(p.cx + 22, p.cy + 18, 12, 7, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawWorkshop(ctx: CanvasRenderingContext2D): void {
  // Toy workshop with amber windows, beside the top straight.
  const x = 225;
  const y = 54;
  const w = 140;
  const h = 34;
  // Warm glow on the snow.
  const glow = ctx.createRadialGradient(x + w / 2, y + h + 8, 4, x + w / 2, y + h + 8, 60);
  glow.addColorStop(0, 'rgba(255, 184, 77, 0.30)');
  glow.addColorStop(1, 'rgba(255, 184, 77, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 40, y - 10, w + 80, h + 70);
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PALETTE.roof;
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x + w / 2, y - 14);
  ctx.lineTo(x + w + 6, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f7ff';
  ctx.fillRect(x - 6, y - 2, w + 12, 3);
  // Chimney.
  ctx.fillStyle = '#5d4331';
  ctx.fillRect(x + w - 26, y - 12, 8, 12);
  ctx.fillStyle = '#f4f7ff';
  ctx.fillRect(x + w - 27, y - 14, 10, 3);
  // Amber windows.
  for (let i = 0; i < 4; i++) {
    const wx = x + 12 + i * 32;
    ctx.fillStyle = PALETTE.window;
    ctx.fillRect(wx, y + 10, 14, 12);
    ctx.strokeStyle = '#8a5a20';
    ctx.lineWidth = 1;
    ctx.strokeRect(wx + 0.5, y + 10.5, 13, 11);
    ctx.beginPath();
    ctx.moveTo(wx + 7, y + 10);
    ctx.lineTo(wx + 7, y + 22);
    ctx.moveTo(wx, y + 16);
    ctx.lineTo(wx + 14, y + 16);
    ctx.stroke();
  }
  // Door.
  ctx.fillStyle = '#4c3524';
  ctx.fillRect(x + w / 2 - 7, y + h - 12, 14, 12);
}

function drawClocktower(ctx: CanvasRenderingContext2D): void {
  // The clocktower keeping watch over the pond sweeper.
  const x = 583;
  const y = 58;
  const w = 32;
  const h = 62;
  ctx.fillStyle = '#6b5d7a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#3d3350';
  ctx.beginPath();
  ctx.moveTo(x - 4, y);
  ctx.lineTo(x + w / 2, y - 16);
  ctx.lineTo(x + w + 4, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f7ff';
  ctx.fillRect(x - 4, y - 2, w + 8, 3);
  // Clock face.
  ctx.fillStyle = '#f7f3e7';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 14, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d3350';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Hands just before midnight.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 14);
  ctx.lineTo(x + w / 2 + 1, y + 7);
  ctx.moveTo(x + w / 2, y + 14);
  ctx.lineTo(x + w / 2 + 5, y + 12);
  ctx.stroke();
  // Brass bell in the belfry.
  ctx.fillStyle = '#241f33';
  ctx.fillRect(x + 8, y + 30, 16, 16);
  ctx.fillStyle = '#d9a441';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 38, 5, Math.PI, 0);
  ctx.lineTo(x + w / 2 + 6, y + 42);
  ctx.lineTo(x + w / 2 - 6, y + 42);
  ctx.closePath();
  ctx.fill();
}

/** Render the whole static scene into a 640x360 canvas. */
export function buildScene(track: Track): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = VIEW_W;
  cv.height = VIEW_H;
  const ctx = cv.getContext('2d')!;

  // Snow field.
  ctx.fillStyle = PALETTE.snow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Lavender shadow drifts.
  ctx.fillStyle = 'rgba(203, 196, 233, 0.45)';
  const drifts: Array<[number, number, number, number]> = [
    [180, 200, 70, 26], [300, 230, 90, 30], [420, 300, 80, 22],
    [150, 90, 60, 20], [520, 320, 70, 18], [250, 165, 55, 18],
  ];
  for (const [dx, dy, rx, ry] of drifts) {
    ctx.beginPath();
    ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Snow sparkle.
  const rng = seededRng(7);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 90; i++) {
    ctx.fillRect(Math.floor(rng() * VIEW_W), HUD_H + Math.floor(rng() * (VIEW_H - HUD_H)), 1, 1);
  }

  // The pond is drawn over the track: the infield is too shallow for the
  // pond to sit inside the loop without clipping, but the pond never reaches
  // the groomed ribbon, so ice over the bank shoulder reads as the millpond
  // lapping at the course edge.
  drawTrack(ctx, track);
  drawPond(ctx, track);
  drawBoostStrip(ctx, track);
  drawGates(ctx, track);
  drawStartLine(ctx, track);
  drawWorkshop(ctx);
  drawClocktower(ctx);

  for (const t of placeTrees(track)) drawTree(ctx, t);

  // Dark evergreen border framing the whole common.
  ctx.strokeStyle = PALETTE.evergreen;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, HUD_H + 3, VIEW_W - 6, VIEW_H - HUD_H - 6);

  return cv;
}

/**
 * Draw one racer sprite centred on (0,0) facing +x. Used both on the track
 * and, scaled up, on character cards.
 */
export function drawSledSprite(
  ctx: CanvasRenderingContext2D,
  char: Character,
  opts: { speed01: number; scarfWave: number; scale?: number },
): void {
  const s = opts.scale ?? 1;
  ctx.save();
  ctx.scale(s, s);

  // Twin runners.
  ctx.strokeStyle = '#5d6577';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-8, side * 5);
    ctx.lineTo(6, side * 5);
    ctx.quadraticCurveTo(9, side * 5, 9, side * 3.4);
    ctx.stroke();
  }
  // Deck.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-7, -4, 14, 8);
  ctx.fillStyle = '#a06a3d';
  ctx.fillRect(-7, -4, 14, 2);

  // Trailing scarf: speed lengthens it.
  const scarfLen = 5 + opts.speed01 * 9;
  ctx.strokeStyle = char.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.quadraticCurveTo(
    -scarfLen * 0.5, Math.sin(opts.scarfWave) * 2.5,
    -scarfLen - 2, Math.sin(opts.scarfWave * 1.3) * 3.5,
  );
  ctx.stroke();

  // Rider body, leaning forward.
  ctx.fillStyle = char.color;
  ctx.beginPath();
  ctx.ellipse(0.5, 0, 4.6, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 20, 40, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Head and per-character silhouette details.
  const hx = 3.4;
  ctx.fillStyle = '#f2d5b8';
  ctx.beginPath();
  ctx.arc(hx, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 20, 40, 0.4)';
  ctx.stroke();

  ctx.lineWidth = 1.4;
  switch (char.kind) {
    case 'santa':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(hx - 2.6, -1.2, 1.8, 2.4); // beard
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.moveTo(hx - 2, -2);
      ctx.lineTo(hx + 3, -4.5);
      ctx.lineTo(hx + 3.4, -1.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx + 3.4, -4.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'elf':
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.moveTo(hx - 2.4, -1.6);
      ctx.lineTo(hx + 4.6, -3.8);
      ctx.lineTo(hx + 2.6, 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = char.accent;
      ctx.beginPath();
      ctx.arc(hx + 4.6, -3.8, 1, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'reindeer':
      ctx.strokeStyle = '#e8d5b5';
      ctx.beginPath();
      ctx.moveTo(hx - 1, -2.2);
      ctx.lineTo(hx - 2.5, -5);
      ctx.moveTo(hx - 1.8, -3.6);
      ctx.lineTo(hx - 3.4, -4);
      ctx.moveTo(hx + 1, -2.2);
      ctx.lineTo(hx + 2.5, -5);
      ctx.moveTo(hx + 1.8, -3.6);
      ctx.lineTo(hx + 3.4, -4);
      ctx.stroke();
      ctx.fillStyle = '#d63c3c';
      ctx.beginPath();
      ctx.arc(hx + 2.6, 0.6, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'mrsclaus':
      ctx.fillStyle = '#f5e6ee';
      ctx.beginPath();
      ctx.arc(hx - 2.2, -1.8, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5e6ee';
      ctx.beginPath();
      ctx.moveTo(-3, -2.5);
      ctx.lineTo(3, -2.5);
      ctx.stroke();
      break;
    case 'snowperson':
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9aa7c4';
      ctx.stroke();
      ctx.fillStyle = '#e8842c';
      ctx.beginPath();
      ctx.moveTo(hx + 2.4, 0);
      ctx.lineTo(hx + 5, 0.6);
      ctx.lineTo(hx + 2.4, 1.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = char.accent;
      ctx.beginPath();
      ctx.moveTo(hx - 2.4, 2);
      ctx.lineTo(hx + 2.4, 2);
      ctx.stroke();
      break;
    case 'gingerbread':
      ctx.strokeStyle = '#fff4e0';
      ctx.beginPath();
      ctx.moveTo(-3, -2);
      ctx.lineTo(-1, 0);
      ctx.lineTo(1, -2);
      ctx.lineTo(3, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff4e0';
      ctx.beginPath();
      ctx.arc(hx, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d63c3c';
      ctx.fillRect(hx - 0.6, -0.6, 1.2, 1.2);
      break;
  }

  ctx.restore();
}