// Racer sprites in the 3D scene: illustrated 2D frames on billboards,
// oriented per rendering camera. In split-screen the same scene is rendered
// twice, so each sprite is re-oriented right before its camera renders —
// P2's viewpoint can never change how Juniper faces P1.
//
// Frame choice is pure math (pickFrame) so tests can assert which pose a
// camera would show without a GPU: rear when the sled travels away, front
// when it comes toward, mirrored side frames during passes and spins.

import * as THREE from 'three';
import { shortestAngleDiff } from '../chase';
import type { Racer, Sim } from '../../game/sim';
import type { FrameName } from './spriteart';
import { surfaceY, wx, wz, ws } from './convert';
import { BELL } from '../../game/constants';

/** World height of a sled sprite, units. Road is 24 units wide. */
export const SLED_H = 3.4;

export interface FramePick {
  frame: FrameName;
  /** Roll applied around the runner contact line (radians). */
  roll: number;
}

/**
 * Which directional frame a camera sees, and how much the sled leans.
 * heading is the sim heading (x right, y down); positions are world XZ;
 * camForward is the camera's view direction on the ground plane.
 */
export function pickFrame(
  heading: number,
  racer: { x: number; z: number },
  camPos: { x: number; z: number },
  camForward: { x: number; z: number },
  drift: number,
): FramePick {
  // Travel direction in world XZ: sim +x → world +X, sim +y → world +Z.
  const dx = Math.cos(heading);
  const dz = Math.sin(heading);
  // Away-ness: +1 when the sled moves directly away from the camera.
  let rx = racer.x - camPos.x;
  let rz = racer.z - camPos.z;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  const away = dx * rx + dz * rz;

  let frame: FrameName;
  if (away > 0.35) {
    frame = 'rear';
  } else if (away < -0.55) {
    frame = 'front';
  } else {
    // Camera right axis on the ground plane (three.js convention: forward
    // (fx, fz) has right (-fz, fx)). Sled appears to travel right → sideR.
    const rightness = dx * -camForward.z + dz * camForward.x;
    frame = rightness > 0 ? 'sideR' : 'sideL';
  }
  // Lean into drift, clamped like the old chase renderer's tilt.
  const roll = Math.max(-0.5, Math.min(0.5, drift)) * 0.55;
  return { frame, roll };
}

/** Interpolated racer copy for smooth motion between fixed sim steps. */
export function interpRacer(r: Racer, alpha: number): Racer {
  if (alpha >= 1) return r;
  return {
    ...r,
    x: r.prevX + (r.x - r.prevX) * alpha,
    y: r.prevY + (r.y - r.prevY) * alpha,
    heading: r.prevHeading + shortestAngleDiff(r.prevHeading, r.heading) * alpha,
  };
}

interface SpriteTextures {
  rear: THREE.Texture;
  front: THREE.Texture;
  sideL: THREE.Texture;
  sideR: THREE.Texture;
  /** Optional rear three-quarter frame for characters with drawn art. */
  rear34?: THREE.Texture;
  /** True when `rear` came from drawn art; enables the rear/rear34 split. */
  rearCustom?: boolean;
}

/**
 * Within the rear zone, split pure rear from the three-quarter view by how
 * oblique the camera is. With drawn rear art the split shows both frames as
 * the sled turns through space; without one (procedural rear only) the whole
 * zone uses the three-quarter frame so the drawn art stays on screen.
 */
export function rear34Variant(
  rightness: number,
  hasCustomRear: boolean,
): 'rear' | 'rear34' | 'rear34m' {
  if (!hasCustomRear) return rightness > 0 ? 'rear34m' : 'rear34';
  if (rightness > 0.35) return 'rear34m';
  if (rightness < -0.35) return 'rear34';
  return 'rear';
}

class RacerSprite {
  group = new THREE.Group();
  private pivot = new THREE.Group(); // yaw-billboarded per camera
  private mesh: THREE.Mesh;
  private shield: THREE.Mesh;
  private glow: THREE.Mesh;
  private haze: THREE.Mesh;
  private holly: THREE.Group;
  private marker?: THREE.Mesh; // human chevron marker
  private materials: Record<FrameName, THREE.Material> & { rear34?: THREE.Material };
  private customRear = false;

