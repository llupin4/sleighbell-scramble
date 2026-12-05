// One chase-camera viewport: projects the track edges ahead of a focused
// racer as short road segments, then draws pickups, scenery and sleds
// through the same camera, far to near. Sparse midnight palette, flat
// colors, no gradients — art a few shapes can sell.

import { Track, VIEW_W, VIEW_H } from '../game/track';
import { SLED } from '../game/constants';
import type { Sim, Racer } from '../game/sim';
import { characterById } from '../game/roster';
import { ChaseCam, CHASE, ROAD_EDGES, shortestAngleDiff, type Projected } from './chase';
import {
  makeTrees, drawTree, drawClocktower, drawWorkshop,
  drawPickup, drawPuffCloud, drawRacer3d, type TreeSpot,
} from './chaseworld';
import { drawSledRear } from './sprites3d';

/** World anchors of the two landmarks, used only for projection. */
const TOWER_BASE = { x: 599, y: 118 };
// The workshop sits further off the course than the overhead scene did:
// at chase distances a 1:1 building size reads as a wall across the road.
const WORKSHOP_BASE = { x: 300, y: 62 };

interface Sprite {
  fwd: number;
  draw: () => void;
}

/**
 * Interpolated copy of a racer for rendering. The sim advances in discrete
 * 1/60 s steps; without this the sled would render on step boundaries and
 * judder against the smoothly-moving camera. alpha is the accumulator
 * residual (0..1); recovery teleports pin prev = current, so they never smear.
 */
function interp(r: Racer, alpha: number): Racer {
  if (alpha >= 1) return r;
  return {
    ...r,
    x: r.prevX + (r.x - r.prevX) * alpha,
    y: r.prevY + (r.y - r.prevY) * alpha,
    heading: r.prevHeading + shortestAngleDiff(r.prevHeading, r.heading) * alpha,
  };
}

