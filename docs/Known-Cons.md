# Known cons and open issues

A working list of weaknesses in RoadRelay, kept apart from the README so they can be fixed one at a time. Items marked **(checked)** were confirmed in the code on 2026-12-20. The others are inferred from how the design works and should be verified before being fixed.

Status key: `open` unless noted.

## Features that do not work the way they look

| # | Issue | Status |
| --- | --- | --- |
| F1 | **(checked)** Voice calls run only while the simulated replay is playing (`!r.playing → return` in `src/CoPilot.tsx`). Nothing ties them to Live GPS, so a real rider hears nothing. | fixed 2026-12-26: `src/liveVoice.ts` speaks confirmed group reports on Live GPS. Tested in a browser, not on a road. |
| F2 | **(checked)** The trip score is parsed from log text: titles ending in " passed" and a speed read from a string like "Nayapalli · 48 km/h" (`src/copilot.ts`). Rewording that log line silently breaks the score. It should read structured events instead. | open |
| F3 | The score ignores whether the rider braked, swerved or was in the hazard's lane. It only uses the speed at the pass. | open |
| F4 | If a phone's speech is muted, slow to load or missing the language, the rider gets silence and the app cannot tell. | partly fixed 2026-12-26 on Live GPS: it checks for the voice, says whether it needs data, falls back to English and reports a line that did not start. It cannot see a phone whose volume is at zero. |
| F5 | Spoken calls were only tested with a stubbed speech API. Never tried on a real Android phone, helmet speaker or in road noise. | open |

## Trust and abuse

| # | Issue | Status |
| --- | --- | --- |
| T1 | A "distinct rider" is a pseudonym per group. One person with several browser profiles, or a malicious group member, can confirm a fake hazard. | open |
| T2 | **(checked)** No rate limiting found in `scripts/relay.mjs`. Reports are validated for shape but not throttled per IP or per room. | open |
| T3 | The group invite is a shared secret that grants read and write access. A leaked link exposes the group and there is no way to revoke one person. | open |
| T4 | The evidence pack digest has no signature or key. Anyone can edit the JSON and recompute a valid digest. | open |
| T5 | Three consistent reports look identical whether three riders or one person sent them. | open |

## Data and modelling

| # | Issue | Status |
| --- | --- | --- |
| D1 | Braking uses straight-line distance on one simplified carriageway. No slope, traffic or opposite carriageway, so a hazard on a service road could count as ahead. | open |
| D2 | Fixed constants for every rider: 1.5 s reaction and 4.5 or 2.6 m/s². Real bikes, loads and tyres differ a lot. | open |
| D3 | Hazards are binned into 50 m segments. Three riders seeing one pothole near a bin edge can split 2 and 1 and never confirm. | partly addressed 2026-12-20: measured (fixed segments confirm 40 of 50 placements 5 m from an edge); bounded-span grouping in `src/cluster.ts` confirms 50 of 50 but is not live; the app now flags adjacent split segments as a possible single hazard, never as confirmed. |
| D4 | A fixed pothole keeps warning until it ages out, and a real one nobody re-reports for an hour disappears. Nothing confirms repair. | open |
| D5 | The 99% accuracy figures come from hazards I simulated. They show the engine matches its own rules, not reality. | open |
| D6 | One route only: 6.5 km of NH 16. Adding a city means rebuilding the corridor and hospital data. | open |

## Product and rider experience

| # | Issue | Status |
| --- | --- | --- |
| P1 | Reporting needs the phone handled while parked, which most riders will not do. | partly addressed 2026-12-20: the bump inbox (N1) lets the phone notice bumps while riding. Filing still needs a stop. |
| P2 | Calls at 400, 200 and 100 m for every hazard could become noise that riders switch off. | open |
| P3 | Battery and data cost of continuous GPS, a service worker and speech on a budget phone is unmeasured. | open |
| P4 | SMS forwarding needs manual sending, may cost money, and the rider with no signal may have no SMS route either. | open |
| P5 | Voice and the rider view cover English, Hindi, Odia and Tamil. No native speaker has checked the lines. A national rollout needs Bengali, Telugu and more. | open |
| P6 | Pedestrians are in the theme but barely served. The product is almost all rider-focused. | open |

