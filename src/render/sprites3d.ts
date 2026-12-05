// Rear-view character art for the chase camera. Sparse silhouettes drawn
// with a few shapes: the rider is seen from behind, so identification comes
// from headgear — Santa's hat and pom, the elf's tipped cap, Juniper's
// forked antlers, Mrs. Claus's bun, the snowperson's carrot profile and the
// baker's icing zigzag. Mirrors drawSledSprite's roster contract.

import type { Character } from '../game/roster';

/**
 * Draw one racer from behind, anchored at the ground point (0, 0) with the
 * sprite extending upward to -h. `h` is the total sprite height in pixels.
 * `lean` tilts the sled (radians, positive = leaning right) and
 * `wave` animates the scarf.
 */
export function drawSledRear(
  ctx: CanvasRenderingContext2D,
  char: Character,
  opts: { h: number; lean?: number; wave?: number; scarf?: number },
): void {
  const h = opts.h;
  const w = h * 0.62; // overall width
  const lean = opts.lean ?? 0;
  const wave = opts.wave ?? 0;

  ctx.save();
  ctx.rotate(lean);

  // Twin runners: two short dark strokes with upturned tips.
  ctx.strokeStyle = '#5d6577';
  ctx.lineWidth = Math.max(1, h * 0.045);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.3, 0);
    ctx.lineTo(side * w * 0.3, -h * 0.08);
    ctx.quadraticCurveTo(side * w * 0.3, -h * 0.13, side * w * 0.22, -h * 0.14);
    ctx.stroke();
  }

  // Deck.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-w * 0.34, -h * 0.24, w * 0.68, h * 0.12);
  ctx.fillStyle = '#a06a3d';
  ctx.fillRect(-w * 0.34, -h * 0.24, w * 0.68, h * 0.03);

  // Trailing scarf, streaming toward the camera-left with a wave.
  const scarf = (opts.scarf ?? 0.4) * h * 0.3;
  ctx.strokeStyle = char.accent;
  ctx.lineWidth = Math.max(1, h * 0.05);
  ctx.beginPath();
  ctx.moveTo(w * 0.1, -h * 0.5);
  ctx.quadraticCurveTo(w * 0.1 + scarf * 0.5, -h * 0.5 + Math.sin(wave) * h * 0.04, w * 0.1 + scarf, -h * 0.46 + Math.sin(wave * 1.3) * h * 0.06);
  ctx.stroke();

  // Rider back.
  ctx.fillStyle = char.color;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.4, w * 0.3, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 20, 40, 0.55)';
  ctx.lineWidth = Math.max(1, h * 0.02);
  ctx.stroke();

  // Head (back of the skull) and the identifying silhouette on top.
  const hy = -h * 0.66;
  const hr = h * 0.11;
  ctx.fillStyle = '#f2d5b8';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();

  switch (char.kind) {
    case 'axolotl': {
      // Pink skull; gill fronds fan out at both sides; tail fin on the sled.
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 20, 40, 0.55)';
      ctx.lineWidth = Math.max(1, h * 0.02);
      ctx.stroke();
      // Gill fronds as leaf shapes fanning out at both sides.
      ctx.fillStyle = char.accent;
      for (const side of [-1, 1]) {
        for (const dy of [-0.5, 0.1, 0.7]) {
          ctx.beginPath();
          ctx.moveTo(side * hr * 0.7, hy + dy * hr * 0.8);
          ctx.quadraticCurveTo(
            side * hr * 1.5, hy + dy * hr * 1.4 - hr * 0.35,
            side * hr * 1.9, hy + dy * hr * 2.2,
          );
          ctx.quadraticCurveTo(
            side * hr * 1.3, hy + dy * hr * 1.5 + hr * 0.3,
            side * hr * 0.7, hy + dy * hr * 0.8 + hr * 0.35,
          );
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = char.accent;
      ctx.beginPath();
      ctx.moveTo(hr * 0.4, -h * 0.24);
      ctx.quadraticCurveTo(hr * 1.6, -h * 0.34, hr * 2, -h * 0.22);
      ctx.quadraticCurveTo(hr * 1.4, -h * 0.16, hr * 0.4, -h * 0.24);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'santa': {
      // White beard rim peeking below the hat, red hat with a white pom.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, hy + hr * 0.45, hr * 0.85, 0.2, Math.PI - 0.2);
      ctx.fill();
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.moveTo(-hr, hy - hr * 0.2);
      ctx.quadraticCurveTo(0, hy - hr * 1.9, hr * 1.3, hy - hr * 0.9);
      ctx.lineTo(hr, hy - hr * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-hr, hy - hr * 0.35, hr * 2, hr * 0.35);
      ctx.beginPath();
      ctx.arc(hr * 1.3, hy - hr * 0.9, hr * 0.38, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'elf': {
      // Tall tipped cap with a bright pom at the tip.
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.moveTo(-hr, hy - hr * 0.1);
      ctx.quadraticCurveTo(-hr * 0.4, hy - hr * 2.2, hr * 0.9, hy - hr * 2.0);
      ctx.lineTo(hr, hy - hr * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = char.accent;
      ctx.beginPath();
      ctx.arc(hr * 0.9, hy - hr * 2.0, hr * 0.34, 0, Math.PI * 2);
      ctx.fill();
      // Pointed ear.
      ctx.fillStyle = '#f2d5b8';
      ctx.beginPath();
      ctx.moveTo(-hr, hy);
      ctx.lineTo(-hr * 1.7, hy - hr * 0.5);
      ctx.lineTo(-hr, hy - hr * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'reindeer': {
      // Forked antlers, two strokes each side, plus a brown crown.
      ctx.strokeStyle = '#e8d5b5';
      ctx.lineWidth = Math.max(1, hr * 0.28);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * hr * 0.4, hy - hr * 0.6);
        ctx.lineTo(side * hr * 0.9, hy - hr * 2.1);
        ctx.moveTo(side * hr * 0.65, hy - hr * 1.35);
        ctx.lineTo(side * hr * 1.35, hy - hr * 1.7);
        ctx.stroke();
      }
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.35, hr * 0.75, Math.PI, 0);
      ctx.fill();
      break;
    }
    case 'mrsclaus': {
      // White hair bun and a fur-trimmed pink hood.
      ctx.fillStyle = '#f5e6ee';
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.9, hr * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = char.color;
      ctx.lineWidth = Math.max(1, hr * 0.4);
      ctx.beginPath();
      ctx.arc(0, hy, hr * 0.95, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
    case 'snowperson': {
      // White head with a carrot tip showing past the shoulder, blue scarf.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9aa7c4';
      ctx.lineWidth = Math.max(1, hr * 0.15);
      ctx.stroke();
      ctx.fillStyle = '#e8842c';
      ctx.beginPath();
      ctx.moveTo(hr * 0.7, hy - hr * 0.1);
      ctx.lineTo(hr * 1.6, hy + hr * 0.15);
      ctx.lineTo(hr * 0.7, hy + hr * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = char.accent;
      ctx.lineWidth = Math.max(1, h * 0.035);
      ctx.beginPath();
      ctx.moveTo(-hr, hy + hr * 1.1);
      ctx.lineTo(hr, hy + hr * 1.1);
      ctx.stroke();
      break;
    }
    case 'gingerbread': {
      // Icing zigzag across the back and white button dots.
      ctx.strokeStyle = '#fff4e0';
      ctx.lineWidth = Math.max(1, h * 0.03);
      ctx.beginPath();
      ctx.moveTo(-w * 0.2, -h * 0.44);
      ctx.lineTo(-w * 0.07, -h * 0.36);
      ctx.lineTo(w * 0.07, -h * 0.44);
      ctx.lineTo(w * 0.2, -h * 0.36);
      ctx.stroke();
      ctx.fillStyle = '#fff4e0';
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.5, hr * 0.2, 0, Math.PI * 2);
      ctx.arc(-hr * 0.4, hy, hr * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}