function ordinal(n: number): string {
  const s = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${s}`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const P_COLORS = ['#ffd23f', '#41d6ff'];

export class ChaseView {
  private cam = new ChaseCam(VIEW_W, VIEW_H);
  private trees: TreeSpot[];
  private lastSim: Sim | null = null;

  constructor(private track: Track, private vw: number, private vh: number) {
    this.trees = makeTrees(track);
  }

  resize(vw: number, vh: number): void {
    this.vw = vw;
    this.vh = vh;
    this.cam.resize(vw, vh);
  }

  draw(ctx: CanvasRenderingContext2D, sim: Sim, rawFocus: Racer, now: number, dt: number, alpha = 1): void {
    if (sim !== this.lastSim) {
      // New race: re-seed the camera instead of gliding from the old one.
      this.lastSim = sim;
      this.cam.resize(this.vw, this.vh);
      this.cam.update(this.track, rawFocus, 0);
    }
    const focus = interp(rawFocus, alpha);
    this.cam.update(this.track, focus, dt);

    this.drawBackdrop(ctx);
    this.drawPond(ctx);
    this.drawRoad(ctx, now);
    this.drawSprites(ctx, sim, focus, now, alpha);
    this.drawFocus(ctx, sim, focus, now);
    this.drawHud(ctx, sim, focus);
  }

  // ---- backdrop ----------------------------------------------------------

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const hz = this.cam.horizonY;
    ctx.fillStyle = '#0d1128';
    ctx.fillRect(0, 0, this.vw, hz);
    // Fixed star field (deterministic, anchored to the viewport).
    ctx.fillStyle = 'rgba(242, 244, 255, 0.8)';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97 + 31) % 1000) / 1000 * this.vw;
      const y = ((i * 61 + 17) % 1000) / 1000 * hz * 0.85;
      ctx.fillRect(x, y, 1, 1);
    }
    // Lavender snow field below the horizon.
    ctx.fillStyle = '#ded8f0';
    ctx.fillRect(0, hz, this.vw, this.vh - hz);
  }

  private drawPond(ctx: CanvasRenderingContext2D): void {
    const p = this.track.pond;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const pr = this.cam.project(this.track, p.cx + Math.cos(a) * p.rx, p.cy + Math.sin(a) * p.ry);
      if (pr) pts.push({ x: pr.x, y: pr.y });
    }
    if (pts.length < 6) return; // mostly behind the camera this frame
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = '#2f7d8c'; // one flat teal shape
    ctx.fill();
    ctx.strokeStyle = 'rgba(165, 201, 232, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ---- road ----------------------------------------------------------------

  private drawRoad(ctx: CanvasRenderingContext2D, now: number): void {
    const t = this.track;
    const L = t.length;
    const { s0, s1, lat: stripLat } = t.boostStrip;
    const span = ((s1 - s0) % L + L) % L;
    const edgeL: Array<Projected | null> = [];
    const edgeR: Array<Projected | null> = [];

    interface Cross {
      bankL: Projected | null; bankR: Projected | null;
      cL: Projected | null; cR: Projected | null;
      ws: number; d: number;
    }
    const crosses: Cross[] = [];
    for (let d = CHASE.drawDist; d >= CHASE.near; d -= CHASE.roadStep) {
      // frameAt (not sampleAt): the rings must glide with the camera,
      // not snap to the ~2px centreline sample grid.
      const sm = t.frameAt(this.cam.state.s + d);
      const ws = ((this.cam.state.s + d) % L + L) % L;
      const at = (lat: number) =>
        this.cam.project(t, sm.x + sm.nx * lat, sm.y + sm.ny * lat);
      crosses.push({
        bankL: at(-ROAD_EDGES.bank), bankR: at(ROAD_EDGES.bank),
        cL: at(-ROAD_EDGES.course), cR: at(ROAD_EDGES.course),
        ws, d,
      });
    }

    // Far to near.
    for (let i = crosses.length - 1; i > 0; i--) {
      const a = crosses[i];     // far ring
      const b = crosses[i - 1]; // near ring
      const ws = a.ws;
      const stripe = Math.floor(ws / 22) % 2 === 0;
      const quad = (p1: Projected | null, p2: Projected | null, p3: Projected | null, p4: Projected | null, fill: string) => {
        if (!p1 || !p2 || !p3 || !p4) return;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      // Snow banks: alternating patches sell speed.
      const bankFill = Math.floor(ws / 46) % 2 === 0 ? '#e9edf8' : '#cbc4e9';
      quad(a.bankL, a.cL, b.cL, b.bankL, bankFill);
      quad(a.cR, a.bankR, b.bankR, b.cR, bankFill);

      const startLine = ws < 5;
      if (startLine) {
        // Checkered finish seam: two half-course quads alternating per ring.
        const midA = this.cam.projectAhead(t, a.d, 0);
        const midB = this.cam.projectAhead(t, b.d, 0);
        const dark = Math.floor(ws / 2.5) % 2 === 0;
        const c1 = dark ? '#2a2f45' : '#f2f4ff';
        const c2 = dark ? '#f2f4ff' : '#2a2f45';
        quad(a.cL, midA, midB, b.cL, c1);
        quad(midA, a.cR, b.cR, midB, c2);
      } else {
        quad(a.cL, a.cR, b.cR, b.cL, stripe ? '#f7f9ff' : '#eef1fb');
      }

      // Chevron boost strip on the inside line: flashing cyan over lavender.
      const d0 = ((ws - s0) % L + L) % L;
      if (d0 <= span) {
        const alpha = 0.55 + 0.45 * Math.sin(now * 8);
        const inL = stripLat - 11;
        const inR = stripLat + 11;
        quad(
          this.cam.projectAhead(t, a.d, inL), this.cam.projectAhead(t, a.d, inR),
          this.cam.projectAhead(t, b.d, inR), this.cam.projectAhead(t, b.d, inL),
          `rgba(64, 224, 240, ${alpha.toFixed(2)})`,
        );
      }

      // Sector gates: a faint line across the course.
      for (let g = 1; g < t.gates.length; g++) {
        if (Math.abs(t.delta(ws, t.gates[g].s)) < CHASE.roadStep) {
          quad(
            a.cL, a.cR, b.cR, b.cL, 'rgba(150, 140, 200, 0.35)',
          );
        }
      }

      edgeL.push(a.cL);
      edgeR.push(a.cR);
    }

    // Course edge lines, broken wherever the near plane clips.
    ctx.strokeStyle = '#a9b3d8';
    ctx.lineWidth = 1;
    for (const edge of [edgeL, edgeR]) {
      ctx.beginPath();
      let drawing = false;
      for (const p of edge) {
        if (!p) { drawing = false; continue; }
        if (!drawing) { ctx.moveTo(p.x, p.y); drawing = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }

  // ---- sprites ---------------------------------------------------------------

  private drawSprites(ctx: CanvasRenderingContext2D, sim: Sim, focus: Racer, now: number, alpha: number): void {
    const t = this.track;
    const list: Sprite[] = [];
    const at = (s: number, lat: number, fn: (p: Projected) => void) => {
      const sm = t.frameAt(s);
      const p = this.cam.project(t, sm.x + sm.nx * lat, sm.y + sm.ny * lat);
      if (p) list.push({ fwd: p.fwd, draw: () => fn(p) });
    };

    for (const tr of this.trees) at(tr.s, tr.lat, (p) => drawTree(ctx, tr, p));
    {
      const p = this.cam.project(t, TOWER_BASE.x, TOWER_BASE.y);
      if (p) list.push({ fwd: p.fwd, draw: () => drawClocktower(ctx, p) });
      const w = this.cam.project(t, WORKSHOP_BASE.x, WORKSHOP_BASE.y);
      if (w) list.push({ fwd: w.fwd, draw: () => drawWorkshop(ctx, w) });
    }
    for (const spot of sim.spots) {
      if (spot.respawnAt >= 0) continue;
      const p = this.cam.project(t, spot.x, spot.y);
      if (p) list.push({ fwd: p.fwd, draw: () => drawPickup(ctx, spot.kind, p, now, spot.x) });
    }
    for (const puff of sim.puffs) {
      const p = this.cam.project(t, puff.x, puff.y);
      if (p) list.push({ fwd: p.fwd, draw: () => drawPuffCloud(ctx, p, sim.time - puff.bornAt) });
    }
    for (const r of sim.racers) {
      if (r.id === focus.id) continue;
      const rr = interp(r, alpha);
      const p = this.cam.project(t, rr.x, rr.y);
      if (p) list.push({ fwd: p.fwd, draw: () => drawRacer3d(ctx, rr, sim, p, now) });
    }

    list.sort((a, b) => b.fwd - a.fwd); // far to near
    for (const s of list) s.draw();
  }

  // ---- focused sled ----------------------------------------------------------

  private drawFocus(ctx: CanvasRenderingContext2D, sim: Sim, r: Racer, now: number): void {
    const p = this.cam.project(this.track, r.x, r.y);
    const char = characterById(r.character);
    if (!p) {
      // Should not happen (the camera trails the racer), but never drop the
      // player's own sled: pin it to the bottom centre.
      ctx.save();
      ctx.translate(this.vw / 2, this.vh - 6);
      drawFocusSprite(ctx, char, this.vh * 0.2, 0, now, r, sim, 1);
      ctx.restore();
      return;
    }
    const drift = shortestAngleDiff(this.cam.state.yaw, r.heading);
    ctx.save();
    ctx.translate(p.x, p.y);
    drawFocusSprite(ctx, char, 14 * p.k, Math.max(-0.5, Math.min(0.5, drift)), now, r, sim, p.k);
    ctx.restore();
  }

  // ---- HUD ---------------------------------------------------------------------

  private drawHud(ctx: CanvasRenderingContext2D, sim: Sim, focus: Racer): void {
    const color = P_COLORS[focus.slot] ?? P_COLORS[0];
    ctx.fillStyle = 'rgba(20, 26, 53, 0.85)';
    ctx.fillRect(0, 0, this.vw, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 29, this.vw, 1);

    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.fillText(`P${focus.slot + 1}`, 8, 12);
    ctx.fillStyle = '#f2f4ff';
    ctx.fillText(characterById(focus.character).name.split(' ')[0].toUpperCase(), 8, 24);

    const urgent = sim.timeLeft <= 10 && sim.phase === 'racing';
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = urgent ? '#ff6b6b' : '#f2f4ff';
    ctx.fillText(formatClock(sim.timeLeft), this.vw / 2, 13);
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`${ordinal(focus.place)}  LAP ${Math.min(focus.laps + 1, 99)}`, this.vw / 2, 25);

    // Candy dots, right side.
    const dotR = 2.6;
    const x0 = this.vw - 8 - 5 * 7;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(x0 + i * 7, 10, dotR, 0, Math.PI * 2);
      if (i < focus.candy) {
        ctx.fillStyle = '#ff6b81';
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(242,244,255,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    // Held item box.
    const ix = this.vw - 20;
    ctx.strokeStyle = 'rgba(242,244,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ix + 0.5, 16.5, 12, 11);
    if (focus.item === 'puff') {
      ctx.fillStyle = '#eef3fb';
      ctx.beginPath();
      ctx.arc(ix + 4, 23, 2.2, 0, Math.PI * 2);
      ctx.arc(ix + 8, 22, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (focus.item === 'shield') {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(ix + 6, 21, 3, Math.PI, 0);
      ctx.lineTo(ix + 9, 24);
      ctx.lineTo(ix + 3, 24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.textAlign = 'left';
  }
}

/** The player's own sled: bigger, leaning into drift, with plumes and skid. */
function drawFocusSprite(
  ctx: CanvasRenderingContext2D,
  char: ReturnType<typeof characterById>,
  h: number,
  lean: number,
  now: number,
  r: Racer,
  sim: Sim,
  k: number,
): void {
  const speed = Math.hypot(r.vx, r.vy);
  const speed01 = Math.min(1, speed / SLED.topSpeed);

  // Snow plumes behind the runners at speed.
  if (speed01 > 0.55) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const back = h * 0.16;
    ctx.beginPath();
    ctx.arc(-h * 0.3 + Math.sin(now * 20) * 2, -back, h * 0.09, 0, Math.PI * 2);
    ctx.arc(h * 0.3 + Math.cos(now * 17) * 2, -back, h * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  // Short sideways skid marks when leaning hard.
  if (Math.abs(lean) > 0.3) {
    ctx.strokeStyle = 'rgba(169, 179, 216, 0.8)';
    ctx.lineWidth = Math.max(1, k);
    ctx.beginPath();
    ctx.moveTo(-h * 0.25, 0);
    ctx.lineTo(-h * 0.25 - lean * h * 0.5, h * 0.22);
    ctx.moveTo(h * 0.25, 0);
    ctx.lineTo(h * 0.25 - lean * h * 0.5, h * 0.22);
    ctx.stroke();
  }
  // Boost glow.
  if (sim.time < r.boostUntil) {
    ctx.fillStyle = 'rgba(255, 176, 32, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, h * 0.55, h * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (sim.time < r.slowUntil) {
    ctx.fillStyle = 'rgba(120, 160, 230, 0.3)';
    ctx.beginPath();
    ctx.arc(0, -h * 0.4, h * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSledRear(ctx, char, { h, lean, wave: now * 6, scarf: 0.3 + speed01 * 0.5 });

  if (sim.time < r.shieldUntil) {
    const pulse = 0.7 + Math.sin(now * 8) * 0.3;
    ctx.strokeStyle = `rgba(255, 210, 63, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -h * 0.42, h * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // P-slot pennant so the player finds their own sled instantly. Mounted on
  // the sled's stern so it rides with the deck instead of floating beside it.
  const color = P_COLORS[r.slot] ?? P_COLORS[0];
  // Deck spans ±h*0.62*0.34; mount just inside the right edge.
  const px = h * 0.19;
  const base = -h * 0.22; // deck top
  const tipY = -h * 1.02;
  ctx.strokeStyle = '#3a3f55';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, base);
  ctx.lineTo(px, tipY);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(px, tipY);
  ctx.lineTo(px + h * 0.3 + Math.sin(now * 5) * 1, tipY + h * 0.08);
  ctx.lineTo(px, tipY + h * 0.16);
  ctx.closePath();
  ctx.fill();
}