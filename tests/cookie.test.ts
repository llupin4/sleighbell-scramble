// Cookie Tin: the fan of three cookies behind the sled, the slide-wide on a
// hit, the crumble of the cookie touched, one slip per tin, and the gaps a
// rival can thread.

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Racer, Sim } from '../src/game/sim';
import { COOKIE, SIM } from '../src/game/constants';

const USE: { steer: number; brake: boolean; boost: boolean; item: boolean } = {
  steer: 0,
  brake: false,
  boost: false,
  item: true,
};

/** Park a racer on the start/finish straight at arc length `s`, lateral `lat`. */
function onStraight(sim: Sim, racer: Racer, s: number, lat = 0): void {
  const sm = sim.track.sampleAt(s);
  racer.x = sm.x + sm.nx * lat;
  racer.y = sm.y + sm.ny * lat;
  racer.heading = Math.atan2(sm.ty, sm.tx);
  racer.vx = 0;
  racer.vy = 0;
  racer.hintIndex = -1;
  racer.stuckTime = 0;
}

/** Fan centre in world space plus the thrower's forward/right axes. */
function axes(racer: Racer): { fx: number; fy: number; rx: number; ry: number } {
  const fx = Math.cos(racer.heading);
  const fy = Math.sin(racer.heading);
  return { fx, fy, rx: -fy, ry: fx };
}

function drop(sim: Sim, racer: Racer): void {
  racer.item = 'cookie';
  sim.step([USE, ...noInputs(sim).slice(1)]);
}

describe('cookie tin', () => {
  it('drops a fan of three with gaps wide enough to steer through', () => {
    const sim = makeSim(2, mulberry32(11));
    const me = sim.racers[0];
    onStraight(sim, me, 60);
    drop(sim, me);
    expect(sim.cookies.length).toBe(COOKIE.count);

    const { fx, fy, rx, ry } = axes(me);
    const lats: number[] = [];
    for (const c of sim.cookies) {
      const dx = c.x - me.x;
      const dy = c.y - me.y;
      // Behind the sled...
      expect(dx * fx + dy * fy).toBeLessThan(0);
      // ...spread across the right-hand axis.
      lats.push(dx * rx + dy * ry);
    }
    lats.sort((a, b) => a - b);
    expect(lats[0]).toBeCloseTo(-COOKIE.spread, 0);
    expect(lats[1]).toBeCloseTo(0, 0);
    expect(lats[2]).toBeCloseTo(COOKIE.spread, 0);
    // The gap between cookie edges admits a sled.
    const gap = COOKIE.spread - COOKIE.radius * 2;
    expect(gap).toBeGreaterThan(2 * 3);
  });

  it('a hit slides the rival wide and crumbles only that cookie', () => {
    const sim = makeSim(2, mulberry32(11));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    onStraight(sim, me, 60);
    drop(sim, me);
    const mid = sim.cookies[1];
    // Put the rival on the middle cookie and let one step land the hit.
    rival.x = mid.x;
    rival.y = mid.y;
    sim.step(noInputs(sim));

    const hit = sim.events.find((e) => e.type === 'cookieHit');
    expect(hit && hit.type === 'cookieHit' && hit.blocked).toBe(false);
    expect(rival.slideUntil).toBeGreaterThan(sim.time);
    expect(sim.cookies.length).toBe(COOKIE.count - 1);
    // Sliding wide: velocity builds across the heading, steering untouched.
    const { rx, ry } = axes(rival);
    for (let i = 0; i < 20; i++) sim.step(noInputs(sim));
    const lateral = Math.abs(rival.vx * rx + rival.vy * ry);
    expect(lateral).toBeGreaterThan(0);
    const h0 = rival.heading;
    const inputs = noInputs(sim);
    inputs[1] = { ...inputs[1], steer: 1 };
    sim.step(inputs);
    expect(Math.abs(rival.heading - h0)).toBeGreaterThan(0);
  });

  it('one tin cannot slip the same racer three times', () => {
    const sim = makeSim(2, mulberry32(11));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    onStraight(sim, me, 60);
    drop(sim, me);
    const [a, , c] = sim.cookies;
    rival.x = a.x;
    rival.y = a.y;
    sim.step(noInputs(sim));
    expect(sim.events.filter((e) => e.type === 'cookieHit' && !e.blocked).length).toBe(1);
    expect(sim.cookies.length).toBe(2);

    // Same tin, second cookie: the rival is already slipped, it stays whole.
    rival.x = c.x;
    rival.y = c.y;
    sim.step(noInputs(sim));
    expect(sim.events.filter((e) => e.type === 'cookieHit' && !e.blocked).length).toBe(1);
    expect(sim.cookies.length).toBe(2);
  });

  it('a shield absorbs one cookie and clears', () => {
    const sim = makeSim(2, mulberry32(11));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    rival.shieldUntil = sim.time + 5;
    onStraight(sim, me, 60);
    drop(sim, me);
    const mid = sim.cookies[1];
    rival.x = mid.x;
    rival.y = mid.y;
    sim.step(noInputs(sim));

    const hit = sim.events.find((e) => e.type === 'cookieHit');
    expect(hit && hit.type === 'cookieHit' && hit.blocked).toBe(true);
    expect(rival.shieldUntil).toBe(0);
    expect(rival.slideUntil).toBeLessThanOrEqual(0);
    expect(sim.cookies.length).toBe(COOKIE.count - 1);
  });

  it('a rival threading the gap passes clean', () => {
    const sim = makeSim(2, mulberry32(11));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    onStraight(sim, me, 60);
    drop(sim, me);
    // Line up between the middle and right cookie, then drive through.
    const { fx, fy, rx, ry } = axes(me);
    const midLat = COOKIE.spread / 2;
    rival.x = me.x - fx * (COOKIE.behind + 10) + rx * midLat;
    rival.y = me.y - fy * (COOKIE.behind + 10) + ry * midLat;
    rival.heading = me.heading;
    rival.vx = fx * 60;
    rival.vy = fy * 60;
    for (let i = 0; i < 30; i++) sim.step(noInputs(sim));
    expect(sim.events.some((e) => e.type === 'cookieHit')).toBe(false);
    expect(sim.cookies.length).toBe(COOKIE.count);
  });

  it('cookies crumble away once the tin is spent', () => {
    const sim = makeSim(2, mulberry32(11));
    const me = sim.racers[0];
    onStraight(sim, me, 60);
    drop(sim, me);
    const steps = Math.ceil((COOKIE.life + 0.5) / SIM.dt);
    for (let i = 0; i < steps; i++) sim.step(noInputs(sim));
    expect(sim.cookies.length).toBe(0);
  });
});