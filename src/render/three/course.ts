// A course as real geometry, generated from the track's sampled centreline.
// Rendering, bot routes, gates and adjudication all read the same Track data,
// so the road you see is the road that scores.
//
// Everything is low-poly and simple-material: one lavender groomed ribbon
// between raised snowbanks, timber posts for speed, grouped firs, and the
// landmarks the course def places beside it (millpond ice, the clocktower's
// amber face, the workshop's warm window). A course may carry none of them.
// No DOM access here — the scene graph builds headlessly so tests can assert
// on world positions.

import * as THREE from 'three';
import { Track, HALF_W, BANK, type FeatureSpot } from '../../game/track';
import { wx, wz, ws, groundGrid, groundL, groundY, groundNormal } from './convert';
import { makePickupCanvas } from './pickupart';

/** Deterministic rng, same generator the old chase world used. */
function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface TreeSpot {
  s: number;
  lat: number;
  size: number;
}

/** Deterministic firs flanking the course, derived from the track. */
export function makeTrees(track: Track): TreeSpot[] {
  const rng = seededRng(20261224);
  const trees: TreeSpot[] = [];
  // One fir every 36px of course, so a longer course keeps its forest.
  const n = Math.max(12, Math.round(track.length / 36));
  for (let i = 0; i < n; i++) {
    const s = ((i + rng() * 0.7) / n) * track.length;
    const side = i % 2 === 0 ? -1 : 1;
    const lat = side * (HALF_W + BANK + 10 + rng() * 26);
    trees.push({ s, lat, size: 10 + rng() * 8 });
  }
  return trees;
}

export interface CourseRefs {
  group: THREE.Group;
  /** Boost strip material: the renderer pulses its opacity. */
  boostMat: THREE.MeshBasicMaterial;
  /** Candy/present meshes keyed to their sim spot, for visibility + bob. */
  spots: Array<{ mesh: THREE.Object3D; spot: FeatureSpot; kind: 'candy' | 'present' }>;
  /** Trees for cheap sway, optional. */
  trees: THREE.Group;
  /** Clocktower hands, driven by the race clock each frame. Null when the
   *  course has no tower, so the renderer only animates one it has. */
  clock: { minute: THREE.Object3D; hour: THREE.Object3D } | null;
  /** Every warm window on the course: the conditions preset re-tints them. */
  windows: THREE.MeshBasicMaterial[];
  /** Shared fir materials: the conditions preset re-tints the forest. */
  firs: { low: THREE.MeshLambertMaterial; top: THREE.MeshBasicMaterial };
  /** Meshes laid on the snow: road, banks, boost strip and chevrons; the
   *  finish checker and gate bands live on the road's own vertices. Tests
   *  assert every vertex of these clears the drawn snow, so an overlay can
   *  never sink into a slope again. */
  overlays: THREE.Object3D[];
}

const COLORS = {
  snow: 0xded8f0,
  bankA: 0xe9edf8,
  bankB: 0xcbc4e9,
  road: 0xf7f9ff,
  roadAlt: 0xeef1fb,
  ice: 0x2f7d8c,
  iceCrack: 0xd9ecfa,
  lip: 0xcfd6ee,
  post: 0x5d4331,
  fir: 0x173420,
  firLight: 0x1f4a2c,
  firSnow: 0xeef5fc,
  trunk: 0x4a3220,
  tower: 0x3a3355,
  amber: 0xffb84d,
  workshop: 0x5d4331,
  roof: 0x3a2b1e,
  checkA: 0x2a2f45,
  checkB: 0xf2f4ff,
  chevron: 0x40e0f0,
  candyRed: 0xd63c3c,
  giftRed: 0xd64545,
  giftRibbon: 0xffd23f,
};

