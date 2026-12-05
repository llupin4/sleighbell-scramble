// TODO #19: Bell Shield absorbs exactly one hit from each new item and then
// clears, and the hit effects wear off so a sled regains full grip.

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Racer, Sim, StepInput } from '../src/game/sim';
import { COOKIE, SLING } from '../src/game/constants';

const USE: StepInput = { steer: 0, brake: false, boost: false, item: true };

function place(sim: Sim, racer: Racer, s: number, lat = 0): void {
  const sm = sim.track.sampleAt(s);
  racer.x = sm.x + sm.nx * lat;
  racer.y = sm.y + sm.ny * lat;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = 0;
  racer.vy = 0;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

function stepN(sim: Sim, n: number): void {
  for (let i = 0; i < n; i++) sim.step(noInputs(sim));
}

/** Two-racer sim with the shield on the target. */
function pair(seed = 31): { sim: Sim; me: Racer; target: Racer } {
  const sim = makeSim(2, mulberry32(seed));
  const me = sim.racers[0];
  const target = sim.racers[1];
  target.isHuman = true; // idle so nothing else disturbs the line
  place(sim, me, 60);
  place(sim, target, 60, 20);
  target.shieldUntil = sim.time + 5;
  return { sim, me, target };
}

describe('shield absorbs one of each and clears', () => {
  it('a snowball is absorbed, then the next one lands', () => {
    const { sim, me, target } = pair();
    place(sim, target, 110, 0); // on the lob's line, ahead
    me.item = 'sling';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    stepN(sim, 30);
    let hit = sim.events.find((e) => e.type === 'slingHit');
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(true);
    expect(target.shieldUntil).toBe(0);
    expect(target.slowUntil).toBeLessThanOrEqual(0);
    sim.events.length = 0;

    // Shield gone: the second lob slows instead.
    me.item = 'sling';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    stepN(sim, 30);
    hit = sim.events.find((e) => e.type === 'slingHit');
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(false);
    expect(target.slowUntil).toBeGreaterThan(sim.time);
  });

  it('a cookie is absorbed, then the next fan slips', () => {
    const { sim, me, target } = pair();
    me.item = 'cookie';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    target.x = sim.cookies[1].x;
    target.y = sim.cookies[1].y;
    sim.step(noInputs(sim));
    let hit = sim.events.find((e) => e.type === 'cookieHit');
    expect(hit && hit.type === 'cookieHit' && hit.blocked).toBe(true);
    expect(target.shieldUntil).toBe(0);
    expect(target.slideUntil).toBeLessThanOrEqual(0);
    sim.events.length = 0;

    // A fresh tin, no shield left: the middle cookie slips the target.
    me.item = 'cookie';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    const mid = sim.cookies.find((c) => c.owner === me.id && sim.time - c.bornAt < 0.1)!;
    target.x = mid.x;
    target.y = mid.y;
    sim.step(noInputs(sim));
    hit = sim.events.find((e) => e.type === 'cookieHit');
    expect(hit && hit.type === 'cookieHit' && hit.blocked).toBe(false);
    expect(target.slideUntil).toBeGreaterThan(sim.time);
  });

  it('a bell pulse is absorbed, then the next one nudges', () => {
    const { sim, me, target } = pair();
    me.item = 'bell';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    let hit = sim.events.find((e) => e.type === 'ringHit');
    expect(hit && hit.type === 'ringHit' && hit.blocked).toBe(true);
    expect(target.shieldUntil).toBe(0);
    expect(Math.hypot(target.vx, target.vy)).toBeLessThan(SLING.kick);
    sim.events.length = 0;

    me.item = 'bell';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    hit = sim.events.find((e) => e.type === 'ringHit');
    expect(hit && hit.type === 'ringHit' && hit.blocked).toBe(false);
    expect(Math.hypot(target.vx, target.vy)).toBeGreaterThan(10);
  });

  it('a slipped sled regains full grip once the slide wears off', () => {
    const { sim, me, target } = pair();
    target.shieldUntil = 0;
    me.item = 'cookie';
    sim.step([USE, ...noInputs(sim).slice(1)]);
    const mid = sim.cookies[1];
    target.x = mid.x;
    target.y = mid.y;
    sim.step(noInputs(sim));
    expect(target.slideUntil).toBeGreaterThan(sim.time);
    const during = Math.hypot(target.vx, target.vy);

    // Ride out the slide: velocity settles back to the plain racing target.
    stepN(sim, Math.ceil((COOKIE.slideTime + 1.2) / 0.016));
    const after = Math.hypot(target.vx, target.vy);
    expect(after).toBeGreaterThan(during);
    expect(Math.abs(target.heading - Math.atan2(
      sim.track.sampleAt(sim.track.project(target.x, target.y, -1).s + 34).ty,
      sim.track.sampleAt(sim.track.project(target.x, target.y, -1).s + 34).tx,
    ))).toBeLessThan(0.6);
  });
});