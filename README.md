# RoadRelay

**Road Safety Hackathon 2027 · IIT Madras · Theme 2: Protecting Two-Wheeler Riders and Pedestrians**

A pothole reported once becomes a warning for every rider behind. Three distinct riders confirm it, and the next rider is told how far they need to stop. The pilot covers 6.5 km of NH 16 from Baramunda to Vani Vihar in Bhubaneswar, Odisha. It works offline: a rider with no data can pass a report to another phone by QR or SMS, and the server counts the observation once.

![RoadRelay landing page](docs/screens/v2-landing.png)

> **Read this first.** The ride monitor, hazard desk and event log run on a **simulation** with fictional telemetry, hazards, response units and hospital capacity. **Live GPS** is the only part that uses real phone location. No emergency service is connected. Never operate the app while riding. In an emergency in India, call [112](https://112.gov.in/).

[16-second film](docs/RoadRelay-Film.mp4) · [Captioned demo](docs/RoadRelay-Demo.mp4) · [One-page idea](docs/RoadRelay-Idea.pdf) · [8-slide pitch](docs/RoadRelay-Pitch.pptx) · [Chance of winning, estimated honestly](docs/Assessment.md) · [Deployment notes](docs/Deployment.md) · [Validation](docs/Validation.md)

## What it does

| Screen | What you can do | Where |
| --- | --- | --- |
| **Landing page** | Read the problem, try the safest-action advisor, the stopping-distance calculator and the hazard confidence ladder. All three run on the same engine as the ride. | `/` |
| **Ride monitor** | Replay a ride on a local NH 16 map. See the next confirmed hazard, the braking margin, tyre pressure and rider checks. Compare 48 and 30 km/h on wet or dry roads. | `#ride` |
| **Hazard desk** | See the reports behind each warning, add or clear reports, compare warnings, exchange evidence as a file. **Fix-first** ranks confirmed hazards, tracks each as a case and exports an open feed. | `#hazards` |
| **Event log** | Voice calls, trip score and evidence pack (new, below), then a searchable log you can export. | `#events` |
| **Live GPS** | Optional phone GPS, a private rider group, report forwarding by QR or SMS when offline, and **bump detection** from the phone's motion sensor. | `#live` |
| **3D ride** | An opt-in 3D replay with helmet and external cameras. | tab, or `?view=3d` |

![Ride monitor on the NH 16 route map](docs/screens/v2-ride.png)

On a phone the same screens reflow to a single column:

<p>
<img src="docs/screens/v2-landing-phone.png" alt="Landing page on a 390 px phone" width="260">
<img src="docs/screens/v2-ride-phone.png" alt="Ride monitor on a 390 px phone" width="260">
<img src="docs/screens/feature-copilot-mobile.png" alt="Event log co-pilot cards on a 390 px phone" width="260">
</p>

## Official data

RoadRelay now ships real government statistics. The **Evidence** page (`#evidence`) shows Tamil Nadu 2020-2024, states compared, Chennai and other big cities, who is killed (two-wheelers 46.2% and pedestrians 20.6% of 2024 deaths, calculated from the published counts), and accidents by time of day, all from the Ministry of Road Transport and Highways report *Road Accidents in India 2024*. The **Data sources** page (`#sources`) shows the licence position, SHA-256, record counts and eight reconciliation checks against the published totals. A reproducible pipeline (`npm run data:all`) downloads, validates and rebuilds the snapshot, and keeps the last good one if anything fails.

What it does not do: there are no official coordinates, so there is no black-spot map and no government-based route score. 63 data.gov.in files were found but their server refused automated downloads, and we did not bypass that. See [docs/Data-Sources.md](docs/Data-Sources.md) and the D1-D6 limits in [docs/Known-Cons.md](docs/Known-Cons.md).

![Evidence](docs/screens/v8-evidence-iphone.png)

## New: voice calls, trip score and evidence pack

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

## New: bump detection, fix-first list and proof of repair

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

## New: login, saved history and a sourced procedure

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

## App shell and What if

On a phone the pages beside the ride get a bottom tab bar (Ride, Plan, Check, Alerts, You) and an always-visible SOS. On a wide screen the same pages sit in a top bar.

**What if** (`#plan`) puts up to four variants of the same ride side by side: time of day, road surface, speed, visibility, and how many of the worst hazards get repaired first. It shows the danger left, whether you could stop in time, and the ride time. It reuses the fix-first scoring and the pre-ride braking physics. It is a model of one corridor using demo hazards, not a crash forecast.

![What if on a phone](docs/screens/v6-plan-iphone.png)
![Night and wet](docs/screens/v6-plan-night-wet-pixel.png)
![Dark mode](docs/screens/v6-plan-dark-iphone.png)
![Before you ride](docs/screens/v6-check-iphone.png)
![Emergency](docs/screens/v6-emergency-iphone.png)

## Rooms

**Riders' room**: a shared chat for a ride group, joined from an invite link. **Case room**: one hazard, with a rider, a civic officer and a repair crew in the same thread. Roles are labelled as self-declared because nothing checks them. Rooms live on the RoadRelay server, are not encrypted, and last seven days after the last message.

![Riders' room](docs/screens/v7-rooms-riders-iphone.png)
![Case room](docs/screens/v7-rooms-case-iphone.png)

## Before you ride, road notices and sharing

- **Before you ride** (`#preride`): say how far you can see, get a speed cap from stopping distance, hear it in English or Hindi, share it.
- **Road notices** (`#notices`): paste a traffic notice, see when it is in force and when it ends. Unclear dates are never used for warnings.
- **Sharing, not files**: ride diary, ride record and the fix-first list share as plain messages. JSON, CSV and GeoJSON sit under "technical copy" disclosures.

![Before you ride](docs/screens/v5-preride-desktop.png)
![Road notices](docs/screens/v5-notices-phone.png)

Competitor notes: [docs/Competitors-3.md](docs/Competitors-3.md).

## The decision engine in plain terms

| Decision | Rule in this proof of concept |
| --- | --- |
| Road warning | Group by hazard type and 50 m of distance along the route. Three distinct riders within a rolling 15 minutes confirm a report. It expires one hour after the last corroboration. Only confirmed points ahead affect the forecast. |
| Braking | Reaction distance plus braking distance, `1.5v + v²/(2a)`, with `v` in m/s. The demo assumes 4.5 m/s² dry and 2.6 m/s² wet. The stronger warning starts five seconds before the modelled braking point. At 48 and 30 km/h on a wet road the results are 55 m and 26 m. |
| Safest action | `advise()` compares speed and the next confirmed gap. It says to hold speed, or to slow to the highest whole km/h that still stops inside the gap (`safeSpeed()`). |
| Tyre | Estimate the slope from three samples 100 m apart and reject inconsistent readings. A loss of 0.6 psi/100 m from 30.8 psi projects a 25 psi crossing in 967 m. |
| Possible fall | A moving start, final speed at most 3 km/h, at least 60° lean, and either a 3 g impact or an 18 km/h speed drop. A parked drop is dismissed. |
| Handoff | If the rider has not replied by the deadline, save the event and show an offline QR. Rank fictional units and level-2 centres by distance. No resource is reserved. |

These assumptions are illustrative. Distances use one simplified carriageway and ignore traffic, slope, grip and individual rider behaviour.

## Results so far

Across 144,000 simulated decisions, accuracy reached 99.11% and recall reached 98.05%. With simulated noisy GPS, recall rose from 91.51% to 95.88%. On public Bhubaneswar GPS tracks with simulated hazards and an assumed 10 m accuracy, the first reading after an inserted seven-second gap scored 95.92% accuracy and 96.59% recall. The original unmodified tracks scored 96.53% and 96.05%, and an additional batch scored 94.06% and 94.03%.

All seven reversal windows still pointed the wrong way at the exact boundary, and each showed two consecutive correct directions within five seconds. These labels depend on future GPS movement. They cannot verify physical U-turns or crashes. See [per-window timings](docs/reversals.json) and [limitations](docs/Validation.md#the-seven-reversals).

Data and code: [NH 16 replay](docs/india.csv) · [six simulated runs](docs/benchmark.csv) · [2026 competition research](docs/Competition.md). Run `python3 scripts/rerun.py` (Python 3.10+, Node 22.14+) to repeat the six seeds, their controls, the four Indian GPS batches, the seven reversal delays and the combined noise and outage test offline. Results go to `.data/results`.

## Run it

Tests at the time of writing: 144 Node tests and 73 browser tests, all passing locally. Official data refresh: `npm run data:all` (needs `pdftotext`).

Node 22.14 or later and npm. No API keys, account, external database or map service.

```bash
npm ci
npm run build
npm start
```

Open **http://localhost:3000/** in a recent Chromium browser and allow storage. Wait for **Offline ready** at the bottom before disconnecting. If you update an installed copy, close every RoadRelay tab and reopen the site to activate the new offline pack. To use a phone, serve the app from the root of an HTTPS origin, because service workers need a secure context.

```bash
npm run dev        # Vite only, for UI iteration
npm run check      # lint, Node tests, type-check and build
npx playwright install chromium
npm run test:e2e   # browser tests against a production server on port 4199
```

Set `CHROMIUM_PATH` to use a system browser, and `DATA_DIR`, `PORT` or `HOST` to override the server defaults (`.data`, 3000, loopback). Every push and pull request runs these checks in CI. [Verification details](docs/Verification.md) cover the offline reload, cancellation, evidence exchange, screen sizes and duplicate uploads.

## Try the live group on two phones

1. While parked, open the same HTTPS site on both phones in separate browser profiles. Wait for **Offline ready**.
2. On **Live GPS**, choose **Create group**. The second phone scans the QR or uses **Join group** with the invite. The link grants read and write access, so share it only with trusted riders.
3. Choose **Start GPS** to see coordinates, accuracy, fix age and speed. A report needs a fix under 30 seconds old, accuracy of 50 m or better, within 80 m of the sampled road, and a detected speed under 1 m/s.
4. Take the first phone offline. Use **Report at my location**, then **Forward offline report**, and show the QR or open the SMS draft. Check the code and send it yourself. The app never sends a message automatically, and your carrier may charge for SMS.
5. On the connected phone choose **Receive report**, paste the RR1 code and press **Relay to group**. Reconnect the first phone. One original vote remains. Three profiles reporting the same 50 m segment and type within 15 minutes trigger a warning.
6. To try this away from Odisha, run the browser tests. They supply a test fix near Nayapalli (20.28775, 85.81232), use real network isolation and SQLite, and submit no real hazard or SMS.

**Exchange evidence without a server.** In **Hazards → Exchange reports**, save a JSON file, move it to a second device and import it there. The receiving browser merges distinct evidence, rejects other corridors, skips stale records and ignores exact duplicates, so reimporting is safe. Rider numbers are self-asserted and files are unsigned, so import only trusted files.

## Privacy and data sources

- The [phone view](src/Live.tsx) projects location locally. Group uploads contain a random room key, a group-specific pseudonym, the segment, the type and the time. The [relay](scripts/relay.mjs) hashes room and pseudonym before storing a vote in SQLite. Votes expire 15 minutes after the earlier of first receipt and the phone timestamp. A server operator can observe source IP addresses.
- [SMS and QR transfer](src/transfer.ts) uses an ASCII code with a truncated HMAC-SHA256 tag keyed by the group invite. This checks the group and detects changed codes. Any member can generate codes, and a profile is only a proxy for a rider. Leaving a group removes the local group, cached results and pending votes.
- The weather button shows [Open-Meteo](https://open-meteo.com/) model estimates ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) for a fixed Bhubaneswar grid point. Phone coordinates are never forwarded. Weather does not establish road grip.
- **Hospitals** shows ten [OpenStreetMap points](docs/map.md) from a December 2026 extract. Distances are straight-line estimates, and there is no bed, trauma, dispatch or live status feed.
- The evidence pack and event export stay on the device until you save and share them yourself.

## How it is built

- [Decision engine](src/engine.ts) runs synchronously on local inputs. [Route geometry](src/route.ts) drives the [map](src/Map.tsx) and the coordinates in the handoff. [Co-pilot logic](src/copilot.ts) and [its screen](src/CoPilot.tsx) hold the voice, score and pack code.
- [Browser state](src/useRide.ts) keeps one active replay, local reports, a recent log and pending handoffs in localStorage. The [build](scripts/offline.mjs) fingerprints the compiled shell, fonts and map extract, and the [service worker](scripts/worker.js) verifies that pack before showing **Offline ready**.
- [3D replay](src/RoadStage.tsx) uses [Three.js](https://threejs.org/) with instanced geometry and local textures. It shares distance, speed, surface and hazard data with the decision engine. It is opt-in, and the replay continues on the map if WebGL 2 is unavailable.
- [Node server](server.mjs) serves the build and accepts small validated synthetic packets at `POST /api/drills`. A first insert returns 201, an identical retry 200 and a conflicting payload 409. `GET /api/health` returns `{"ok":true}` after a database read.
- Styling is layered: `style.css`, `map.css`, `studio.css`, `review.css`, `skin.css`, `overview.css`, `editorial.css` and `copilot.css`. The paper-and-ink look comes from `editorial.css`.

## What needs field testing

The phone view uses real geolocation. The crash and tyre exercises use scripted signals, and there is no background process or emergency-service link. A supervised study would first compare consented sensor traces against observer-labelled bumps and falls on a closed course. It would measure warning lead time, missed falls, false checks per 100 km, time to read the location and records lost after an outage, including low-end phones, night conditions, regional-language comprehension and rider distraction. Any live use needs privacy review, authenticated reports, calibrated sensors and emergency-service agreements first. [Who would deploy it and what is missing](docs/Deployment.md).

## Sources and credits

The supplied Road Safety Hackathon 2027 brief reports that two-wheeler occupants accounted for 46.2% of fatalities in 2024. This motivates the theme. The prototype has no measured impact on crashes or mortality.

This independent implementation combines ideas from Configure 2026 projects [Golden Hour](https://github.com/condense-io/golden-hour) (rider checks), [HazardMesh](https://github.com/condense-io/hazard-mesh) (multi-rider corroboration) and [TripGuard](https://github.com/condense-io/trip-guard) (route-aware forecasting). It adds a local braking comparison, offline evidence exchange, a scannable handoff and the YC-inspired voice, score and evidence features above. Their source code, deployments and benchmark results are not part of RoadRelay.

Map data © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles, ODbL 1.0. See [map provenance](docs/map.md) and [dependency and font licences](public/third-party.txt). The screenshots are browser captures of this build. The 3D scene is drawn locally from original geometry, and no reference clips are embedded. More captures are in the [screenshot index](docs/screens/index.html).
