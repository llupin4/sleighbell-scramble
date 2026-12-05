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

/**
 * Hill grades. A course's elevation profile is shape; this is the price of
 * it. A climb costs top speed and a descent gives a little back, bounded so a
 * steep hill can never stall a sled or turn a crest into a launch. Flat
 * courses have no grade at all and are untouched by these numbers.
 */
export const GRADE = {
  /** Top-speed change per unit of grade: a 0.2 climb costs 7% of top speed. */
  effect: 0.35,
  /** Slowest a climb may take a sled. */
  minMult: 0.86,
  /** Quickest a descent may take one; gravity is not a boost strip. */
  maxMult: 1.12,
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

/** Snowball Sling: lobbed straight ahead, it bounces once and then bursts on
 *  contact with a rival or on its next landing. A hit briefly slows the rival
 *  and kicks their sled sideways while they keep steering; a shield absorbs
 *  the shot. The renderer draws a ground shadow so the bounce reads. */
export const SLING = {
  /** Muzzle speed along the thrower's heading. */
  speed: 110,
  /** Height the lob leaves the hand and its upward velocity. */
  startZ: 6,
  launchUp: 30,
  /** Gravity pulling the lob back down, px/s^2. */
  gravity: 110,
  /** Upward velocity kept after the one allowed bounce. */
  bounceKeep: 0.55,
  /** Landings allowed; the landing after that bursts the snowball. */
  bounces: 1,
  /** Contact only counts while the snowball is this low. */
  hitZ: 14,
  /** Hit radius against a sled centre. */
  radius: 8,
  /** Lifetime cap before the snowball melts into the snow. */
  life: 3,
  /** Speed loss factor while slowed by a hit. */
  slowMult: 0.55,
  /** Slowness duration. */
  slowTime: 1.2,
  /** Sideways kick applied to the hit sled, px/s. */
  kick: 60,
};

/** Cookie Tin: drops a fan of three gingerbread cookies behind the sled.
 *  The gaps admit a sled, so a rival has to commit to a line; touching a
 *  cookie makes that sled slide wide for a moment and crumbles the cookie.
 *  One tin can only slip a given racer once. */
export const COOKIE = {
  /** Cookies dropped per tin. */
  count: 3,
  /** Lateral spacing across the fan, in the thrower's frame. */
  spread: 26,
  /** Distance behind the sled; the fan edges trail slightly further. */
  behind: 24,
  /** Hit radius against a sled centre. */
  radius: 6,
  /** Active lifetime on the snow. */
  life: 6,
  /** Lateral slide duration after a hit. */
  slideTime: 0.7,
  /** Lateral acceleration while sliding, px/s^2. */
  slideAccel: 160,
};

/** Holly Runners: holly lashed to the runners carries a sled through deep
 *  snow at normal racing speed. Banks, boundaries and gates still apply. */
export const HOLLY = {
  /** Seconds the runners hold. */
  duration: 3,
};

/** Dinner Bell: one ring sends a short-range pulse around the sled. Rivals
 *  inside the reach get a single outward nudge and keep steering; the ring
 *  the player sees is drawn to exactly this reach. */
export const BELL = {
  /** Pulse reach from the ringing sled, px. */
  radius: 30,
  /** Outward impulse on a rival inside the reach, px/s. */
  nudge: 90,
  /** Seconds the visible ring takes to cross the reach. */
  ringTime: 0.45,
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