  constructor(public readonly racerId: number, tex: SpriteTextures, isHuman: boolean, slot: number) {
    // Geometry origin at the runner contact line so roll pivots on the ground.
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    this.materials = {
      rear: new THREE.MeshBasicMaterial({ map: tex.rear, transparent: true, alphaTest: 0.05 }),
      front: new THREE.MeshBasicMaterial({ map: tex.front, transparent: true, alphaTest: 0.05 }),
      sideL: new THREE.MeshBasicMaterial({ map: tex.sideL, transparent: true, alphaTest: 0.05 }),
      sideR: new THREE.MeshBasicMaterial({ map: tex.sideR, transparent: true, alphaTest: 0.05 }),
    };
    if (tex.rear34) {
      this.materials.rear34 = new THREE.MeshBasicMaterial({
        map: tex.rear34, transparent: true, alphaTest: 0.05,
      });
    }
    this.customRear = !!tex.rearCustom;
    this.mesh = new THREE.Mesh(geo, this.materials.rear);
    this.mesh.scale.set(SLED_H, SLED_H, 1);
    this.pivot.add(this.mesh);

    // Contact shadow anchored to the snow under the runners.
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 14),
      new THREE.MeshBasicMaterial({ color: 0x0b0e1d, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(SLED_H * 0.42, SLED_H * 0.3, 1);
    shadow.position.y = 0.04;

    // Boost glow on the snow behind the runners.
    this.glow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffb020, transparent: true, opacity: 0.4,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.scale.set(SLED_H * 0.75, SLED_H * 0.5, 1);
    this.glow.position.y = 0.07;
    this.glow.visible = false;

    // Slowed-by-puff cold haze.
    this.haze = new THREE.Mesh(
      new THREE.SphereGeometry(SLED_H * 0.55, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x78a0e6, transparent: true, opacity: 0.25, depthWrite: false }),
    );
    this.haze.position.y = SLED_H * 0.45;
    this.haze.visible = false;

    // Shield ring, billboarded with the sprite.
    this.shield = new THREE.Mesh(
      new THREE.RingGeometry(SLED_H * 0.52, SLED_H * 0.6, 20),
      new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
    );
    this.shield.position.y = SLED_H * 0.45;
    this.shield.visible = false;

    // Holly wrapped around the runners: two sprigs with berries, shown while
    // the effect carries the sled through deep snow.
    this.holly = new THREE.Group();
    for (const side of [-1, 1]) {
      const sprig = new THREE.Group();
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(SLED_H * 0.13, SLED_H * 0.34, 5),
        new THREE.MeshBasicMaterial({ color: 0x2f7d32 }),
      );
      leaf.rotation.z = Math.PI / 2; // lie along the runner
      leaf.position.x = side * SLED_H * 0.06;
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(SLED_H * 0.07, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xd23b2e }),
      );
      berry.position.set(side * SLED_H * 0.18, SLED_H * 0.08, 0);
      sprig.add(leaf, berry);
      sprig.position.set(side * SLED_H * 0.28, SLED_H * 0.1, 0);
      this.holly.add(sprig);
    }
    this.holly.visible = false;
    this.pivot.add(this.holly);

    this.group.add(shadow, this.glow, this.haze, this.pivot);
    this.pivot.add(this.shield);

    // Human marker: a chevron pointing down, hovering directly above the
    // sled. It rides the yaw billboard so it faces whichever camera is
    // rendering, and reads from every angle unlike a side pennant.
    if (isHuman) {
      const color = slot === 1 ? 0x41d6ff : 0xffd23f;
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, 0.5);
      shape.lineTo(0, -0.1);
      shape.lineTo(0.5, 0.5);
      shape.lineTo(0.5, 0.18);
      shape.lineTo(0, -0.42);
      shape.lineTo(-0.5, 0.18);
      shape.closePath();
      this.marker = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
      );
      this.marker.scale.setScalar(SLED_H * 0.5);
      this.marker.position.y = SLED_H * 1.45;
      this.pivot.add(this.marker);
    }
  }

  /** Position + effect visibility from the current sim state. */
  update(sim: Sim, alpha: number, now: number): void {
    const r = interpRacer(this.find(sim), alpha);
    // On the snow under them, so a sled climbs a crest with the course.
    this.group.position.set(
      wx(r.x), surfaceY(sim.track, r.x, r.y), wz(r.y),
    );
    const boosting = sim.time < r.boostUntil;
    const slowed = sim.time < r.slowUntil;
    const shielded = sim.time < r.shieldUntil;
    this.glow.visible = boosting;
    this.haze.visible = slowed;
    this.shield.visible = shielded;
    this.holly.visible = sim.time < r.hollyUntil;
    if (this.marker) {
      this.marker.position.y = SLED_H * 1.45 + Math.sin(now * 4 + this.racerId) * 0.12;
    }
    if (shielded) {
      (this.shield.material as THREE.MeshBasicMaterial).opacity =
        0.5 + Math.sin(now * 8) * 0.25;
    }
  }

  private find(sim: Sim): Racer {
    const r = sim.racers[this.racerId];
    if (!r) throw new Error(`racer ${this.racerId} missing`);
    return r;
  }

  /** Re-orient the billboard for the camera about to render. */
  faceCamera(cam: THREE.Camera, heading: number, drift: number): void {
    const camPos = cam.position;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    const pick = pickFrame(
      heading,
      { x: this.group.position.x, z: this.group.position.z },
      { x: camPos.x, z: camPos.z },
      { x: fwd.x, z: fwd.z },
      drift,
    );
    // Rear zone: choose pure rear vs three-quarter (and its mirror) by how
    // oblique the camera is, so a turning sled reads as one rider rotating.
    let frame: FrameName | 'rear34' = pick.frame;
    let mirror = false;
    if (frame === 'rear' && this.materials.rear34) {
      const dx = Math.cos(heading);
      const dz = Math.sin(heading);
      const rightness = dx * -fwd.z + dz * fwd.x;
      const variant = rear34Variant(rightness, this.customRear);
      frame = variant === 'rear34m' ? 'rear34' : variant;
      mirror = variant === 'rear34m';
    }
    this.mesh.material = this.materials[frame] as THREE.Material;
    this.mesh.scale.set(mirror ? -SLED_H : SLED_H, SLED_H, 1);
    // Yaw billboard: face the camera around Y; roll leans into drift.
    const yaw = Math.atan2(camPos.x - this.group.position.x, camPos.z - this.group.position.z);
    this.pivot.rotation.set(0, yaw, 0);
    // Mirrored geometry flips the lean direction with it.
    const roll = mirror ? -pick.roll : pick.roll;
    this.mesh.rotation.z = roll;
    this.shield.rotation.z = roll * 0.5;
  }

  dispose(): void {
    for (const m of Object.values(this.materials)) m.dispose();
  }
}

