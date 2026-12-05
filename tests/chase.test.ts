// Chase-camera tests: projection geometry, camera smoothing across the lap
// wrap and recovery, a recorded draw of the pond corner, and headless drives
// of both pond lines (wide candy pass, tight boost-strip pass).

import { describe, it, expect } from 'vitest';
import { Track, HALF_W } from '../src/game/track';
import { NO_INPUT, type StepInput, type Racer } from '../src/game/sim';
import { SIM } from '../src/game/constants';
import { ChaseCam, shortestAngleDiff } from '../src/render/chase';
import { ChaseView } from '../src/render/chaseview';
import { makeSim } from './helpers';

const track = new Track();

// ---- stub canvas -----------------------------------------------------------

/**
 * A recording CanvasRenderingContext2D stub: every call is logged and every
 * numeric argument must be finite, which catches projection NaNs that a real
 * canvas would silently swallow.
 */
function makeStubCtx() {
  const calls: Array<{ op: string; args: number[]; style?: string }> = [];
  let bad = 0;
  const check = (op: string, args: number[]) => {
    for (const a of args) if (!Number.isFinite(a)) bad++;
    calls.push({ op, args });
  };
  const ctx = {
    calls,
    get badArgs() { return bad; },
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', lineCap: '',
    save() { calls.push({ op: 'save', args: [] }); },
    restore() { calls.push({ op: 'restore', args: [] }); },
    translate(x: number, y: number) { check('translate', [x, y]); },
    rotate(a: number) { check('rotate', [a]); },
    scale(x: number, y: number) { check('scale', [x, y]); },
    beginPath() { calls.push({ op: 'beginPath', args: [] }); },
    closePath() { calls.push({ op: 'closePath', args: [] }); },
    moveTo(x: number, y: number) { check('moveTo', [x, y]); },
    lineTo(x: number, y: number) { check('lineTo', [x, y]); },
    quadraticCurveTo(a: number, b: number, c: number, d: number) { check('quadraticCurveTo', [a, b, c, d]); },
    arc(x: number, y: number, r: number) { check('arc', [x, y, r]); },
    ellipse(x: number, y: number, rx: number, ry: number) { check('ellipse', [x, y, rx, ry]); },
    fill() { calls.push({ op: 'fill', args: [], style: String(this.fillStyle) }); },
    stroke() { calls.push({ op: 'stroke', args: [], style: String(this.strokeStyle) }); },
    fillRect(x: number, y: number, w: number, h: number) { check('fillRect', [x, y, w, h]); },
    strokeRect(x: number, y: number, w: number, h: number) { check('strokeRect', [x, y, w, h]); },
    fillText(t: string, x: number, y: number) { check('fillText', [x, y]); calls.push({ op: 'fillText', args: [], style: t }); },
    setLineDash(_d: number[]) { calls.push({ op: 'setLineDash', args: [] }); },
  };
  return ctx as unknown as CanvasRenderingContext2D & {
    calls: typeof calls;
    badArgs: number;
  };
}

function placeRacer(r: Racer, s: number, lat = 0): void {
  const sm = track.sampleAt(s);
  r.x = sm.x + sm.nx * lat;
  r.y = sm.y + sm.ny * lat;
  r.heading = Math.atan2(sm.ty, sm.tx);
  r.vx = sm.tx * 40;
  r.vy = sm.ty * 40;
}

// ---- projection --------------------------------------------------------------

describe('chase projection', () => {
  it('projects a point straight ahead to the centre, scaling with distance', () => {
    const cam = new ChaseCam(640, 360);
    // Stand on the lower straight; the tangent there defines yaw.
    const sm = track.sampleAt(100);
    cam.update(track, { x: sm.x, y: sm.y }, 0);
    const near = cam.project(track, sm.x + sm.tx * 60, sm.y + sm.ty * 60)!;
    const far = cam.project(track, sm.x + sm.tx * 240, sm.y + sm.ty * 240)!;
    // The spline bends slightly within 60–240 px, so allow a few pixels
    // either side of centre rather than an exact hit.
    expect(Math.abs(near.x - 320)).toBeLessThan(6);
    expect(Math.abs(far.x - 320)).toBeLessThan(6);
    expect(near.y).toBeGreaterThan(far.y); // nearer points sit lower on screen
    expect(near.y).toBeGreaterThan(cam.horizonY);
    expect(far.y).toBeGreaterThan(cam.horizonY);
    expect(near.k).toBeGreaterThan(far.k);
  });

  it('rejects points behind the near plane', () => {
    const cam = new ChaseCam(640, 360);
    const sm = track.sampleAt(100);
    cam.update(track, { x: sm.x, y: sm.y }, 0);
    expect(cam.project(track, sm.x - sm.tx * 50, sm.y - sm.ty * 50)).toBeNull();
  });

  it('shortestAngleDiff wraps through ±PI', () => {
    expect(shortestAngleDiff(3.0, -3.0)).toBeCloseTo(0.283, 2);
    expect(shortestAngleDiff(-3.0, 3.0)).toBeCloseTo(-0.283, 2);
  });
});

