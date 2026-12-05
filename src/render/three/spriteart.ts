// Illustrated racer sprites for the 3D renderer: rider and sled drawn
// together on a transparent background with dark plum outlines and two-tone
// shading. One small set of directional frames per character — rear, front,
// left-side and right-side — generated once from the existing 2D painters
// (drawSledRear / drawSledSprite) so the roster identities carry over from
// the Canvas 2D renderer. Browser-only: needs a 2D canvas.

import type { Character } from '../../game/roster';
import { drawSledRear } from '../sprites3d';
import { drawSledSprite } from '../scene';

export type FrameName = 'rear' | 'front' | 'sideL' | 'sideR';

/** Sprite canvas is square; the sled sits on the bottom edge (ground contact). */
export const SPRITE_PX = 96;

const PLUM = '#3a2440'; // dark plum outline for every silhouette

function newCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = SPRITE_PX;
  c.height = SPRITE_PX;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/** Front view: the rider faces the camera. Identification lives on the head. */
function drawSledFront(
  ctx: CanvasRenderingContext2D,
  char: Character,
  h: number,
): void {
  const w = h * 0.62;
  ctx.lineCap = 'round';

  // Runners peek out at the sides, tips toward the viewer.
  ctx.strokeStyle = '#5d6577';
  ctx.lineWidth = Math.max(1, h * 0.045);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.36, 0);
    ctx.lineTo(side * w * 0.36, -h * 0.06);
    ctx.stroke();
  }

  // Deck front edge.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-w * 0.34, -h * 0.22, w * 0.68, h * 0.1);
  ctx.fillStyle = '#a06a3d';
  ctx.fillRect(-w * 0.34, -h * 0.22, w * 0.68, h * 0.03);

  // Scarf across the chest.
  ctx.strokeStyle = char.accent;
  ctx.lineWidth = Math.max(1, h * 0.05);
  ctx.beginPath();
  ctx.moveTo(-w * 0.26, -h * 0.46);
  ctx.quadraticCurveTo(0, -h * 0.4, w * 0.26, -h * 0.46);
  ctx.stroke();

  // Rider front.
  ctx.fillStyle = char.color;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.36, w * 0.3, h * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PLUM;
  ctx.lineWidth = Math.max(1, h * 0.022);
  ctx.stroke();

  // Face.
  const hy = -h * 0.62;
  const hr = h * 0.11;
  ctx.fillStyle = '#f2d5b8';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PLUM;
  ctx.stroke();
  // Eyes.
  ctx.fillStyle = '#2a2033';
  ctx.beginPath();
  ctx.arc(-hr * 0.38, hy - hr * 0.1, hr * 0.12, 0, Math.PI * 2);
  ctx.arc(hr * 0.38, hy - hr * 0.1, hr * 0.12, 0, Math.PI * 2);
  ctx.fill();

  switch (char.kind) {
    case 'axolotl': {
      // Pink face, gill fronds fanning both sides, wide axolotl smile.
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PLUM;
      ctx.lineWidth = Math.max(1, h * 0.022);
      ctx.stroke();
      // Gill fronds as leaf shapes fanning out at both sides.
      ctx.fillStyle = char.accent;
      for (const side of [-1, 1]) {
        for (const dy of [-0.55, 0.05, 0.65]) {
          ctx.beginPath();
          ctx.moveTo(side * hr * 0.7, hy + dy * hr * 0.8);
          ctx.quadraticCurveTo(
            side * hr * 1.5, hy + dy * hr * 1.4 - hr * 0.35,
            side * hr * 1.9, hy + dy * hr * 2.1,
          );
          ctx.quadraticCurveTo(
            side * hr * 1.3, hy + dy * hr * 1.5 + hr * 0.3,
            side * hr * 0.7, hy + dy * hr * 0.8 + hr * 0.35,
          );
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = '#2a2033';
      ctx.beginPath();
      ctx.arc(-hr * 0.4, hy - hr * 0.15, hr * 0.13, 0, Math.PI * 2);
      ctx.arc(hr * 0.4, hy - hr * 0.15, hr * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a2033';
      ctx.lineWidth = Math.max(1, h * 0.018);
      ctx.beginPath();
      ctx.arc(0, hy + hr * 0.15, hr * 0.5, 0.3, Math.PI - 0.3);
      ctx.stroke();
      break;
    }
    case 'santa': {
      // Full beard framing the face, soft red hat with white brim and pom.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, hy + hr * 0.5, hr * 0.9, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.moveTo(-hr * 1.1, hy - hr * 0.3);
      ctx.quadraticCurveTo(0, hy - hr * 2.1, hr * 1.1, hy - hr * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PLUM;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-hr * 1.1, hy - hr * 0.5, hr * 2.2, hr * 0.34);
      ctx.beginPath();
      ctx.arc(0, hy - hr * 2.05, hr * 0.36, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'elf': {
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.moveTo(-hr * 1.05, hy - hr * 0.25);
      ctx.quadraticCurveTo(hr * 0.3, hy - hr * 2.4, hr * 1.2, hy - hr * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PLUM;
      ctx.stroke();
      ctx.fillStyle = char.accent;
      ctx.beginPath();
      ctx.arc(hr * 1.2, hy - hr * 0.5, hr * 0.32, 0, Math.PI * 2);
      ctx.fill();
      // Pointed ears.
      ctx.fillStyle = '#f2d5b8';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * hr * 0.9, hy);
        ctx.lineTo(side * hr * 1.6, hy - hr * 0.5);
        ctx.lineTo(side * hr * 0.9, hy - hr * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'reindeer': {
      // Forked antlers and goggles: Juniper reads head-on.
      ctx.strokeStyle = '#e8d5b5';
      ctx.lineWidth = Math.max(1, hr * 0.26);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * hr * 0.4, hy - hr * 0.6);
        ctx.lineTo(side * hr * 0.95, hy - hr * 2.1);
        ctx.moveTo(side * hr * 0.68, hy - hr * 1.35);
        ctx.lineTo(side * hr * 1.4, hy - hr * 1.7);
        ctx.stroke();
      }
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.4, hr * 0.72, Math.PI, 0);
      ctx.fill();
      // Goggle strap and lenses.
      ctx.strokeStyle = '#41d6ff';
      ctx.lineWidth = Math.max(1, hr * 0.16);
      ctx.beginPath();
      ctx.moveTo(-hr, hy - hr * 0.25);
      ctx.lineTo(hr, hy - hr * 0.25);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = 'rgba(65, 214, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(side * hr * 0.42, hy - hr * 0.25, hr * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PLUM;
        ctx.lineWidth = Math.max(1, hr * 0.1);
        ctx.stroke();
      }
      break;
    }
    case 'mrsclaus': {
      ctx.fillStyle = '#f5e6ee';
      ctx.beginPath();
      ctx.arc(0, hy - hr * 1.15, hr * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = char.color;
      ctx.lineWidth = Math.max(1, hr * 0.4);
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.1, hr * 1.0, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      break;
    }
    case 'snowperson': {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9aa7c4';
      ctx.lineWidth = Math.max(1, hr * 0.14);
      ctx.stroke();
      // Carrot pointing at the viewer's left.
      ctx.fillStyle = '#e8842c';
      ctx.beginPath();
      ctx.moveTo(-hr * 0.5, hy + hr * 0.05);
      ctx.lineTo(-hr * 1.7, hy + hr * 0.2);
      ctx.lineTo(-hr * 0.5, hy + hr * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = char.accent;
      ctx.lineWidth = Math.max(1, h * 0.035);
      ctx.beginPath();
      ctx.moveTo(-hr, hy + hr * 1.15);
      ctx.lineTo(hr, hy + hr * 1.15);
      ctx.stroke();
      break;
    }
    case 'gingerbread': {
      ctx.fillStyle = char.color;
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      // Icing zigzag crown and buttons.
      ctx.strokeStyle = '#fff4e0';
      ctx.lineWidth = Math.max(1, h * 0.028);
      ctx.beginPath();
      ctx.moveTo(-hr, hy - hr * 0.7);
      ctx.lineTo(-hr * 0.4, hy - hr * 1.1);
      ctx.lineTo(0, hy - hr * 0.7);
      ctx.lineTo(hr * 0.4, hy - hr * 1.1);
      ctx.lineTo(hr, hy - hr * 0.7);
      ctx.stroke();
      ctx.fillStyle = '#fff4e0';
      ctx.beginPath();
      ctx.arc(0, -h * 0.3, hr * 0.18, 0, Math.PI * 2);
      ctx.arc(0, -h * 0.42, hr * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

/** One character's four directional frames, ground-anchored, transparent. */
export function makeCharacterSprites(char: Character): Record<FrameName, HTMLCanvasElement> {
  const h = SPRITE_PX * 0.82;
  const baseY = SPRITE_PX - 4; // runner contact line
  const cx = SPRITE_PX / 2;

  const rearC = newCanvas();
  rearC[1].save();
  rearC[1].translate(cx, baseY);
  drawSledRear(rearC[1], char, { h, wave: 0.8, scarf: 0.5 });
  rearC[1].restore();

  const frontC = newCanvas();
  frontC[1].save();
  frontC[1].translate(cx, baseY);
  drawSledFront(frontC[1], char, h);
  frontC[1].restore();

  // Side frames: the existing top-down profile painter reads as a side view
  // at scale; mirror it for the other direction (the sled is near-symmetric,
  // only the scarf stream and hat droop are directional).
  const sideScale = (SPRITE_PX * 0.8) / 20; // drawSledSprite spans ~±10 units
  const side = (flip: boolean) => {
    const [c, ctx] = newCanvas();
    ctx.save();
    ctx.translate(cx, baseY - h * 0.32);
    if (flip) ctx.scale(-1, 1);
    ctx.scale(sideScale, sideScale);
    drawSledSprite(ctx, char, { speed01: 0.7, scarfWave: 1.1 });
    ctx.restore();
    return c;
  };

  return {
    rear: rearC[0],
    front: frontC[0],
    // Facing +x in sprite space is "traveling right" on screen = sideR.
    sideR: side(false),
    sideL: side(true),
  };
}
