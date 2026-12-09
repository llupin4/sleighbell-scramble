// Moonlit Pond Bend renderer tests, headless (no DOM, no GPU):
// - the course graph is generated from the same track data the sim uses,
// - the chase camera pose sits behind the racer and looks into the bend,
// - split-screen viewports are aspect-correct and non-overlapping,
// - billboard frame choice is per camera, so P2 cannot flip P1's rivals,
// - the HUD overlay draws real race state (six-candy cap, held item).
// These replace the old recorded-draw tests tied to Canvas 2D calls.

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Track, HALF_W, BANK, CLOCKTOWER_COMMON, TRACKS } from '../src/game/track';
import { buildCourse, buildSky, buildLights, makeTree, makeWorkshop } from '../src/render/three/course';
import { chasePose, CAM3D } from '../src/render/three/camera3d';
import { pickFrame, interpRacer, rear34Variant } from '../src/render/three/racers3d';
import { splitRects } from '../src/render/renderer';
import { drawHudBar, drawCountdown, drawBellBanner, drawItemToast, hudScale } from '../src/render/hud';
import { drawMinimap } from '../src/render/minimap';
import { drawPeppermint2D, drawPresent2D } from '../src/render/three/pickupart';
import { TERRAIN_STEP, groundY, wx, wz, ws } from '../src/render/three/convert';
import { ChaseCam } from '../src/render/chase';
import { SIM } from '../src/game/constants';
import { makeSim } from './helpers';
import type { Racer } from '../src/game/sim';

const track = new Track();

function placeRacer(r: Racer, s: number, lat = 0): void {
  const sm = track.sampleAt(s);
  r.x = sm.x + sm.nx * lat;
  r.y = sm.y + sm.ny * lat;
  r.heading = Math.atan2(sm.ty, sm.tx);
  r.vx = sm.tx * 40;
  r.vy = sm.ty * 40;
}

/** Every numeric position in every geometry of a group is finite. */
function assertNoNaN(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.array.length; i++) {
      expect(Number.isFinite(pos.array[i])).toBe(true);
    }
  });
}

// ---- world graph ------------------------------------------------------------

