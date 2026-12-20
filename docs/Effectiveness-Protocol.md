# Warning-effectiveness protocol (declared before the locked run)

Written on 2026-12-20 (Asia/Kolkata) **before** the evaluation seeds below were run.
Only seed 20261218 (the tuning seed) and the fifteen named presets were run while the
code and presets were being written. If this file changes after
`docs/results/effectiveness.json` was produced, the git history shows it.

## Question

When a hazard has been reported by other phones, does the right warning reach an
approaching rider **before the modelled braking point**, and how does that compare between:

| Condition | What the rider's phone does |
| --- | --- |
| A | Nothing (no warning). |
| B | Simple proximity: nearest confirmed spot within 300 m, no direction or "already passed" logic. A stand-in for a conventional geofence alert. |
| C | RoadRelay as shipped: production `prioritize()` in `src/approach.ts`, ordinary delivery; an offline reporter waits until its own data returns. |
| D | C plus offline forwarding: a second participant with service relays the signed RR1 code after a human handling delay. |

All four conditions see the same reports, clocks, GPS noise and random draws (paired design).
The trajectory never reacts to a warning, so this measures **warning availability and timing,
not crashes, injuries, rider behaviour or lives saved**.

## Model (fixed)

* Server aggregation mirrors `scripts/relay.mjs`: one vote per profile, 50 m segment and type;
  observed time = min(observation, receipt); exclusive 15 min lifetime; confirmed at 3 profiles.
* Client polls every 5 s. Modelled braking point = arrival − (v·1.5 s + v²/2a), a = 4.5 m/s² dry,
  2.6 m/s² wet or unknown (`src/settings.ts`). These are assumptions, not measured on NH 16.
* Scenario generator and parameter ranges: `src/presets.ts` (`batchRanges`), fixture version
  `effectiveness-fixtures/1 (2026-12-20)`. Ranges are assumptions, not measured participation.

## Metrics (denominator: eligible encounters = a real hazard ahead of a rider)

* `timely`: first correct ahead-warning for that hazard at or before the braking point.
* `late`: first correct warning after the braking point but before arrival.
* `missed`: no correct warning before arrival.
* `false alerts`: a warning for a hazard already passed, behind the rider, a different hazard,
  or a spot with no real hazard. Reported per 100 eligible encounters.
* `median lead` and `10th percentile lead`, seconds, over timely encounters.
* Paired differences D−C and C−B in timely and false alerts per 100 encounters, with a 95 %
  percentile bootstrap that resamples **scenarios** (2 000 resamples, bootstrap seed 7).

## Seeds

* Tuning (may be looked at while developing): 20261218.
* Locked evaluation: 20261219, 20261220, 20261221, 20261222, 20261223, 20261224, 200 scenarios each
  (1 200 scenarios). Not run before this file was written.

## Decision rules

1. **Peer forwarding (D) is reported as improving timely warnings** only if the lower bound of the
   95 % interval of (timely D − timely C) is above 0 **and** D's false alerts per 100 are not more
   than C's + 0.5. Otherwise: "no measurable improvement in this model".
2. **Direction-aware warnings (C) are retained over simple proximity (B)** only if the upper bound of
   the 95 % interval of (false C − false B) is below 0 **and** timely C ≥ timely B − 1 percentage point.
   Otherwise the result is reported as a trade-off, not a win.
3. Whatever the outcome, the numbers are published as they come out, with denominators, and none
   of them is described as crash reduction, injury reduction or real-world participation.
