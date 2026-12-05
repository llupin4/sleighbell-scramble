// Course card art for the course screen: the silhouette a player picks from,
// drawn from the very samples the race drives, so the card cannot drift from
// the course. Fitting and the stat copy are exported separately because a test
// can check them without a canvas.

import { Track, TRACKS, HALF_W, BANK, type Scenery } from '../game/track';
import { SLED, GRADE } from '../game/constants';

/** Height of the card strip reserved for the elevation profile. */
export const PROFILE_H = 22;

export interface ThumbFit {
  /** Uniform scale from logical track pixels to card pixels. */
  k: number;
  /** Translation applied before the scale, in card pixels. */
  ox: number;
  oy: number;
}

/**
 * Scale and offset that fit a course's whole footprint — groomed course plus
 * snow bank — inside a w×h card with `pad` pixels to spare. The bank counts
 * because the player drives to its edge.
 */
export function thumbFit(track: Track, w: number, h: number, pad = 7): ThumbFit {
  const off = HALF_W + BANK;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x - off);
    maxX = Math.max(maxX, p.x + off);
    minY = Math.min(minY, p.y - off);
    maxY = Math.max(maxY, p.y + off);
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  const k = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh);
  return { k, ox: (w - bw * k) / 2 - minX * k, oy: (h - bh * k) / 2 - minY * k };
}

/**
 * Tallest crest anywhere in the catalogue. Cards share this scale so a modest
 * hill on one course does not read as the tallest on another.
 */
export function cataloguePeak(): number {
  let peak = 1;
  for (const def of TRACKS) for (const p of def.elev ?? []) peak = Math.max(peak, p.h);
  return peak;
}

/** Seconds one lap takes at the sled's ceiling: the design's clean-lap figure. */
export function lapSeconds(track: Track): number {
  return track.length / SLED.topSpeed;
}

/** Landmark names beside the course, for the card's tag row. */
export function landmarkNames(track: Track): string[] {
  const names: Record<Scenery['kind'], string> = {
    pond: 'Millpond',
    tower: 'Clocktower',
    workshop: 'Workshop',
  };
  // Distinct kinds only: two ponds would read as a typo, not as scenery.
  const seen = new Set<Scenery['kind']>();
  const out: string[] = [];
  for (const s of track.scenery) {
    if (seen.has(s.kind)) continue;
    seen.add(s.kind);
    out.push(names[s.kind]);
  }
  return out;
}

/** Grade and cost thresholds at which the card escalates its relief word. The
 *  costs are shares of top speed, because that is what a climb takes away. */
const RELIEF = { flat: 0.005, rolling: 0.04, hilly: 0.11 };

/**
 * Elevation word for a course, priced the way the sled prices a climb: the
 * steepest grade the profile produces, run through the same gradeMult the sim
 * uses, so "Rolling" really does mean a few percent off top speed.
 */
export function reliefWord(track: Track): string {
  let climb = 0;
  for (let i = 0; i < track.samples.length; i += 4) {
    // A positive grade is a climb: gradeMult prices it below top speed.
    climb = Math.max(climb, track.gradeAt(track.samples[i].s));
  }
  if (climb < RELIEF.flat) return 'Flat';
  const cost = climb * GRADE.effect;
  if (cost < RELIEF.rolling) return 'Rolling';
  if (cost < RELIEF.hilly) return 'Hilly';
  return 'Steep';
}

/**
 * One course card: the ribbon as a silhouette, the start line as a bright
 * tick, any pond as ice, and the elevation profile along the bottom.
 */
export function drawCourseThumb(
  ctx: CanvasRenderingContext2D,
  track: Track,
  w: number,
  h: number,
): void {
  const artH = h - PROFILE_H;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#161c3a';
  ctx.fillRect(0, 0, w, artH);

  const { k, ox, oy } = thumbFit(track, w, artH);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(k, k);

  const s = track.samples;
  /**
   * Append one edge of the ribbon to the path already open. It must not call
   * beginPath(): a ring is two contours in ONE path, and evenodd only hollows
   * the middle when both are in it.
   */
  const edge = (off: number, side: 1 | -1): void => {
    for (let i = 0; i < s.length; i++) {
      const p = s[i];
      const x = p.x + p.nx * off * side;
      const y = p.y + p.ny * off * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // Pond first: the ribbon draws over it, as the ice sits under the banks.
  const pond = track.sceneryOf('pond');
  if (pond) {
    ctx.fillStyle = '#2f7d8c';
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Snow shoulder, then the groomed ribbon. Both are rings, so the middle of
  // the loop stays dark and the pond beside it stays visible.
  for (const [off, color] of [
    [HALF_W + BANK * 0.5, '#3b4470'],
    [HALF_W, '#cfd8f5'],
  ] as Array<[number, string]>) {
    ctx.beginPath();
    edge(off, 1);
    edge(off, -1);
    ctx.fillStyle = color;
    ctx.fill('evenodd');
  }

  // Centreline, so a tight corner reads as a tight corner at card size.
  ctx.strokeStyle = 'rgba(22, 28, 58, 0.55)';
  ctx.lineWidth = 1.5 / k;
  ctx.setLineDash([6 / k, 8 / k]);
  ctx.beginPath();
  s.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish tick across the ribbon.
  const g = track.gates[0];
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3 / k;
  ctx.beginPath();
  ctx.moveTo(g.a.x, g.a.y);
  ctx.lineTo(g.b.x, g.b.y);
  ctx.stroke();
  ctx.restore();

  drawProfile(ctx, track, 0, artH, w, PROFILE_H);
}

/**
 * The elevation profile as a filled ridge along the bottom of the card, from
 * the same heights the terrain mesh reads. Shared scale across courses, so a
 * flat course really is a flat line.
 */
function drawProfile(
  ctx: CanvasRenderingContext2D,
  track: Track,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const peak = cataloguePeak();
  const base = y + h - 3;
  /** Room for the tallest crest, inside the 3px margins above and below. */
  const rise = h - 7;
  ctx.fillStyle = '#101430';
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x, base);
  const n = track.heights.length;
  const stride = Math.max(1, Math.floor(n / 120));
  for (let i = 0; i < n; i += stride) {
    ctx.lineTo(x + (i / (n - 1)) * w, base - (track.heights[i] / peak) * rise);
  }
  ctx.lineTo(x + w, base);
  ctx.closePath();
  ctx.fillStyle = '#3b4470';
  ctx.fill();
  ctx.strokeStyle = '#8fa0e8';
  ctx.lineWidth = 1;
  ctx.stroke();
}