describe('three course generation', () => {
  const course = buildCourse(track);

  it('builds every mesh with finite geometry', () => {
    assertNoNaN(course.group);
    assertNoNaN(buildSky());
    assertNoNaN(buildLights());
  });

  it('keeps every mesh laid on the snow above the snow it lies on', () => {
    for (const def of TRACKS) {
      const courseTrack = new Track(def);
      const { group, overlays } = buildCourse(courseTrack);
      group.updateMatrixWorld(true);
      for (const o of overlays) {
        const mesh = o as THREE.Mesh;
        const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        mesh.updateWorldMatrix(true, false);
        const v = new THREE.Vector3();
        const corner = (i: number): number => {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          return v.y - groundY(courseTrack, v.x, v.z);
        };
        for (let i = 0; i < pos.count; i++) {
          expect(corner(i), `${def.id} ${mesh.name} vertex ${i}`).toBeGreaterThanOrEqual(0);
        }
        // A flat triangle can still chord through a crest between its corners.
        const index = mesh.geometry.getIndex();
        const world = (i: number): THREE.Vector3 =>
          new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (index) {
          for (let t = 0; t + 2 < index.count; t += 3) {
            v.copy(world(index.getX(t))).add(world(index.getX(t + 1))).add(world(index.getX(t + 2))).multiplyScalar(1 / 3);
            expect(v.y - groundY(courseTrack, v.x, v.z), `${def.id} ${mesh.name} tri ${t}`).toBeGreaterThanOrEqual(0);
          }
        } else if (pos.count > 0 && pos.count % 6 === 0) {
          for (let i = 0; i + 5 < pos.count; i += 6) {
            v.set(0, 0, 0);
            for (const k of [0, 1, 2, 5]) v.add(world(i + k));
            v.multiplyScalar(0.25);
            expect(v.y - groundY(courseTrack, v.x, v.z), `${def.id} ${mesh.name} quad ${i}`).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });

  it('keeps every landmark building clear of the groomed course', () => {
    // The main portion of a course — the road plus the bank a sled rides —
    // must stay free of buildings; landmarks stand beside it. Ponds are flat
    // ice tucked under the bank by design, so they are not checked here.
    const keep = ws(HALF_W + BANK);
    for (const def of TRACKS) {
      const courseTrack = new Track(def);
      const { group } = buildCourse(courseTrack);
      group.updateMatrixWorld(true);
      for (const name of ['workshop', 'clocktower']) {
        const building = group.getObjectByName(name);
        if (!building) continue;
        // Footprint rectangle in the building's own frame: the XZ bounds of
        // its drawn vertices un-yawed, so a turned tower is not over-measured.
        const box = new THREE.Box2();
        const v = new THREE.Vector3();
        const p2 = new THREE.Vector2();
        building.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const pos = mesh.geometry.getAttribute('position');
          mesh.updateWorldMatrix(true, false);
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            building.worldToLocal(v);
            box.expandByPoint(p2.set(v.x, v.z));
          }
        });
        // Every centreline sample, un-yawed the same way, stays outside it.
        let worst = Infinity;
        for (let i = 0; i < courseTrack.samples.length; i += 2) {
          const p = courseTrack.samples[i];
          v.set(wx(p.x), 0, wz(p.y));
          building.worldToLocal(v);
          const dx = Math.max(box.min.x - v.x, 0, v.x - box.max.x);
          const dz = Math.max(box.min.y - v.z, 0, v.z - box.max.y);
          worst = Math.min(worst, Math.hypot(dx, dz));
        }
        expect(worst, `${def.id} ${name} footprint vs centreline`).toBeGreaterThanOrEqual(keep);
      }
    }
  });

  it('places the pond ice at the course-defined pond centre', () => {
    const pond = track.sceneryOf('pond')!;
    let found = 0;
    course.group.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.MeshLambertMaterial;
      if (m.isMesh && mat?.color && mat.color.getHex() === 0x2f7d8c) {
        found++;
        expect(m.position.x).toBeCloseTo(wx(pond.x), 5);
        expect(m.position.z).toBeCloseTo(wz(pond.y), 5);
      }
    });
    expect(found).toBe(1);
  });

  it('lays the road ribbon through the pond sweeper', () => {
    // The rendered road must contain the drivable centreline: sample the
    // sweeper and check some road vertex lies within a lane of it.
    const target = track.sampleAt(0.75 * track.length);
    const tx = wx(target.x);
    const tz = wz(target.y);
    let minD = Infinity;
    course.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry.getAttribute('color')) return;
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const d = Math.hypot(pos.getX(i) - tx, pos.getZ(i) - tz);
        if (d < minD) minD = d;
      }
    });
    // Road half width is 12 units; ribbon vertices sit on a 6px grid and the
    // sweeper curves between them, so allow a lane and a half of slack.
    expect(minD).toBeLessThan(ws(HALF_W) * 1.5);
  });

  it('places the boost strip on the inside exit of the sweeper', () => {
    // Find the mesh using the pulsing strip material and check its bounds.
    let strip: THREE.Mesh | undefined;
    course.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material === course.boostMat) strip = m;
    });
    expect(strip).toBeDefined();
    const { s0, s1, lat } = track.boostStrip;
    const mid = track.frameAt((s0 + s1) / 2);
    const cx = wx(mid.x + mid.nx * lat);
    const cz = wz(mid.y + mid.ny * lat);
    strip!.geometry.computeBoundingBox();
    const bb = strip!.geometry.boundingBox!;
    const centre = new THREE.Vector3();
    bb.getCenter(centre);
    expect(Math.hypot(centre.x - cx, centre.z - cz)).toBeLessThan(ws(20));
  });

  it('puts each peppermint and the present at their adjudicated spots', () => {
    expect(course.spots.length).toBe(track.candySpots.length + track.presentSpots.length);
    for (const { mesh, spot, kind } of course.spots) {
      expect(kind).toBe(track.candySpots.includes(spot) ? 'candy' : 'present');
      expect(mesh.position.x).toBeCloseTo(wx(spot.x), 5);
      expect(mesh.position.z).toBeCloseTo(wz(spot.y), 5);
      // Resting on the snow under them, not on a flat Y=0.
      expect(mesh.position.y).toBeGreaterThan(ws(4));
    }
  });
});

// ---- terrain ------------------------------------------------------------------