## Engineering and delivery

| # | Issue | Status |
| --- | --- | --- |
| E1 | State is in localStorage and one SQLite file. Clearing site data loses it, and the server is a single process. | open |
| E2 | Offline-first service worker risk: a stale cached build or a failed offline pack check can leave a user on old code. | open |
| E3 | Live GPS gates are generous (50 m accuracy, 80 m from the road), so a parallel road or flyover can match. | open |
| E4 | `tests/practice.spec.ts:47` (brake practice, "Crossing reached") flaked once in CI. The timing weakness is not fixed. | open |
| E5 | HawkScan was skipped every time because no API key is set. The relay and server have had no automated security scan. | open |
| E6 | No accessibility audit beyond basics: no screen-reader pass, colour-blind check or one-handed use test. | open |
| E7 | Three.js ships in the offline pack for people who never open the 3D view. | open |

## Competition and credibility

| # | Issue | Status |
| --- | --- | --- |
| C1 | Crowdsourced hazard reports already exist (Waze and others). The differentiator is mainly offline relay, which is not yet shown to beat them. | open |
| C2 | The voice, score and evidence features are simplified versions of common ideas and may read as add-ons. | open |
| C3 | The winning-chance percentages in [Assessment.md](Assessment.md) are my own estimate, not data about other entries. | partly addressed 2026-12-20: removed from the README; Assessment.md is kept as history. |

## Added with the competitor batch (2026-12-20)

| # | Issue | Status |
| --- | --- | --- |
| N1 | The bump detector (`src/jolt.ts`) has never run on a real road or phone. Thresholds (4× road noise, 3 m/s² minimum, 8 km/h, 1.5 s cooldown) are my starting values. BumpAhead reports 2 real rides. We have none. | open |
| N2 | A detected bump can be filed only as pothole or loose gravel. There is no speed-breaker type, so a speed breaker would be filed wrongly or dismissed. | open |
| N3 | A filed bump is stamped when it is sent, not when it was felt. The inbox drops entries after 15 minutes to limit this. | fixed 2026-12-20: a bump keeps the time it was felt and is placed at the GPS fix nearest that moment (or interpolated between two fixes); without a fix within 5 s it is marked location uncertain and cannot be filed. |
| N4 | Clean passes that verify a repair come only from the replay rider and the "Simulate another rider" button. Real Live GPS riders do not add passes yet. | open |
| N5 | Cases are stored in one browser. There is no shared case server, officer login or live sync, so a second phone cannot act as the agency. | open |
| N6 | Danger weights (severity 4/3/2, night 1.5×, wet 1.4×), deadlines (7/14/30 days) and the NHAI assignment are assumptions, not validated. | open |
| N7 | Repair proof ignores how far a rider was from the spot. A rider on a parallel road could count as a clean pass in future Live GPS wiring. | open |
| N8 | The demo "skip 8 days" control shifts only the deadline display. It does not change stored times. | open |
| N9 | No pedestrian features (school zones, walk check, dark spots), which PagPahiya has. | open |
| N10 | Message to the city opens WhatsApp or copies text. It has no agency contact and cannot confirm it was sent. The person taps "I sent it". | open |

## Added with accounts, history and procedure (2026-12-20)

