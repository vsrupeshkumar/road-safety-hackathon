# RoadRelay

**Road Safety Hackathon 2027 · IIT Madras · Theme 2: Protecting Two-Wheeler Riders and Pedestrians**

> *The first rider of the morning reaches a blind crossing. The phone is offline. Who was supposed to send the third report?*

RoadRelay warns a two-wheeler rider after three other riders report the same place. That stops one false tap from alarming everyone, and it leaves the first rider with nothing. **Crossing Check** adds a second, separate source: a person reviews a blind crossing while parked, a second person checks it without seeing the first answer, and the record stays on the phone. It never counts as a rider's vote, it covers one direction, and it expires.

![Test a blind crossing](docs/screens/v10-crossing.png)

## Review it in 60 seconds

```bash
npm ci && npm run build && npm start
```

Node 22.14 or later. No API key, no account. Open **http://localhost:3000/** and:

1. Press **Test a blind crossing**. Two riders reported it, so the rider gets no warning.
2. Scroll to **Check the site while parked**. Press **Save draft**, then **Ask a second person** and answer for them: blocked, from Baramunda, 3905 to 3945. They agree, so press **Mark reviewed and install**. The answer turns to **Yes**, and the count stays at 2 of 3.
3. Turn your network off and reload. The page still works. Press **Disconnect the rider**: the advisory still comes.
4. Press **Expire the review**, or open **More inputs** and reverse the approach. The advisory goes away.
5. Under **What if the third report is one millisecond late?** press **Move receipt past the poll**.
6. Turn your sound on and open **[Live GPS](http://localhost:3000/#live)**. Under **Spoken warnings**, press **Hear a test ride**. The app says the warning out loud, then says so when its GPS is cut.

The same check without the app, exit code 1 if anything differs:

```bash
npm run crossing
```

| Simulated, 4,800 rides per kind of warning | Blind crossings warned in time | Wrong alerts per 100 rides |
| --- | --- | --- |
| Riders' reports only | 280 of 3,833 (7.3%) | 9.8 |
| **Reports + site review** | **1,978 of 3,833 (51.6%)** | **40.0** |
| Reports + a simple 300 m alert | 2,221 of 3,833 (57.9%) | 235.1 |
| Reports + a 300 m alert that checks direction | 1,977 of 3,833 (51.6%) | 51.3 |

**It failed our own test.** We had allowed 0.5 extra wrong alerts per 100 rides, and site reviews added 30.2. Nearly nine in ten of the wrong review alerts came from a record that was wrong, so we changed how a record is made (below). The last row shows that a record plus one direction check does most of the work of our longer logic. This is the second trial. Reviews of the first found bugs, so we fixed them, [wrote the new rules down](docs/Crossing-Protocol.md#trial-2-declared-before-its-run) and used new seeds. [Trial 1 is kept](docs/results/trial-1). Everything here is simulated, the crossing is invented, and nobody has tested it on a road.

**So a second person checks the record.** They answer without seeing the first answer, and a third decides if they differ. While they differ, nothing can be installed. In this rehearsal one person can still install alone, and the record is then marked "One person only". We tested that rule on 40 other invented roads:

| Simulated, 4,800 rides per row | Blind crossings warned in time | Wrong alerts per 100 rides |
| --- | --- | --- |
| Riders' reports only | 285 of 3,925 (7.3%) | 11.3 |
| One person writes the record | 2,133 of 3,925 (54.3%) | 62.4 |
| **Two must agree, one later look in four is copied** | **2,015 of 3,925 (51.3%)** | **40.7** |
| Two must agree, nobody copies | 2,093 of 3,925 (53.3%) | 23.1 |

Wrong alerts fall by a third, and copying undoes much of the gain, which is why the app hides the first answer. [Two of its four gates still fail](docs/Crossing-Protocol.md#trial-3-a-second-pair-of-eyes-declared-before-its-run): the wrong alerts stay above our limit, and we could not rule out losing more than 5 points of timely warnings.

**The phone speaks, so eyes stay on the road.** On Live GPS a warning that three riders confirmed is said aloud at about 400, 200 and 100 m, in English, Hindi, Odia or Tamil. A rider cannot tell a quiet road from a broken phone, so it also says "GPS lost. No warnings until it returns", and when the rider leaves the pilot road or the group cannot be reached for 15 minutes. Before the ride it shows whether this phone has the voice and whether that voice works without data.

In 10,000 simulated rides past a confirmed hazard, the line ended before braking had to start in 9,720. All 274 silent rides had weak GPS (±50 m), mostly at 20 to 30 km/h, where the phone cannot tell its direction and does not guess. 19 rides heard a line after passing, and 27 of another 10,000 were warned of a hazard behind them. Site reviews are not spoken on Live GPS, because no real site has been surveyed. **No real phone has been tried in traffic noise or through a helmet.** Rerun: `npm run voice`.

| | |
| --- | --- |
| Submission | [One-page idea](docs/submission/RoadRelay-Crossing-Check-Idea.pdf) · [8-slide deck](docs/submission/RoadRelay-Crossing-Check-Deck.pdf) · [Captioned demo, under 2 minutes](demo/RoadRelay-Crossing-Check.mp4) |
| Check a claim | [Every claim with its file, command and limit](docs/Claims.md) · [All known problems](docs/Known-Cons.md) |
| Build on it | [Example consumer and fixtures](examples/crossing/README.md): add a second crossing without changing code |
| Run a pilot | [Roles, cost and stop rules](docs/Pilot.md) |
| Code | [Decision](src/crossing.ts) · [Records and storage](src/crossingPack.ts) · [Two-person rule](src/secondLook.ts) · [When to speak](src/liveVoice.ts) · [Replay and scoring](src/evaluate/crossing.ts) |

**Team Autominds:** Rupesh Kumar V S (lead), Rohit S, Abisheak S.

## The whole app

RoadRelay is a web app that turns one rider's pothole report into a warning for every rider behind them, and tells the next rider how far they need to stop. A report becomes a warning only after three different riders confirm the same spot. A phone without data keeps its warnings and can hand a report to another phone by QR code or SMS; the report reaches the group when either phone has data, and the server counts it once. Around that core sit a what-if planner, a pre-ride check, rider and case chat rooms, an optional account with saved history, and a page of real government road-safety statistics.

![RoadRelay landing page](docs/screens/v9-landing.webp)

> **Read this first.** The ride monitor, hazard desk and event log run on a **simulation**: fictional telemetry, hazards, response units and hospital capacity. **Live GPS** is the only part that reads real phone location. No emergency service is connected. The pilot corridor is 6.5 km of NH 16 in Bhubaneswar, Odisha. Never operate the app while riding. In an emergency in India, call [112](https://112.gov.in/).

[16-second film](docs/RoadRelay-Film.mp4) · [Captioned demo](docs/RoadRelay-Demo.mp4) · [One-page idea](docs/RoadRelay-Idea.pdf) · [8-slide pitch](docs/RoadRelay-Pitch.pptx) · [Relay lab results](docs/results/effectiveness.json) · [Effectiveness protocol](docs/Effectiveness-Protocol.md) · [Pilot plan](docs/Pilot.md) · [All known problems](docs/Known-Cons.md) · [Data sources](docs/Data-Sources.md) · [Deployment](docs/Deployment.md) · [Validation](docs/Validation.md)

## Contents

1. [The problem, with official numbers](#1-the-problem-with-official-numbers)
2. [What RoadRelay is and how a warning is made](#2-what-roadrelay-is-and-how-a-warning-is-made)
3. [Status at a glance](#3-status-at-a-glance)
4. [A tour of the app](#4-a-tour-of-the-app)
5. [Feature guide](#5-feature-guide)
6. [Architecture](#6-architecture)
7. [Algorithms, in full](#7-algorithms-in-full)
8. [Benchmarks, explained](#8-benchmarks-explained)
9. [Official government data](#9-official-government-data)
10. [How this entry can win, and how it can lose](#10-how-this-entry-can-win-and-how-it-can-lose)
11. [Pros](#11-pros)
12. [Cons, in depth](#12-cons-in-depth)
13. [Gaps and what to do next](#13-gaps-and-what-to-do-next)
14. [How to improve the project](#14-how-to-improve-the-project)
15. [Run it, test it, rebuild the data](#15-run-it-test-it-rebuild-the-data)
16. [Privacy and credits](#16-privacy-and-credits)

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
4. **The next rider is told what to do.** The engine compares speed with the gap to the next confirmed hazard. It says hold speed, or slow to the highest whole km/h that still stops inside the gap. Spoken calls (English, Hindi, Odia, Tamil) come at 400, 200 and 100 m, in the replay and on Live GPS. On Live GPS they name the hazard and the distance only.
5. **A repair is a claim, not proof.** Each hazard is tracked as a case: open, sent, repair claimed, verified fixed. It closes only after three different riders pass cleanly after the claim, and a new report reopens it.
6. **Weak or no signal.** Offline, a report is encoded as a short signed code that keeps the original observation time. Another phone with data scans or pastes it and relays it; without such a phone the report waits until its own phone reconnects, and a code older than 15 minutes is refused. Reimporting never double-counts.

```mermaid
sequenceDiagram
  autonumber
  participant A as Rider A (stopped)
  participant N as Network or peer phone
  participant S as Relay server
  participant B as Rider B (behind)
  A->>N: report: pothole, segment 41
  N->>S: one vote per rider, per segment, per type
  Note over S: riders C and D report the same spot within 15 min
  S-->>B: segment 41, pothole, 3 riders
  B->>B: confirmed, ahead of me, 120 m
  B->>B: 48 km/h wet needs 55 m: hold speed
  B-->>B: "Pothole ahead, 100 metres"
```

Every step is explained with its formulas in [section 7](#7-algorithms-in-full), drawn as a system in [section 6](#6-architecture), and measured in [section 8](#8-benchmarks-explained).

## 3. Status at a glance

| Area | State | Plain description |
| --- | --- | --- |
| Hazard confirmation, braking advice, voice calls, trip score | **Works on a simulation** | Tested with scripted replays. Never run on a real road with real riders. |
| Spoken warnings on Live GPS, four languages | **Works in browser tests** | Fed with moving test positions. Not yet tried on a real phone while riding. The Tamil, Hindi and Odia lines need a check by native speakers. |
| Live GPS group, QR and SMS handoff, evidence exchange | **Works** | Browser tests use a supplied test fix. Not yet tried on two real phones on a real road. |
| Bump detection | **Implemented, unvalidated** | Thresholds are starting values. It has never been on a real motorbike. |
| Fix-first list and proof of repair | **Works on demo data** | Clean passes come from the replay rider and a "simulate another rider" button. |
| What-if planner | **Works, on demo hazards** | A model of one corridor. Not a crash forecast and not calibrated to official data. |
| Rooms (riders' and case) | **Works** | Shared server chat. Roles are self-declared and unchecked. No moderation, no encryption. |
| Account, saved history, procedure | **Works** | scrypt passwords, HttpOnly session, outbox for offline saves. No email verification or reset. |
| Official statistics (Evidence, Data sources) | **Works** | 36 states and UTs, 50 cities, 9 time bands, 9 road-user categories. 8 of 8 checks against published totals pass. |
| Black-spot map, route comparison, Road Safety Memory | **Not built, blocked** | Needs official coordinates. None were reachable. See [section 9](#9-official-government-data). |
| Link between case rooms and official black spots | **Not built, blocked** | Same reason. |
| Weather, flood and waterlogging data | **Not built** | Sources exist (IMD, ISRO Bhuvan, MOSDAC). Not integrated. |
| Native iOS or Android app | **Not built** | It is a web app that installs from the browser. |
| Crossing Check (site reviews on the phone) | **Works, synthetic** | Isolated rehearsal in the Relay lab. Not connected to Live GPS or real groups. More timely warnings and more wrong ones; its own improvement gate failed. |
| Warning-timing experiment (Relay lab) | **Works, synthetic** | 1,200 synthetic scenarios, four paired conditions, rules declared before the run. Measures timing, not crashes. |
| Bounded-span grouping (fixes 50 m edge splits) | **Implemented, not switched on** | Better on every synthetic boundary and adverse case; live server still uses 50 m segments. |
| Research modules (Kalman, HMM, Beta, CUSUM, Kaplan–Meier, wavelets, RF/XGBoost) | **Experimental, off** | Tested on synthetic data only. Not used by the app. |
| Field trial with real riders | **Not done** | The single biggest missing piece. |
| Interface: page switcher, colour bands, transitions | **Works** | Sliding dock and page markers, one colour band per page, cross-fades between screens. Respects *reduce motion*. Checked at 360 px and 1440 px. Not user-tested. |
| Security scan (HawkScan) | **Not run** | No API key was available. |

## 4. A tour of the app

Captured from this build on 20 Dec 2026 (1440 × 900 desktop and a Pixel 7 phone, Chromium). The hazards and telemetry on these screens are simulated, as stated in the app.

**Landing page (`/`).** The problem in official numbers, then the three tools a judge can try in ten seconds: the safest-action advisor, the stopping-distance calculator and the hazard confidence ladder. They call the same functions as the ride. The numbers count up once when they scroll into view.

![Landing page](docs/screens/v9-landing.webp)

![Landing page statistics band](docs/screens/v9-landing-stats.webp)

**Ride monitor (`#ride`).** A replay along 6.5 km of NH 16 on a local map. The alert card shows the next confirmed hazard, the stopping distance and what to do. Hazard tape moves along its edge only while a hazard is ahead, faster and red when it is urgent. The dock at the bottom has a sliding yellow marker.

![Ride monitor](docs/screens/v9-ride.webp)

![Ride monitor in the night theme](docs/screens/v9-ride-night.webp)

**Hazard desk (`#hazards`) and Event log (`#events`).** Each has its own colour band. The desk shows the reports behind every warning and the fix-first list; the log holds voice calls, trip score, evidence pack and a searchable record.

![Hazard desk](docs/screens/v9-hazards.webp)

![Event log](docs/screens/v9-events.webp)

**What if (`#plan`).** Up to four variants of the same ride side by side: time of day, surface, speed, visibility and repairs.

![What if](docs/screens/v9-plan.webp)

![What if at night](docs/screens/v9-plan-night.webp)

**Relay lab (`#lab`).** The warning-timing experiment of section 8.5, replayed one named scenario at a time.

![Relay lab](docs/screens/v9-lab.webp)

**Before you ride, Emergency, Rooms and Road notices.**

![Before you ride](docs/screens/v9-preride.webp)

![Emergency procedure](docs/screens/v9-procedure.webp)

![Rooms](docs/screens/v9-rooms.webp)

![Road notices](docs/screens/v9-notices.webp)

**Evidence and Data sources.** Official statistics with their source, checksum and reconciliation checks.

![Evidence](docs/screens/v9-evidence.webp)

![Data sources](docs/screens/v9-sources.webp)

**On a phone.** Live GPS uses `?gps=test-parked`, a labelled simulated parked fix, so the capture works away from Odisha.

<p>
<img src="docs/screens/v9-landing-phone.webp" alt="Landing page on a phone" width="200">
<img src="docs/screens/v9-ride-phone.webp" alt="Ride monitor on a phone" width="200">
<img src="docs/screens/v9-hazards-phone.webp" alt="Hazard desk on a phone" width="200">
</p>
<p>
<img src="docs/screens/v9-live-phone.webp" alt="Live GPS on a phone with a simulated parked fix" width="200">
<img src="docs/screens/v9-preride-phone.webp" alt="Before you ride on a phone" width="200">
<img src="docs/screens/v9-lab-phone.webp" alt="Relay lab on a phone" width="200">
</p>

## 5. Feature guide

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

The tour in [section 4](#4-a-tour-of-the-app) shows every screen as it looks now. The feature captures below show specific states (a voice call, a claimed repair, a signed-in account) and were taken before the December 2026 redesign, so their colours and navigation differ. Detail for each group of features follows. Every "Limits" list is part of the product's honesty: it says what the feature cannot do.

### Voice calls, trip score and evidence pack

I looked at what YC-backed companies solve for drivers in the US and kept the parts that fit Indian two-wheeler riding. Only the public company descriptions on ycombinator.com were read. Nothing was copied.

| YC problem | What it does there | What RoadRelay does with it |
| --- | --- | --- |
| **Weel** (YC S24): a free phone app with navigation and a built-in dashcam that keeps trip evidence | The phone becomes the black box | **Evidence pack.** One JSON file with ride position, confirmed hazards, handoffs and the last 12 events, plus a SHA-256 digest. No video, so it suits a low-end phone with little storage. |
| **Flai** (YC S25): AI voice assistants that answer calls hands-free | Voice instead of a screen | **Voice calls.** At 400, 200 and 100 m the app speaks the hazard in English, Hindi, Odia or Tamil, in the replay and on Live GPS. Each call point speaks once. |
| **Driving safety scores** (the idea behind Tesla's Safety Score) | One number that changes behaviour | **Trip score.** Starts at 100. Each hazard passed faster than 30 km/h costs up to 20 points. The cause is listed. |

How to try it: open **Event log**, turn on **Voice on**, go to **Ride monitor**, press play, then come back. The score, the last spoken call and the evidence digest update from the running replay.

![Event log with voice calls, trip score and evidence pack](docs/screens/feature-copilot.png)

*In this capture the score is 91 because the replay passed a pothole at 48 km/h (−9). "Last call" and the digest are live values from that run.*

![Ride monitor while a voice call is spoken](docs/screens/feature-voice-ride.png)

How these are checked:

- `tests/copilot.test.mjs` covers the phrases, once-per-call-point logic, the score arithmetic and a deterministic digest.
- `tests/copilot.spec.ts` stubs the browser speech API, plays the replay, waits for a spoken "Pothole ahead, N metres", then builds and downloads the pack.

Limits:

- Voices come from the device. On Live GPS, a phone without the chosen voice speaks English and says so on the screen.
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

The ride screens share a dock with a sliding yellow marker. The pages beside the ride share a framed page switcher, and each page has its own colour band and tagline so a rider can tell where they are at a glance. Switching screens cross-fades with the browser's View Transitions; with *reduce motion* on, screens swap instantly. An SOS button is always visible. How it is wired: [section 6.3](#63-screens-and-navigation) and [6.4](#64-interface-motion).

**What if** (`#plan`) puts up to four variants of the same ride side by side: time of day, road surface, speed, visibility, and how many of the worst hazards get repaired first. It shows the danger left, whether you could stop in time, and the ride time. It reuses the fix-first scoring and the pre-ride braking physics. It is a model of one corridor using demo hazards, not a crash forecast.

![What if, four variants side by side](docs/screens/v9-plan.webp)

How it computes "danger left" and "missed" hazards: [section 7.13](#713-what-if-srcwhatifts).

### Rooms

**Riders' room**: a shared chat for a ride group, joined from an invite link. **Case room**: one hazard, with a rider, a civic officer and a repair crew in the same thread. Roles are labelled as self-declared because nothing checks them. Rooms live on the RoadRelay server, are not encrypted, and last seven days after the last message.

![Rooms](docs/screens/v9-rooms.webp)

### Before you ride, road notices and sharing

- **Before you ride** (`#preride`): say how far you can see, get a speed cap from stopping distance, hear it in English or Hindi, share it.
- **Road notices** (`#notices`): paste a traffic notice, see when it is in force and when it ends. Unclear dates are never used for warnings.
- **Sharing, not files**: ride diary, ride record and the fix-first list share as plain messages. JSON, CSV and GeoJSON sit under "technical copy" disclosures.

<p>
<img src="docs/screens/v9-preride-phone.webp" alt="Before you ride on a phone" width="220">
<img src="docs/screens/v9-notices.webp" alt="Road notices" width="520">
</p>

The speed-cap formula is in [section 7.7](#77-before-you-ride-a-speed-cap-from-what-you-can-see-srcpreridets).

Competitor notes: [docs/Competitors-3.md](docs/Competitors-3.md).

## 6. Architecture

RoadRelay is one React app, one small Node server and one SQLite file. Every safety decision runs **on the phone**, from local inputs, so a warning never waits for the network. The server only counts votes, keeps optional accounts and rooms, and serves the build.

### 6.1 System overview

```mermaid
flowchart LR
  subgraph Phone["Phone or laptop browser"]
    UI["React screens<br/>Ride · Hazards · Events · Live GPS<br/>What if · Rooms · Evidence · Relay lab"]
    ENG["Decision engine<br/>engine.ts · approach.ts · motion.ts<br/>jolt.ts · fixfirst.ts · cases.ts"]
    LS[("localStorage<br/>ride, reports, cases,<br/>outbox, preferences")]
    SW["Service worker<br/>verified offline pack"]
    UI <--> ENG
    ENG <--> LS
    UI -. "files, fonts, map" .- SW
  end
  subgraph Server["Node server (server.mjs)"]
    STATIC["Static build"]
    RELAY["POST /api/relay<br/>vote counting"]
    ACC["/api/auth · /api/account<br/>/api/history"]
    ROOMS["POST /api/rooms"]
    WX["GET /api/weather<br/>10 min cache"]
    HEALTH["GET /api/health"]
  end
  DB[("SQLite<br/>votes · accounts · sessions<br/>history · rooms · weather")]
  OM["Open-Meteo<br/>(fixed city grid point)"]
  PEER["Second phone<br/>with data"]
  UI -- "every 5 s while in a group" --> RELAY
  UI --> ACC
  UI -- "every 4 s in a room" --> ROOMS
  UI --> WX
  SW --> STATIC
  RELAY --> DB
  ACC --> DB
  ROOMS --> DB
  WX --> DB
  WX --> OM
  UI -- "RR1 code by QR or SMS" --> PEER
  PEER -- "relays the same vote" --> RELAY
```

**How to read it.** Solid arrows are network calls; the dotted line is the service worker answering from its cache. The phone never sends its coordinates to the server: a vote carries a 50 m segment number, a hazard type, a time and a random group pseudonym. A phone without data hands its vote to another phone (bottom right), which relays the identical vote, so the server still counts it once.

### 6.2 Source map

```mermaid
flowchart TB
  subgraph Screens
    main["main.tsx<br/>shell, hash routing,<br/>view transitions"]
    Dock["Dock.tsx<br/>ride tab bar"]
    Extra["Extra.tsx<br/>page shell, nav, clock"]
    Live["Live.tsx<br/>GPS group, bumps, handoff"]
    Pages["Plan · Rooms · PreRide · Notices<br/>Procedure · Evidence · Sources<br/>RelayLab · Account"]
  end
  subgraph Logic["Pure logic (unit-tested, no DOM)"]
    engine["engine.ts<br/>reports → hazards,<br/>braking, advise, tyre, fall"]
    approach["approach.ts<br/>direction + priority"]
    motion["motion.ts<br/>stop gate, event location"]
    jolt["jolt.ts<br/>bump detector"]
    cluster["cluster.ts<br/>4 grouping methods"]
    transfer["transfer.ts<br/>RR1 signed codes"]
    fixfirst["fixfirst.ts + cases.ts<br/>ranking, repair proof"]
    copilot["copilot.ts<br/>voice, score, pack"]
    plan["whatif.ts + preride.ts<br/>what-if, speed cap"]
    eff["effectiveness.ts<br/>A/B/C/D replay"]
    settings["settings.ts<br/>every threshold"]
  end
  subgraph ServerSide["Server"]
    server["server.mjs"]
    relayjs["scripts/relay.mjs"]
    accounts["scripts/accounts.mjs"]
    rooms["scripts/rooms.mjs"]
  end
  main --> Dock & Extra & Live
  Extra --> Pages
  main --> engine & copilot & fixfirst
  Live --> approach & motion & jolt & transfer
  Pages --> plan & eff
  eff --> approach
  plan --> fixfirst
  engine --> settings
  motion --> settings
  approach -.-> settings
  server --> relayjs & accounts & rooms
```

Everything in **Pure logic** is plain TypeScript with no browser APIs, so the same functions run in the app, in the Node tests (`node --experimental-strip-types --test`) and in the benchmark scripts. A number shown in this README was produced by the same function the rider's phone runs.

### 6.3 Screens and navigation

```mermaid
flowchart LR
  L["Landing /"] --> R["#ride<br/>Ride monitor"]
  L --> LAB["#lab<br/>Relay lab"]
  subgraph Dock["Ride dock (sliding yellow marker)"]
    R <--> H["#hazards<br/>Hazard desk"]
    H <--> E["#events<br/>Event log"]
    E <--> G["#live<br/>Live GPS"]
    R --> F["Play film<br/>(dialog)"]
  end
  subgraph Pages["Pages beside the ride (framed switcher)"]
    P["#plan What if"] --- RM["#rooms"] --- PR["#preride"] --- N["#notices"]
    N --- PROC["#procedure"] --- LAB --- EV["#evidence"] --- S["#sources"] --- A["#account"]
  end
  R -- "top bar" --> P
  A -- "Back to the ride" --> R
```

Every screen has its own URL hash, so the browser's back button, a shared link and a reload all land on the same screen. Each page beside the ride has its own colour band and tagline, so a rider can tell where they are at a glance (Hazard desk amber to red, Event log asphalt to green, What if blue to purple, Before you ride green, Emergency red, Evidence red to blue).

### 6.4 Interface motion

```mermaid
sequenceDiagram
  autonumber
  participant U as Rider
  participant D as Dock or page switcher
  participant B as Browser
  participant R as React
  U->>D: tap "Hazards"
  D->>B: startViewTransition(callback)
  B->>B: snapshot the old screen
  B->>R: callback runs flushSync(goto)
  R->>R: render #hazards synchronously
  B->>B: snapshot the new screen
  B-->>U: cross-fade old → new (rr-leave / rr-enter)
  R->>D: useLayoutEffect measures the active tab
  D-->>U: yellow marker springs to the new tab
  Note over B,U: With "reduce motion" on, steps 2–6 are skipped<br/>and the screen swaps instantly.
```

Motion is used to show what changed, never to decorate: the marker shows which tab is open, the cross-fade shows the screen was replaced, the hazard tape on the alert moves only while a hazard is ahead (and faster, in red, when it is urgent), and the landing page numbers count up once when they scroll into view. Every animation is switched off by the operating system's *reduce motion* setting.

### 6.5 A live report, end to end

```mermaid
sequenceDiagram
  autonumber
  participant A as Rider A phone
  participant S as Relay server
  participant DB as SQLite votes
  participant B as Rider B phone (behind)
  A->>A: motion gate says STOPPED (8 s still)
  A->>A: fix ≤ 30 s old, ≤ 50 m accuracy, ≤ 80 m from road
  A->>S: POST /api/relay {room, device, report{segment, kind, at}}
  S->>S: hash(room), hash(room + device)
  S->>DB: UPSERT one row per (room, device, segment, kind)
  S-->>A: 200 {groups: counts per segment and kind}
  loop every 5 s
    B->>S: POST /api/relay {room, device, report: null}
    S->>DB: count rows observed in the last 15 min
    S-->>B: groups [{segment, kind, count, oldest, latest}]
  end
  B->>B: count ≥ 3 distinct profiles → confirmed
  B->>B: direction estimate + priority: is it ahead of me?
  B->>B: advise(): hold speed, or slow to N km/h
  B-->>B: voice call at 400, 200 and 100 m
```

### 6.6 No signal: the offline handoff

```mermaid
sequenceDiagram
  autonumber
  participant A as Phone A (no data)
  participant P as Phone B (has data)
  participant S as Relay server
  A->>A: build payload "RR1 NH16/kind/segment/at/source"
  A->>A: tag = HMAC-SHA256(group invite, payload), first 32 hex
  A-->>P: show QR, or open an SMS draft (rider sends it)
  P->>P: readVote(): 6 parts, ≤ 160 chars, tag matches,<br/>observation < 15 min old
  P->>S: POST /api/relay with A's original time and source
  S-->>P: 200, vote stored once
  Note over A: later, A regains data
  A->>S: POST /api/relay, same vote
  S->>S: same (room, device, segment, kind) key,<br/>update only if newer → no double count
```

The code is plain ASCII so it fits one GSM-7 SMS. It carries no GPS fix, no link and no invite. A code older than 15 minutes is refused, because the vote would already have expired on the server.

### 6.7 Offline build and service worker

```mermaid
flowchart TD
  B["npm run build"] --> O["scripts/offline.mjs<br/>lists every shell file, font and map extract<br/>with its SHA digest"]
  O --> I{"install: cache.addAll<br/>each request carries its<br/>integrity digest"}
  I -- "every file matched its digest" --> OK["cache roadrelay-HASH committed"]
  I -- "a file failed or the server<br/>changed builds mid-install" --> DEL["new worker rejected,<br/>old one keeps serving"]
  OK --> ACT["activate: delete older roadrelay-* caches<br/>after open tabs finish"]
  ACT --> CHK["page sends roadrelay:check"]
  CHK --> ENS{"ensureShell: any file missing?"}
  ENS -- "no" --> READY["page shows 'Offline ready'"]
  ENS -- "yes, refetch with digests" --> READY
  READY --> F{"fetch event"}
  F -- "a bundled asset" --> C["answer from cache;<br/>if evicted, refetch with digest"]
  F -- "anything else, including /api/*" --> N["not intercepted:<br/>API answers and locations<br/>are never cached"]
```

"Offline ready" appears only after the worker has confirmed that every file of the current build is cached and matches its digest. A page can never be served a script or map from a different release.

### 6.8 Official data pipeline

```mermaid
flowchart LR
  D["discover<br/>data.gov.in + MoRTH"] --> DL["download<br/>retries, timeout,<br/>reject HTML / tiny / non-PDF"]
  DL --> P["parse.mjs<br/>4 tables from pdftotext"]
  P --> CHK{"8 reconciliation checks<br/>rows sum to published totals"}
  CHK -- "all pass" --> SNAP["atomic snapshot<br/>data/processed + registry<br/>(source, licence, SHA-256)"]
  CHK -- "any fail" --> REJ["keep last good snapshot<br/>reason → data/rejected/"]
  SNAP --> APP["src/data (lazy-loaded)<br/>Evidence + Data sources pages"]
```

### 6.9 Where data lives

| Data | Where | Lifetime | Leaves the phone? |
| --- | --- | --- | --- |
| GPS fixes, motion history | Memory on the phone | 60 s, at most 90 fixes | Never |
| Replay ride, reports, event log | `localStorage` | Until cleared | Only if you export or share |
| Hazard cases (fix-first) | `localStorage` (`roadrelay:cases:1`) | Until cleared | Only as GeoJSON/CSV you download |
| Live group votes | SQLite `votes` | 15 min after observation | Yes: segment, type, time, hashed pseudonym |
| Account, history | SQLite | Until you delete them | Yes, if you sign in |
| Room messages | SQLite | 7 days after the last message | Yes, unencrypted |
| Weather reading | SQLite, one row | Replaced every 10 min | Server-side only |

## 7. Algorithms, in full

Each algorithm below follows the same pattern: what it is for, the steps, the constants (all of them live in `src/settings.ts` or at the top of the named file), a worked example computed with the shipped function, how it is tested, and what it cannot do. Every constant is a starting value chosen for the prototype, not a measurement on Indian two-wheelers.

### 7.1 The pipeline in one picture

```mermaid
flowchart TB
  GPS["GPS fixes"] --> MOT["7.2 Motion gate<br/>is the rider stopped?"]
  ACC["Motion sensor"] --> JOLT["7.10 Bump detector"]
  JOLT -- "bump time" --> LOC["7.2 Event location<br/>where was the jolt?"]
  LOC --> INBOX["Bump inbox"]
  MOT -- "STOPPED" --> REP["Report at my location"]
  INBOX -- "rider files it while parked" --> REP
  REP --> VOTE["Vote: segment, kind, time"]
  VOTE --> NET{"Data?"}
  NET -- "yes" --> RELAY["7.4 Relay vote counting"]
  NET -- "no" --> RR1["7.9 RR1 signed code<br/>QR or SMS to a peer"]
  RR1 --> RELAY
  RELAY --> HZ["7.3 Hazard confirmation<br/>3 riders, 15 min"]
  GPS --> DIR["7.5 Direction estimate"]
  HZ --> PRI["7.5 Priority: which hazard is ahead?"]
  DIR --> PRI
  PRI --> ADV["7.6 Stopping distance<br/>and advice"]
  ADV --> VOICE["7.8 Voice calls<br/>400 / 200 / 100 m"]
  HZ --> FIX["7.11 Fix-first ranking"]
  FIX --> CASE["7.12 Repair proof"]
  CASE -- "verified fixed: warning stops" --> HZ
```

Two inputs (GPS and the motion sensor) end in two outputs: a spoken, specific instruction for the rider behind, and a case that only closes when other riders confirm the repair.

### 7.2 Motion gate: may this rider report now? (`src/motion.ts`)

**Purpose.** Reports are only accepted from a rider who has really stopped. That keeps hands off the phone while moving, and it stops a jittery fix from placing a hazard 40 m away. The same gate is checked again at the moment a report is sent.

```mermaid
stateDiagram-v2
  [*] --> UNKNOWN
  UNKNOWN --> STALE: last fix older than 10 s
  STALE --> UNKNOWN: fresh fix arrives
  UNKNOWN --> MOVING: speed above 1.5 m/s, or displacement shows travel
  MOVING --> STOP_CANDIDATE: a reading at or below 0.5 m/s, fixes stay within the still radius
  STOP_CANDIDATE --> MOVING: speed above 1.0 m/s or the fix leaves the radius
  STOP_CANDIDATE --> STOPPED: still for 8 s and at least 3 fixes
  STOPPED --> MOVING: speed above 1.5 m/s or travel seen
  STOPPED --> STALE: fixes stop arriving
  UNKNOWN --> UNKNOWN: off route, accuracy worse than 50 m
  note right of STOPPED
    Only STOPPED enables Report.
    No speed from the phone: 20 s, 6 fixes,
    4 m radius, accuracy 20 m or better.
  end note
```

**Steps.**

1. Reject a fix older than 10 s, from the future by more than 3 s, off the route, or worse than 50 m accuracy.
2. Walk back from the newest fix to build the *credible run*: consecutive fixes no more than 5 s apart whose jump is physically possible, `|Δm| ≤ Δt · 55 m/s + accuracy_a + accuracy_b`. A teleporting fix breaks the run.
3. A reported speed above 1.5 m/s means **MOVING**. So does displacement: if the position moved faster than 1.5 m/s over the last 2 s *and* by more than both the still radius and the fix error, the rider is moving even when the phone reports speed 0.
4. Otherwise walk back while each fix is still (speed ≤ 1.0 m/s) and within the still radius `max(6 m, 0.5 × accuracy)` of the latest position. With speed available, the still period only starts at a reading at or below 0.5 m/s (hysteresis: enter at 0.5, leave at 1.0).
5. **STOPPED** needs the still period to last 8 s with 3 fixes, or 20 s with 6 fixes and a 4 m radius when the phone gives no speed at all.

| Constant | Value | Why |
| --- | --- | --- |
| `freshMs` / `gapMs` | 10 s / 5 s | An old fix is not where the rider is now. |
| `stopEnterSpeed` / `stopExitSpeed` / `movingSpeed` | 0.5 / 1.0 / 1.5 m/s | Hysteresis so a crawl does not flicker between states. |
| `dwellMs` / `positionOnlyDwellMs` | 8 s / 20 s | Without speed, position alone needs longer to be convincing. |
| `stillSpreadM`, `stillAccuracyFactor` | 6 m, 0.5 | The still radius grows with reported error. |
| `maxAccuracyM`, `positionOnlyAccuracyM` | 50 m, 20 m | Coarser fixes cannot place a 50 m segment. |
| `maxSpeed` | 55 m/s | About 200 km/h: anything faster is a bad fix. |
| `historyMs`, `historyMax` | 60 s, 90 fixes | Bounded memory on a low-end phone. |

**Locating a past event** (`locateEvent`). A bump is felt *while moving*, before the rider stops. The app stores the jolt time and later asks "where was I then?": the nearest fix within 1.5 s, otherwise a linear interpolation between a fix before and a fix after, at most 5 s apart. If no bracket exists yet it waits up to 10 s, then gives up with "No location during the jolt" instead of guessing.

**Tested by** `tests/motion.test.mjs` (stationary drift, zero-speed travel, missing speed, teleport, stale fix, interpolation) and the Live GPS browser tests. **Limit:** thresholds were tuned on simulated and public tracks, not on a motorbike at a real traffic signal.

### 7.3 Hazard confirmation: three riders, fifteen minutes (`src/engine.ts → hazards()`)

**Purpose.** One report is a rumour. A hazard becomes a warning only when three *different* riders report the same type in the same place within a short time.

```mermaid
stateDiagram-v2
  [*] --> Reported: first rider reports
  Reported --> Reported: second rider, or the same rider again
  Reported --> Confirmed: third distinct rider within 15 min
  Reported --> Dropped: 15 min with fewer than 3 riders
  Confirmed --> Confirmed: any new report refreshes "last proof"
  Confirmed --> Expired: 60 min after last proof
  Expired --> Forgotten: kept for 75 min, then removed
  Confirmed --> Fixed: case verified fixed (7.12)
```

**Steps.**

1. Group reports by `kind` and 50 m segment, `key = kind + floor(m / 50)`.
2. Sort each group by time and slide a 15-minute window over it, counting **distinct rider ids** inside the window. The same rider pressing three times counts once.
3. When the count reaches 3 the group is confirmed. Its position is the mean of the reports' positions.
4. A confirmed hazard stays confirmed while `now − last report < 60 min`, and the group is kept 75 min for the record.

The live server (7.4) uses the same three-in-fifteen rule; the offline replay engine adds the one-hour confirmed lifetime so a replay can show expiry. Both are tested.

**Known weakness and its fix.** A pothole that sits on a segment boundary splits its reports into two 50 m groups, so three riders may never land in one group. Section 7.11 shows the measured effect and the bounded-span alternative in `src/cluster.ts`. Until that is switched on, the app flags two adjacent unconfirmed segments that together reach three reports as a *possible split*, and never treats that as confirmation.

### 7.4 Relay vote counting on the server (`scripts/relay.mjs`)

**Purpose.** Count votes from many phones without learning who they are or where they are.

```mermaid
flowchart TD
  IN["POST /api/relay<br/>room, device, report"] --> V{"valid?<br/>segment, kind, time"}
  V -- "unknown kind or segment,<br/>or time more than 30 s ahead" --> E422["422 invalid"]
  V -- "time older than 15 min" --> E410["410 expired"]
  V -- "yes" --> H["room_h = hash(room)<br/>device_h = hash(room + device)"]
  H --> U["UPSERT votes<br/>key (room_h, device_h, segment, kind)<br/>update only if newer"]
  U --> OBS["observed_at = min(phone time, server time)"]
  OBS --> Q["SELECT segment, kind, COUNT(*)<br/>WHERE observed_at within 15 min"]
  Q --> OUT["200 groups: count, oldest, latest"]
```

- **One vote per rider per segment per kind.** The primary key makes a retry, a re-import or the same vote relayed by a peer phone count once.
- **Time is the earlier of the phone's time and the server's time,** so a phone cannot keep its vote alive by claiming a later time, and a relayed offline vote keeps its original observation time.
- **Hashes, not ids.** The device hash includes the room, so the same phone has unrelated pseudonyms in two groups.
- Phones poll every 5 s while in a group (`src/relay.ts`). The server stores no coordinates, only segment numbers.

### 7.5 Which hazard is ahead of me? Direction and priority (`src/approach.ts`)

**Purpose.** A hazard 200 m *behind* the rider must never trigger "slow down", and a hazard ahead must not be missed because GPS jumped. This is the logic behind the 99.11% figure in section 8. It decides direction and priority on supplied reports. It does **not** detect potholes.

```mermaid
flowchart TD
  FIX["new fix: m along route, time, accuracy, speed"] --> REC{"record()<br/>accuracy ≤ 50 m?<br/>plausible jump?<br/>not stationary?"}
  REC -- "no" --> RESET["start a new track"]
  REC -- "yes" --> KEEP["keep newest fix per 0.5 s,<br/>at most 16, last 8 s"]
  KEEP --> FRESH{"latest fix ≤ 5 s old<br/>and moving?"}
  FRESH -- "no" --> ZERO["direction 0 (unknown)"]
  FRESH -- "yes" --> GAP{"a gap over 5 s<br/>inside the track?"}
  GAP -- "yes, few fixes after it" --> RECOVER["recover(): compare the new fix<br/>with a Theil–Sen anchor before the gap"]
  GAP -- "no" --> TREND{"noisy receiver, 20–40 m?<br/>7+ fixes over 6 s"}
  TREND -- "yes" --> FIT["least-squares velocity<br/>accept if |v| ≥ max(1.8, 2.05 × SE)"]
  TREND -- "no" --> MOTION["motion(): turn → departure →<br/>exit trend → Theil–Sen slope"]
  MOTION --> GATE{"|rate| ≥ 1.5 m/s and<br/>rate × span ≥ max(16 m, uncertainty)"}
  GATE -- "no" --> ZERO
  GATE -- "yes" --> DIR["direction +1 or −1"]
  FIT --> DIR
  RECOVER --> DIR
  DIR --> APP["approach(): confirmed spots within 500 m"]
  ZERO --> APP
  APP --> NEAR["|gap| ≤ 25 m + accuracy, or direction unknown<br/>→ 'nearby', never 'ahead'"]
  APP --> AHEAD["gap × direction > 0<br/>→ nearest one is 'ahead'"]
```

**The pieces, in plain words.**

- **Theil–Sen slope** (`medianSlope`): the median of the speeds between every pair of fixes at least 1 s apart. One wild fix moves a mean a lot and a median very little. This is why a 38 m spike does not flip the direction (spike scenario: 99.87%).
- **Turn detector** (`turn`): fits the inbound approach, then checks whether the last two fixes have departed from the predicted path by more than the receiver error, in a consistent way. One surprising step only drops the direction to *unknown*; it takes a second consistent step to flip it.
- **Departure** and **exit trend**: pick up a rider leaving a stop, or moving away from an extremum, without waiting for the old flat section to leave the slope window.
- **Recover after a gap** (`recover`): after a tunnel or a dead zone of more than 5 s, the first new fix is compared with an anchor projected from before the gap, with a tolerance taken from the measured scatter of those older fixes. This is why the gap scenario scores 99.88% where every simple baseline scores 0 recall.
- **Noisy receiver trend** (`trend`): with 20 to 40 m accuracy, a least-squares fit over all fixes is tested against its own standard error, and the result is only accepted if it is clearly not zero.
- **Gate:** a direction is only declared when the rider moved at least 1.5 m/s and the distance covered exceeds both 16 m and the combined uncertainty. Otherwise the answer is *unknown*, and an unknown direction can only produce a "nearby" notice, never a confident "ahead".

**Priority.** `approach()` looks at confirmed hazards within 500 m. Anything within `25 m + accuracy` is "nearby" (a 50 m segment is not a point). Beyond that, the nearest hazard with `gap × direction > 0` is "ahead".

**Tested by** `tests/approach.test.mjs` and the 144,000-case benchmark. **Limit:** the corridor is one line; direction is progress along it, not lane or carriageway.

### 7.6 Stopping distance and the advice (`src/engine.ts`)

**Purpose.** Turn "there is a pothole 40 m ahead" into one instruction.

`stopping(v) = ceil(t_r · v + v² / (2a))`, with `v` in m/s, reaction time `t_r = 1.5 s`, braking `a = 4.5 m/s²` dry and `2.6 m/s²` wet.

```mermaid
flowchart TD
  S["speed v, road wet or dry,<br/>gap to the next confirmed hazard ahead"] --> Z{"v = 0?"}
  Z -- "yes" --> ST["stopped"]
  Z -- "no" --> G{"no hazard ahead?"}
  G -- "yes" --> CL["clear of reported hazards<br/>(never 'road clear')"]
  G -- "no" --> C{"stopping(v) ≤ gap?"}
  C -- "yes" --> CO["continue: reserve = gap − stopping"]
  C -- "no" --> SL["slow to safeSpeed(gap):<br/>highest whole km/h that stops inside the gap"]
```

`safeSpeed(gap)` counts down from 120 km/h until `stopping ≤ gap`. The stronger warning starts at `hazard − stopping − 5 s × v`, five seconds before the modelled braking point.

| Speed, road | Stopping distance | Warning starts before the hazard |
| --- | --- | --- |
| 48 km/h, dry | 40 m | 107 m |
| 48 km/h, wet | 55 m | 122 m |
| 30 km/h, dry | 21 m | 63 m |
| 30 km/h, wet | 26 m | 68 m |

Worked example: at 48 km/h on a wet road with a pothole 40 m ahead, `advise()` returns *slow to 39 km/h*, short by 15 m. On a dry road with 520 m to go it returns *continue*, 480 m in reserve.

**Tyre forecast** (`pressureForecast`). Three pressure samples 100 m apart give a slope. If the two steps disagree by more than 0.75 psi the reading is rejected as inconsistent rather than extrapolated. Example: 32.0, 31.4, 30.8 psi is a loss of 0.6 psi per 100 m, so the 25 psi limit is reached in **967 m**.

**Possible fall** (`classify`). A rider check is raised only when the bike was moving, ends at 3 km/h or less, leans at least 60°, and there was either a 3 g impact or a drop of 18 km/h. A phone dropped while parked is dismissed. A 3 g jolt while upright and moving is a *bump*, not a fall. If the rider does not answer within 12 s an offline handoff code is prepared. Nothing is dispatched.

**Limit:** one braking value per surface, no slope, no load, no ABS and no rider variation. The numbers compare choices; they do not promise a stop.

### 7.7 Before you ride: a speed cap from what you can see (`src/preride.ts`)

The rider says how far ahead they can see. The cap is the speed that stops in **half** that distance, leaving the other half for whatever comes the other way:

`u = μg · (−t + √(t² + 2 · (d/2) / (μg)))`, floored to 5 km/h and clamped to 10–80 km/h, with friction `μ = 0.55` dry and `0.30` wet and reaction `t = 2.0 s` at night (19:00–06:00 IST) or when you can see 200 m or less, otherwise 1.5 s.

| You can see | Road | Cap |
| --- | --- | --- |
| 1,000 m | dry, day | 80 km/h (upper clamp), green |
| 150 m | wet, day | 55 km/h, red |
| 60 m | wet, night | 30 km/h, red |
| 30 m | dry, day | 20 km/h, red |

Levels: green at 1,000 m or more, yellow from 500 m, orange from 200 m, red below. This is a rule of thumb from the stopping equation. It is not a legal limit and not a guarantee.

### 7.8 Voice calls and trip score (`src/copilot.ts`, `src/liveVoice.ts`)

- **Calls.** At 400, 200 and 100 m before a confirmed hazard ahead, the app speaks "Pothole ahead, N metres" in English, Hindi, Odia or Tamil. Each call point fires once per hazard, so a GPS jitter around 200 m does not repeat it.
- **Calls on Live GPS.** The same call points, with stricter rules. The fix must be at most 3 s old and the direction must be known. The distance is rounded to 50 m, because a report names a 50 m segment. A second line for the same hazard within 6 s is skipped, except the last one. Two pins of the same kind within 75 m count as one hazard.
- **Saying that it cannot warn.** 8 s after the last good fix, a rider who was moving hears that GPS is lost. A parked phone stays quiet. Two seconds of good fixes bring "GPS is back".
- **Trip score.** Start at 100. Each hazard passed faster than 30 km/h costs `min(20, (v − 30) / 2)` points, rounded. A pothole at 48 km/h costs 9, loose gravel at 60 km/h costs 15, so that trip scores **76**. The cause is listed under the score.
- **Evidence pack.** Ride position, confirmed hazards, handoffs and the last 12 events in one JSON file with a SHA-256 digest. The digest shows the file was not edited after it was built; it does not prove the events happened.

The score formula is an illustration. It is not validated and must not be used for insurance.

### 7.9 RR1 handoff code (`src/transfer.ts`)

```mermaid
flowchart LR
  V["vote: kind, segment,<br/>observation time, source"] --> P["payload<br/>RR1 NH16/kind/segment/at/source"]
  K["group invite (room key)"] --> MAC["HMAC-SHA256(key, payload)<br/>keep 32 hex characters"]
  P --> MAC
  P --> CODE["payload + tag<br/>ASCII, at most 160 characters"]
  MAC --> CODE
  CODE --> QR["QR on screen"]
  CODE --> SMS["SMS draft<br/>rider sends it"]
  QR --> READ["readVote() on the peer:<br/>6 parts, tag matches,<br/>under 15 min old, at most 30 s ahead"]
  SMS --> READ
  READ --> RELAY["POST /api/relay with the original time"]
```

The tag proves the code was made by someone holding the group invite and was not changed in transit. The source profile is `SHA-256(room + seed)`, first 32 hex characters, so a rider's pseudonym differs per group. The code contains no coordinates, no link and no invite. **Limit:** any group member can mint codes, so the tag protects integrity, not identity (con T1).

### 7.10 Bump detector (`src/jolt.ts`)

```mermaid
flowchart TD
  A["accelerometer sample, 3 axes"] --> GR["gravity estimate:<br/>exponential low-pass, τ = 800 ms"]
  A --> PROJ["vertical jolt = projection of<br/>(sample − gravity) onto gravity"]
  GR --> PROJ
  PROJ --> SPD{"speed ≥ 8 km/h<br/>and warmed up 1 s?"}
  SPD -- "no" --> IGN["ignore (walking, parked)"]
  SPD -- "yes" --> BASE["baseline = RMS of the last 5 s,<br/>excluding earlier jolts"]
  BASE --> TH{"|jolt| ≥ max(3 m/s²,<br/>4 × max(baseline, 0.3))?"}
  TH -- "no" --> BASE
  TH -- "yes" --> CD{"more than 1.5 s<br/>since the last bump?"}
  CD -- "no" --> DBL["same bump (double hit)"]
  CD -- "yes" --> LOC["locateEvent() → position"]
  LOC --> INB["inbox, kept 15 min<br/>file while parked, or dismiss"]
```

**Why these choices.** Projecting onto gravity makes the detector work whichever way the phone sits in a mount or pocket. Comparing against the last five seconds of *the same road* means a rough road raises the bar and a smooth road lowers it. Excluding earlier jolts from that baseline stops one pothole from hiding the next. The 1.5 s cooldown counts the front and rear wheel hitting the same pothole once.

**Limit:** never ridden. A speed breaker looks exactly like a pothole to this detector, and that is why a detected bump is only a suggestion the rider must file.

### 7.11 Grouping reports at a segment edge (`src/cluster.ts`, experimental)

Four methods are implemented and benchmarked side by side; the live relay still uses the first.

| Method | Rule |
| --- | --- |
| `fixed50` (live) | Segment = `floor(m / 50)`. Simple, but splits a hazard on a boundary. |
| `shifted25` | Two grids offset by 25 m; confirm if either grid has three riders. |
| `bounded` | For each type, search the tightest set of three distinct riders within 15 min whose span is at most 40 m; absorb further reports within 10 m; the position is a weighted median with weight `1 / max(5 m, accuracy)`. |
| `density` | DBSCAN with ε = 15 m; any cluster wider than 40 m is split again. |

```mermaid
flowchart TD
  R["reports of one type"] --> W["for each 15 min window, tightest first"]
  W --> T{"3 distinct riders<br/>within 40 m?"}
  T -- "no" --> W
  T -- "yes" --> AB["absorb reports within 10 m"]
  AB --> MED["weighted median position<br/>w = 1 / max(5, accuracy)"]
  MED --> OUT["confirmed hazard"]
  OUT --> W
```

Results are in section 8.6. Bounded-span wins every boundary and adverse case, so it is the planned replacement. It is not switched on because the server, the replay engine and the offline exchange would all have to change together.

### 7.12 Fix-first ranking and proof of repair (`src/fixfirst.ts`, `src/cases.ts`)

**Ranking.** `score = severity × min(riders, 6) / 3 × night × wet`, rounded to 0.1, with severity 4 for a blind crossing, 3 for a pothole and 2 for loose gravel, night ×1.5 (18:00–06:00 IST) and wet ×1.4. High at 6 or more (due in 7 days), Medium at 3 or more (14 days), Low otherwise (30 days). The breakdown is printed on every row.

| Example (riders) | Day, dry | Night, dry | Night, wet |
| --- | --- | --- | --- |
| Pothole (4 riders, counts as 4) | 4 · Medium | 6 · High | 8.4 · High |
| Blind crossing (3) | 4 · Medium | 6 · High | 8.4 · High |
| Loose gravel (3) | 2 · Low | 3 · Medium | 4.2 · Medium |

The CSV export prefixes any cell that starts with `=`, `+`, `-` or `@` so a spreadsheet cannot run it as a formula.

**Repair proof.**

```mermaid
stateDiagram-v2
  [*] --> Open: hazard confirmed
  Open --> Sent: rider sends the report to the agency
  Sent --> RepairClaimed: repair claimed
  RepairClaimed --> RepairClaimed: clean pass 1 and 2 by distinct riders
  RepairClaimed --> VerifiedFixed: third distinct clean pass after the claim
  RepairClaimed --> Reopened: new report after the claim
  VerifiedFixed --> Reopened: new report
  Reopened --> Sent: sent again
  VerifiedFixed --> [*]
```

Escalation is time only and sits beside the status: level 1 once a case passes its due date, level 2 after a further 7 days. A verified case is never overdue.

A claim does not stop the warning. Only three different riders passing the spot cleanly *after* the claim do. A fresh report at any point reopens the case and counts it on the scorecard.

### 7.13 What if (`src/whatif.ts`)

Each variant sets time of day, surface, speed, visibility and how many of the worst hazards are repaired first. For every unrepaired hazard the planner takes a *notice distance*, `min(visibility, 80 m by day or 40 m by night) × scale` (pothole 0.6, loose gravel 0.5, blind crossing 1.0, because a small pothole is seen later than a junction), and compares it with the stopping distance from 7.7. If notice − stopping is negative, that hazard is counted as *missed*. "Danger left" is the sum of fix-first scores of the hazards still unrepaired. Ride time is distance over speed. Up to four variants sit side by side so the trade-off is visible. It is a model of one corridor with demo hazards, not a crash forecast.

### 7.14 Relay lab: the warning-timing experiment (`src/effectiveness.ts`)

```mermaid
flowchart TD
  SEED["locked seeds<br/>20261219 to 20261224"] --> GEN["1,200 scenarios: riders, speeds,<br/>GPS noise, coverage, hazard spots"]
  GEN --> SAME["identical reports, clocks and noise<br/>for all four conditions"]
  SAME --> A["A · no warning"]
  SAME --> B["B · alert within 300 m, no direction"]
  SAME --> C["C · RoadRelay: 3 riders, direction,<br/>5 s polling"]
  SAME --> D["D · C plus peer forwarding<br/>of offline votes"]
  A --> M["per encounter: warned before the<br/>modelled braking point? lead time?<br/>wrong alert: passed, phantom,<br/>wrong hazard, wrong direction"]
  B --> M
  C --> M
  D --> M
  M --> BOOT["paired bootstrap by scenario,<br/>2,000 resamples, seed 7"]
  BOOT --> RULES{"rules written before the run<br/>(Effectiveness-Protocol.md)"}
```

The riders never react, so this measures whether a warning would have *arrived* in time, never whether a crash was avoided. Open `#lab` to replay 15 named scenarios one step at a time.

### 7.15 Experimental research modules (`src/research/`, off)

| Module | Method | Question it answers |
| --- | --- | --- |
| `kalman.ts` | Constant-velocity Kalman filter | Can a filtered velocity veto a wrong direction? |
| `hmm.ts` | Three-state hidden Markov model (towards, away, stopped) | Does a probabilistic direction beat the rules? |
| `beta.ts` | Time-discounted Beta belief | A soft confidence instead of the hard 3-rider rule |
| `changepoint.ts` | Poisson CUSUM, Page–Hinkley | Detect a sudden rise in reports on a segment |
| `survival.ts` | Kaplan–Meier with censoring | How long do repairs last? |
| `signal.ts` | Haar wavelet, MAD, biquad filter | Alternative bump detectors |
| `rate.ts` | Gamma–Poisson smoothing | Report rates for quiet segments |
| `research/ml` | Random Forest, XGBoost (Python) | Do learned classifiers beat the bump rule? |

None of these is used by the app. Their results are in section 8.7, labelled as synthetic.

## 8. Benchmarks, explained

Every number in this section is reproduced by a script in the repository from a locked seed, and the output files are checked in. Where a number comes from simulation it says so. **None of these numbers measures hazard detection, crashes, injuries or lives saved.** They test the decision logic under stated noise.

| Benchmark | What it tests | Data | Script → result file |
| --- | --- | --- | --- |
| 8.1 Direction and priority | Is the warned hazard really the one ahead? | 144,000 simulated decisions, 6 seeds | `scripts/benchmark.mjs` → `docs/pooled.json`, `docs/benchmark.csv` |
| 8.2 Recorded tracks | Same, on real GPS movement | Public NH 16 Bhubaneswar tracks with inserted hazards; Seattle check | `scripts/india.mjs`, `scripts/seattle.py` → `docs/india.json`, `docs/additional.json` |
| 8.3 Motion gate stress | False "stopped" and missed motion | 5,000 trials per setting, 2 seeds | `scripts/stress.mjs` → `docs/stress.json` |
| 8.4 Speed | Cost of one decision | 24,000 calls | `scripts/benchmark.mjs` |
| 8.5 Warning timing (Relay lab) | Would a warning arrive in time? | 1,200 synthetic scenarios | `scripts/effectiveness.mjs` → `docs/results/effectiveness.json` |
| 8.6 Segment-edge grouping | Do reports at a boundary still confirm? | Synthetic placements and 7 adverse cases | same → `docs/results/corroboration.json` |
| 8.7 Research modules | Kalman, HMM, bump detectors, ML | Synthetic tracks and signals | `scripts/research.mjs` → `docs/results/research.json` |

### 8.1 Direction and priority: 144,000 simulated decisions

**Setup.** For each of six seeds, 4,000 trials in each of six scenarios. A rider moves along the NH 16 route at 5 to 21 m/s with simulated GPS error, and confirmed hazards are placed 75 to 425 m ahead, behind, both or neither. The correct answer is "the hazard ahead", or "nothing" when there is none ahead or the rider is stopped. Each estimator sees the same fixes.

| Scenario | What happens to the GPS |
| --- | --- |
| ordinary | 10 m error, steady motion |
| noisy | 32 m error |
| spike | one fix jumps 38 m in the direction of travel |
| gap | six fixes missing, as in a tunnel or dead zone |
| stop | rider standing still (there is never a correct "ahead") |
| turn | rider has been moving the new way for only two seconds |

**The estimators compared.**

| Estimator | How it decides direction |
| --- | --- |
| `live` | The shipped `src/approach.ts` (7.5) |
| `guardedOLS`, `previous` | An earlier version of RoadRelay's own estimator (`scripts/reference/approach-4cc072b.ts`) with and without its least-squares guard |
| `ols` | Least-squares slope over the window |
| `window` | Sign of last fix minus first fix |
| `pair` | Sign of the last two fixes |
| `cone` | A heading cone of ±45°, 15–500 m, from the last two fixes (the published HazardMesh gate, reproduced) |
| `nearest` | Warn about the nearest confirmed hazard, no direction |
| `idealCourseCone` | The cone given the *true* travel direction: an upper bound no phone can reach |

**Results, all 144,000 decisions.** Accuracy counts correct warnings plus correct silences; recall is the share of real "ahead" hazards that were warned.

| Estimator | Accuracy | Recall | Precision | Wrong warnings issued |
| --- | --- | --- | --- | --- |
| **live** | **99.11%** | **98.05%** | **99.69%** | 181 of 59,013 |
| guardedOLS | 85.15% | 64.52% | 99.53% | 182 of 38,891 |
| previous | 85.13% | 64.47% | 99.53% | 181 of 38,865 |
| ols | 76.92% | 59.59% | 70.44% | 15,001 of 50,752 |
| window | 76.91% | 59.54% | 70.44% | 14,994 of 50,717 |
| pair | 71.89% | 51.44% | 60.98% | 19,748 of 50,612 |
| cone | 68.91% | 39.03% | 60.99% | 14,977 of 38,397 |
| nearest | 56.32% | 75.17% | 41.76% | 62,895 of 108,000 |
| idealCourseCone (oracle) | 100% | 100% | 100% | 0 |

```mermaid
xychart-beta
  title "Recall by estimator, 144,000 decisions (%)"
  x-axis ["live", "guardedOLS", "previous", "ols", "window", "pair", "cone", "nearest"]
  y-axis "recall %" 0 --> 100
  bar [98.05, 64.52, 64.47, 59.59, 59.54, 51.44, 39.03, 75.17]
```

**The shipped estimator per scenario.**

| Scenario | Accuracy | Recall | What it shows |
| --- | --- | --- | --- |
| ordinary | 99.68% | 99.40% | Baseline behaviour |
| noisy (32 m) | 97.94% | 95.88% | Was 91.51% before the noisy-receiver trend (7.5) was added |
| spike | 99.87% | 99.73% | The median slope ignores one wild fix; `cone` falls to 0.02% recall here |
| gap | 99.88% | 99.77% | `recover()` after a dead zone; every simple baseline except `nearest` has 0 recall |
| stop | 99.83% | n/a | 40 false warnings in 24,000 stopped trials |
| turn | 97.47% | 95.49% | `window` and `ols` score 0 recall: they still average the old direction |

**How to read the gap between `nearest` and `live`.** `nearest` has high recall because it warns about everything, including hazards already passed: 62,895 of its 108,000 warnings are wrong. A rider who hears that many false warnings stops listening. The shipped estimator keeps recall and removes the false warnings.

**What this does not show.** The hazards are placed by the simulation and are already confirmed. The 99.11% is about choosing which confirmed hazard is ahead. It is not pothole detection, not crash prediction and not a measure of rider safety.

### 8.2 On recorded GPS tracks

Public GPS tracks recorded on NH 16 around Bhubaneswar, with simulated hazards inserted and an assumed 10 m accuracy (`docs/Validation.md`):

| Slice | Windows | Accuracy | Recall |
| --- | --- | --- | --- |
| All windows | 20,168 | 96.53% | 96.05% |
| First fix after an inserted 7 s outage | | 95.92% | 96.59% |
| Sustained motion | | 99.63% | 99.64% |
| Additional batch | | 94.06% | 94.03% |
| Very first fixes of a track | | 33.55% | 0% |
| Exact reversal boundary (7 windows) | 7 | 0% | |

The last two rows are failures, reported on purpose. At the first fixes of a track there is no history, so the estimator correctly abstains and recall is 0. At the exact moment of a U-turn all seven reversal windows still point the old way. Each turns correct within five seconds (two consecutive correct directions), but for those seconds a hazard just behind the turn is not warned. Per-window timings are in [docs/reversals.json](docs/reversals.json).

A second public dataset from Seattle checks that nothing is tuned to one road: of 4,650 moving fixes the estimator said forward 4,598 times, reverse once, and abstained 51 times.

### 8.3 Motion gate under stress

Straight road, phone reports **no speed** (the hardest case), 5,000 trials per row, two seeds (993847 / 20270109):

| Fix accuracy | False "moving" while stopped | Correctly "moving" | After a gap: false / correct |
| --- | --- | --- | --- |
| 10 m | 68 / 70 | 4,967 / 4,961 | 4 / 2 false; 5,000 / 4,999 correct |
| 25 m | 237 / 214 | 4,961 / 4,951 | 35 / 19 false; 4,919 / 4,946 correct |
| 32 m | 241 / 233 | 4,821 / 4,818 | 31 / 23 false; 4,834 / 4,827 correct |

A false "moving" while stopped is the *safe* error: it only delays a report. Coarse fixes roughly triple it, which is why reports are locked at accuracy worse than 20 m when speed is missing.

### 8.4 Speed

24,000 calls of the ranking function in Node: median **3.53 µs**, 95th percentile **12.13 µs**. This excludes the GPS receiver, the network and drawing the screen; it shows the logic will not slow a low-end phone.

### 8.5 Did the warning arrive in time? Relay lab, 1,200 scenarios

Seeds 20261219 to 20261224. Four conditions see identical riders, reports, clocks and GPS noise (7.14). Denominator: 3,524 encounters where a real hazard lay ahead of a rider. The two decision rules were written in [docs/Effectiveness-Protocol.md](docs/Effectiveness-Protocol.md) before the run.

| Condition | Warned before the braking point | Of those confirmed in time | Median lead (10th percentile) | Wrong alerts |
| --- | --- | --- | --- | --- |
| A · none | 0 (0%) | n/a | n/a | 0 |
| B · 300 m proximity | 218 (6.2%), 2 late | 86.9% of 251 | 24.9 s (18.6 s) | 275 (7.8 per 100) |
| C · RoadRelay | 226 (6.4%), 0 late | 90.0% of 251 | 44.1 s (33.7 s) | 17 (0.5 per 100) |
| D · RoadRelay + forwarding | 289 (8.2%), 0 late | 90.3% of 320 | 42.8 s (33.5 s) | 22 (0.6 per 100) |

Paired differences, 2,000 bootstrap resamples by scenario (seed 7), percentage points of the 3,524 encounters:

| Comparison | Timely warnings | Wrong alerts | Rule |
| --- | --- | --- | --- |
| D − C (forwarding) | **+1.79** [1.30, 2.27] | +0.14 [0.03, 0.28] | Rule 1: forwarding adds timely warnings at a small cost. **Pass** |
| C − B (direction-aware vs proximity) | +0.23 [0.09, 0.40] | **−7.32** [−8.47, −6.18] | Rule 2: far fewer wrong alerts, timely not lower. **Pass** |

```mermaid
xychart-beta
  title "Wrong alerts per 100 encounters"
  x-axis ["A none", "B proximity", "C RoadRelay", "D + forwarding"]
  y-axis "per 100" 0 --> 8
  bar [0, 7.8, 0.5, 0.6]
```

**The most important result is a failure.** 3,235 of 3,524 encounters (91.8%) get no timely warning even with forwarding. In almost every case the reason is that three distinct reports did not exist yet. When a hazard *was* confirmed in time, RoadRelay warned in time about 90% of the time with a 43-second median lead. Participation, not the algorithm, is the limit. Nearly all of B's wrong alerts are about hazards already passed; C's 17 are wrong-direction calls under noisy GPS.

### 8.6 Grouping reports at a segment edge

| Method | One pothole, three reports spread ±1 / ±5 / ±10 / ±20 m: confirmed of 50 placements | Two potholes 15 / 30 / 60 m apart: kept separate, of 100 | Adverse cases passed, of 7 | Noisy, σ = 4 m: correct of 400 |
| --- | --- | --- | --- | --- |
| fixed50 (live) | 48 / 40 / 30 / 10 | 18 / 48 / 88 | 4 | 343 |
| shifted25 | 50 / 50 / 50 / 20 | 0 / 0 / 100 | 6 | 400 |
| **bounded** | **50 / 50 / 50 / 50** | **100 / 100 / 100** | **7** | **400** |
| density | 50 / 50 / 50 / 50 | 0 / 100 / 100 | 7 | 400 |

**How the test works** (`src/evaluate/corroboration.ts`). Three different riders report one pothole at −d, 0 and +d metres from its true spot, and the whole group is slid across 50 positions so that every placement relative to a segment edge is tried. A fixed grid confirms it only when all three reports fall into one 50 m bin, so the wider the spread, the more placements straddle an edge. For pairs, two potholes of the same type sit 15, 30 or 60 m apart; "kept separate" means both were confirmed as two hazards, not merged into one or split into fragments.

The seven adverse cases: one profile repeating its report (must not confirm), two types at one point (one confirmed per type), opposite approaches, asymmetric GPS error, no chaining wider than 40 m, identical output for 20 arrival orders, and a report exactly 15 minutes old (must be excluded). Fixed 50 m segments are the weak point of the live system; bounded-span grouping fixes it in every synthetic case but is not switched on yet.

### 8.7 Research modules (synthetic, not used by the app)

**Direction: right / wrong / abstained (%).**

| GPS accuracy, speed | Shipped | Kalman | HMM | Shipped + Kalman veto |
| --- | --- | --- | --- | --- |
| 5 m, 15 km/h | 86.3 / 2.5 / 11.2 | 40.1 / 0 / 59.9 | 44.5 / 0.1 / 55.5 | |
| 5 m, 40 km/h | 99.0 / 0 / 1.0 | | | |
| 10 m, 15 km/h | 71.3 / 8.4 / 20.3 | | | |
| 10 m, 40 km/h | 94.9 / 1.2 / 3.9 | | | 0.2% wrong |
| 20 m, 15 km/h | 53.7 / 9.3 / 37.0 | | | |
| 20 m, 40 km/h | 82.5 / 6.8 / 10.7 | 93.5 / 0.7 / 5.9 | | 82.3 / 0.8 / 16.8 |

A Kalman veto cuts wrong directions at 20 m and 40 km/h from 6.8% to 0.8%, at the cost of 6 more points of abstaining and a slower U-turn (6 s against 1 s). At 15 km/h neither the Kalman filter nor the HMM helps; they mostly abstain.

**Bumps: recall at road noise σ = 0.3 / 0.8 / 1.5 m/s².**

| Detector | Recall | False bumps per minute |
| --- | --- | --- |
| **Shipped (7.10)** | **100 / 99.6 / 69.1%** | 0 / 0.11 / 0.15 |
| Robust MAD | 100 / 93.3 / 18.9% | |
| Wavelet + MAD | 99.5 / 54.9 / 10.5% | |

**Learned classifiers.** On 10,080 training and 4,320 test windows of *synthetic* signals, Random Forest (F1 0.965) and XGBoost (F1 0.966) beat the shipped rule (precision 0.436, recall 0.76, F1 0.554). The signal shapes were written by us, so this says nothing about real potholes, and the classifiers stay off.

### 8.8 Reproduce everything

```bash
node --experimental-strip-types scripts/benchmark.mjs        # 8.1, 8.4 (one seed; rerun.py runs all six)
python3 scripts/rerun.py                                      # 8.1–8.3: six seeds, controls, NH 16 batches, reversals
node --experimental-strip-types scripts/effectiveness.mjs     # 8.5, 8.6, about 15 s
node --experimental-strip-types scripts/research.mjs          # 8.7
python3 research/ml/train.py                                  # 8.7 ML; needs research/ml/requirements.txt
```

The effectiveness and research outputs are byte-identical on rerun.

### 8.9 Tests and what the numbers mean

**Test suite.** 310 Node tests and 97 browser tests, all passing on 26 December 2026 (Node 22.24, Chromium). CI runs lint, Node tests, type-check, production build and the browser suite on every push. One browser test, the account offline-retry upload, failed once in CI and passed on re-run. That points at timing, but a single re-run does not prove a flake, so it is tracked as an open risk.

**What the numbers above are, and are not.** They come from simulated and public-GPS-based tests of the decision logic. They show the logic behaves as designed under the stated noise. They do not show that riders are safer, that the warnings change behaviour, or that sensors on a real motorbike behave like the simulated ones.

## 9. Official government data

The **Evidence** page (`#evidence`) and **Data sources** page (`#sources`) are built from the Ministry of Road Transport and Highways report *Road Accidents in India 2024* (266-page PDF, SHA-256 `b45b0e4d…be69b2`, downloaded 2026-12-20).

![Evidence page](docs/screens/v9-evidence.webp)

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

## 10. How this entry can win, and how it can lose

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
  - *Has anyone ridden with it?* No. The next step is a supervised closed-course trial (section 14).
  - *Why not use the black-spot lists?* The accessible lists have no coordinates or an unclear licence. We did not guess.
  - *Can I fake three riders?* A determined attacker can. See con T1 in section 12.

## 11. Pros

- **Offline-first and low-end friendly.** No API keys, no external map service, no video. The whole app runs from a local build and an offline cache.
- **Verification is built into the unit of work.** One vote per rider per segment, three distinct riders, expiry, and proof-of-repair.
- **Plain explanations.** Each warning names its cause. The what-if planner and the pre-ride cap show their working.
- **Privacy by construction.** Phone coordinates stay on the phone. The relay stores hashes, not names. Account data can be downloaded or deleted.
- **Honest data handling.** Source, licence position, checksum and checks are shown to the user. Blocked data is recorded as blocked.
- **Tested.** 310 Node tests, 97 browser tests, reproducible benchmark and evidence scripts.
- **Inclusive details.** Hindi, Odia and Tamil voice calls, one-handed bottom tabs, a no-account mode, 320 px layouts.

## 12. Cons, in depth

Each con says what is wrong, why it matters, what would fix it, and whether it is blocked. The full numbered list is in [docs/Known-Cons.md](docs/Known-Cons.md).

### 12.1 Evidence and validation

**E1. Nothing has been tested on a real road.** Every accuracy number comes from simulation or from public GPS tracks with inserted fake hazards. *Why it matters:* real sensors, real riders and real traffic break assumptions quickly. A bump detector tuned on a desk will fire on speed breakers and miss potholes. *Fix:* a supervised closed-course trial (section 14). *Blocked by:* riders, a course, consent and a safety plan, not by code.

**E2. The warning thresholds are assumptions.** Braking at 4.5 m/s² dry and 2.6 m/s² wet, a 1.5 s reaction time, the 50 m segment, the 15-minute window, the 8 km/h bump floor. They are reasonable starting values, not measurements for Indian two-wheelers on Indian roads. *Fix:* calibrate from the trial. *Status:* open.

**E3. The trip score is my own illustration.** It is not validated, not an insurance score, and ignores braking, swerving and lane. *Fix:* a defined scoring study. *Status:* open.

**E4. The what-if planner compares choices on demo hazards.** It is not calibrated to the official statistics and it does not predict crashes. *Fix:* calibrate on real confirmed hazards once riders produce them, and keep outputs as comparisons, never as lives saved. *Status:* open (D5).

**E5. No real A/B test exists.** The planner's "variants" are what-if scenarios. A real A/B test needs real users, a defined outcome and enough volume. *Status:* not possible yet (W3).

### 12.2 Data

**D1. Official data is aggregate only.** No coordinates, so no black-spot layer, no route scoring and no Road Safety Memory timeline. *Fix:* obtain the black-spot and rectification lists with coordinates or reliable chainage references.

**D2. data.gov.in refused every scripted download.** 63 of 63 returned HTTP 403 or 405. We did not bypass it. *Fix:* a person downloads the CSVs in a browser, or an official API key is used within its terms. The pipeline can ingest them once present.

**D3. The MoRTH PDF has no stated licence.** So only extracted statistics ship. *Fix:* ask MoRTH or use the same figures from a GODL-licensed data.gov.in resource.

**D4. Counts, not rates.** Tamil Nadu has the most accidents, but also many vehicles and strong reporting. Without population and vehicle denominators the app refuses to rank "danger". *Fix:* add vehicle registration and population tables and compute rates with their sources.

**D5. Reporting practice differs by state.** The same crash may be recorded differently in two states. Cross-state comparison is therefore weak even when the numbers are exact.

**D6. The route and the evidence are in different states.** Odisha corridor, Tamil Nadu statistics. *Fix:* add a Chennai corridor (for example the OMR or GST Road) with its own map extract, or state clearly in the demo that the official page is context.

**D7. Snapshot staleness.** The statistics are a year old by publication. The app shows the retrieval date but does not yet warn when a newer edition exists.

### 12.3 Trust, abuse and safety

**T1. Sybil attacks.** Three distinct "riders" are cheap to fake with three browser profiles. The relay hashes identities but does not verify them. *Fix:* device attestation, rate and location plausibility checks, reputation. *Status:* open.

**T2. Rooms are not encrypted and not moderated.** Anyone with the invite link reads and writes. The server stores message text for up to seven days. Roles (rider, officer, repair crew) are self-declared. There is no report or block button. *Fix:* verified roles through an agency, moderation tools, optional end-to-end encryption.

**T3. A case room does not change the case.** Chat cannot close a hazard. That is deliberate (a self-declared officer must not alter records), but it also means conversation and status are disconnected.

**T4. The app can still distract.** Voice calls reduce glances but do not remove them. Spoken advice on a muted or slow phone fails silently. *Fix:* supervised distraction testing, and a clear "do not use while riding" flow.

**T5. Emergency information was not reviewed by a doctor or lawyer.** The procedure cites government sources, but one first-aid source is a UK charity page. *Fix:* expert review before any public launch.

**T6. No emergency service is connected.** The handoff is an offline code. Nothing is dispatched.

### 12.4 Product and engineering

**P1. A web app, not a native app.** Background sensing, always-on audio, battery use and notification delivery are limited in browsers. *Fix:* a native shell or a PWA with background sync, after the sensors are validated.

**P2. Messages are polled every 4 seconds.** No push, no read receipts. *Fix:* WebSocket or server-sent events.

**P3. One SQLite file shared by the relay, accounts and rooms.** No backup job, no horizontal scaling, login throttling resets on restart. *Fix:* a managed database, backups, a shared rate limiter.

**P4. Account basics are missing.** No email verification, no password reset, no two-factor sign-in. A forgotten password loses the history.

**P5. Navigation is in two parts.** The ride screens use the dock and the pages beside the ride use the page switcher. Since the December 2026 redesign both share one look and a sliding marker, but a rider still learns two bars, and nobody outside the team has tried them. *Fix:* one navigation model, tested with riders on low-end phones.

**P6. Language coverage is thin.** The notice reader is English only. Voice and the rider view are English, Hindi, Odia and Tamil; everything else is English. No native speaker has checked the translations. *Fix:* a review by native speakers, then the rest of the screens.

**P7. Security has not been scanned.** HawkScan was never run because no API key was available. Treat the server as unaudited.

**P8. One CI test is timing-sensitive.** The offline-retry upload test failed once and passed on re-run. Root cause not yet proven.

### 12.5 Competition and credibility

**C1. A judge may see breadth without proof.** The honest answer is the trial, and the honest limit lists.

**C2. Several competing entries cover similar ground** (hazard reporting, routing, black spots). The comparisons are in [Competitors.md](docs/Competitors.md), [Competitors-2.md](docs/Competitors-2.md) and [Competitors-3.md](docs/Competitors-3.md). Only their public README text was read. Ideas were compared, not copied.

**C3. The headline features judges may expect from a "government-data" project are the ones that are blocked.** Address this in the first minute of the demo.

## 13. Gaps and what to do next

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
| **P1** | Rest of the Tamil screens (voice calls and rider view are done) | Tamil selectable for notices and the Evidence page | Native-speaker review |
| **P2** | Rates with denominators | Population and vehicle tables ingested with sources; rates labelled as rates | Licensed denominator tables |
| **P2** | Weather layer (IMD rainfall, flood-prone areas) | Observed, forecast and live data shown as different things | Source access |
| **P2** | Rooms: moderation, report and block, push delivery | Moderation actions tested; delivery without polling | Server work |
| **P2** | Security scan and fixes | HawkScan or equivalent run, findings fixed and rescanned | An API key |
| **P2** | Find and fix the timing-sensitive offline-retry test | A root cause, not a re-run | Investigation |
| **P3** | Sybil resistance, backups, email verification, password reset | Each with tests | Hosting decisions |
| **P3** | Native app shell | Background sensing works on a real phone | Validated sensors |

## 14. How to improve the project

**Make the evidence real.** Run a one-day closed-course trial. Six to ten consenting riders on a marked loop with deliberate bumps, observer-labelled. Record phone motion, GPS fix quality and warning timings. Publish the false-alert rate, missed-bump rate and warning lead time, even if they are poor. A modest honest result beats any simulated 99%.

**Make the data real.** Get the official black-spot lists in a licence-clear way and add the map layer. Add a Chennai corridor so the demonstrated route and the official context sit in the same city. Add denominators so the app can state rates correctly.

**Close the trust loop.** Use official rectification records as an independent check beside community verification, and keep them visibly separate. Let a verified civic account (not a self-declared one) post repair claims.

**Fix the design debts.** Unify the ride dock and tab bar, finish Tamil, reduce the tab count, and make the offline-retry test deterministic.

**Measure what matters.** Time to read a warning, glances away from the road, and whether riders slowed. Behaviour change, not feature count, is the outcome.

**Keep the honesty habit.** Every new feature ships with a limits list and a test. A claim that cannot be backed by a test or a source stays out of the app.

## 15. Run it, test it, rebuild the data

Node 22.14 or later and npm. No API keys, account, external database or map service. The same commands work in PowerShell on Windows.

```bash
npm ci
npm run build
npm start
```

Reproduce the evidence (deterministic; see [section 8.8](#88-reproduce-everything) for every benchmark):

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
npm run crossing        # replay 21 crossing cases: every change on the screen, alert and distance
npm run crossing:trial  # repeat the 1,200-scenario crossing trial, about 1 minute
npm run crossing:bench  # decision time by number of installed reviews
npm run submission      # rebuild the deck and one-page idea from the results
npm run release         # source ZIP from the committed tree, checked for secrets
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
## 16. Privacy and credits

### Privacy and data sources

- The [phone view](src/Live.tsx) projects location locally. Group uploads contain a random room key, a group-specific pseudonym, the segment, the type and the time. The [relay](scripts/relay.mjs) hashes room and pseudonym before storing a vote in SQLite. Votes expire 15 minutes after the earlier of first receipt and the phone timestamp. A server operator can observe source IP addresses.
- [SMS and QR transfer](src/transfer.ts) uses an ASCII code with a truncated HMAC-SHA256 tag keyed by the group invite. This checks the group and detects changed codes. Any member can generate codes, and a profile is only a proxy for a rider. Leaving a group removes the local group, cached results and pending votes.
- The weather button shows [Open-Meteo](https://open-meteo.com/) model estimates ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) for a fixed Bhubaneswar grid point. Phone coordinates are never forwarded. Weather does not establish road grip.
- **Hospitals** shows ten [OpenStreetMap points](docs/map.md) from a December 2026 extract. Distances are straight-line estimates, and there is no bed, trauma, dispatch or live status feed.
- The evidence pack and event export stay on the device until you save and share them yourself.

### How it is built

Diagrams of all of this are in [section 6](#6-architecture).

- [Decision engine](src/engine.ts) runs synchronously on local inputs. [Route geometry](src/route.ts) drives the [map](src/Map.tsx) and the coordinates in the handoff. [Co-pilot logic](src/copilot.ts) and [its screen](src/CoPilot.tsx) hold the voice, score and pack code.
- [Browser state](src/useRide.ts) keeps one active replay, local reports, a recent log and pending handoffs in localStorage. The [build](scripts/offline.mjs) fingerprints the compiled shell, fonts and map extract, and the [service worker](scripts/worker.js) verifies that pack before showing **Offline ready**.
- [3D replay](src/RoadStage.tsx) uses [Three.js](https://threejs.org/) with instanced geometry and local textures. It shares distance, speed, surface and hazard data with the decision engine. It is opt-in, and the replay continues on the map if WebGL 2 is unavailable.
- [Node server](server.mjs) serves the build and accepts small validated synthetic packets at `POST /api/drills`. A first insert returns 201, an identical retry 200 and a conflicting payload 409. `GET /api/health` returns `{"ok":true}` after a database read.
- Styling is layered: `style.css`, `map.css`, `studio.css`, `review.css`, `skin.css`, `overview.css`, `editorial.css`, `copilot.css` and, last, `identity.css`. `identity.css` holds the current look: colour tokens, one colour band per page, the page switcher, the sliding dock marker, the hazard-tape alert and the motion rules, all switched off under *reduce motion*.
- **Official data pipeline** (`scripts/data/`): `parse.mjs` holds pure table parsers and the download check. `pipeline.mjs` runs discover, download, build, verify and report, replaces snapshots atomically, and writes `data/registry/` (sources, licences position, checksums), `data/processed/`, `data/rejected/` and `data/reports/`. The app reads a lazy-loaded copy in `src/data/`, so the statistics are not in the first JavaScript download.
- **Pages beside the ride** are lazy where they are heavy: `Evidence.tsx` and `Sources.tsx` load on demand.

### What needs field testing

The phone view uses real geolocation. The crash and tyre exercises use scripted signals, and there is no background process or emergency-service link. A supervised study would first compare consented sensor traces against observer-labelled bumps and falls on a closed course. It would measure warning lead time, missed falls, false checks per 100 km, time to read the location and records lost after an outage, including low-end phones, night conditions, regional-language comprehension and rider distraction. Any live use needs privacy review, authenticated reports, calibrated sensors and emergency-service agreements first. [Who would deploy it and what is missing](docs/Deployment.md).

### Sources and credits

The supplied Road Safety Hackathon 2027 brief reports that two-wheeler occupants accounted for 46.2% of fatalities in 2024. This motivates the theme. The prototype has no measured impact on crashes or mortality.

This independent implementation combines ideas from Configure 2026 projects [Golden Hour](https://github.com/condense-io/golden-hour) (rider checks), [HazardMesh](https://github.com/condense-io/hazard-mesh) (multi-rider corroboration) and [TripGuard](https://github.com/condense-io/trip-guard) (route-aware forecasting). It adds a local braking comparison, offline evidence exchange, a scannable handoff and the YC-inspired voice, score and evidence features above. Their source code, deployments and benchmark results are not part of RoadRelay.

Map data © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles, ODbL 1.0. See [map provenance](docs/map.md) and [dependency and font licences](public/third-party.txt). The screenshots are browser captures of this build. The 3D scene is drawn locally from original geometry, and no reference clips are embedded. More captures are in the [screenshot index](docs/screens/index.html).