/** World position + right-normal of the track at arc length s. */
function frame(track: Track, s: number) {
  const f = track.frameAt(s);
  // frameAt interpolates position/normal only; recover the tangent by
  // differencing two nearby frames when a caller needs direction.
  const a = track.frameAt(s - 1);
  const b = track.frameAt(s + 1);
  const tx = b.x - a.x;
  const ty = b.y - a.y;
  const tl = Math.hypot(tx, ty) || 1;
  // World tangent: X from sim x, Z from sim y.
  return { x: wx(f.x), z: wz(f.y), nx: f.nx, nz: f.ny, tx: tx / tl, tz: ty / tl };
}

/**
 * The snow field as real terrain: a grid over the course's neighbourhood,
 * displaced by the elevation profile. Outside the ridge it is flat, so it
 * meets the far plain without a seam.
 */
export function buildTerrain(track: Track): THREE.Mesh {
  // The grid lives in convert.ts so the road can read the same surface.
  const { x0, y0, step, cols, rows, h: heights } = groundGrid(track);
  const positions: number[] = [];
  const colors: number[] = [];
  const snow = new THREE.Color(COLORS.snow);
  // High ground takes a cooler tint, so a crest reads as altitude without a texture.
  const high = new THREE.Color(COLORS.bankB);
  const peak = Math.max(1, ...track.heights);
  const c = new THREE.Color();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const h = heights[j * cols + i];
      positions.push(wx(x0 + i * step), h, wz(y0 + j * step));
      c.copy(snow).lerp(high, 0.3 * Math.min(1, h / ws(peak)));
      colors.push(c.r, c.g, c.b);
    }
  }
  const indices: number[] = [];
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build a ribbon mesh along the track: for every arc step, two edges at
 * (lat0, y0) and (lat1, y1), stitched into quads. Optional per-step colour
 * alternation (vertex colors) sells speed without textures. followElev lifts
 * the whole ribbon by the course height at each step, so the road climbs.
 */