describe('fir silhouette', () => {
  it('slices the stacked cones into even bands between skirt and cap', () => {
    const tree = makeTree(30, {
      trunk: new THREE.MeshLambertMaterial(),
      low: new THREE.MeshLambertMaterial(),
      top: new THREE.MeshBasicMaterial(),
    });
    const [low, mid, top] = tree.children.slice(1) as [THREE.Mesh, THREE.Mesh, THREE.Mesh];
    // A cone's rim is its base edge: mesh centre minus half its height.
    const rim = (m: THREE.Mesh): number =>
      m.position.y - (m.geometry as THREE.ConeGeometry).parameters.height / 2;
    const [rl, rm, rt] = [rim(low), rim(mid), rim(top)];
    expect(rm - rl).toBeCloseTo((rt - rl) / 2, 6);
  });

  it('stands the workshop gable apex-up along the wall long side', () => {
    const workshop = makeWorkshop();
    const roof = workshop.children.find(
      (c) => (c as THREE.Mesh).geometry?.type === 'CylinderGeometry',
    ) as THREE.Mesh;
    const params = (roof.geometry as THREE.CylinderGeometry).parameters;
    expect(params.radialSegments).toBe(3);
    // The prism corner at thetaStart must land on world +Y once rotation.z
    // lays the cylinder axis over: a leftover yaw turns the gable sideways.
    const apex = new THREE.Vector3(
      Math.sin(params.thetaStart), 0, Math.cos(params.thetaStart),
    ).applyEuler(roof.rotation);
    expect(apex.y).toBeCloseTo(1, 6);
    const axis = new THREE.Vector3(0, 1, 0).applyEuler(roof.rotation);
    expect(Math.abs(axis.y)).toBeLessThan(1e-6);
    expect(Math.abs(axis.x)).toBeCloseTo(1, 6);
    expect(roof.rotation.y).toBe(0);
  });
});

describe('course terrain', () => {
  /** The displaced snow field, named by the course builder. */
  function terrainOf(track: Track): THREE.Mesh {
    const found = buildCourse(track).group.getObjectByName('terrain') as THREE.Mesh;
    expect(found).toBeDefined();
    return found;
  }

  it('leaves a flat course on the plain', () => {
    const terrain = terrainOf(new Track());
    const pos = terrain.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      expect(pos.getY(i)).toBeCloseTo(0, 6);
    }
  });

  it('raises the snow to the height the profile asks for', () => {
    const hilly = new Track({
      ...CLOCKTOWER_COMMON,
      id: 'test-hills',
      elev: [{ at: 0, h: 0 }, { at: 0.35, h: 40 }, { at: 0.7, h: 0 }],
    });
    const terrain = terrainOf(hilly);
    const pos = terrain.geometry.getAttribute('position');
    let maxY = -Infinity;
    let above = 0;
    for (let i = 0; i < pos.count; i++) {
      maxY = Math.max(maxY, pos.getY(i));
      if (pos.getY(i) > ws(1)) above++;
    }
    // The ridge reaches the profile's peak and covers real ground. The snow
    // blends nearby legs of the course together, which shaves a fraction of
    // a pixel off a crest; it can never rise above the profile.
    expect(maxY).toBeGreaterThan(ws(40) - ws(0.5));
    expect(maxY).toBeLessThanOrEqual(ws(40));
    expect(above).toBeGreaterThan(50);
    // And it comes back down to the plain at the edges of the patch.
    expect(pos.getY(0)).toBeCloseTo(0, 6);
  });

  it('keeps the road out of the snow it is cut into', () => {
    // A hill is a plateau the road is laid on. Both surfaces are drawn from
    // one sampler, but the terrain is a 10px grid and the road a 6px ribbon,
    // so check the two meshes against each other the way the GPU sees them:
    // no snow vertex may sit above the road beneath it.
    const hilly = new Track({
      ...CLOCKTOWER_COMMON,
      id: 'test-hills',
      elev: [{ at: 0, h: 0 }, { at: 0.25, h: 44 }, { at: 0.55, h: 6 }, { at: 0.8, h: 30 }],
    });
    const course = buildCourse(hilly);
    const terrain = course.group.getObjectByName('terrain') as THREE.Mesh;
    const road = course.group.getObjectByName('road') as THREE.Mesh;
    const pos = terrain.geometry.getAttribute('position');
    terrain.geometry.computeBoundingBox();
    const bb = terrain.geometry.boundingBox!;
    const cell = ws(TERRAIN_STEP);
    const nx = Math.round((bb.max.x - bb.min.x) / cell) + 1;
    const nz = Math.round((bb.max.z - bb.min.z) / cell) + 1;
    const snowAt = (x: number, z: number): number => {
      const fx = (x - bb.min.x) / cell;
      const fz = (z - bb.min.z) / cell;
      const i = Math.max(0, Math.min(nx - 2, Math.floor(fx)));
      const j = Math.max(0, Math.min(nz - 2, Math.floor(fz)));
      const tx = Math.max(0, Math.min(1, fx - i));
      const tz = Math.max(0, Math.min(1, fz - j));
      const a = pos.getY(j * nx + i);
      const b = pos.getY(j * nx + i + 1);
      const c = pos.getY((j + 1) * nx + i);
      const d = pos.getY((j + 1) * nx + i + 1);
      return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
    };
    const rp = road.geometry.getAttribute('position');
    let worst = -Infinity;
    for (let i = 0; i < rp.count; i++) {
      worst = Math.max(worst, snowAt(rp.getX(i), rp.getZ(i)) - rp.getY(i));
    }
    expect(worst).toBeLessThanOrEqual(0);
  });

  it('lifts the chase camera over a crest', () => {
    const hilly = new Track({
      ...CLOCKTOWER_COMMON,
      id: 'test-hills',
      elev: [{ at: 0, h: 0 }, { at: 0.35, h: 40 }, { at: 0.7, h: 0 }],
    });
    const flatCam = new ChaseCam(640, 360);
    const flatSm = track.sampleAt(track.length * 0.35);
    flatCam.update(track, { x: flatSm.x, y: flatSm.y }, 0);
    expect(chasePose(track, flatCam.state).pos.y).toBeCloseTo(CAM3D.height, 6);

    // The camera trails the racer, so measure against the snow under it.
    const cam = new ChaseCam(640, 360);
    const sm = hilly.sampleAt(0.35 * hilly.length);
    cam.update(hilly, { x: sm.x, y: sm.y }, 0);
    const pose = chasePose(hilly, cam.state);
    // Heights come from the snow field, so up on the hill the camera sits
    // well above the plain a flat course would put it on.
    expect(pose.pos.y).toBeGreaterThan(CAM3D.height + ws(10));
    expect(groundY(hilly, wx(sm.x), wz(sm.y))).toBeGreaterThan(ws(10));
  });
});

