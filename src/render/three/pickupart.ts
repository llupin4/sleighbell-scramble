// 2D pickup art: the peppermint coin and the mystery present are drawn as
// flat projections, the same way the racers are illustrated 2D frames on
// billboards. The canvas builders return null headlessly so the course graph
// still builds in tests; the renderer swaps in the texture when a DOM exists.

export type PickupKind = 'candy' | 'present';

/** Canvas pixel size for the pickup art; the plane scales it to world units. */
export const PICKUP_PX = 64;

/**
 * Peppermint coin, front view: white disc, red rim, three rotated red
 * stripe bars and a small sheen. Drawn centred on (0,0) inside a size×size
 * box scaled by the caller.
 */
export function drawPeppermint2D(ctx: CanvasRenderingContext2D, px: number): void {
  const r = px * 0.46;
  ctx.save();
  ctx.translate(px / 2, px / 2);
  // Disc.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  // Rim ring.
  ctx.strokeStyle = '#d63c3c';
  ctx.lineWidth = px * 0.09;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  // Three stripe bars at 60 degrees. Half-lengths stay inside the disc
  // radius, so no clip is needed (and the headless stub ctx has none).
  ctx.fillStyle = '#d63c3c';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.fillRect(-r * 0.82, -px * 0.07, r * 1.64, px * 0.14);
    ctx.restore();
  }
  // Sheen.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.35, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Mystery present, front view: red box, gold cross ribbon, two bow loops.
 * Drawn sitting on the bottom edge of the size×size box.
 */
export function drawPresent2D(ctx: CanvasRenderingContext2D, px: number): void {
  const w = px * 0.78;
  const h = px * 0.62;
  const x0 = (px - w) / 2;
  const y0 = px - h - px * 0.06;
  ctx.save();
  // Box with a slightly darker lid band.
  ctx.fillStyle = '#d64545';
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = '#b93a3a';
  ctx.fillRect(x0, y0, w, h * 0.18);
  // Cross ribbon.
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(px / 2 - px * 0.07, y0, px * 0.14, h);
  ctx.fillRect(x0, y0 + h * 0.42, w, px * 0.12);
  // Bow: two loops and a knot.
  ctx.beginPath();
  ctx.ellipse(px / 2 - px * 0.12, y0 - px * 0.02, px * 0.11, px * 0.07, -0.5, 0, Math.PI * 2);
  ctx.ellipse(px / 2 + px * 0.12, y0 - px * 0.02, px * 0.11, px * 0.07, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b558';
  ctx.beginPath();
  ctx.arc(px / 2, y0, px * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw either pickup kind onto a fresh canvas; null without a DOM. */
export function makePickupCanvas(kind: PickupKind): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = PICKUP_PX;
  canvas.height = PICKUP_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (kind === 'candy') drawPeppermint2D(ctx, PICKUP_PX);
  else drawPresent2D(ctx, PICKUP_PX);
  return canvas;
}