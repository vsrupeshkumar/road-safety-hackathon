// One place for the thresholds that decide whether a rider may interact, which
// observations count and how a warning is timed. Every value is an engineering
// assumption unless the note says otherwise. None has been validated on a real
// road. Change a value here, rerun `npm test` and `npm run crossing`, and record
// the reason in docs/Evidence-Contract.md.

/** Rider motion gate (src/motion.ts). Units: ms, m/s, m. */
export const motionSettings = {
  /** A fix older than this cannot support any stop decision. Shorter than the 30 s
   * report-age limit so a parked decision is always recent. Assumption (2026-12-20). */
  freshMs: 10000,
  /** A gap between consecutive fixes longer than this clears stop evidence. Matches
   * approach.ts gapMs so motion and direction agree on what an outage is. */
  gapMs: 5000,
  /** Fresh, credible evidence must stay stationary this long before reporting unlocks.
   * Long enough to skip a brief traffic halt at a signal. Assumption. */
  dwellMs: 8000,
  /** Without any numeric speed, require a longer, tighter dwell. Assumption. */
  positionOnlyDwellMs: 20000,
  /** Reported speed must be at or below this to enter a stop (≈1.8 km/h). */
  stopEnterSpeed: 0.5,
  /** Reported speed above this immediately revokes a stop (≈3.6 km/h). Hysteresis
   * between the two values prevents flicker. */
  stopExitSpeed: 1.0,
  /** Speed above this is treated as clear movement even before any dwell (≈5.4 km/h). */
  movingSpeed: 1.5,
  /** Displacement allowed during a stop: max(this, accuracy factor × accuracy). */
  stillSpreadM: 6,
  stillAccuracyFactor: 0.5,
  /** Position-only inference needs this accuracy and spread. */
  positionOnlyAccuracyM: 20,
  positionOnlySpreadM: 4,
  /** Fix accuracy worse than this cannot support a stop. Same as the report gate. */
  maxAccuracyM: 50,
  /** The fastest credible along-road speed, m/s (≈198 km/h). Larger jumps are impossible. */
  maxSpeed: 55,
  /** Keep at most this much history (ms) and this many fixes. */
  historyMs: 60000,
  historyMax: 90,
} as const

/** Sensor event localisation (src/motion.ts locateEvent). */
export const eventSettings = {
  /** A fix this close to a sensor event can stand for its location. */
  nearestFixMs: 1500,
  /** Interpolate between two fixes only across a gap no longer than this. */
  bracketMaxMs: 5000,
  /** Give up localising after this long without a bracketing fix. */
  resolveWithinMs: 10000,
} as const

/** Live relay contract (src/relay.ts, scripts/relay.mjs). */
export const liveSettings = {
  /** A vote supports a group warning while observed_at > now − 15 min. Exclusive at
   * exactly 15 min: a vote observed at minute 0 no longer counts at minute 15. */
  voteLifetimeMs: 15 * 60 * 1000,
  /** Distinct browser profiles needed to confirm. Not distinct people. */
  quorum: 3,
  /** Segment length of the shared live protocol. Coarse by design for privacy. */
  segmentM: 50,
} as const

/** Replay engine contract (src/engine.ts). Kept different from live on purpose:
 * the replay is a study of a longer warning retention policy. */
export const replaySettings = {
  voteWindowMs: 15 * 60 * 1000,
  warningRetentionMs: 60 * 60 * 1000,
} as const

/** Educational stopping model (src/engine.ts stopping). Illustrations, not guarantees. */
export const timingSettings = {
  reactionSeconds: 1.5,
  dryDeceleration: 4.5,
  wetDeceleration: 2.6,
  /** Unknown surface uses the wet value: the conservative choice. */
  unknownDeceleration: 2.6,
  /** Sensitivity range shown to reviewers. */
  reactionRange: [1.0, 2.5],
  dryRange: [3.5, 6.0],
  wetRange: [2.0, 3.5],
} as const
