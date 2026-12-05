// All handling and race tuning lives here so a playtest can inform a
// small, local change. Values are in logical pixels and seconds.

export const SIM = {
  /** Fixed simulation step. Rendering interpolates nothing; 60Hz is plenty. */
  dt: 1 / 60,
  /** Max catch-up steps after a stall, so a long tab-out never teleports sleds. */
  maxCatchUpSteps: 6,
};

export const RACE = {
  /** Default target laps; about two minutes at clean-lap pace. */
  laps: 6,
  /** Lap choices offered on the conditions screen. */
  lapOptions: [3, 6, 9] as const,
  /** Countdown length before the gun (consumes no race time). */
  countdown: 3,
  racers: 6,
};

export const SLED = {
  /** Normal top speed. The lap is ~1090px, so this gives an ~19-21s clean lap. */
  topSpeed: 58,
  /** How fast velocity follows the heading (higher = more grip). */
  grip: 3.4,
  /** Steering rate in rad/s. */
  turn: 3.0,
  /** Steering multiplier while braking: braking tightens turns. */
  brakeTurnMult: 1.55,
  /** Top-speed multiplier while braking. */
  brakeSpeedMult: 0.6,
  /** Top-speed multiplier in deep snow. */
  snowMult: 0.45,
  /** Acceleration along the heading when below target speed. */
  accel: 90,
  /** Bank spring acceleration once past the snow bank. */
  bankPush: 260,
  /** Hard wall just beyond the bank. */
  bankExtra: 16,
  /** Speed below which a racer counts as stuck. */
  stuckSpeed: 7,
  /** Seconds stuck before recovery returns them to the last gate. */
  stuckTime: 3.5,
};

export const COLLIDE = {
  /** Sled collision radius in logical px, tuned so contact reads as the
   *  sled sprites touching (sprites are ~7px tall with transparent margins;
   *  a larger radius made sleds bump while visibly far apart). */
  radius: 3,
  /** Restitution for the collision impulse: 0 is dead stop, 1 is elastic. */
  bounce: 0.5,
  /** Closing speed above which a contact counts as a real bump (sound/event).
   *  Below this, sleds just press against each other silently. */
  bumpSpeed: 10,
};

export const BOOST = {
  /** Multiplier on normal top speed. */
  mult: 1.4,
  /** Duration of a burst, refreshed by overlap. */
  duration: 1.0,
};

export const CANDY = {
  cap: 6,
  /** Candies spent per boost. */
  cost: 3,
  /** Seconds before a collected disc returns. */
  respawn: 4,
};

export const PRESENT = {
  respawn: 4,
};

/**
 * Extra coins and powerups that pop in at random places on the course and
 * reappear somewhere else after a random delay, so the track never plays
 * the same twice. The fixed sweeper peppermints and workshop present stay.
 */
export const DYNAMIC = {
  /** Roaming coins per race, an inclusive random range. Halved after the
   *  first full board playtest: the pond read as chaotic. */
  candy: [3, 5] as const,
  /** Roaming powerups per race, an inclusive random range. */
  present: [1, 2] as const,
  /** Seconds before a roaming coin first appears (initial window). */
  candyAppear: [2, 8] as const,
  /** Seconds before a roaming present first appears. */
  presentAppear: [6, 16] as const,
  /** Collection respawn multiplier spread, around the base respawn. */
  jitter: [0.75, 1.5] as const,
};

export const PUFF = {
  /** Lifetime on the snow. */
  life: 3,
  /** Radius that triggers the hit. */
  radius: 11,
  /** Drop distance behind the thrower. */
  behind: 20,
  /** Speed loss factor while slowed. */
  slowMult: 0.7,
  /** Slowness duration. */
  slowTime: 1,
};

export const SHIELD = {
  /** Maximum life of a held/active shield. */
  duration: 5,
};

/** Snowball Sling: a fast, low-arc shot that flies straight down the track.
 *  Unlike the puff it is not consumed by its first victim: it keeps flying
 *  and spins out every rival it reaches, once each, until it melts. A shield
 *  absorbs the snowball entirely. Stacks up to SLING.stack in one slot. */
export const SLING = {
  /** Muzzle speed; comfortably faster than any sled on the pond. */
  speed: 128,
  /** Hit radius against a sled centre. */
  radius: 8,
  /** Lifetime before the snowball melts into the snow. */
  life: 2.2,
  /** Spin-out duration on a hit. */
  spinTime: 1.4,
  /** Pirouette rate while spun out, rad/s. */
  spinRate: 9,
  /** Top-speed multiplier while spun out. */
  spinMult: 0.35,
  /** Most snowballs held in one slot. */
  stack: 3,
};

export const BOT = {
  /** Per-bot top speed variation. */
  speedSpread: 0.07,
  /** Lookahead distance along the centreline. */
  lookahead: 34,
  /** Lane offset oscillation amplitude and frequency per bot. */
  laneAmp: 12,
  laneFreq: 0.35,
  /** Chance per second a bot spends candy on a boost when it has enough. */
  boostChance: 0.3,
  /** Delay range before a bot uses a held item. */
  itemDelay: [0.6, 2.2] as const,
};

export const SCORE = {
  /** Points per completed lap; laps carry the score, the bonus separates ties. */
  perLap: 100,
  /** Finish bonus for 1st through 6th. */
  placeBonus: [400, 250, 150, 90, 50, 20],
};

/** Sleds on the grid: the picked riders plus AI fillers, six in total. */
export const RACERS_PER_RACE = 6;

export const STORAGE_KEY = 'sleighbell-scramble.scores.v1';