// ---- 2D pickup projections ---------------------------------------------------

describe('pickup 2D art', () => {
  it('draws the peppermint and present with finite arguments', () => {
    const ctx1 = makeStubCtx();
    drawPeppermint2D(ctx1, 64);
    expect(ctx1.badArgs).toBe(0);
    expect(ctx1.calls.some((c) => c.op === 'arc')).toBe(true);
    expect(ctx1.calls.some((c) => c.op === 'fillRect')).toBe(true);
    const ctx2 = makeStubCtx();
    drawPresent2D(ctx2, 64);
    expect(ctx2.badArgs).toBe(0);
    expect(ctx2.calls.some((c) => c.op === 'ellipse')).toBe(true);
    expect(ctx2.calls.some((c) => c.op === 'fillRect')).toBe(true);
  });

  it('keeps the peppermint stripe bars inside the disc', () => {
    // Half-length 0.82r plus half-width 0.07px must stay under the rim at
    // 0.92r so the projection needs no clip.
    const r = 64 * 0.46;
    const corner = Math.hypot(r * 0.82, 64 * 0.07);
    expect(corner).toBeLessThan(r * 0.92);
  });
});

// ---- camera pose --------------------------------------------------------------

describe('three chase camera pose', () => {
  it('sits behind the racer on the sweeper and looks into the bend', () => {
    const cam = new ChaseCam(640, 360);
    const s = 0.72 * track.length;
    const sm = track.sampleAt(s);
    cam.update(track, { x: sm.x, y: sm.y }, 0);
    const pose = chasePose(track, cam.state);

    expect(pose.pos.y).toBe(CAM3D.height);
    // World tangent at the racer.
    const tx = sm.tx;
    const tz = sm.ty;
    const racerX = wx(sm.x);
    const racerZ = wz(sm.y);
    // The racer is in FRONT of the camera along the racing direction...
    const ahead = (racerX - pose.pos.x) * tx + (racerZ - pose.pos.z) * tz;
    expect(ahead).toBeGreaterThan(0);
    // ...and the look-at target reaches past the racer (chord distance, so
    // sweeper curvature cannot shrink the comparison).
    const chordRacer = Math.hypot(racerX - pose.pos.x, racerZ - pose.pos.z);
    const chordTarget = Math.hypot(pose.target.x - pose.pos.x, pose.target.z - pose.pos.z);
    expect(chordTarget).toBeGreaterThan(chordRacer + 8);
    expect(pose.target.y).toBe(CAM3D.lookHeight);
  });

  it('keeps a finite pose across the lap wrap', () => {
    const cam = new ChaseCam(640, 360);
    let s = track.length - 20;
    const r = { x: 0, y: 0 };
    for (let i = 0; i < 60; i++) {
      s = (s + 2) % track.length;
      const sm = track.sampleAt(s);
      r.x = sm.x;
      r.y = sm.y;
      cam.update(track, r, SIM.dt);
      const pose = chasePose(track, cam.state);
      for (const v of [pose.pos.x, pose.pos.y, pose.pos.z, pose.target.x, pose.target.z]) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });
});

// ---- split-screen layout --------------------------------------------------------

describe('split-screen viewports', () => {
  it('gives one full-canvas viewport in solo', () => {
    const rects = splitRects(640, 360, 1);
    expect(rects).toEqual([{ x: 0, y: 0, w: 640, h: 360 }]);
  });

  it('gives two aspect-correct, non-overlapping viewports in two players', () => {
    const rects = splitRects(640, 360, 2);
    expect(rects).toHaveLength(2);
    const [a, b] = rects;
    expect(a.w).toBeCloseTo(b.w);
    expect(a.h).toBe(360);
    expect(a.x + a.w).toBeLessThanOrEqual(b.x); // no overlap
    expect(b.x + b.w).toBe(640);
    expect(a.y).toBe(0);
  });

  it('draws each player HUD with its own line in a two-human race', () => {
    const sim = makeSim(6);
    sim.racers[0].slot = 0;
    sim.racers[1].isHuman = true;
    sim.racers[1].slot = 1;
    placeRacer(sim.racers[0], 0.66 * track.length);
    placeRacer(sim.racers[1], 0.68 * track.length);

    const ctx = makeStubCtx();
    const rects = splitRects(640, 360, 2);
    [sim.racers[0], sim.racers[1]].forEach((focus, i) => {
      drawHudBar(ctx, sim, focus, rects[i].x, rects[i].y, rects[i].w, rects[i].h, 0);
    });
    const texts = ctx.calls.filter((c) => c.op === 'fillText' && c.style).map((c) => c.style!);
    expect(texts).toContain('P1');
    expect(texts).toContain('P2');
    expect(ctx.badArgs).toBe(0);
  });
});

// ---- billboard frame choice ------------------------------------------------------

describe('billboard frame choice', () => {
  const racer = { x: 0, z: 0 };

  it('shows the rear when the sled travels away from the camera', () => {
    // Heading 0 = +X travel; camera at -X behind it, looking +X.
    const pick = pickFrame(0, racer, { x: -10, z: 0 }, { x: 1, z: 0 }, 0);
    expect(pick.frame).toBe('rear');
  });

  it('shows the front when the sled comes toward the camera', () => {
    const pick = pickFrame(0, racer, { x: 10, z: 0 }, { x: -1, z: 0 }, 0);
    expect(pick.frame).toBe('front');
  });

  it('shows a mirrored side frame during a pass', () => {
    // Camera on the -Z side looking +Z: the sled crossing +X reads as
    // travelling screen-left, so it gets the left-side frame.
    const pick = pickFrame(0, racer, { x: 0, z: -10 }, { x: 0, z: 1 }, 0);
    expect(pick.frame).toBe('sideL');
    // From the opposite side it mirrors.
    const other = pickFrame(0, racer, { x: 0, z: 10 }, { x: 0, z: -1 }, 0);
    expect(other.frame).toBe('sideR');
  });

  it('depends on the camera, so one view cannot dictate another view', () => {
    // Same racer, two cameras on opposite sides: different frames.
    const a = pickFrame(0, racer, { x: 0, z: -10 }, { x: 0, z: 1 }, 0);
    const b = pickFrame(0, racer, { x: 0, z: 10 }, { x: 0, z: -1 }, 0);
    expect(a.frame).not.toBe(b.frame);
  });

  it('clamps the lean roll', () => {
    expect(pickFrame(0, racer, { x: -10, z: 0 }, { x: 1, z: 0 }, 99).roll).toBeCloseTo(0.275, 5);
    expect(pickFrame(0, racer, { x: -10, z: 0 }, { x: 1, z: 0 }, -99).roll).toBeCloseTo(-0.275, 5);
  });
});

describe('rear three-quarter variant', () => {
  it('fills the whole rear zone when only the drawn 3/4 frame exists', () => {
    expect(rear34Variant(0, false)).toBe('rear34');
    expect(rear34Variant(0.9, false)).toBe('rear34m');
    expect(rear34Variant(-0.9, false)).toBe('rear34');
  });

  it('splits rear from 3/4 once drawn rear art exists', () => {
    expect(rear34Variant(0, true)).toBe('rear');
    expect(rear34Variant(0.2, true)).toBe('rear');
    expect(rear34Variant(-0.2, true)).toBe('rear');
    expect(rear34Variant(0.6, true)).toBe('rear34m');
    expect(rear34Variant(-0.6, true)).toBe('rear34');
  });

  it('mirrors on the camera-left side only', () => {
    // rightness > 0 means the sled crosses the camera view to the right,
    // i.e. the camera sits on the sled's left flank.
    expect(rear34Variant(0.36, true)).toBe('rear34m');
    expect(rear34Variant(-0.36, true)).toBe('rear34');
  });
});

// ---- render interpolation ---------------------------------------------------------

describe('render interpolation', () => {
  it('lerps position and wraps heading through ±PI', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    r.prevX = 0; r.prevY = 0; r.x = 10; r.y = 0;
    r.prevHeading = Math.PI - 0.2; r.heading = -Math.PI + 0.2;
    const mid = interpRacer(r, 0.5);
    expect(mid.x).toBeCloseTo(5, 5);
    // Shortest path between the two headings crosses ±PI, not 2PI.
    expect(Math.abs(mid.heading)).toBeCloseTo(Math.PI, 5);
  });
});