function ribbon(
  track: Track,
  opts: {
    s0?: number;
    s1?: number;
    step: number; // arc step in logical px
    lat0: number; lat1: number;
    y0: number; y1: number;
    color?: number;
    altColor?: number;
    altPeriod?: number; // arc px per colour patch
    closed?: boolean;
    /** Ride the course's elevation profile instead of sitting flat. */
    followElev?: boolean;
    /** Lateral quad rows: one flat quad per band. A single quad spanning the
     *  whole width is a straight chord under curved snow, so its middle
     *  sinks through a crest even when both edges ride the surface. */
    latRows?: number;
    /** Per-vertex rgb override for course markings (sector gate bands).
     *  Painted on the road's own vertices: a mark built as its own mesh sits
     *  a hair above or below the drawn snow and either clips into it or
     *  hides under it, while painted vertices cannot. */
    paint?: (s: number, lat: number) => [number, number, number] | null;
    /** Crisp checker cells appended as duplicated vertices over [s0, s1).
     *  The road grid shares vertices between neighbouring cells, so per-
     *  vertex colours interpolate across cell boundaries and read as smooth
     *  folds at grazing angles; own vertices per cell keep the checker hard. */
    checker?: {
      s0: number; s1: number; cellS: number; cellLat: number;
      a: THREE.Color; b: THREE.Color;
    };
  },
): THREE.Mesh {
  const { s0 = 0, s1 = track.length, step, lat0, lat1, y0, y1 } = opts;
  const closed = opts.closed ?? (s0 === 0 && s1 >= track.length);
  const rows = opts.latRows ?? 1;
  const span = closed ? track.length : ((s1 - s0) % track.length + track.length) % track.length;
  const steps = Math.max(2, Math.round(span / step));
  const cA = new THREE.Color(opts.color ?? COLORS.road);
  const cB = new THREE.Color(opts.altColor ?? opts.color ?? COLORS.road);
  const c = new THREE.Color();
  const positions: number[] = [];
  const colors: number[] = [];
  // Vertex grid: steps columns around the arc by rows bands across, indexed.
  // An unindexed ribbon gives every triangle its own face normal, and a
  // curved bank then shades as a lattice of hard diamond facets; shared
  // vertices let computeVertexNormals average across the quad seams.
  const lift = (f: { x: number; z: number; nx: number; nz: number }, lat: number): number =>
    // Each edge rides the snow field under *it*, not the centreline profile:
    // on the inside of a curve the nearest bit of course is not at this arc
    // length, so a profile-height road sinks into its own bank. Sampling the
    // same surface the terrain mesh draws keeps them glued together.
    opts.followElev ? groundY(track, f.x + f.nx * ws(lat), f.z + f.nz * ws(lat)) : 0;
  const cols = closed ? steps : steps + 1;
  for (let i = 0; i < cols; i++) {
    const sa = s0 + (span * (i % steps)) / steps;
    const f = frame(track, sa);
    const patch = opts.altColor !== undefined && Math.floor(sa / (opts.altPeriod ?? 40)) % 2 === 1;
    c.copy(patch ? cB : cA);
    for (let r = 0; r <= rows; r++) {
      const lat = lat0 + ((lat1 - lat0) * r) / rows;
      const y = y0 + ((y1 - y0) * r) / rows;
      positions.push(f.x + f.nx * ws(lat), y + lift(f, lat), f.z + f.nz * ws(lat));
      const painted = opts.paint?.(sa, lat);
      if (painted) colors.push(painted[0], painted[1], painted[2]);
      else colors.push(c.r, c.g, c.b);
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < steps; i++) {
    for (let r = 0; r < rows; r++) {
      const a = i * (rows + 1) + r;
      const b = a + 1;
      const d = ((i + 1) % cols) * (rows + 1) + r;
      const e = d + 1;
      // Winding chosen for +Y normals: (a, b, e) and (a, e, d).
      indices.push(a, b, e, a, e, d);
    }
  }
  if (opts.checker) {
    const { s0: ks0, s1: ks1, cellS, cellLat, a: ka, b: kb } = opts.checker;
    const nCols = Math.max(1, Math.round((ks1 - ks0) / cellS));
    const nRows = Math.max(1, Math.round((lat1 - lat0) / cellLat));
    const base = positions.length / 3;
    const liftAt = (sa: number, lat: number): number => {
      const ff = frame(track, sa);
      return opts.followElev
        ? groundY(track, ff.x + ff.nx * ws(lat), ff.z + ff.nz * ws(lat))
        : 0;
    };
    for (let c = 0; c < nCols; c++) {
      for (let r = 0; r < nRows; r++) {
        const sa = ks0 + c * cellS;
        const latA = lat0 + r * cellLat;
        const latB = latA + cellLat;
        // A hair over the road quads underneath: coplanar duplicates z-fight.
        const lift = ws(0.06);
        const corners: [number, number][] = [
          [sa, latA], [sa, latB], [sa + cellS, latB], [sa + cellS, latA],
        ];
        for (const [s, lat] of corners) {
          const ff = frame(track, s);
          positions.push(
            ff.x + ff.nx * ws(lat),
            y0 + liftAt(s, lat) + lift,
            ff.z + ff.nz * ws(lat),
          );
        }
        const cc = (c + r) % 2 === 0 ? ka : kb;
        for (let k = 0; k < 4; k++) colors.push(cc.r, cc.g, cc.b);
        const i0 = base + (c * nRows + r) * 4;
        indices.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/** One fir: trunk plus three stacked cones. The mid tier fills the gap
 *  between the wide skirt and the snow cap so the silhouette reads full;
 *  the top cone is the snow cap, so every tree reads snow-topped in every
 *  scene and the cap material is shared and cooled by the conditions
 *  preset for dusk and night. */
export function makeTree(
  size: number,
  mats: { trunk: THREE.MeshLambertMaterial; low: THREE.MeshLambertMaterial; top: THREE.MeshBasicMaterial },
): THREE.Group {
  const g = new THREE.Group();
  const h = ws(size) * 1.6; // logical px → units, a bit taller than drawn
  // Materials are shared across every tree: one tint change re-lights the
  // whole forest for the time of day.
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(ws(0.9), ws(1.1), h * 0.18, 5),
    mats.trunk,
  );
  trunk.position.y = h * 0.09;
  // Each cone's rim (its base edge) is the silhouette's slice boundary. The
  // three rims sit on even bands between the skirt base and the cap base,
  // so the visible slice spacing is uniform at every tree size; the mid
  // tier's rim is exactly halfway, which lifts it off the skirt's rim.
  const rimLow = h * 0.18;
  const rimTop = h * 0.75;
  const rimMid = (rimLow + rimTop) / 2;
  const low = new THREE.Mesh(
    new THREE.ConeGeometry(ws(size) * 0.62, h * 0.62, 7),
    mats.low,
  );
  low.position.y = rimLow + h * 0.31;
  const mid = new THREE.Mesh(
    new THREE.ConeGeometry(ws(size) * 0.51, h * 0.56, 7),
    mats.low,
  );
  mid.position.y = rimMid + h * 0.28;
  const top = new THREE.Mesh(
    new THREE.ConeGeometry(ws(size) * 0.4, h * 0.5, 7),
    mats.top,
  );
  top.position.y = rimTop + h * 0.25;
  for (const m of [trunk, low, mid, top]) m.castShadow = true;
  g.add(trunk, low, mid, top);
  return g;
}

/**
 * One pickup as a flat 2D projection on a billboard plane, the same way the
 * racers are illustrated frames. Headless (no DOM) the texture is skipped
 * and the plane falls back to its solid colour. Exported so the renderer can
 * build a pool of roaming pickup meshes.
 */
export function makePickupMesh(kind: 'candy' | 'present'): THREE.Mesh {
  const canvas = makePickupCanvas(kind);
  const mat = new THREE.MeshBasicMaterial({
    color: canvas ? 0xffffff : (kind === 'candy' ? COLORS.candyRed : COLORS.giftRed),
    transparent: true,
    alphaTest: 0.05,
  });
  if (canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.map = tex;
  }
  // Plane size in world units, ~20% under the original footprint so the
  // course reads calmer at speed; both stay easy to spot from the sled.
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.scale.setScalar(ws(kind === 'candy' ? 5.6 : 7.2));
  return mesh;
}

/** Yaw a billboard plane to face a camera, like the racer sprites. */
export function yawToCamera(obj: THREE.Object3D, cam: THREE.Camera): void {
  obj.rotation.y = Math.atan2(
    cam.position.x - obj.position.x,
    cam.position.z - obj.position.z,
  );
}

/** The clocktower: dark keep, pyramid roof, one amber face toward the course. */
function makeClocktower(): THREE.Group {
  const g = new THREE.Group();
  const keep = new THREE.Mesh(
    new THREE.BoxGeometry(ws(13), ws(46), ws(13)),
    new THREE.MeshLambertMaterial({ color: COLORS.tower }),
  );
  keep.position.y = ws(23);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(ws(11), ws(14), 4),
    new THREE.MeshLambertMaterial({ color: 0x241f33 }),
  );
  roof.position.y = ws(46) + ws(7);
  roof.rotation.y = Math.PI / 4;
  // The amber face sits just proud of the keep's south wall so the sweeper
  // approach always catches it; embedded flush, Lambert lighting killed it.
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(ws(4.4), 20),
    new THREE.MeshBasicMaterial({ color: COLORS.amber }),
  );
  face.position.set(0, ws(38), ws(7.2));
  // Hands pivot at the face centre (geometry offset so the origin is the
  // pivot); the renderer drives them from the race leader: the minute hand
  // turns once per lap and the hour hand half a turn over the whole
  // distance, meeting on the bell when the last sled finishes.
  const handMat = new THREE.MeshBasicMaterial({ color: 0x2a1608 });
  const minute = makeHand(ws(3.4), ws(0.5), handMat);
  const hour = makeHand(ws(2.3), ws(0.65), handMat);
  minute.position.set(0, ws(38), ws(7.35));
  hour.position.set(0, ws(38), ws(7.4));
  keep.castShadow = true;
  g.add(keep, roof, face, minute, hour);
  g.userData.clock = { minute, hour };
  return g;
}

/** Clock hand: a bar whose origin sits at the dial centre, pointing +y. */
function makeHand(len: number, width: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.BoxGeometry(width, len, 0.3);
  geo.translate(0, len / 2, 0);
  return new THREE.Mesh(geo, mat);
}

/** The toy workshop: low warm-lit building with a gable roof. */
export function makeWorkshop(): THREE.Group {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(ws(30), ws(10), ws(16)),
    new THREE.MeshLambertMaterial({ color: COLORS.workshop }),
  );
  wall.position.y = ws(5);
  // thetaStart puts one prism corner on local +X, so the single rotation.z
  // below lays the axis along the wall's long side with the apex pointing up;
  // any extra yaw spins the gable into a sideways fin (the stray-geometry bug).
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(ws(9.5), ws(9.5), ws(31), 3, 1, false, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: COLORS.roof }),
  );
  roof.rotation.z = Math.PI / 2;
  roof.position.y = ws(12.4);
  wall.castShadow = true;
  const winMat = new THREE.MeshBasicMaterial({ color: COLORS.amber });
  for (let i = 0; i < 3; i++) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(ws(3.4), ws(4.4)), winMat);
    win.position.set(ws(-8 + i * 8), ws(5.4), ws(8.1));
    g.add(win);
  }
  g.add(wall, roof);
  // Exposed so the conditions preset can brighten the windows at night.
  g.userData.windows = winMat;
  return g;
}

