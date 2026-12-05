// Shared palette and the top-down sled sprite used by menu cards.
// The race itself renders through the pseudo-3D chase camera (chaseview.ts);
// the old pre-rendered overhead scene was superseded on this branch.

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
    case 'axolotl': {
      // Pink head; a crest of gill fronds streams screen-left; wide smile;
      // tail fin rests on the sled behind the body.
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.arc(hx, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 20, 40, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Gill fronds as leaf shapes streaming screen-left.
      ctx.fillStyle = char.accent;
      for (const dy of [-1.6, 0, 1.6]) {
        ctx.beginPath();
        ctx.moveTo(hx - 2.2, dy * 0.55);
        ctx.quadraticCurveTo(hx - 5.5, dy * 1.4 - 0.8, hx - 6.2, dy * 1.5);
        ctx.quadraticCurveTo(hx - 4.6, dy * 0.9 + 0.5, hx - 2.2, dy * 0.55 + 0.9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(20, 20, 40, 0.55)';
      ctx.beginPath();
      ctx.arc(hx + 0.9, 0.5, 1.2, 0.2, Math.PI - 0.7);
      ctx.stroke();
      ctx.fillStyle = '#2a2033';
      ctx.beginPath();
      ctx.arc(hx + 1.3, -0.7, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = char.accent;
      ctx.beginPath();
      ctx.moveTo(-3.4, 0);
      ctx.quadraticCurveTo(-6, -1.7, -7.2, 0);
      ctx.quadraticCurveTo(-6, 1.7, -3.4, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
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