// ---- camera smoothing ----------------------------------------------------------

describe('chase camera state', () => {
  it('survives the lap wrap without snapping or producing NaN', () => {
    const cam = new ChaseCam(640, 360);
    const r = { x: 0, y: 0 };
    // Drive the arc position across s=0 in small steps, as the sim would.
    let s = track.length - 40;
    let snapped = 0;
    for (let i = 0; i < 200; i++) {
      s = (s + 2) % track.length;
      const sm = track.sampleAt(s);
      r.x = sm.x;
      r.y = sm.y;
      if (cam.update(track, r, SIM.dt)) snapped++;
    }
    expect(snapped).toBe(1); // only the initial seed snaps; the wrap does not
    expect(Number.isFinite(cam.state.yaw)).toBe(true);
    const p = cam.projectAhead(track, 100, 0);
    expect(p).not.toBeNull();
    expect(Number.isFinite(p!.x) && Number.isFinite(p!.y)).toBe(true);
  });

  it('snaps (no glide) after a recovery teleport', () => {
    const cam = new ChaseCam(640, 360);
    const r = { x: 0, y: 0 };
    let sm = track.sampleAt(300);
    r.x = sm.x; r.y = sm.y;
    cam.update(track, r, SIM.dt);
    // Teleport far along the loop, like recover() does.
    sm = track.sampleAt(800);
    r.x = sm.x; r.y = sm.y;
    const snapped = cam.update(track, r, SIM.dt);
    expect(snapped).toBe(true);
    expect(cam.state.lat).toBeCloseTo(0, 5);
  });

  it('advances the camera arc smoothly, not in sample-grid jumps', () => {
    // Regression: project() snaps to the ~2px centreline sample grid, which
    // made the camera crawl-then-lurch (visible as world flicker) while the
    // interpolated sled glided. target() must use the fine projection.
    const cam = new ChaseCam(640, 360);
    const r = { x: 0, y: 0 };
    const p0 = track.frameAt(100);
    r.x = p0.x; r.y = p0.y;
    cam.update(track, r, 0);
    const step = 0.9; // roughly one frame of sled travel at 60 fps
    const deltas: number[] = [];
    let prev = cam.state.s;
    for (let i = 0; i < 30; i++) {
      // frameAt (not sampleAt) keeps the test positions off the sample grid.
      const p = track.frameAt(100 + step * (i + 1));
      r.x = p.x; r.y = p.y;
      cam.update(track, r, SIM.dt);
      deltas.push(Math.abs(track.delta(prev, cam.state.s)));
      prev = cam.state.s;
    }
    const stalled = deltas.filter((d) => d < step * 0.5).length;
    const lurching = deltas.filter((d) => d > step * 1.6).length;
    expect(stalled).toBe(0); // no frame where the camera barely moved
    expect(lurching).toBe(0); // no frame where it jumped multiple samples
  });

  it('smooths lateral drift instead of tracking it instantly', () => {
    const cam = new ChaseCam(640, 360);
    const sm = track.sampleAt(100);
    cam.update(track, { x: sm.x, y: sm.y }, 0);
    const r = { x: sm.x + sm.nx * 20, y: sm.y + sm.ny * 20 };
    cam.update(track, r, SIM.dt);
    expect(Math.abs(cam.state.lat)).toBeGreaterThan(0);
    expect(Math.abs(cam.state.lat)).toBeLessThan(20); // moved toward, not to
  });
});

// ---- recorded draws --------------------------------------------------------------