// ---- HUD drawing ------------------------------------------------------------------

/** Recording 2D-context stub: logs calls, flags non-finite arguments. */
function makeStubCtx() {
  const calls: Array<{ op: string; args: number[]; style?: string; rule?: string }> = [];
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
    setLineDash(a: number[]) { calls.push({ op: 'setLineDash', args: a }); },
    fill(rule?: string) { calls.push({ op: 'fill', args: [], style: String(this.fillStyle), rule }); },
    stroke() { calls.push({ op: 'stroke', args: [], style: String(this.strokeStyle) }); },
    fillRect(x: number, y: number, w: number, h: number) { check('fillRect', [x, y, w, h]); },
    strokeRect(x: number, y: number, w: number, h: number) { check('strokeRect', [x, y, w, h]); },
    fillText(t: string, x: number, y: number) { check('fillText', [x, y]); calls.push({ op: 'fillText', args: [], style: t }); },
  };
  return ctx as unknown as CanvasRenderingContext2D & {
    calls: typeof calls;
    badArgs: number;
  };
}

describe('minimap overlay', () => {
  it('draws scenery, pickups and racer dots without NaN', () => {
    const sim = makeSim(6);
    const ctx = makeStubCtx();
    drawMinimap(ctx, sim, track, sim.racers[0], 8, 8, 1);
    expect(ctx.badArgs).toBe(0);
    // Dashed centreline and gates use setLineDash.
    expect(ctx.calls.some((c) => c.op === 'setLineDash')).toBe(true);
    // At least the six racer dots.
    expect(ctx.calls.filter((c) => c.op === 'arc').length).toBeGreaterThanOrEqual(6);
  });

  it('fills the bank and the track as rings so the loop middle stays clear', () => {
    const sim = makeSim(6);
    const ctx = makeStubCtx();
    drawMinimap(ctx, sim, track, sim.racers[0], 8, 8, 1);
    // Both contours of a ring must survive onto the single evenodd fill:
    // a beginPath inside the contour builder would drop the first one and
    // turn the ring into a solid blob over the pond.
    const closesPerRing: number[] = [];
    let closes = 0;
    for (const c of ctx.calls) {
      if (c.op === 'beginPath') closes = 0;
      else if (c.op === 'closePath') closes++;
      else if (c.op === 'fill' && c.rule === 'evenodd') closesPerRing.push(closes);
    }
    expect(closesPerRing).toEqual([2, 2]);
  });
});