export function buildCourse(track: Track): CourseRefs {
  const group = new THREE.Group();
  const L = track.length;

  // Snow height in logical px: landmarks stand on the same surface the
  // terrain mesh draws, not on a separate estimate.
  const ground = (lx: number, ly: number): number => groundL(track, lx, ly);
  // ... and the same height in world units for the world-space placements.
  const snow = (x: number, z: number): number => groundY(track, x, z);
  // Meshes laid on the snow, collected for the clearance assertion in tests.
  const overlays: THREE.Object3D[] = [];

  // The far plain: big enough to read at speed and to reach the horizon. The
  // terrain patch below covers the neighbourhood of the course and meets it at
  // the same height, so a hill rises out of flat snow without a seam.
  const flat = new THREE.Mesh(
    new THREE.PlaneGeometry(ws(1400), ws(1000)),
    new THREE.MeshLambertMaterial({ color: COLORS.snow }),
  );
  flat.rotation.x = -Math.PI / 2;
  flat.position.y = -0.05;
  flat.receiveShadow = true;
  group.add(flat, buildTerrain(track));

  // Groomed lavender road with alternating shading patches. The finish
  // checker and the sector gate bands are painted into the road's own
  // vertices (see paint) so they ride the drawn snow exactly.
  const checkA = new THREE.Color(COLORS.checkA);
  const checkB = new THREE.Color(COLORS.checkB);
  const gateTint = new THREE.Color(0x968cc8);
  const gateSs = track.gates.slice(1).map((g) => g.s);
  const paint = (s: number, lat: number): [number, number, number] | null => {
    void lat;
    for (const gs of gateSs) {
      if (Math.abs(s - gs) < 6) return [gateTint.r, gateTint.g, gateTint.b];
    }
    return null;
  };
  const road = ribbon(track, {
    step: 6,
    lat0: -HALF_W, lat1: HALF_W,
    y0: ws(0.3), y1: ws(0.3),
    color: COLORS.road, altColor: COLORS.roadAlt, altPeriod: 22,
    followElev: true,
    // Six bands: a hairpin curves hard across the road width, and each band
    // has to stay flat enough not to chord through the snow.
    latRows: 6,
    paint,
    // 24 logical px deep (~12 world): shallower bands hide behind the sled
    // sprite at chase-camera distance and never read as a finish line.
    checker: { s0: 0, s1: 24, cellS: 6, cellLat: 8, a: checkA, b: checkB },
  });
  road.name = 'road';
  group.add(road);
  overlays.push(road);

  // Snowbanks: raised, beveled, alternating patches. Both sides. The bank
  // profile rises from the road edge to a crest, then falls away outward.
  for (const side of [-1, 1] as const) {
    const inner = side * HALF_W;
    const crest = side * (HALF_W + BANK * 0.55);
    const outer = side * (HALF_W + BANK);
    for (const band of [
      // Lifted a hair over the road edge: a bank quad that only grazes the
      // snow lets the terrain triangles show through it.
      { lat0: inner, lat1: crest, y0: ws(0.5), y1: ws(2.8), color: COLORS.bankA, altColor: COLORS.bankB },
      { lat0: crest, lat1: outer, y0: ws(2.8), y1: ws(0.6), color: COLORS.bankB, altColor: COLORS.bankA },
    ]) {
      const bank = ribbon(track, {
        step: 6,
        ...band,
        altPeriod: 46,
        followElev: true,
        latRows: 3,
      });
      bank.name = 'bank';
      group.add(bank);
      overlays.push(bank);
    }
  }

  // The millpond, when the course has one: still turquoise ice inside the
  // sweeper's beveled lip, with a few pale cracks.
  const p = track.sceneryOf('pond');
  if (p) {
    const ice = new THREE.Mesh(
      new THREE.CircleGeometry(1, 28),
      new THREE.MeshLambertMaterial({ color: COLORS.ice }),
    );
    ice.scale.set(ws(p.rx), 1, ws(p.ry));
    ice.rotation.x = -Math.PI / 2;
    ice.position.set(wx(p.x), ws(0.3 + ground(p.x, p.y)), wz(p.y));
    ice.receiveShadow = true;
    group.add(ice);

    // Beveled lip: a snow ring tilted up around the ice.
    const lip = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.14, 28),
      new THREE.MeshLambertMaterial({ color: COLORS.lip }),
    );
    lip.scale.set(ws(p.rx), ws(p.ry), 1);
    lip.rotation.x = -Math.PI / 2 + 0.26;
    lip.position.set(wx(p.x), ws(0.9 + ground(p.x, p.y)), wz(p.y));
    group.add(lip);

    // Pale cracks: a handful of short lines across the ice.
    {
      const rng = seededRng(777);
      const pts: number[] = [];
      const crackY = ws(0.2 + ground(p.x, p.y));
      for (let i = 0; i < 6; i++) {
        const a = rng() * Math.PI * 2;
        const r0 = ws(p.rx) * (0.15 + rng() * 0.3);
        const r1 = ws(p.rx) * (0.55 + rng() * 0.35);
        const a2 = a + (rng() - 0.5) * 0.5;
        pts.push(
          wx(p.x) + Math.cos(a) * r0, crackY, wz(p.y) + Math.sin(a) * r0 * (p.ry / p.rx),
          wx(p.x) + Math.cos(a2) * r1, crackY, wz(p.y) + Math.sin(a2) * r1 * (p.ry / p.rx),
        );
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      group.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: COLORS.iceCrack })));
    }
  }

  // Timber posts on the outside edge: spaced markers that make speed visible.
  {
    const postGeo = new THREE.CylinderGeometry(ws(0.7), ws(0.9), ws(6), 5);
    const postMat = new THREE.MeshLambertMaterial({ color: COLORS.post });
    const capMat = new THREE.MeshLambertMaterial({ color: COLORS.bankA });
    const capGeo = new THREE.SphereGeometry(ws(0.95), 6, 4);
    const n = Math.floor(L / 34);
    for (let i = 0; i < n; i++) {
      const s = (i / n) * L;
      const f = frame(track, s);
      const lat = -(HALF_W + BANK * 0.8);
      const px = f.x + f.nx * ws(lat);
      const pz = f.z + f.nz * ws(lat);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, ws(3) + snow(px, pz), pz);
      post.castShadow = true;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(post.position.x, ws(6.1) + snow(px, pz), post.position.z);
      group.add(post, cap);
    }
  }

  // Firs in a few distinct silhouettes, kept outside the banks. Shared
  // materials so the conditions preset can re-tint the forest at once.
  const treeMats = {
    trunk: new THREE.MeshLambertMaterial({ color: COLORS.trunk }),
    low: new THREE.MeshLambertMaterial({ color: COLORS.fir }),
    top: new THREE.MeshBasicMaterial({ color: COLORS.firSnow }),
  };
  const trees = new THREE.Group();
  for (const t of makeTrees(track)) {
    const tree = makeTree(t.size, treeMats);
    const f = frame(track, t.s);
    const tx = f.x + f.nx * ws(t.lat);
    const tz = f.z + f.nz * ws(t.lat);
    tree.position.set(tx, snow(tx, tz), tz);
    tree.rotation.y = (t.s * 0.7) % (Math.PI * 2);
    trees.add(tree);
  }
  group.add(trees);

  // Landmarks the def places beside the course: a clocktower with one amber
  // face and a workshop with warm windows. Either may be missing.
  let clock: CourseRefs['clock'] = null;
  const towerSpot = track.sceneryOf('tower');
  if (towerSpot) {
    const tower = makeClocktower();
    tower.name = 'clocktower';
    tower.position.set(wx(towerSpot.x), ws(ground(towerSpot.x, towerSpot.y)), wz(towerSpot.y));
    // Face the +z clock dial toward the point the def names.
    tower.rotation.y = Math.atan2(
      wx(towerSpot.faceX) - wx(towerSpot.x), wz(towerSpot.faceY) - wz(towerSpot.y),
    );
    group.add(tower);
    clock = tower.userData.clock as { minute: THREE.Object3D; hour: THREE.Object3D };
  }
  const windows: THREE.MeshBasicMaterial[] = [];
  const workshopSpot = track.sceneryOf('workshop');
  if (workshopSpot) {
    const workshop = makeWorkshop();
    workshop.name = 'workshop';
    workshop.position.set(
      wx(workshopSpot.x), ws(ground(workshopSpot.x, workshopSpot.y)), wz(workshopSpot.y),
    );
    group.add(workshop);
    windows.push(workshop.userData.windows);
  }

  // Chevron boost strip on the inside exit of the sweeper: a glowing cyan
  // ribbon tangent to the road, with brighter chevron arrows.
  const { s0, s1, lat: stripLat } = track.boostStrip;
  const boostMat = new THREE.MeshBasicMaterial({
    color: COLORS.chevron, transparent: true, opacity: 0.75,
  });
  const strip = ribbon(track, {
    s0, s1, step: 4,
    lat0: stripLat - 11, lat1: stripLat + 11,
    // Lifted clear of the snow grid's cell kinks: a strip triangle that
    // spans two cells dips below the crease between them.
    y0: ws(0.7), y1: ws(0.7),
    followElev: true,
    latRows: 4,
  });
  strip.material = boostMat;
  strip.name = 'boost strip';
  group.add(strip);
  overlays.push(strip);
  {
    const chevMat = new THREE.MeshBasicMaterial({
      color: 0xb8f7ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    });
    const shape = new THREE.Shape();
    shape.moveTo(-0.8, -0.6);
    shape.lineTo(0, 0.6);
    shape.lineTo(0.8, -0.6);
    shape.lineTo(0, -0.1);
    shape.closePath();
    const chevGeo = new THREE.ShapeGeometry(shape);
    // Bake the flat orientation into the geometry (tip toward -z) so the only
    // per-instance rotation is a single yaw; mixing rotation.x and rotation.z
    // on one Euler left the arrows pointing in random directions.
    chevGeo.rotateX(-Math.PI / 2);
    const span = ((s1 - s0) % L + L) % L;
    const n = Math.max(2, Math.round(span / 9));
    for (let i = 0; i < n; i++) {
      const s = s0 + (span * (i + 0.5)) / n;
      const f = frame(track, s);
      const chev = new THREE.Mesh(chevGeo, chevMat);
      chev.scale.setScalar(ws(6));
      const cx = f.x + f.nx * ws(stripLat);
      const cz = f.z + f.nz * ws(stripLat);
      // Lie the arrow on the snow plane under it, tipped along the track:
      // a flat arrow pinned to one height has its tips buried on a slope.
      // Sample the normal over the arrow's extent, not at one point: on a
      // valley the tip of a point-sampled arrow digs into the far side.
      const nrm = groundNormal(track, cx, cz, 3);
      const tip = new THREE.Vector3(f.tx, 0, f.tz).normalize();
      tip.addScaledVector(nrm, -tip.dot(nrm)).normalize();
      const back = tip.clone().negate();
      const right = new THREE.Vector3().crossVectors(nrm, back);
      chev.setRotationFromMatrix(new THREE.Matrix4().makeBasis(right, nrm, back));
      chev.position.set(cx, ws(0.6) + snow(cx, cz), cz);
      chev.name = 'chevron';
      group.add(chev);
      overlays.push(chev);
    }
  }

  // Pickups, positioned from the same FeatureSpots the sim uses and resting on
  // the snow under them.
  const spots: CourseRefs['spots'] = [];
  for (const spot of track.candySpots) {
    const mesh = makePickupMesh('candy');
    mesh.position.set(wx(spot.x), ws(4.6) + snow(wx(spot.x), wz(spot.y)), wz(spot.y));
    mesh.userData.baseY = mesh.position.y;
    group.add(mesh);
    spots.push({ mesh, spot, kind: 'candy' });
  }
  for (const spot of track.presentSpots) {
    const mesh = makePickupMesh('present');
    // Plane centres sit half a box height above the snow.
    mesh.position.set(wx(spot.x), ws(4.5) + snow(wx(spot.x), wz(spot.y)), wz(spot.y));
    mesh.userData.baseY = mesh.position.y;
    group.add(mesh);
    spots.push({ mesh, spot, kind: 'present' });
  }

  return {
    group, boostMat, spots, trees, clock,
    windows, overlays,
    firs: { low: treeMats.low, top: treeMats.top },
  };
}

