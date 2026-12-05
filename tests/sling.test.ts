// Snowball Sling: the lob arc, its one bounce, the burst on contact or on the
// next landing, and the slow + sideways kick that keeps steering.

import { describe, expect, it } from 'vitest';
import { makeSim, mulberry32, noInputs } from './helpers';
import type { Racer, Sim, StepInput } from '../src/game/sim';
import { SIM, SLING, SLED } from '../src/game/constants';

const FIRE: StepInput = { steer: 0, brake: false, boost: false, item: true };

/** Park a racer on the start/finish straight at arc length `s`. */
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

/** Step until an event matches, or give up after `steps`. */
function stepUntil(sim: Sim, match: (e: { type: string }) => boolean, steps = 240) {
  for (let i = 0; i < steps; i++) {
    sim.step(noInputs(sim));
    const hit = sim.events.find(match);
    if (hit) return hit;
  }
  return undefined;
}

function fire(sim: Sim): void {
  sim.step([FIRE, ...noInputs(sim).slice(1)]);
}

describe('snowball sling', () => {
  it('lobs, bounces once, and bursts on the next landing', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    // Rivals parked behind: nothing in the line of the lob.
    onStraight(sim, me, 60);
    onStraight(sim, sim.racers[1], 20);
    me.item = 'sling';
    fire(sim);
    expect(sim.slings.length).toBe(1);

    // Mid-flight, just after the one bounce (first landing ~0.70s).
    for (let i = 0; i < 50; i++) sim.step(noInputs(sim));
    expect(sim.slings.length).toBe(1);
    expect(sim.slings[0].bounces).toBe(1);

    const burst = stepUntil(sim, (e) => e.type === 'slingBurst', 60);
    expect(burst).toBeDefined();
    expect(sim.slings.length).toBe(0);
  });

  it('a direct hit slows and kicks the rival, who keeps steering', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true; // idle target that holds the line
    onStraight(sim, me, 60);
    onStraight(sim, rival, 110);
    me.item = 'sling';
    fire(sim);

    const hit = stepUntil(sim, (e) => e.type === 'slingHit');
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(false);
    expect(rival.slowUntil).toBeGreaterThan(sim.time);
    expect(rival.slowFactor).toBe(SLING.slowMult);
    // Kicked sideways: most of the velocity is across the heading.
    const speed = Math.hypot(rival.vx, rival.vy);
    expect(speed).toBeGreaterThan(SLING.kick * 0.8);
    const lateral = Math.abs(
      -Math.sin(rival.heading) * rival.vx + Math.cos(rival.heading) * rival.vy,
    );
    expect(lateral).toBeGreaterThan(speed * 0.8);
    expect(sim.slings.length).toBe(0); // bursts on contact

    // Steering survives the hit: a steer input turns the sled normally.
    const h0 = rival.heading;
    const inputs = noInputs(sim);
    inputs[1] = { ...inputs[1], steer: 1 };
    sim.step(inputs);
    const turn = rival.heading - h0;
    expect(Math.abs(turn)).toBeGreaterThan(SLED.turn * SIM.dt * 0.5);
    expect(Math.abs(turn)).toBeLessThan(SLED.turn * SIM.dt * 1.5);
  });

  it('a bank shot off the snow still hits a rival beyond the bounce', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    onStraight(sim, me, 60);
    // Far enough that the lob must land once before reaching them.
    onStraight(sim, rival, 155);
    me.item = 'sling';
    fire(sim);

    const hit = stepUntil(sim, (e) => e.type === 'slingHit');
    expect(hit).toBeDefined();
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(false);
    expect(rival.slowUntil).toBeGreaterThan(sim.time);
  });

  it('a clean dodge leaves the rival untouched', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    onStraight(sim, me, 60);
    onStraight(sim, rival, 110, 26); // well off the line
    me.item = 'sling';
    fire(sim);

    const burst = stepUntil(sim, (e) => e.type === 'slingBurst', 120);
    expect(burst).toBeDefined();
    expect(sim.events.some((e) => e.type === 'slingHit')).toBe(false);
    expect(rival.slowUntil).toBeLessThanOrEqual(0);
  });

  it('a shield absorbs the shot instead of taking the slow', () => {
    const sim = makeSim(2, mulberry32(7));
    const me = sim.racers[0];
    const rival = sim.racers[1];
    rival.isHuman = true;
    onStraight(sim, me, 60);
    onStraight(sim, rival, 110);
    rival.shieldUntil = sim.time + 5;
    me.item = 'sling';
    fire(sim);

    const hit = stepUntil(sim, (e) => e.type === 'slingHit');
    expect(hit && hit.type === 'slingHit' && hit.blocked).toBe(true);
    expect(rival.shieldUntil).toBe(0);
    expect(rival.slowUntil).toBeLessThanOrEqual(0);
    expect(sim.slings.length).toBe(0);
  });
});