describe('HUD overlay', () => {
  it('shows the clock, place, held item and boost key', () => {
    const sim = makeSim(1);
    const r = sim.racers[0];
    r.candy = 6;
    r.item = 'shield';
    const ctx = makeStubCtx();
    sim.time = 125;
    drawHudBar(ctx, sim, r, 0, 0, 640, 360, 0);
    const texts = ctx.calls.filter((c) => c.op === 'fillText' && c.style).map((c) => c.style!);
    // Lap-based race: the clock counts up, so 125s reads 2:05.
    expect(texts).toContain('2:05');
    expect(texts.some((t) => t.includes('LAP'))).toBe(true);
    expect(texts).toContain('SHIELD');
    expect(texts).toContain('SHIFT');
    expect(texts).toContain('W');
    expect(texts).toContain('P1');
    // Three peppermint boost icons are always drawn, filled or dimmed.
    expect(ctx.calls.filter((c) => c.op === 'arc').length).toBeGreaterThanOrEqual(3);
    expect(ctx.badArgs).toBe(0);
  });

  it('scales every element with the viewport size', () => {
    expect(hudScale(960, 540)).toBe(1);
    expect(hudScale(1920, 1080)).toBe(2);
    // Split halves floor at 0.6 so they stay readable.
    expect(hudScale(480, 540)).toBe(0.6);

    const sim = makeSim(1);
    const small = makeStubCtx();
    drawHudBar(small, sim, sim.racers[0], 0, 0, 960, 540, 0);
    const big = makeStubCtx();
    drawHudBar(big, sim, sim.racers[0], 0, 0, 1920, 1080, 0);
    // Last font set is the boost key cap: 8px at 960x540, 16px at 1920x1080.
    expect(small.font).toContain('8px');
    expect(big.font).toContain('16px');
    expect(big.badArgs).toBe(0);
  });

  it('gives P2 its own keys and an empty slot label', () => {
    const sim = makeSim(2);
    sim.racers[1].isHuman = true;
    sim.racers[1].slot = 1;
    const ctx = makeStubCtx();
    drawHudBar(ctx, sim, sim.racers[1], 0, 0, 640, 360, 0);
    const texts = ctx.calls.filter((c) => c.op === 'fillText' && c.style).map((c) => c.style!);
    expect(texts).toContain('ENTER');
    expect(texts).toContain('NO ITEM');
    expect(texts).toContain('P2');
    expect(ctx.badArgs).toBe(0);
  });

  it('draws the pickup toast without NaN', () => {
    const ctx = makeStubCtx();
    drawItemToast(ctx, 320, 300, 'PUFF! SHIFT TO THROW', 0.8);
    const texts = ctx.calls.filter((c) => c.op === 'fillText' && c.style).map((c) => c.style!);
    expect(texts).toContain('PUFF! SHIFT TO THROW');
    // The toast sits on a slanted plate: a filled path, not a rectangle.
    expect(ctx.calls.some((c) => c.op === 'fill')).toBe(true);
    expect(ctx.badArgs).toBe(0);
  });

  it('draws the countdown and bell banners without NaN', () => {
    const sim = makeSim(1);
    sim.phase = 'countdown';
    sim.countdownLeft = 1.4;
    const ctx = makeStubCtx();
    drawCountdown(ctx, 640, 360, sim);
    const texts = ctx.calls.filter((c) => c.op === 'fillText' && c.style).map((c) => c.style!);
    expect(texts).toContain('GET READY');
    expect(texts).toContain('2');

    const ctx2 = makeStubCtx();
    drawBellBanner(ctx2, 640, 360, 0.5);
    const texts2 = ctx2.calls.filter((c) => c.op === 'fillText' && c.style).map((c) => c.style!);
    expect(texts2).toContain('THE BELL RINGS!');
    expect(ctx2.badArgs).toBe(0);
  });
});