export class RacerSprites {
  private byId = new Map<number, RacerSprite>();

  constructor(private scene: THREE.Scene) {}
  setLineup(sim: Sim, textures: (characterId: string) => SpriteTextures | null): void {
    this.clear();
    for (const r of sim.racers) {
      const tex = textures(r.character);
      if (!tex) continue; // headless: no canvas textures available
      const sprite = new RacerSprite(r.id, tex, r.isHuman, r.slot);
      this.byId.set(r.id, sprite);
      this.scene.add(sprite.group);
    }
  }

  /** Advance positions/effects from the sim once per tick. */
  update(sim: Sim, alpha: number, now: number): void {
    for (const s of this.byId.values()) s.update(sim, alpha, now);
  }

  /** Orient every sprite for one camera; call before each view renders. */
  faceAll(cam: THREE.Camera, sim: Sim, alpha: number): void {
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    // Camera view angle in the XZ plane, measured from +X like the sim heading.
    const viewAngle = Math.atan2(fwd.z, fwd.x);
    for (const s of this.byId.values()) {
      const r = interpRacer(sim.racers[s.racerId], alpha);
      // Drift between the camera's look direction and the sled heading gives
      // the lean; the sled leaning into the bend reads at rival scale too.
      s.faceCamera(cam, r.heading, shortestAngleDiff(viewAngle, r.heading));
    }
  }

  clear(): void {
    for (const s of this.byId.values()) {
      this.scene.remove(s.group);
      s.dispose();
    }
    this.byId.clear();
  }
}