| # | Issue | Status |
| --- | --- | --- |
| A1 | No email verification, password reset or two-factor sign-in. A rider who forgets the password loses the history. | open |
| A2 | The login throttle counts failures in memory. A server restart resets it, and several servers would each keep their own count. | open |
| A3 | The password blocklist is a small built-in list. A real deployment needs a published breach list. | open |
| A4 | Accounts and history share one SQLite file with the group relay. One disk, no replica, no backup job. | open |
| A5 | The session cookie gets `Secure` only when the server sees HTTPS (directly or through `X-Forwarded-Proto`). A misconfigured proxy would send it without. | open |
| A6 | There is no officer or admin role. An account can see only its own history, so history cannot yet feed the agency side (N5). | open |
| A7 | History keeps digests and scores, not files. An evidence digest cannot rebuild the pack. | open |
| A8 | History rows have no schema version. A later change to a row's shape needs a migration that does not exist yet. | open |
| A9 | Password hashing uses 128 MiB each and at most two run at once. A burst of sign-ins gets a short "busy" reply. | open |
| A10 | Procedure content comes from the Press Information Bureau and agency pages read on 2026-12-20, plus a UK charity page for first aid. It has not been reviewed by a doctor or a lawyer, and the helmet advice is deliberately left to the 112 call-taker. | open |
| A11 | The data notice and the delete and export buttons follow my reading of the DPDP Act and Rules. No lawyer has checked them. | open |
| A12 | The header gained an Account button. On the narrowest phones the weather icon is hidden to make room. | open |

## Added with voice on Live GPS (2026-12-26)

| # | Issue | Status |
| --- | --- | --- |
| V1 | **(checked)** With GPS no better than ±50 m at 20 km/h, more than half of the simulated rides heard nothing, because the direction stays uncertain. The page shows the hazard as "in your area", but nothing is said. | open |
| V2 | **(checked)** In simulation, 19 of 10,000 rides heard a line after passing the hazard and 27 of 10,000 were warned of one behind them. All of them had GPS of ±20 m or worse. | open |
| V3 | The page must stay open with the screen on. The app asks the phone to keep it on, which needs HTTPS. A web page cannot speak from a locked phone. | open |
| V4 | "3.5 s to say a line" and "8 s before GPS counts as lost" are our choices, not measurements. | open |
| V5 | A calm voice in the ear could make a rider trust silence too much. The spoken "no warnings" lines are meant to reduce that. Nobody has tested whether they do. | open |

## Suggested order of work

0. **N4, N5** wire real riders into repair proof and add a shared case server.
1. **F2** replace log-text parsing with structured events.
2. **T2, D3** throttle the relay and bin hazards across segment edges.
3. **E4, E5** fix the flaky test and run a security scan once a key exists.
4. **C1** compare against the competitors once the list is known.

## Batch 3 additions

- **P1** The notice reader is rule-based and English only. Place extraction is a capitalised-phrase guess. A missing year is assumed.
- **P2** Visibility is the rider's own judgement. Friction and reaction values are assumptions, not measurements. The speed cap is advice, not a limit.
- **P3** Spoken advice depends on the voices the browser has. Sharing depends on the phone's share sheet or the clipboard.
- **P4** The header Account button squeezes very narrow phones.
- **P5** The drill "Export JSON" in the event log and "Save report file" in Exchange reports are still file-based.
- **P6** No night/glare route scoring (VRU-Pulse) and no blind-spot warning (BlindGuard).

## Batch 4 additions (app shell and what-if)