/**
 * Sky bodies: a moon disc, a sparse star field and a warm sun disc. The
 * conditions preset flips visibility; refs hang off userData so the
 * function still returns a plain Group for the headless tests.
 */
export function buildSky(): THREE.Group {
  const g = new THREE.Group();
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(9, 24),
    new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false }),
  );
  moon.position.set(-140, 95, -260);
  moon.lookAt(0, 0, 0);
  // A pale warm disc on the opposite side for the daytime presets.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(11, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff0c8, fog: false }),
  );
  sun.position.set(120, 130, -240);
  sun.lookAt(0, 0, 0);
  g.add(moon, sun);
  const rng = seededRng(1225);
  const pts: number[] = [];
  for (let i = 0; i < 220; i++) {
    const a = rng() * Math.PI * 2;
    const r = 380 + rng() * 120;
    const y = 30 + rng() * 260;
    pts.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xf2f4ff, size: 1.6, sizeAttenuation: false, fog: false,
  }));
  g.add(stars);
  g.userData.sky = { moon, sun, stars };
  return g;
}

/** One key light (sun or moon) + one soft fill: consistent shadows, quiet snow.
 * Refs hang off userData; the conditions preset retints and repositions them. */
export function buildLights(): THREE.Group {
  const g = new THREE.Group();
  const hemi = new THREE.HemisphereLight(0x39406e, 0x141830, 0.85);
  const key = new THREE.DirectionalLight(0xbfd2ff, 1.1);
  key.position.set(-60, 90, -70);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const cam = key.shadow.camera;
  cam.left = -160; cam.right = 160; cam.top = 160; cam.bottom = -160;
  cam.near = 10; cam.far = 400;
  // The target rides in the graph so repositioning it (the shadow box follows
  // the sled) updates its world matrix like any other object.
  g.add(hemi, key, key.target);
  g.userData.lights = { hemi, key };
  return g;
}