describe('chase view drawing', () => {
  it('draws the pond corner without NaN: road, pond, strip and HUD all appear', () => {
    const sim = makeSim(6);
    placeRacer(sim.racers[0], 0.66 * track.length); // pond sweeper approach
    const ctx = makeStubCtx();
    const view = new ChaseView(track, 640, 360);
    view.draw(ctx, sim, sim.racers[0], 1.0, SIM.dt);

    expect(ctx.badArgs).toBe(0);
    const fills = ctx.calls.filter((c) => c.op === 'fill');
    expect(fills.length).toBeGreaterThan(20); // road rings + sprites + HUD
    const styles = ctx.calls.map((c) => c.style ?? '');
    // The pond is one flat teal shape.
    expect(styles).toContain('#2f7d8c');
    // The boost strip is ahead within draw distance: flashing cyan.
    expect(styles.some((s) => s.startsWith('rgba(64, 224, 240'))).toBe(true);
    // HUD shows the player's own line.
    expect(styles).toContain('P1');
  });

  it('draws both split-screen viewports for a two-human lineup', () => {
    const sim = makeSim(6);
    sim.racers[0].slot = 0;
    sim.racers[1].isHuman = true;
    sim.racers[1].slot = 1;
    placeRacer(sim.racers[0], 200);
    placeRacer(sim.racers[1], 260);
    const ctx = makeStubCtx();
    // Each viewport draws its own HUD with its own player colour.
    for (const [i, focus] of [sim.racers[0], sim.racers[1]].entries()) {
      const view = new ChaseView(track, 319, 360);
      view.draw(ctx, sim, focus, 1.0, SIM.dt);
      const texts = ctx.calls.filter((c) => c.op === 'fillText').map((c) => c.style);
      expect(texts).toContain(`P${i + 1}`);
    }
    expect(ctx.badArgs).toBe(0);
  });
});

// ---- both pond lines, driven through the normal simulation ------------------------

function driveLines(laneFn: (s: number, L: number) => number, steps: number) {
  const sim = makeSim(2, () => 0.5);
  // Park the bot out of the way: slower and centred, so the human is the
  // first sled on both pond lines and the candy discs are still there.
  const bot = sim.racers[1];
  bot.speedMult = 0.5;
  bot.laneBase = 0;

  const r = sim.racers[0];
  const L = track.length;
  const events: string[] = [];
  let stripBoost = false;
  for (let i = 0; i < steps; i++) {
    const proj = track.project(r.x, r.y, r.hintIndex);
    const lane = laneFn(proj.s, L);
    const ahead = track.sampleAt(proj.s + 30);
    const desired = Math.atan2(ahead.y + ahead.ny * lane - r.y, ahead.x + ahead.nx * lane - r.x);
    let diff = desired - r.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const speed = Math.hypot(r.vx, r.vy);
    const input: StepInput = {
      steer: Math.max(-1, Math.min(1, diff * 3)),
      brake: Math.abs(diff) > 1.15 && speed > 45,
      boost: false,
      item: false,
    };
    sim.step([input, NO_INPUT]);
    for (const ev of sim.events) {
      if (ev.type === 'candy' && ev.racer === 0) events.push('candy');
      if (ev.type === 'lap' && ev.racer === 0) events.push('lap');
    }
    sim.events.length = 0;
    const { s0, s1 } = track.boostStrip;
    const inStrip = ((proj.s - s0) % L + L) % L <= ((s1 - s0) % L + L) % L;
    if (inStrip && sim.time < r.boostUntil) stripBoost = true;
    if (events.includes('lap')) break;
  }
  return { sim, r, events, stripBoost };
}

describe('both pond lines under normal controls', () => {
  it('the wide outside pass collects the three peppermints', () => {
    // Wide line: hug the outside of the sweeper where the discs sit.
    const { events } = driveLines((s, L) => {
      const f = s / L;
      return f > 0.62 && f < 0.95 ? -HALF_W * 0.55 : 0;
    }, 60 * 40);
    expect(events.filter((e) => e === 'candy').length).toBeGreaterThanOrEqual(3);
  });

  it('the tight inside pass activates the boost strip', () => {
    // Tight line: ride the inside where the chevron strip lives.
    const { stripBoost } = driveLines((s, L) => {
      const f = s / L;
      return f > 0.62 && f < 0.95 ? HALF_W * 0.5 : 0;
    }, 60 * 40);
    expect(stripBoost).toBe(true);
  });
});