/** Puff clouds: a small pool of three-sphere clusters on the snow. */
export class PuffClouds {
  private pool: THREE.Group[] = [];

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xf0f4ff, transparent: true, opacity: 0.85 });
      const a = new THREE.Mesh(new THREE.SphereGeometry(ws(4), 8, 6), mat);
      const b = new THREE.Mesh(new THREE.SphereGeometry(ws(3), 8, 6), mat);
      b.position.set(-ws(2.4), -ws(0.8), 0);
      const c = new THREE.Mesh(new THREE.SphereGeometry(ws(3.2), 8, 6), mat);
      c.position.set(ws(2.6), -ws(1), 0);
      g.add(a, b, c);
      g.position.y = ws(4);
      g.visible = false;
      this.pool.push(g);
      scene.add(g);
    }
  }

  update(sim: Sim): void {
    this.pool.forEach((g, i) => {
      const puff = sim.puffs[i];
      if (!puff) {
        g.visible = false;
        return;
      }
      g.visible = true;
      g.position.set(wx(puff.x), ws(4) + surfaceY(sim.track, puff.x, puff.y), wz(puff.y));
      const age = sim.time - puff.bornAt;
      const mat = (g.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.15, 1 - age / 3);
      g.scale.setScalar(1 + age * 0.25);
    });
  }
}

/** Snowball shots: a small icy ball arcing under gravity with a ground shadow
 *  pinned beneath it, so the bounce reads against the snow. */
export class SlingBalls {
  private pool: THREE.Group[] = [];

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(ws(2.6), 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xeef4ff }),
      );
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(ws(3), 12),
        new THREE.MeshBasicMaterial({
          color: 0x1b2340,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      );
      shadow.rotation.x = -Math.PI / 2;
      // Above the road ribbon (ws 0.3) and pond ice so the shadow never hides.
      shadow.position.y = ws(0.4);
      g.add(ball, shadow);
      g.visible = false;
      this.pool.push(g);
      scene.add(g);
    }
  }

  update(sim: Sim): void {
    this.pool.forEach((g, i) => {
      const s = sim.slings[i];
      if (!s) {
        g.visible = false;
        return;
      }
      g.visible = true;
      g.position.set(wx(s.x), surfaceY(sim.track, s.x, s.y), wz(s.y));
      // +ws(2.9) rests the ball on the road ribbon when z is 0.
      g.children[0].position.y = ws(s.z) + ws(2.9);
      // The shadow shrinks as the lob climbs so height reads at a glance.
      g.children[1].scale.setScalar(Math.max(0.5, 1 / (1 + s.z * 0.05)));
    });
  }
}

/** Dropped gingerbread cookies: a flat biscuit disc with an icing dot. */
export class CookieCrumbs {
  private pool: THREE.Group[] = [];

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(ws(2.4), ws(2.6), ws(0.8), 10),
        new THREE.MeshBasicMaterial({ color: 0x9c6b30 }),
      );
      base.position.y = ws(0.4);
      const icing = new THREE.Mesh(
        new THREE.CircleGeometry(ws(1.1), 8),
        new THREE.MeshBasicMaterial({ color: 0xf6f1e4 }),
      );
      icing.rotation.x = -Math.PI / 2;
      icing.position.y = ws(0.82);
      g.add(base, icing);
      g.visible = false;
      this.pool.push(g);
      scene.add(g);
    }
  }

  /** Cookies from the sim; the leftovers stay hidden. */
  update(sim: Sim): void {
    this.pool.forEach((g, i) => {
      const c = sim.cookies[i];
      g.visible = !!c;
      if (!c) return;
      g.position.set(wx(c.x), surfaceY(sim.track, c.x, c.y), wz(c.y));
    });
  }
}

/** Dinner Bell pulses: a ring that expands to exactly BELL.radius, then fades.
 *  The drawn reach and the sim's nudge reach come from the same constant. */
export class BellRings {
  private pool: THREE.Mesh[] = [];

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 28),
        new THREE.MeshBasicMaterial({
          color: 0xffe08a,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.pool.push(ring);
      scene.add(ring);
    }
  }

  update(sim: Sim): void {
    this.pool.forEach((ring, i) => {
      const b = sim.rings[i];
      const t = b ? (sim.time - b.bornAt) / BELL.ringTime : 1;
      ring.visible = !!b && t < 1;
      if (!b || t >= 1) return;
      ring.position.set(wx(b.x), ws(0.5) + surfaceY(sim.track, b.x, b.y), wz(b.y));
      ring.scale.setScalar(ws(2) + (ws(BELL.radius) - ws(2)) * t);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - t);
    });
  }
}
