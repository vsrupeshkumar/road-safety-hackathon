# Crossing Check protocol

There were three trials. **Trial 2 is the current result for the warning itself.** Its rules are in
[their own section](#trial-2-declared-before-its-run). It keeps everything below unless it says otherwise.
[Trial 3](#trial-3-a-second-pair-of-eyes-declared-before-its-run) asks a different question: what happens to the
wrong alerts when two people must agree on a record.

Trial 1 tested the first policy. Two independent reviews then found defects in that policy and a
weak baseline. The text of trial 1 is left as it was declared, with its later notes.

# Trial 1 (declared before its held-out run)

Version `crossing-trial/1`, world `crossing-world/1`, policy `crossing-policy/1`.

This file, the code and the tests were committed before the held-out seeds were run. The
results came in a later commit. The git history shows the order. Only the tuning seed
20261225 was used while the code was written.

This is a separate experiment. It does not change conditions A to D, their seeds or their
results in `docs/Effectiveness-Protocol.md`.

## Question

Three riders must report the same place before the group warning appears. Blind crossings stay
where they are, so a phone could also carry a list of reviewed crossings. In a simulation:

1. Does that list give more riders a correct warning before the modelled braking point?
2. How many wrong alerts does it add?
3. Is the direction and uncertainty logic worth anything, compared with a simple alert that
   uses the same list?

The experiment measures the timing and the correctness of alerts. It does not measure crashes,
injuries, behaviour or safety. Nothing in it was measured on a real road.

## Arms

| Arm | What the phone does |
| --- | --- |
| D | The group warning alone. Same policy as condition D of the locked experiment. |
| E | D plus the installed site reviews, decided by `decideCrossing()` in `src/crossing.ts`. |
| S | D plus a static alert: the nearest valid record within 300 m. No direction, no map matching, no uncertainty. Same installed records as E. |
| D2, E2, S2 | The same three on a phone that lost its data connection. |

Every arm gets the same rides, GPS noise, outages, reports, clocks and records. In the
disconnected experiment all three phones lose data at the same moment and keep the same last
snapshot. The snapshot ages by the 15 minute rule. The cut falls between 10 minutes before the
ride and 1 minute into it.

## The world

The world is made in three steps. Each step has its own seed. No step can see a later one.

1. **Inventory** (seed 20261201). A fixed list of crossings on the 6.5 km corridor. Ten have a
   blocked view: some for one approach direction, some for both. Two of them stand 70 to 110 m
   apart. Four more crossings have a clear view. Two blocked views are cleared at some point
   during the 120 study days. One 500 m stretch has a parallel road.
2. **Survey** (seed 20261202). A fallible review of that inventory, done once. It writes the
   records with dates, expiry and errors. It never sees a scenario.
3. **Journeys** (evaluation seeds). Each scenario draws a study day, reports, three riders and
   one departing rider. Riders travel in both directions. One in ten turns round on the way.

A record is on a phone only from its installation day. It is never made from the hazards of a
scenario. So some records are expired, not installed yet, or no longer true on the day of the ride.

### Survey errors (assumptions)

These numbers are plausible guesses. There is no data behind them. Error counts are fixed so
that the one inventory contains every kind of mistake. They were written before the first run
and were not changed afterwards.

| Error | Value |
| --- | --- |
| Blocked approaches missed by the survey | 15%, rounded. One of them exists as an unfinished draft |
| Record names the wrong direction | 1 |
| Record is 60 to 150 m away from the crossing | 1 |
| Crossing with a clear view labelled as blocked | 1 |
| Crossing that never existed | 1 |
| Ordinary map offset | Normal, 8 m |
| Reviewed interval | 20 to 60 m long |
| Validity | 90 to 180 days, no renewal |
| Second survey round | 20% of records, day 15 to 60 |
| Installation after the review | 0 to 14 days |
| Withdrawal after a view is cleared | 7 to 45 days later. 70% of phones know |

### Journeys (assumptions)

Reporting, delivery, speed, GPS accuracy and outages use `batchRanges` in `src/presets.ts`, as
in the locked experiment. Every real hazard gets one to five reporting profiles. This is
generous to arm D: every blocked crossing has reporters in every scenario. New here:

- One to three potholes or gravel patches. Half of them lie 20 to 150 m from a crossing.
- In 25% of scenarios a view that is normally clear is blocked on that day only. No survey
  could know it. The reports can.
- On the parallel stretch 20% of riders are really on the other road. The map matcher admits
  the ambiguity for 90% of riders.
- Hazards of the day appear 0 to 10 minutes after the scenario starts.

### Assumed coverage

The packs hold 0%, 50% or 100% of the survey's records. The 50% pack is part of the 100% pack.
**100% means all records of this imperfect survey, not all blind crossings.** 100% is the main
analysis. 50% and 0% are sensitivity cases.

## What counts as correct

The advisory says: *Blind crossing ahead. View may be blocked.* We score that claim. It is
correct when, at that second, a crossing with a blocked view **for this rider's direction** is
still ahead, and the claimed place is within 50 m of it. The same rule scores the group
warning. Group reports carry no direction, so arm D can be wrong here too.

One alert is credited to one real place at most. If two are possible the nearest one still
ahead gets it, and the case is flagged as ambiguous.

**Encounter.** A rider reaches a hazard that matters for its direction, after at least 500 m of
riding. Shorter approaches are counted separately and not scored.

**Timing outcomes.** Exactly one per encounter:

- *timely*: the first correct alert is at or before the modelled braking point.
- *late*: after it, but before arrival.
- *missed*: no correct alert before arrival.
- *timing unavailable*: the rider turned round, so the constant speed model does not apply.
  These are counted and left out of the denominator.

The braking point is the project's existing model in `src/settings.ts`.

**Separate flags.** They never change the outcome:

- *abstained*: the phone held a matching valid record or a confirmed group within 500 m, but
  showed no correct "ahead" by the braking point.
- *impractically early*: timely, but more than 45 s before the braking point.
- *duplicated*: a second alert about the same real place.
- *ambiguous*: more than one real place fits the claim.

**False alerts.** A displayed claim that is wrong at any second counts once per claim and kind,
as in the locked experiment. Kinds: wrong direction, passed, stale label (cleared since the
review), phantom (no blocked view there), wrong road, before onset. An alert can be correct at
first and still count as *passed* if it stays on after the crossing. The number of alerts that
were wrong from their first second is reported beside it. False alerts of E are also split:
the record was wrong, or the record was true and the phone misread the ride.

**Rates.** Alert burden and false alerts per 100 traversals, with rides that meet no blind
crossing included. False alerts per 100 eligible encounters are kept for continuity. A ratio
without a denominator is `null`. Lead times are the median and the 10th percentile of timely
encounters.

**Groups.** All eligible encounters, blind crossings, reviewed sites, unreviewed sites, other
hazards. "Reviewed" means that a usable record for that place and direction was on the phone.

## Statistics

- Paired differences E − D and E − S (E2 − D2, E2 − S2).
- 95% percentile bootstrap, 2,000 resamples, seed 11. The unit is the scenario. All four riders
  of a scenario stay together. Both arms use the same resampled scenarios.
- Sensitivity 1: the unit is the physical crossing (seed 12), because the same ten places come
  back in every scenario.
- Sensitivity 2: eight other worlds with other inventories and surveys, 60 scenarios each. One
  fixed world has one particular set of mistakes. This shows how much that matters.

The intervals cover the random draws of this simulation only. They say nothing about whether
the assumptions are right.

## Seeds

- Tuning, may be looked at: 20261225.
- Held out: 20270101, 20270102, 20270103, 20270104, 20270105, 20270106, 200 scenarios each.
- The old seeds 20261219 to 20261224 are used only to check that arm D is unchanged.

## Internal engineering gates

These are our own design choices, not a standard.

1. No decision uses a draft, expired, withdrawn (as far as the phone knows), future or foreign
   record. No approach to one matched crossing alerts twice. A group and a record are matched
   when exactly one usable record for the rider's direction overlaps the 50 m group segment.
2. Reviews change no community decision. At 0% coverage E equals D in every decision. Arm D
   gives the same first warnings as condition D of the locked experiment, and the saved A to D
   summary is reproduced.
3. An improvement is called *supported in this simulation* only if all three hold:
   the lower 95% bound of the gain in timely blind crossing warnings is above 0; the upper
   95% bound of added false alerts is at most 0.5 per 100 traversals; no timely warning for
   another hazard is lost. It is reported separately against D and against S.
4. Even a full pass would only justify proposing a small controlled pilot.

Failed gates stay in the results. Nothing is retuned after the held-out run. Any later change
is written below as post hoc, and the original result file is kept.

## What the tuning seed already showed

Recorded here before the held-out run, so that nobody can call it a surprise. On 200 tuning
scenarios:

- E gave many more timely blind crossing warnings than D (349 against 46 of 675).
- E added about 38 false alerts per 100 traversals. Gate 3 failed against D by a wide margin.
  Most came from wrong records. About a quarter came from true records read with the wrong
  travel direction for a second or two.
- S gave more timely warnings than E (393) and far more false alerts. Gate 3 failed against S.
- Gate 1 failed once per coverage. In scenario 107 a group warned about a crossing 480 m ahead
  while a nearer record was on the screen. The group expired. The record for the same crossing
  then alerted again. The policy code was not changed.

We expect the same picture on the held-out seeds.

## Limits

- GPS noise is independent from second to second, as in the locked experiment. Real errors drift.
  That may change how often the direction is misread.
- Nobody files a false report. This favours D.
- The survey errors are guesses. The false alert rate of E depends directly on them.
- One corridor, constant speeds apart from riders who turn round, no traffic, no other phones'
  behaviour. Rain is only a longer braking distance.
- Whether a parallel road is recognised is a synthetic flag. Real map matching is not tested.

## Run it

```sh
node --experimental-strip-types scripts/crossing-evaluation.mjs            # held-out run
node --experimental-strip-types scripts/crossing-evaluation.mjs --quick    # tuning seed, writes nothing
node --experimental-strip-types scripts/crossing-evaluation.mjs --replay <seed> <index> <rider>
```

Results of trial 1: `docs/results/trial-1/`. To repeat it, check out commit `c41dbd3`. The commands above now
run trial 2.

## Changes after the held-out run

**Post hoc 1, 25 December 2026.** The first held-out run failed gate 1: 27 approaches got the same
alert twice. Independent boundary tests written at the same time found the cause in
`src/crossing.ts` (a group that expired and came back, noise at the 500 m horizon, a group and a
record that touch but do not overlap). The defects were fixed. No setting of the trial, no
assumption and no gate was changed, and the seeds are the same.

The first run is kept in `docs/results/trial-1/first-run.json`. The rerun gives 0
repeats, so gate 1 passes. Timely, late, missed and false alert counts are the same in both runs.
Gate 3 fails in both. Because the seeds had been seen, the rerun is a repair check and not a new
independent confirmation. The fix also lowered the number of alerts, in arm D too: D 1,496 to 1,467,
E 6,706 to 6,672, S 12,557 to 12,528. Six second alerts about one real place remain in E. Gate 1 does
not count them, because no single record matched the group or the rider turned round.

**Post hoc 2, 25 December 2026.** An independent review recomputed one seed with its own scoring code
and got the same counts. It also found the points below. The text above is left as declared.

- **Baseline S is weak.** It ignores the direction in the record and stays on after the crossing. A new
  arm N adds one direction check to S: 1,982 timely and 51.9 false alerts per 100 traversals, against
  1,983 and 49.2 for E. E has 2.8 fewer false alerts per 100 (95% interval 1.3 to 4.3). So the large
  difference between E and S is mostly the value of any direction check. The uncertainty and road logic
  adds little here. N was chosen with the result in view and no gate applies to it.
- **A wrong sentence.** "About a quarter came from true records read with the wrong travel direction" is
  not correct. In the held-out run 446 of 1,890 false review alerts came from true records: 182 wrong
  direction, 158 wrong road, 106 already passed.
- **What the gain is.** At crossings with a usable record E was timely in all 1,826 scored approaches,
  and elsewhere E equals D. The gain is close to the share of usable records. The interval by scenario is
  40.8 to 44.4 points. The interval by crossing, 25.6 to 62.4, is the fairer one to quote.
- **Encounters not scored.** 1,718 blind encounters with less than 500 m of riding before them, and 131
  where the rider was really on the parallel road. One blocked crossing (x14, the one with the wrong
  direction record) lies too close to the end of the corridor to be scored at all. Its false alerts do
  count. The analysis by crossing uses 13 places, not ten.
- **"Timely" is the first correct alert.** In 1,077 of the 1,983 timely cases of E the correct "ahead"
  was still shown at the braking point. For N it was 1,722 of 1,982.
- **The ambiguous road flag** is made from the true position, not from the noisy fix. The reviewer
  reran E with the noisy position: 1,983 timely, 2,299 false alerts instead of 2,360.

Result: `docs/results/trial-1/later-comparison.json`.

# Trial 2 (declared before its run)

Version `crossing-trial/2`, world `crossing-world/1`, policy `crossing-policy/2`. Declared on
25 December 2026. This section, the code and the tests are committed before the new seeds are run.

## Why a second trial

A second independent review attacked the policy of trial 1. It found cases that the trial could not
show, because the trial had no slow riders:

- A record for the other direction gave an alert in 11% of straight rides at 25 to 50 km/h and in 59%
  at 10 to 25 km/h. One wrong direction estimate was enough.
- After a rider had passed, one wrong estimate could announce the same group again.
- In a GPS gap "ahead" could stay on the screen after the crossing had been passed.
- Two versions of one record, a fix stamped in the future or a broken clock value could give a wrong result.

These are defects, so the policy was changed. Results on the old seeds cannot judge a new policy fairly.
So trial 2 uses new seeds that nobody has run.

## What changed in the policy

1. A review uses a new travel direction only after three fixes in a row agree. Until then it says
   "direction uncertain" and gives no alert. The group warning on the screen is not touched. A group that
   was already passed is announced again only when the direction is sure.
2. During a GPS gap the distance shrinks with the last known speed. "Ahead" ends when the rider could have
   arrived.
3. Only the newest revision of a record speaks. Fixes from the future and broken clock values are ignored.

The number three was taken from the reviewer's test of 1, 2 and 3 fixes on separate random rides, not
from a held-out seed.

## What changed in the trial

- New arm **N** (N2 without data): arm S with one direction check. It compares the last fix with one at
  least 5 s older, and hides a place once it is reached. It has no uncertainty margin, no parallel road check
  and no merging with group reports. **E against N is now the test of question 3.** E against S stays for
  comparison.
- New seeds: 20270201, 20270202, 20270203, 20270204, 20270205, 20270206. 200 scenarios each.
- The parallel road flag now comes from the last measured position. Before, it came from the true one.
- A slow traffic run: the first 200 scenarios with every speed at 45%, about 11 to 23 km/h. It is reported
  beside the main result and has no gate.
- "Still shown at the braking point" is counted beside "timely".
- All encounters that are not scored are counted in the result.
- The intervals by crossing are quoted beside the intervals by scenario.

The world, the survey and its mistakes, the reports, the scoring, the statistics and the gates are the
same. The added false alerts may still be at most 0.5 per 100 traversals.

## What the tuning seed already showed

On the 200 tuning scenarios at 100% assumed coverage, of 675 blind crossings:

| Arm | Timely | False alerts per 100 traversals |
| --- | --- | --- |
| D | 46 | 11.1 |
| E | 350 | 41.1 |
| S | 393 | 239.6 |
| N | 349 | 53.1 |

- We expect gate 3 to fail again against D. Most false alerts come from wrong records, and a policy cannot
  know that a record is wrong.
- E had 12 fewer false alerts per 100 than N in this world. In the eight other worlds the difference went
  from 4.2 fewer to 4.6 more. So we do **not** expect a general advantage of E over N.
- At slow speed E had 29.4 false alerts per 100 traversals and N had 56.1.

## Result (added after the run)

The new seeds were run once, after commit `8c0c987`. Gates 1 and 2 pass. **Gate 3 fails.** Of 3,833 blind
crossings, 280 were warned in time with reports only (D), 1,978 with reviews (E), 2,221 with the simple alert
(S) and 1,977 with the direction check (N). Wrong alerts per 100 traversals: 9.8, 40.0, 235.1 and 51.3.
E added 30.2 against D (95% interval 28.2 to 32.3). The limit was 0.5.

E against N: 1 more timely warning and 11.3 fewer wrong alerts per 100 traversals (9.9 to 12.7). In the eight
other worlds that difference went from 2.9 fewer to 2.1 more, so it does not show a general advantage.

At slow speed: D 10 of 130 timely, E 69, S 73, N 69. Wrong alerts per 100 traversals: 10.9, 26.8, 137.9 and 50.0.

## Limits that remain

The limits of trial 1 still hold. Also: crossing x14 lies too close to the end of the corridor to be scored
for timing. At crossings with a usable record nearly every arm that uses it is timely, so the gain mostly
measures how many crossings have a usable record.

Results: `docs/results/crossing-evaluation.json`. The interface uses the shorter
`src/data/crossing-evaluation.json`. Both are byte-identical on every run of the same sources.

# Trial 3: a second pair of eyes (declared before its run)

Version `second-look-trial/1`, policy `crossing-policy/2`, world `crossing-world/1`. Declared on 25 December 2026.
This section, the code and the tests are committed before the held-out worlds are run.

## Question

In trial 2, 1,289 of 1,459 wrong review alerts came from a record that was wrong. No warning logic can know that. So we
change the step before the warning: **a record is released only when two people agree on it.** If the first two
differ, a third person looks, and two of the three must agree. What does that do to the wrong alerts, and what does it cost?

The rule is `src/secondLook.ts`. The page uses the same code. Two looks agree when both name the same approach and
their middles are at most 50 m apart. The earlier of the two is released unchanged.

## Arms

All arms see the same rides, reports, phones and first survey. Only the list of records differs.

| Arm | Records |
| --- | --- |
| D | None. Riders' reports only |
| E1 | Every record that one person wrote, as in trial 2 |
| E2 | Records that a second person confirmed |
| **E3** | **Records on which two of up to three people agree. The main arm** |
| R | A random choice of the first records, as many as E3 releases in that world. It shows what a shorter list does by itself |

## The people

- Later people make mistakes at the rates of the first survey: 15% miss a blocked view, 10% write the wrong
  direction, 10% are 60 to 150 m off, and 25% call a clear crossing blocked.
- **They may copy.** In 25% of later looks the person repeats the first answer, right or wrong. E3 is also run with
  0% and 50%.
- Each further visit delays the record by 3 to 14 days. Visits are counted.
- Nobody finds a crossing that the first survey missed.

All rates are assumptions. The result depends on them, the copying rate most of all.

## Worlds and statistics

Trials 1 and 2 used one main world. That is weak, because one invented road has only about 12 records. Trial 3 uses **40
worlds** (numbers 101 to 140), each with its own crossings, survey and people, and 30 mornings per world: 4,800
rides per arm. The bootstrap draws whole worlds, so the intervals include the luck of the survey. Scoring is unchanged.

## Gates

| Gate | Rule |
| --- | --- |
| Fewer wrong alerts | E3 minus E1, wrong alerts per 100 rides: upper bound below 0 |
| Warnings kept | E3 minus E1, timely blind crossings: lower bound at least -5 points |
| Better than a shorter list | E3 minus R, wrong alerts per 100 rides: upper bound below 0 |
| The old limit | E3 minus D, wrong alerts per 100 rides: upper bound at most 0.5, as in trials 1 and 2 |

## What the tuning worlds already showed

Ten tuning worlds (901 to 910), 1,200 rides, 906 blind crossings:

| Arm | Timely | Wrong alerts per 100 rides |
| --- | --- | --- |
| D | 76 | 11.2 |
| E1 | 434 | 63.6 |
| E2 | 330 | 35.6 |
| E3 | 386 | 44.9 |
| E3, nobody copies | 410 | 26.7 |
| E3, half copy | 402 | 55.9 |
| R | 383 | 55.2 |

We expect the first and third gate to pass, **the old limit to fail again**, and "warnings kept" to be close or to fail
(tuning: -5.3 points, interval -11.9 to 0.1). Nothing was tuned on these worlds. The rates, the 50 m and the gates
were written before the first run.

## Result (added after the run)

The 40 worlds were run once, after commit `918b0ad`. **Two gates pass and two fail.** 3,925 blind crossings, 4,800 rides per arm.

| Arm | Timely | Wrong alerts per 100 rides | People's visits per first record |
| --- | --- | --- | --- |
| D, reports only | 285 (7.3%) | 11.3 | 0 |
| E1, one person | 2,133 (54.3%) | 62.4 | 1 |
| E2, a second person must confirm | 1,631 (41.6%) | 30.0 | 2 |
| **E3, two of up to three agree** | **2,015 (51.3%)** | **40.7** | **2.36** |
| E3, nobody copies | 2,093 (53.3%) | 23.1 | 2.5 |
| E3, half of the later looks are copied | 2,035 (51.8%) | 49.9 | 2.25 |
| R, random list as long as E3 | 1,908 (48.6%) | 55.0 | |

| Gate | Result | |
| --- | --- | --- |
| Fewer wrong alerts, E3 minus E1 | -21.7 (-27.5 to -16.3) | pass |
| Warnings kept, E3 minus E1 | -3.0 points (-5.6 to -0.5), limit -5 | **fail** |
| Better than a shorter list, E3 minus R | -14.3 (-19.9 to -9.1) | pass |
| The old limit, E3 minus D | +29.4 (24.8 to 33.9), limit 0.5 | **fail** |

What we take from it:

- The rule removes about a third of all wrong alerts (2,996 to 1,955) and costs some warnings.
- **Copying matters more than anything else here.** Without it, 1,111 wrong alerts remain. So the page hides the first
  answer, and a pilot should send the second person alone. The run without copying is a side result, not the main one.
- E1 is worse here (62.4) than E in trial 2 (40.0). The rule and the policy are the same. The one main road of trial 2
  gave fewer wrong alerts than these 40 do on average. Quote the 40 worlds when you talk about roads in general.
- With E3, 1,316 wrong alerts still come from wrong records. 174 of them are views that were cleared after the review.
  The other 1,142 are survey mistakes that a later person repeated. Without copying that second number is 299.

Results: `docs/results/second-look.json`, and the shorter `src/data/second-look.json` for the page. `npm run crossing:looks`
gives them again, byte for byte.