- **W1** What-if uses one corridor (Baramunda to Vani Vihar, NH 16) and the hazards the app holds, which are demo data until real riders report. It compares choices. It does not forecast crashes.
- **W2** How far a rider first notices a pothole, gravel or a crossing, and the headlight range at night, are written-down assumptions in `src/whatif.ts`.
- **W3** There is no real A/B experiment on real riders yet. Variants here are what-if scenarios, not live tests. Real results need real users.
- **W4** The tab bar covers the pages beside the ride. The ride screen keeps its own dock, so the two navigation styles still differ.
- **W5** It is a web app that installs from the browser, not a native iOS or Android app.
- **W6** No rooms yet (riders' room, case room). They need a shared server.

## Batch 5 additions (rooms)

- **R1** Rooms are not end-to-end encrypted. The server stores message text. Anyone with the invite link can read and write. The room code is only stored as a hash.
- **R2** Roles in a case room (rider, civic officer, repair crew) are chosen by the writer. Nothing checks who they are. A real deployment needs verified officer and contractor accounts.
- **R3** No moderation: no report button, no removal, no blocking. Rate limits (one message per 0.7 s, 20 a minute per device) are the only brake.
- **R4** Messages arrive by polling every 4 seconds, not push, and a room keeps its latest 400 messages for seven days. There are no read receipts and no notifications when the app is closed.
- **R5** A case room is a conversation next to a hazard. It does not yet change the hazard's case status (sent, repair claimed, verified fixed).
- **R6** The "agents talking to each other" room was left out on purpose. It gives a rider nothing.
- **R7** The tab bar now has six tabs, which is tight on the narrowest phones.

## Official data (D1-D6)

- **D1. Aggregates only.** The official numbers are yearly state and city totals. There are no coordinates, so there is no black-spot map layer, no route scoring and no Road Safety Memory timeline from government data.
- **D2. data.gov.in files refused automated downloads** (HTTP 403 or 405 on all 63 probed). We did not bypass this. A person can still download them in a browser.
- **D3. Licence of the MoRTH PDF is unresolved.** Only extracted statistics are shipped.
- **D4. Counts, not rates.** No population or traffic denominators, so states and cities cannot be ranked by risk.
- **D5. The what-if planner still uses demonstration hazards.** It is not yet calibrated to official data.
- **D6. Case rooms are not linked to official black spots.** There are no official black-spot records to link to.

## Added with the motion gate and the warning-timing study (2026-12-20)

| # | Problem | Status |
| --- | --- | --- |
| M1 | Reporting used to unlock on a single fix below 1 m/s, a missing speed counted as stopped, and a brief traffic stop unlocked it. | fixed 2026-12-20: `src/motion.ts` state machine with hysteresis, 8 s dwell (20 s position-only), re-check at submit; 12 unit tests. |
| M2 | Even with forwarding, 91.8% of synthetic encounters get no timely warning: three distinct reports rarely exist in time. Participation is the binding limit. | open: finding, see README section 7. |
| M3 | The shipped direction estimator is wrong on 6.8% of moving fixes at 20 m accuracy and 40 km/h (synthetic). A Kalman veto cuts this to 0.8% but is not switched on. | open |
| M4 | Peer forwarding needs a second phone with data within 15 minutes; the synthetic gain (+1.79 points) depends on assumed peer presence (50%) and handling time (45–150 s). | open |
| M5 | `?gps=test-parked` feeds a fixed simulated location for demos and tests. It is labelled on screen, but anyone can open it. Reports from it reach a real group if one is joined. | open |
| M6 | Bounded-span grouping would change what the live server counts. Switching it on needs a migration and a field check. | open |

## Issue to evidence

| Issue | Evidence now in the repository | Command |
| --- | --- | --- |
| D3 boundary splits | `docs/results/corroboration.json`, `tests/contract.test.mjs` | `node --experimental-strip-types scripts/effectiveness.mjs` |
| N3 / jolt time and place | `tests/motion.test.mjs` (jolt localisation) | `npm test` |
| M1 missing speed, brief stops | `tests/motion.test.mjs`, `tests/phone.spec.ts`, `tests/live.spec.ts` | `npm test`, `npm run test:e2e` |
| Duplicate reporting via retry and forwarding | `tests/contract.test.mjs`, `tests/effectiveness.test.mjs` (two paths, one vote) | `npm test` |
| Lifetime boundary (15 min exclusive) | `tests/contract.test.mjs` | `npm test` |
| C1 offline relay benefit | `docs/results/effectiveness.json` (synthetic, rules in docs/Effectiveness-Protocol.md) | `node --experimental-strip-types scripts/effectiveness.mjs` |
| M3 direction under noise | `docs/results/research.json` | `node --experimental-strip-types scripts/research.mjs` |
| N1 bump detector | `docs/results/research.json`, `docs/results/ml-synthetic.json` (synthetic only) | `python3 research/ml/train.py` |
| E5 security scan | none: HawkScan still not run (no API key) | — |

## Added with Crossing Check (2026-12-25)

| # | Issue | Status |
| --- | --- | --- |
| X1 | **(checked)** Site reviews add 30.2 wrong alerts per 100 simulated rides. Our own limit was 0.5, so the improvement gate fails, in all three trials. 1,289 of 1,459 wrong review alerts come from wrong records. On 40 other invented roads it was worse: 51.1 added with records from one person. When two people must agree it is 29.4, still far above the limit. | partly fixed |
| X2 | **(checked)** In 170 wrong review alerts the record was right. The phone took the wrong parallel road, or the advisory stayed on briefly after the crossing. Policy 1 also misread the travel direction. Policy 2 waits for three fixes that agree, which reduced this. | partly fixed |
| X3 | The survey error rates in the trial are guesses. A real survey could be better or worse, and the wrong-alert rate moves with it. | open |
| X4 | An offline phone cannot learn that a record was withdrawn. Expiry is the only protection. | open |
| X5 | Parallel roads are a flag in the simulation. Real map matching is not built or tested. | open |
| X6 | The page is a rehearsal. Reviews do not reach Live GPS, groups or repair cases, on purpose, until a real survey exists. | by design |
| X7 | Whoever holds the phone can install a record. There is no reviewer identity or signature. A pilot needs one. | open |
| X8 | The checksum in a site pack finds damage, not tampering. | open |
| X9 | **(checked)** A plain 300 m alert with one direction check nearly matches our full decision logic (1,977 against 1,978 timely, 51.3 against 40.0 wrong alerts per 100 rides). In eight other simulated worlds the wrong alerts differ by only 2.9 fewer to 2.1 more. The extra logic may not be worth its size. | open |
| X10 | **(checked)** "Timely" means that the correct advisory appeared before the braking point. In 886 of our 1,978 timely cases it was no longer shown as "ahead" at the braking point itself, mostly because the phone could no longer tell "just before" from "at" the crossing, or a parallel road made it unsure. The direction-check alert was still shown in 1,709 of 1,977. | open |
| X11 | At reviewed crossings every scored approach was timely (1,818 of 1,818). So the size of the gain mostly equals the share of crossings with a usable record. The trial tests the record list more than the decision. | open |
| X12 | Two phones that edit the same record apart can disagree. A withdrawal with a lower number is refused by a phone that holds a higher one. Only a shared issuer would solve this. | open |
| X13 | With a stated accuracy of 50 m and a slow rider, the direction stays uncertain and the review gives no warning. That is a missed warning, chosen over a wrong one. | by design |
| X14 | A phone clock that jumps forward by more than 10 minutes can repeat an alert, and it makes a review expire early. A clock set back cannot make an expired review valid again. | open |
| X15 | The phone keeps two copies of its records and reads the second only when the first is damaged. If the first is valid but older, the second is ignored. No crash in 60,000 simulated storage failures led to this, but someone editing browser storage could cause it. | open |
| X16 | In the rehearsal one person can still install a record alone, or change the draft to drop a disagreement. The record is then marked "One person only". A pilot must not allow this. | open |
| X17 | A site pack does not say how many people checked a record, so an imported record shows "Not stated in the file". A file could not prove it anyway without signatures (X7). | open |
| X18 | **(checked)** The two-person rule loses some correct warnings (2,133 to 2,015 of 3,925), takes 2.36 visits per record instead of 1, and does little when people copy each other. The app hides the first answer on its own screen, but cannot stop two people from talking. | open |
