# RoadRelay

**Road Safety Hackathon 2027 · IIT Madras · Theme 2: Protecting Two-Wheeler Riders and Pedestrians**

RoadRelay is a web app that turns one rider's pothole report into a warning for every rider behind them, and tells the next rider how far they need to stop. A report becomes a warning only after three different riders confirm the same spot. A phone without data keeps its warnings and can hand a report to another phone by QR code or SMS; the report reaches the group when either phone has data, and the server counts it once. Around that core sit a what-if planner, a pre-ride check, rider and case chat rooms, an optional account with saved history, and a page of real government road-safety statistics.

![RoadRelay landing page](docs/screens/v2-landing.png)

> **Read this first.** The ride monitor, hazard desk and event log run on a **simulation**: fictional telemetry, hazards, response units and hospital capacity. **Live GPS** is the only part that reads real phone location. No emergency service is connected. The pilot corridor is 6.5 km of NH 16 in Bhubaneswar, Odisha. Never operate the app while riding. In an emergency in India, call [112](https://112.gov.in/).

[16-second film](docs/RoadRelay-Film.mp4) · [Captioned demo](docs/RoadRelay-Demo.mp4) · [One-page idea](docs/RoadRelay-Idea.pdf) · [8-slide pitch](docs/RoadRelay-Pitch.pptx) · [Relay lab results](docs/results/effectiveness.json) · [Effectiveness protocol](docs/Effectiveness-Protocol.md) · [Pilot plan](docs/Pilot.md) · [All known problems](docs/Known-Cons.md) · [Data sources](docs/Data-Sources.md) · [Deployment](docs/Deployment.md) · [Validation](docs/Validation.md)

## Contents

1. [The problem, with official numbers](#1-the-problem-with-official-numbers)
2. [What RoadRelay is and how a warning is made](#2-what-roadrelay-is-and-how-a-warning-is-made)
3. [Status at a glance](#3-status-at-a-glance)
4. [Feature guide](#4-feature-guide)
5. [Official government data](#5-official-government-data)
6. [How the engine decides](#6-how-the-engine-decides)
7. [Evidence that it works, and its limits](#7-evidence-that-it-works-and-its-limits)
8. [How this entry can win, and how it can lose](#8-how-this-entry-can-win-and-how-it-can-lose)
9. [Pros](#9-pros)
10. [Cons, in depth](#10-cons-in-depth)
11. [Gaps and what to do next](#11-gaps-and-what-to-do-next)
12. [How to improve the project](#12-how-to-improve-the-project)
13. [Run it, test it, rebuild the data](#13-run-it-test-it-rebuild-the-data)
14. [Privacy, architecture and credits](#14-privacy-architecture-and-credits)

## 1. The problem, with official numbers

Every figure below comes from the Ministry of Road Transport and Highways (MoRTH) report *Road Accidents in India 2024*, read by this repository's [data pipeline](docs/Data-Sources.md). Shares are calculated here from the published counts.

| Fact (2024) | Number |
| --- | --- |
| People killed on Indian roads | 1,77,175 |
| Of them, two-wheeler riders and passengers | 81,780 (46.2%) |
| Of them, pedestrians | 36,526 (20.6%) |
| Tamil Nadu: accidents / people killed | 67,526 / 18,449 (most accidents of any state; second for deaths) |
| Chennai: accidents / killed / injured | 3,762 / 542 / 3,970 |
| Share of accidents in the four night bands (18:00 to 06:00) | 42.5% |

Two points are easy to miss. First, a pothole, loose gravel or a blind crossing is usually already known to the riders who passed it earlier. The gap RoadRelay targets is that nobody behind them is told. (This is a design premise, not something the official report measures.) Second, official statistics arrive a year late and as yearly totals. They show where to look, not what is wrong on a specific road today. RoadRelay is aimed at that second gap: a fast, local, verified signal for the next rider, with the official numbers as context.

## 2. What RoadRelay is and how a warning is made

1. **A rider reports.** Only after a stop is confirmed, a rider files a pothole, loose gravel or blind crossing at their current GPS fix. A shared motion state machine (`src/motion.ts`) needs 8 s of low speed and little movement (20 s when the phone reports no speed), re-checks at the moment of sending, and locks reporting on stale, coarse, off-road or jumping fixes. A fix must be under 30 seconds old, accurate to 50 m and within 80 m of the road. The phone's motion sensor can also suggest a bump, which waits in an inbox until the rider files or dismisses it.
2. **The server counts it once.** The relay hashes the room and rider pseudonym, then stores one vote per rider, per 50 m segment, per type.
3. **Three distinct riders confirm.** Three different riders within a rolling 15 minutes make the report a confirmed hazard. In the live group a vote lasts exactly 15 minutes from its observation; the offline replay engine keeps a confirmed warning for an hour after the last corroboration. The two windows differ on purpose and are tested separately.
4. **The next rider is told what to do.** The engine compares speed with the gap to the next confirmed hazard. It says hold speed, or slow to the highest whole km/h that still stops inside the gap. Spoken calls (English, Hindi, Odia) come at 400, 200 and 100 m.
5. **A repair is a claim, not proof.** Each hazard is tracked as a case: open, sent, repair claimed, verified fixed. It closes only after three different riders pass cleanly after the claim, and a new report reopens it.
6. **Weak or no signal.** Offline, a report is encoded as a short signed code that keeps the original observation time. Another phone with data scans or pastes it and relays it; without such a phone the report waits until its own phone reconnects, and a code older than 15 minutes is refused. Reimporting never double-counts.

## 3. Status at a glance

| Area | State | Plain description |
| --- | --- | --- |
| Hazard confirmation, braking advice, voice calls, trip score | **Works on a simulation** | Tested with scripted replays. Never run on a real road with real riders. |
| Live GPS group, QR and SMS handoff, evidence exchange | **Works** | Browser tests use a supplied test fix. Not yet tried on two real phones on a real road. |
| Bump detection | **Implemented, unvalidated** | Thresholds are starting values. It has never been on a real motorbike. |
| Fix-first list and proof of repair | **Works on demo data** | Clean passes come from the replay rider and a "simulate another rider" button. |
| What-if planner | **Works, on demo hazards** | A model of one corridor. Not a crash forecast and not calibrated to official data. |
| Rooms (riders' and case) | **Works** | Shared server chat. Roles are self-declared and unchecked. No moderation, no encryption. |
| Account, saved history, procedure | **Works** | scrypt passwords, HttpOnly session, outbox for offline saves. No email verification or reset. |
| Official statistics (Evidence, Data sources) | **Works** | 36 states and UTs, 50 cities, 9 time bands, 9 road-user categories. 8 of 8 checks against published totals pass. |
| Black-spot map, route comparison, Road Safety Memory | **Not built, blocked** | Needs official coordinates. None were reachable. See [section 5](#5-official-government-data). |
| Link between case rooms and official black spots | **Not built, blocked** | Same reason. |
| Weather, flood and waterlogging data | **Not built** | Sources exist (IMD, ISRO Bhuvan, MOSDAC). Not integrated. |
| Native iOS or Android app | **Not built** | It is a web app that installs from the browser. |
| Warning-timing experiment (Relay lab) | **Works, synthetic** | 1,200 synthetic scenarios, four paired conditions, rules declared before the run. Measures timing, not crashes. |
| Bounded-span grouping (fixes 50 m edge splits) | **Implemented, not switched on** | Better on every synthetic boundary and adverse case; live server still uses 50 m segments. |
| Research modules (Kalman, HMM, Beta, CUSUM, Kaplan–Meier, wavelets, RF/XGBoost) | **Experimental, off** | Tested on synthetic data only. Not used by the app. |
| Field trial with real riders | **Not done** | The single biggest missing piece. |
| Security scan (HawkScan) | **Not run** | No API key was available. |

## 4. Feature guide

| Screen | What you can do | Where |
| --- | --- | --- |
| **Landing page** | Read the problem, try the safest-action advisor, the stopping-distance calculator and the hazard confidence ladder. They run on the same engine as the ride. | `/` |
| **Ride monitor** | Replay a ride on a local NH 16 map. See the next confirmed hazard, braking margin, tyre pressure and rider checks. Compare 48 and 30 km/h on wet or dry roads. | `#ride` |
| **Hazard desk** | See the reports behind each warning, add or clear reports, exchange evidence as a file. **Fix-first** ranks confirmed hazards and tracks each as a case. | `#hazards` |
| **Event log** | Voice calls, trip score, evidence pack, and a searchable, exportable log. | `#events` |
| **Live GPS** | Optional phone GPS, a private rider group, offline report forwarding, bump detection. | `#live` |
| **What if** | Up to four variants of the same ride side by side. | `#plan` |
| **Rooms** | Riders' room and case room. | `#rooms` |
| **Before you ride** | A speed cap from how far you can see. | `#preride` |
| **Road notices** | Paste a traffic notice and see when it is in force. | `#notices` |
| **Emergency** | Cited crash checklists and call buttons. | `#procedure` |
| **Evidence** | Official statistics for India, Tamil Nadu and Chennai. | `#evidence` |
| **Data sources** | Licences, checksums, checks, and what was not used. | `#sources` |
| **Account** | Optional sign-in to keep history. | `#account` |
| **3D ride** | An opt-in 3D replay with helmet and external cameras. | `?view=3d` |

![Ride monitor on the NH 16 route map](docs/screens/v2-ride.png)

<p>
<img src="docs/screens/v2-landing-phone.png" alt="Landing page on a 390 px phone" width="260">
<img src="docs/screens/v2-ride-phone.png" alt="Ride monitor on a 390 px phone" width="260">
<img src="docs/screens/feature-copilot-mobile.png" alt="Event log co-pilot cards on a 390 px phone" width="260">
</p>

Detail for each group of features follows. Every "Limits" list is part of the product's honesty: it says what the feature cannot do.

### Voice calls, trip score and evidence pack

I looked at what YC-backed companies solve for drivers in the US and kept the parts that fit Indian two-wheeler riding. Only the public company descriptions on ycombinator.com were read. Nothing was copied.

| YC problem | What it does there | What RoadRelay does with it |
| --- | --- | --- |
| **Weel** (YC S24): a free phone app with navigation and a built-in dashcam that keeps trip evidence | The phone becomes the black box | **Evidence pack.** One JSON file with ride position, confirmed hazards, handoffs and the last 12 events, plus a SHA-256 digest. No video, so it suits a low-end phone with little storage. |
| **Flai** (YC S25): AI voice assistants that answer calls hands-free | Voice instead of a screen | **Voice calls.** At 400, 200 and 100 m the app speaks the hazard in English, Hindi or Odia while the replay runs. Each call point speaks once. |
| **Driving safety scores** (the idea behind Tesla's Safety Score) | One number that changes behaviour | **Trip score.** Starts at 100. Each hazard passed faster than 30 km/h costs up to 20 points. The cause is listed. |

How to try it: open **Event log**, turn on **Voice on**, go to **Ride monitor**, press play, then come back. The score, the last spoken call and the evidence digest update from the running replay.

![Event log with voice calls, trip score and evidence pack](docs/screens/feature-copilot.png)

*In this capture the score is 91 because the replay passed a pothole at 48 km/h (−9). "Last call" and the digest are live values from that run.*

![Ride monitor while a voice call is spoken](docs/screens/feature-voice-ride.png)

How these are checked:

- `tests/copilot.test.mjs` covers the phrases in three languages, once-per-call-point logic, the score arithmetic and a deterministic digest.
- `tests/copilot.spec.ts` stubs the browser speech API, plays the replay, waits for a spoken "Pothole ahead, N metres", then builds and downloads the pack.

Limits:

- Voices come from the device. A phone with no Odia voice still shows the text.
- The score formula is my own illustration. It is not validated, not Tesla's formula, and must not be used for insurance.
- The pack has no video. The digest shows the file was not edited after it was built. It does not prove the events happened.
- Telemetry is simulated until the field tests under [What needs field testing](#what-needs-field-testing) are done.

### Bump detection, fix-first list and proof of repair

Added after comparing RoadRelay with three other Theme 2 entries ([analysis](docs/Competitors.md)). Only their public README text was read, and the code here is written from scratch.

**Bump detection (Live GPS).** Turn on **Detect bumps** and the phone's motion sensor watches for a jolt much bigger than the last five seconds of road noise. It ignores anything below 8 km/h and counts a double hit once. Detected bumps wait in an inbox. While parked you can file one as a pothole or loose gravel, or dismiss it. Nothing leaves the phone until you file it.

<p>
<img src="docs/screens/v3-bumps-phone.png" alt="Bump detection on a phone, with a bump found at 29 km/h" width="260">
<img src="docs/screens/v3-bumps-parked.png" alt="Filing buttons enabled once parked" width="260">
</p>

**Fix-first list (Hazard desk → Fix-first).** Confirmed hazards are ranked by severity × riders reporting × night or rain, and the breakdown is shown on every row. You can download the list as GeoJSON or CSV for a city's own systems, or copy a message to send yourself. The app never posts for you and has no link to any agency.

**Proof of repair.** Each hazard becomes a case: Open → Sent → Repair claimed → Verified fixed. A repair claim is not proof. The case closes only after three different riders pass cleanly after the claim, and the warning stops then. A new report afterwards reopens it. Deadlines are 7, 14 or 30 days by band, and a late case shows an escalation. The scorecard counts open, overdue, verified fixed and reopened cases.

![Fix-first list with a repair claimed and two of three clean passes, overdue](docs/screens/v3-fixfirst-proof.png)

*A pothole whose repair was claimed. Two of three riders have passed cleanly, so it is still warning. The demo control skipped 16 days to show the overdue escalation.*

![The pothole closed after a third clean pass](docs/screens/v3-fixfirst-closed.png)

*After the third clean pass the case is closed and the pothole is gone from the list and the map. The scorecard shows 1 verified fixed.*

Checked by `tests/jolt.test.mjs`, `tests/fixfirst.test.mjs` and four browser tests in `tests/yc-competitors.spec.ts` (bump detected while moving then filed after parking, walking pace ignored, the full case lifecycle with downloads, and the replay rider's pass counting).

Limits, stated plainly:

- The bump detector has never run on a real road. Its thresholds are starting values.
- Clean passes come from the replay rider and a "Simulate another rider" button. Real Live GPS riders do not add passes yet.
- Cases are stored in one browser. There is no shared officer login or live sync.
- Danger weights, deadlines and the NHAI assignment are assumptions, labelled in the app.

### Login, saved history and a sourced procedure

Added after comparing RoadRelay with three more Theme 2 entries ([analysis](docs/Competitors-2.md)) and a request for an account, a proper database and a written procedure. Only the other entries' public README text was read, and the code here is written from scratch.

**Optional account (`#account`).** Riding, the hazard desk, the group relay and Live GPS all work as a guest. An account only keeps your history so it follows you to another phone. Passwords are hashed with scrypt (N=2^17, r=8, p=1, per OWASP), need 15 or more characters and no symbol rules (NIST SP 800-63B-4). The session id is 256 random bits in an HttpOnly, SameSite=Strict cookie, and only its SHA-256 is stored. Failed logins are throttled. You can download everything we hold, delete single entries, clear history, or delete the account with your password.

**History database.** Accounts, sessions and history live in the server's SQLite file. Four kinds are saved: trip score, evidence-pack digest (not the file), hazard-case status change, and procedure review. A save made offline waits in the phone's outbox and uploads on reconnect. It is dropped on sign-out so it can never upload under someone else.

**Procedure (`#procedure`).** Three checklists: you see or have a crash, get a road hazard fixed, run a field test with riders. Every step cites a source that was opened on 2026-12-20 (Ministry of Home Affairs 112, Press Information Bureau on Section 134A, Rah-Veer and PM RAHAT, NHAI 1033, DPDP Act and Rules) or says "our own design choice". Checked steps stay on the phone. Full list and what was not verified: [docs/Procedure.md](docs/Procedure.md).

<p>
<img src="docs/screens/v4-account-gate.png" alt="Sign-in page with the note that no account is needed to ride" width="420">
<img src="docs/screens/v4-account-history.png" alt="Signed-in page with saved trip, evidence and procedure history" width="420">
</p>
<p>
<img src="docs/screens/v4-procedure.png" alt="Crash procedure with call buttons and cited steps" width="420">
<img src="docs/screens/v4-account-gate-phone.png" alt="Sign-in page on a phone" width="170">
<img src="docs/screens/v4-procedure-phone.png" alt="Procedure page on a phone" width="170">
</p>

Checked by `tests/accounts.test.mjs` (15 server tests), `tests/history.test.mjs`, `tests/procedure.test.mjs` and four browser tests in `tests/account.spec.ts`.

Limits, stated plainly:

- No email verification, password reset or two-factor sign-in. A forgotten password loses the history.
- The login throttle is in memory and resets on restart. The password blocklist is small.
- The procedure and data notice have not been reviewed by a doctor or lawyer. The first-aid source is a UK charity page.
- Accounts share one SQLite file with the relay, with no backup job. See [Known-Cons.md](docs/Known-Cons.md).

### App shell and What if

On a phone the pages beside the ride get a bottom tab bar (Ride, Plan, Check, Alerts, You) and an always-visible SOS. On a wide screen the same pages sit in a top bar.

**What if** (`#plan`) puts up to four variants of the same ride side by side: time of day, road surface, speed, visibility, and how many of the worst hazards get repaired first. It shows the danger left, whether you could stop in time, and the ride time. It reuses the fix-first scoring and the pre-ride braking physics. It is a model of one corridor using demo hazards, not a crash forecast.

![What if on a phone](docs/screens/v6-plan-iphone.png)
![Night and wet](docs/screens/v6-plan-night-wet-pixel.png)
![Dark mode](docs/screens/v6-plan-dark-iphone.png)
![Before you ride](docs/screens/v6-check-iphone.png)
![Emergency](docs/screens/v6-emergency-iphone.png)

### Rooms

**Riders' room**: a shared chat for a ride group, joined from an invite link. **Case room**: one hazard, with a rider, a civic officer and a repair crew in the same thread. Roles are labelled as self-declared because nothing checks them. Rooms live on the RoadRelay server, are not encrypted, and last seven days after the last message.

![Riders' room](docs/screens/v7-rooms-riders-iphone.png)
![Case room](docs/screens/v7-rooms-case-iphone.png)

### Before you ride, road notices and sharing

- **Before you ride** (`#preride`): say how far you can see, get a speed cap from stopping distance, hear it in English or Hindi, share it.
- **Road notices** (`#notices`): paste a traffic notice, see when it is in force and when it ends. Unclear dates are never used for warnings.
- **Sharing, not files**: ride diary, ride record and the fix-first list share as plain messages. JSON, CSV and GeoJSON sit under "technical copy" disclosures.

![Before you ride](docs/screens/v5-preride-desktop.png)
![Road notices](docs/screens/v5-notices-phone.png)

Competitor notes: [docs/Competitors-3.md](docs/Competitors-3.md).

## 5. Official government data

The **Evidence** page (`#evidence`) and **Data sources** page (`#sources`) are built from the Ministry of Road Transport and Highways report *Road Accidents in India 2024* (266-page PDF, SHA-256 `b45b0e4d…be69b2`, downloaded 2026-12-20).

![Evidence page on a phone](docs/screens/v8-evidence-iphone.png)

**What is in the app**

- Tamil Nadu accidents and deaths, 2020 to 2024.
- All 36 states and UTs compared by deaths or accidents (2024).
- Chennai and the other 49 million-plus cities, 2023 and 2024.
- Who is killed: nine road-user categories, 2023 and 2024.
- Accidents by time of day, 2020 to 2024.

**How it is kept honest**

- `npm run data:all` downloads with retries and a timeout, refuses HTML pages, tiny files and non-PDFs, parses four tables, and runs **8 reconciliation checks**: the 36 state rows sum to the published All-India total for each of five years (accidents and deaths), the time bands sum to the 24-hour total, the 50 city rows sum to the published city totals, and the road-user rows sum to the published total and equal the state deaths total.
- A failed download or a failed check leaves the last good snapshot untouched and writes the reason to `data/rejected/`.
- Accepted records: 36 states and UTs, 50 cities, 9 time bands, 9 road-user categories. Rejected rows: 0. Location precision: every record is a state or city aggregate; none has coordinates.
- Shares such as "46.2%" are labelled as calculated from the published counts.

**What was found and not used**

- 63 road-accident resources on data.gov.in. The portal says published data is under the Government Open Data Licence - India. Every file URL answered HTTP 403 or 405 to a script, so none were downloaded. This repository does not work around that. A person can still download them in a browser.
- An 8,862-row Black Spot MIS list republished on dataful.in. It has a custom licence and a gated download, and it gives chainage text rather than coordinates. Not downloaded, not redistributed.
- The MoRTH PDF states no licence. The PDF is not committed (`data/raw/` is git-ignored). Only extracted numbers ship, with citation.

**What this means for the product.** The official data answers "how big is the problem, and where does Tamil Nadu and Chennai stand". It cannot answer "which road, which kilometre". That is why the black-spot map, government-based route comparison and the Road Safety Memory timeline are not built. They are not postponed for effort. They are blocked by missing coordinates, and the app does not guess coordinates. Full reasoning: [docs/Data-Sources.md](docs/Data-Sources.md).

## 6. How the engine decides

| Decision | Rule in this proof of concept |
| --- | --- |
| Road warning | Group by hazard type and 50 m of distance along the route. Three distinct riders within a rolling 15 minutes confirm a report. It expires one hour after the last corroboration. Only confirmed points ahead affect the forecast. |
| Braking | Reaction distance plus braking distance, `1.5v + v²/(2a)`, with `v` in m/s. The demo assumes 4.5 m/s² dry and 2.6 m/s² wet. The stronger warning starts five seconds before the modelled braking point. At 48 and 30 km/h on a wet road the results are 55 m and 26 m. |
| Safest action | `advise()` compares speed and the next confirmed gap. It says to hold speed, or to slow to the highest whole km/h that still stops inside the gap (`safeSpeed()`). |
| Tyre | Estimate the slope from three samples 100 m apart and reject inconsistent readings. A loss of 0.6 psi/100 m from 30.8 psi projects a 25 psi crossing in 967 m. |
| Possible fall | A moving start, final speed at most 3 km/h, at least 60° lean, and either a 3 g impact or an 18 km/h speed drop. A parked drop is dismissed. |
| Handoff | If the rider has not replied by the deadline, save the event and show an offline QR. Rank fictional units and level-2 centres by distance. No resource is reserved. |

These assumptions are illustrative. Distances use one simplified carriageway and ignore traffic, slope, grip and individual rider behaviour.

## 7. Evidence that it works, and its limits

Across 144,000 simulated warning decisions (the direction-and-priority logic on supplied reports, not hazard detection), accuracy reached 99.11% and recall reached 98.05%. With simulated noisy GPS, recall rose from 91.51% to 95.88%. On public Bhubaneswar GPS tracks with simulated hazards and an assumed 10 m accuracy, the first reading after an inserted seven-second gap scored 95.92% accuracy and 96.59% recall. The original unmodified tracks scored 96.53% and 96.05%, and an additional batch scored 94.06% and 94.03%.

All seven reversal windows still pointed the wrong way at the exact boundary, and each showed two consecutive correct directions within five seconds. These labels depend on future GPS movement. They cannot verify physical U-turns or crashes. See [per-window timings](docs/reversals.json) and [limitations](docs/Validation.md#the-seven-reversals).

Data and code: [NH 16 replay](docs/india.csv) · [six simulated runs](docs/benchmark.csv) · [2026 competition research](docs/Competition.md). Run `python3 scripts/rerun.py` (Python 3.10+, Node 22.14+) to repeat the six seeds, their controls, the four Indian GPS batches, the seven reversal delays and the combined noise and outage test offline. Results go to `.data/results`.

### Did the warning arrive in time? (synthetic, locked seeds)

`scripts/effectiveness.mjs` replays 1,200 generated scenarios (seeds 20261219–20261224) through the production direction estimator and the live server's vote rules. Four conditions see identical reports, clocks and GPS noise: **A** no warning, **B** a simple 300 m proximity alert, **C** RoadRelay with ordinary delivery, **D** RoadRelay with peer forwarding. The decision rules were written in [docs/Effectiveness-Protocol.md](docs/Effectiveness-Protocol.md) before the run. Denominator: 3,524 encounters where a real hazard lay ahead of a rider.

| Condition | Warned before the modelled braking point | Median lead | Wrong alerts |
| --- | --- | --- | --- |
| A · none | 0 / 3,524 (0%) | — | 0 |
| B · proximity | 218 / 3,524 (6.2%) | 24.9 s | 275 (7.8 per 100) |
| C · RoadRelay | 226 / 3,524 (6.4%) | 44.1 s | 17 (0.5 per 100) |
| D · RoadRelay + forwarding | 289 / 3,524 (8.2%) | 42.8 s | 22 (0.6 per 100) |

* Forwarding adds **+1.79 points** of timely warnings over ordinary delivery (95% scenario-bootstrap interval 1.30 to 2.27) at **+0.14 points** of wrong alerts. Rule 1 passes.
* Direction-aware warnings cut wrong alerts by **7.32 points** against simple proximity (interval −8.47 to −6.18) with timely warnings not lower. Rule 2 passes. Almost all of B's wrong alerts are for hazards the rider has already passed.
* **The most important failure:** 3,235 of 3,524 encounters (91.8%) get no timely warning even with forwarding, because three distinct reports rarely exist in time. Participation, not the algorithm, limits RoadRelay. C's 17 wrong alerts are wrong-direction calls under noisy GPS.
* These are synthetic riders who never react. Participation and GPS ranges are assumptions. Nothing here measures crashes, injuries or behaviour. Open **Relay lab** in the app (`#lab`) to replay 15 named scenarios step by step and export each run.

### Grouping reports at a segment edge

Three reports of one pothole whose true spot is 5 m from a 50 m segment edge: the live fixed-segment rule confirms 40 of 50 placements; bounded-span grouping (`src/cluster.ts`) confirms 50 of 50. Two potholes 15 m apart: fixed segments keep them separate in 18 of 100 placements, bounded-span in 100 of 100. Bounded-span passes all seven adverse cases (one profile repeating, opposite approaches, chaining, arrival order, expiry); fixed segments pass four. It is not switched on in the live relay yet. The app now flags two adjacent unconfirmed segments that together reach three reports as a *possible split* and never treats that as confirmation. Data: [docs/results/corroboration.json](docs/results/corroboration.json).

### Experimental research modules (not used by the app)

[src/research](src/research/README.md) holds a constant-velocity Kalman filter, a three-state direction HMM, a time-discounted Beta belief, Poisson CUSUM and Page–Hinkley change detection, Kaplan–Meier with censoring, Haar wavelet and MAD signal helpers, and gamma–Poisson rate smoothing; [research/ml](research/ml/README.md) is an offline Random Forest / XGBoost study. On synthetic tracks (`scripts/research.mjs`, [results](docs/results/research.json)) the shipped direction estimator is wrong 6.8% of the time at 20 m accuracy and 40 km/h; letting a Kalman filter veto it cuts that to 0.8% at the cost of 6 more points of abstaining and about 1 s slower U-turn detection. At 15 km/h neither the Kalman filter nor the HMM helps. For bumps on synthetic signals the shipped detector keeps the best recall as noise grows (69% at 1.5 m/s² noise against 19% for the MAD detector). The classifiers beat the shipped rule on synthetic windows (F1 0.97 against 0.55), but those shapes were written by us, so this says nothing about real potholes. None of these is switched on.

**Test suite.** 185 Node tests and 74 browser tests (Playwright, Chromium) pass locally on 20 Dec 2026. CI runs lint, Node tests, type-check, production build and the browser suite on every push. One browser test, the account offline-retry upload, failed once in CI and passed on re-run. That points at timing, but a single re-run does not prove a flake, so it is tracked as an open risk.

**What the numbers above are, and are not.** They come from simulated and public-GPS-based tests of the decision logic. They show the logic behaves as designed under the stated noise. They do not show that riders are safer, that the warnings change behaviour, or that sensors on a real motorbike behave like the simulated ones.

## 8. How this entry can win, and how it can lose

No entry can be promised a win, and the official judging rubric was not independently verified for this README. What follows is an honest argument, not a forecast.

**Where RoadRelay is strong**

| Strength | Why it matters to a judge | Evidence in the repo |
| --- | --- | --- |
| Works offline, by design | Indian highways have dead zones. Most entries need a live connection. | Service worker with a verified offline pack. QR and SMS relay. Browser tests with network isolation. |
| Verification before warning | Crowd-sourced hazard apps drown in false reports. Three distinct riders must agree. | `src/engine.ts`, `scripts/relay.mjs`, tests, and 144,000 simulated decisions. |
| A repair is a claim, not proof | Cities mark potholes "fixed" that are not. Closing a case needs three clean passes. | Fix-first case lifecycle and its browser test. |
| Honesty about limits | Judges and engineers distrust unsupported accuracy claims. | Every feature has a "Limits" list. Dozens of numbered cons in [Known-Cons.md](docs/Known-Cons.md). Official numbers carry reconciliation checks. |
| Real government numbers, checked | Most entries use invented statistics. | 8 of 8 reconciliation checks against published totals. Licence position recorded. |
| Reproducible | A reviewer can rebuild everything. | `npm run check`, `npm run data:all`, checked-in snapshots and checksums. |
| Theme fit | Two-wheelers and pedestrians are 66.8% of 2024 deaths. | Section 1. |

**Where it is weak, as a judge would see it**

1. **No real riders.** Everything about warning quality is simulated. A modest closed-course test would beat any amount of extra features.
2. **The corridor and the evidence do not match.** The pilot route is in Odisha. The official evidence is for Tamil Nadu and Chennai, because the competition is at IIT Madras. A judge can fairly ask why a Chennai-themed evidence page sits next to a Bhubaneswar route.
3. **The headline government features are missing.** There is no black-spot map and no evidence-based routing. The reason is genuine, but a judge sees the result, not the reason.
4. **Breadth over depth.** Many features, none field-tested. A reviewer may read this as a demo with many panels.
5. **Web app, not a native app.** Background sensing and reliable audio on a phone are limited in a browser tab.

**How to present it so the strengths land**

- Lead with the offline, three-rider verification and the repair-is-a-claim rule. Those are the distinctive ideas.
- Show the Evidence page for the official context. Say plainly that it is aggregate data and why there is no map.
- Show the Known-Cons page yourself before a judge finds a problem. Prepared honesty is a strength.
- Prepare answers to the likely hard questions:
  - *Is this real data?* The statistics are real and checked. The hazards and telemetry are simulated and labelled as such.
  - *Has anyone ridden with it?* No. The next step is a supervised closed-course trial (section 12).
  - *Why not use the black-spot lists?* The accessible lists have no coordinates or an unclear licence. We did not guess.
  - *Can I fake three riders?* A determined attacker can. See con T1 below.

## 9. Pros

- **Offline-first and low-end friendly.** No API keys, no external map service, no video. The whole app runs from a local build and an offline cache.
- **Verification is built into the unit of work.** One vote per rider per segment, three distinct riders, expiry, and proof-of-repair.
- **Plain explanations.** Each warning names its cause. The what-if planner and the pre-ride cap show their working.
- **Privacy by construction.** Phone coordinates stay on the phone. The relay stores hashes, not names. Account data can be downloaded or deleted.
- **Honest data handling.** Source, licence position, checksum and checks are shown to the user. Blocked data is recorded as blocked.
- **Tested.** 185 Node tests, 74 browser tests, reproducible benchmark and evidence scripts.
- **Inclusive details.** Hindi and Odia voice calls, one-handed bottom tabs, a no-account mode, 320 px layouts.

## 10. Cons, in depth

Each con says what is wrong, why it matters, what would fix it, and whether it is blocked. The full numbered list is in [docs/Known-Cons.md](docs/Known-Cons.md).

### 10.1 Evidence and validation

**E1. Nothing has been tested on a real road.** Every accuracy number comes from simulation or from public GPS tracks with inserted fake hazards. *Why it matters:* real sensors, real riders and real traffic break assumptions quickly. A bump detector tuned on a desk will fire on speed breakers and miss potholes. *Fix:* a supervised closed-course trial (section 12). *Blocked by:* riders, a course, consent and a safety plan, not by code.

**E2. The warning thresholds are assumptions.** Braking at 4.5 m/s² dry and 2.6 m/s² wet, a 1.5 s reaction time, the 50 m segment, the 15-minute window, the 8 km/h bump floor. They are reasonable starting values, not measurements for Indian two-wheelers on Indian roads. *Fix:* calibrate from the trial. *Status:* open.

**E3. The trip score is my own illustration.** It is not validated, not an insurance score, and ignores braking, swerving and lane. *Fix:* a defined scoring study. *Status:* open.

**E4. The what-if planner compares choices on demo hazards.** It is not calibrated to the official statistics and it does not predict crashes. *Fix:* calibrate on real confirmed hazards once riders produce them, and keep outputs as comparisons, never as lives saved. *Status:* open (D5).

**E5. No real A/B test exists.** The planner's "variants" are what-if scenarios. A real A/B test needs real users, a defined outcome and enough volume. *Status:* not possible yet (W3).

### 10.2 Data

**D1. Official data is aggregate only.** No coordinates, so no black-spot layer, no route scoring and no Road Safety Memory timeline. *Fix:* obtain the black-spot and rectification lists with coordinates or reliable chainage references.

**D2. data.gov.in refused every scripted download.** 63 of 63 returned HTTP 403 or 405. We did not bypass it. *Fix:* a person downloads the CSVs in a browser, or an official API key is used within its terms. The pipeline can ingest them once present.

**D3. The MoRTH PDF has no stated licence.** So only extracted statistics ship. *Fix:* ask MoRTH or use the same figures from a GODL-licensed data.gov.in resource.

**D4. Counts, not rates.** Tamil Nadu has the most accidents, but also many vehicles and strong reporting. Without population and vehicle denominators the app refuses to rank "danger". *Fix:* add vehicle registration and population tables and compute rates with their sources.

**D5. Reporting practice differs by state.** The same crash may be recorded differently in two states. Cross-state comparison is therefore weak even when the numbers are exact.

**D6. The route and the evidence are in different states.** Odisha corridor, Tamil Nadu statistics. *Fix:* add a Chennai corridor (for example the OMR or GST Road) with its own map extract, or state clearly in the demo that the official page is context.

**D7. Snapshot staleness.** The statistics are a year old by publication. The app shows the retrieval date but does not yet warn when a newer edition exists.

### 10.3 Trust, abuse and safety

**T1. Sybil attacks.** Three distinct "riders" are cheap to fake with three browser profiles. The relay hashes identities but does not verify them. *Fix:* device attestation, rate and location plausibility checks, reputation. *Status:* open.

**T2. Rooms are not encrypted and not moderated.** Anyone with the invite link reads and writes. The server stores message text for up to seven days. Roles (rider, officer, repair crew) are self-declared. There is no report or block button. *Fix:* verified roles through an agency, moderation tools, optional end-to-end encryption.

**T3. A case room does not change the case.** Chat cannot close a hazard. That is deliberate (a self-declared officer must not alter records), but it also means conversation and status are disconnected.

**T4. The app can still distract.** Voice calls reduce glances but do not remove them. Spoken advice on a muted or slow phone fails silently. *Fix:* supervised distraction testing, and a clear "do not use while riding" flow.

**T5. Emergency information was not reviewed by a doctor or lawyer.** The procedure cites government sources, but one first-aid source is a UK charity page. *Fix:* expert review before any public launch.

**T6. No emergency service is connected.** The handoff is an offline code. Nothing is dispatched.

### 10.4 Product and engineering

**P1. A web app, not a native app.** Background sensing, always-on audio, battery use and notification delivery are limited in browsers. *Fix:* a native shell or a PWA with background sync, after the sensors are validated.

**P2. Messages are polled every 4 seconds.** No push, no read receipts. *Fix:* WebSocket or server-sent events.

**P3. One SQLite file shared by the relay, accounts and rooms.** No backup job, no horizontal scaling, login throttling resets on restart. *Fix:* a managed database, backups, a shared rate limiter.

**P4. Account basics are missing.** No email verification, no password reset, no two-factor sign-in. A forgotten password loses the history.

**P5. Navigation is split.** The ride screen has its own dock, the other pages have a tab bar, and six tabs are tight on the narrowest phones.

**P6. Language coverage is thin.** The notice reader is English only. Voice is English, Hindi and Odia. Tamil, the language of the competition city, is not covered. *Fix:* Tamil strings and voice, and a Chennai-language review.

**P7. Security has not been scanned.** HawkScan was never run because no API key was available. Treat the server as unaudited.

**P8. One CI test is timing-sensitive.** The offline-retry upload test failed once and passed on re-run. Root cause not yet proven.

### 10.5 Competition and credibility

**C1. A judge may see breadth without proof.** The honest answer is the trial, and the honest limit lists.

**C2. Several competing entries cover similar ground** (hazard reporting, routing, black spots). The comparisons are in [Competitors.md](docs/Competitors.md), [Competitors-2.md](docs/Competitors-2.md) and [Competitors-3.md](docs/Competitors-3.md). Only their public README text was read. Ideas were compared, not copied.

**C3. The headline features judges may expect from a "government-data" project are the ones that are blocked.** Address this in the first minute of the demo.

## 11. Gaps and what to do next

Ordered by how much each item raises credibility. "Blocked by" says what is needed that code alone cannot supply.

| Priority | Task | Done when | Blocked by |
| --- | --- | --- | --- |
| **P0** | Closed-course trial with consenting riders: bump detection against observer labels, warning lead time, false alerts per 100 km | A written report with real numbers and the thresholds updated from them | Riders, a safe course, consent, a safety lead |
| **P0** | Obtain the black-spot and rectification lists (browser download from data.gov.in, or an official key) | Files with licence and coordinates or chainage in `data/raw/`, passing the pipeline checks | A person with browser access, or MoRTH/NHAI |
| **P1** | Black-spot map layer with precision labels (official coordinates, chainage, aggregate) and filters | Every plotted record shows publisher, period, precision and limits; nothing is placed without a reference | P0 data |
| **P1** | Route comparison with transparent scoring and a coverage figure | Formula, weights, missing-data rule and sensitivity analysis documented; no route called "safe" | P0 data plus route matching |
| **P1** | Road Safety Memory: a per-road timeline from official identification to repair claim to community reports | Timeline shows official and community status separately | P0 data |
| **P1** | Link a case room to an official black spot | Official status and community status shown side by side and never merged | P0 data |
| **P1** | A Chennai corridor (OMR or GST Road) with map extract and a rider-reported pilot | A second corridor in the app with its own tests | A map extract, and ideally local riders |
| **P1** | Tamil UI strings and voice | Tamil selectable for notices, voice calls and the Evidence page | Native-speaker review |
| **P2** | Rates with denominators | Population and vehicle tables ingested with sources; rates labelled as rates | Licensed denominator tables |
| **P2** | Weather layer (IMD rainfall, flood-prone areas) | Observed, forecast and live data shown as different things | Source access |
| **P2** | Rooms: moderation, report and block, push delivery | Moderation actions tested; delivery without polling | Server work |
| **P2** | Security scan and fixes | HawkScan or equivalent run, findings fixed and rescanned | An API key |
| **P2** | Find and fix the timing-sensitive offline-retry test | A root cause, not a re-run | Investigation |
| **P3** | Sybil resistance, backups, email verification, password reset | Each with tests | Hosting decisions |
| **P3** | Native app shell | Background sensing works on a real phone | Validated sensors |

## 12. How to improve the project

**Make the evidence real.** Run a one-day closed-course trial. Six to ten consenting riders on a marked loop with deliberate bumps, observer-labelled. Record phone motion, GPS fix quality and warning timings. Publish the false-alert rate, missed-bump rate and warning lead time, even if they are poor. A modest honest result beats any simulated 99%.

**Make the data real.** Get the official black-spot lists in a licence-clear way and add the map layer. Add a Chennai corridor so the demonstrated route and the official context sit in the same city. Add denominators so the app can state rates correctly.

**Close the trust loop.** Use official rectification records as an independent check beside community verification, and keep them visibly separate. Let a verified civic account (not a self-declared one) post repair claims.

**Fix the design debts.** Unify the ride dock and tab bar, add Tamil, reduce the tab count, and make the offline-retry test deterministic.

**Measure what matters.** Time to read a warning, glances away from the road, and whether riders slowed. Behaviour change, not feature count, is the outcome.

**Keep the honesty habit.** Every new feature ships with a limits list and a test. A claim that cannot be backed by a test or a source stays out of the app.

## 13. Run it, test it, rebuild the data

Node 22.14 or later and npm. No API keys, account, external database or map service. The same commands work in PowerShell on Windows.

```bash
npm ci
npm run build
npm start
```

Reproduce the new evidence (deterministic; the output files are byte-identical on rerun):

```bash
node --experimental-strip-types scripts/effectiveness.mjs   # warning timing + grouping, ~15 s
node --experimental-strip-types scripts/research.mjs        # research modules vs shipped
python3 research/ml/train.py                                # optional; needs research/ml/requirements.txt
```

Open **http://localhost:3000/** in a recent Chromium browser and allow storage. Wait for **Offline ready** at the bottom before disconnecting. To use a phone, serve the app from the root of an HTTPS origin, because service workers need a secure context.

```bash
npm run dev        # Vite only, for UI iteration
npm run check      # lint, Node tests, type-check and build
npx playwright install chromium
npm run test:e2e   # browser tests against a production server on port 4199
npm run data:all   # official data: download, build, verify, report (needs pdftotext)
```

Other data commands: `data:discover` (list and probe data.gov.in resources), `data:download`, `data:validate`, `data:transform`, `data:build`, `data:verify`, `data:report`. Set `CHROMIUM_PATH` to use a system browser, and `DATA_DIR`, `PORT` or `HOST` to override server defaults (`.data`, 3000, loopback). [Verification details](docs/Verification.md) cover the offline reload, cancellation, evidence exchange, screen sizes and duplicate uploads. `python3 scripts/rerun.py` repeats the simulated benchmarks offline.

### Try the live group on two phones

1. While parked, open the same HTTPS site on both phones in separate browser profiles. Wait for **Offline ready**.
2. On **Live GPS**, choose **Create group**. The second phone scans the QR or uses **Join group** with the invite. The link grants read and write access, so share it only with trusted riders.
3. Choose **Start GPS** to see coordinates, accuracy, fix age and speed. A report needs a fix under 30 seconds old, accuracy of 50 m or better, within 80 m of the sampled road, and a stop confirmed for 8 seconds (20 seconds if the phone reports no speed). For a quick look without moving, open `/?gps=test-parked#live`: a clearly labelled simulated parked fix, not real GPS.
4. Take the first phone offline. Use **Report at my location**, then **Forward offline report**, and show the QR or open the SMS draft. Check the code and send it yourself. The app never sends a message automatically, and your carrier may charge for SMS.
5. On the connected phone choose **Receive report**, paste the RR1 code and press **Relay to group**. Reconnect the first phone. One original vote remains. Three profiles reporting the same 50 m segment and type within 15 minutes trigger a warning.
6. To try this away from Odisha, run the browser tests. They supply a test fix near Nayapalli (20.28775, 85.81232), use real network isolation and SQLite, and submit no real hazard or SMS.

**Exchange evidence without a server.** In **Hazards → Exchange reports**, save a JSON file, move it to a second device and import it there. The receiving browser merges distinct evidence, rejects other corridors, skips stale records and ignores exact duplicates, so reimporting is safe. Rider numbers are self-asserted and files are unsigned, so import only trusted files.
## 14. Privacy, architecture and credits

### Privacy and data sources

- The [phone view](src/Live.tsx) projects location locally. Group uploads contain a random room key, a group-specific pseudonym, the segment, the type and the time. The [relay](scripts/relay.mjs) hashes room and pseudonym before storing a vote in SQLite. Votes expire 15 minutes after the earlier of first receipt and the phone timestamp. A server operator can observe source IP addresses.
- [SMS and QR transfer](src/transfer.ts) uses an ASCII code with a truncated HMAC-SHA256 tag keyed by the group invite. This checks the group and detects changed codes. Any member can generate codes, and a profile is only a proxy for a rider. Leaving a group removes the local group, cached results and pending votes.
- The weather button shows [Open-Meteo](https://open-meteo.com/) model estimates ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) for a fixed Bhubaneswar grid point. Phone coordinates are never forwarded. Weather does not establish road grip.
- **Hospitals** shows ten [OpenStreetMap points](docs/map.md) from a December 2026 extract. Distances are straight-line estimates, and there is no bed, trauma, dispatch or live status feed.
- The evidence pack and event export stay on the device until you save and share them yourself.

### How it is built

- [Decision engine](src/engine.ts) runs synchronously on local inputs. [Route geometry](src/route.ts) drives the [map](src/Map.tsx) and the coordinates in the handoff. [Co-pilot logic](src/copilot.ts) and [its screen](src/CoPilot.tsx) hold the voice, score and pack code.
- [Browser state](src/useRide.ts) keeps one active replay, local reports, a recent log and pending handoffs in localStorage. The [build](scripts/offline.mjs) fingerprints the compiled shell, fonts and map extract, and the [service worker](scripts/worker.js) verifies that pack before showing **Offline ready**.
- [3D replay](src/RoadStage.tsx) uses [Three.js](https://threejs.org/) with instanced geometry and local textures. It shares distance, speed, surface and hazard data with the decision engine. It is opt-in, and the replay continues on the map if WebGL 2 is unavailable.
- [Node server](server.mjs) serves the build and accepts small validated synthetic packets at `POST /api/drills`. A first insert returns 201, an identical retry 200 and a conflicting payload 409. `GET /api/health` returns `{"ok":true}` after a database read.
- Styling is layered: `style.css`, `map.css`, `studio.css`, `review.css`, `skin.css`, `overview.css`, `editorial.css` and `copilot.css`. The paper-and-ink look comes from `editorial.css`.
- **Official data pipeline** (`scripts/data/`): `parse.mjs` holds pure table parsers and the download check. `pipeline.mjs` runs discover, download, build, verify and report, replaces snapshots atomically, and writes `data/registry/` (sources, licences position, checksums), `data/processed/`, `data/rejected/` and `data/reports/`. The app reads a lazy-loaded copy in `src/data/`, so the statistics are not in the first JavaScript download.
- **Pages beside the ride** are lazy where they are heavy: `Evidence.tsx` and `Sources.tsx` load on demand.

### What needs field testing

The phone view uses real geolocation. The crash and tyre exercises use scripted signals, and there is no background process or emergency-service link. A supervised study would first compare consented sensor traces against observer-labelled bumps and falls on a closed course. It would measure warning lead time, missed falls, false checks per 100 km, time to read the location and records lost after an outage, including low-end phones, night conditions, regional-language comprehension and rider distraction. Any live use needs privacy review, authenticated reports, calibrated sensors and emergency-service agreements first. [Who would deploy it and what is missing](docs/Deployment.md).

### Sources and credits

The supplied Road Safety Hackathon 2027 brief reports that two-wheeler occupants accounted for 46.2% of fatalities in 2024. This motivates the theme. The prototype has no measured impact on crashes or mortality.

This independent implementation combines ideas from Configure 2026 projects [Golden Hour](https://github.com/condense-io/golden-hour) (rider checks), [HazardMesh](https://github.com/condense-io/hazard-mesh) (multi-rider corroboration) and [TripGuard](https://github.com/condense-io/trip-guard) (route-aware forecasting). It adds a local braking comparison, offline evidence exchange, a scannable handoff and the YC-inspired voice, score and evidence features above. Their source code, deployments and benchmark results are not part of RoadRelay.

Map data © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles, ODbL 1.0. See [map provenance](docs/map.md) and [dependency and font licences](public/third-party.txt). The screenshots are browser captures of this build. The 3D scene is drawn locally from original geometry, and no reference clips are embedded. More captures are in the [screenshot index](docs/screens/index.html).
