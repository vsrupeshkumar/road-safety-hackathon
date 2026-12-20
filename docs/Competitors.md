# Competitor analysis, batch 1

Written on 2026-12-20 from the public README text of three other Theme 2 entries, as pasted by the team. **I read only those README files. I did not run their code, open their demos or verify any number they report.** Where I say a competitor "has" something, that is what its own README claims.

## What each one is building

| | BumpAhead | RoadNexus | PagPahiya |
| --- | --- | --- | --- |
| Core idea | The rider's phone motion sensor feels potholes and speed breakers. Warns riders behind and ranks a fix-first list for the city. | Citizens report, an officer verifies, riders get warnings until the officer marks it resolved. | One live case per danger spot. A serious case closes only when measured danger falls ("Proof of Safety"). |
| Detection | Phone accelerometer, plus an optional camera model. | Manual reports with a photo. No model. | Citizen reports, plus fixed-camera before and after videos analysed for near-misses. |
| Real data | Two real rides, 10.41 km, Chennai. Jolt F1 0.62. Camera model scored on public data. | None. Demo data, 50 API checks, 13 unit tests. | None. 34 backend tests. No real traffic video tested. |
| Warnings | Voice in Tamil and English, timed to speed. | Voice in English, Tamil, Hindi on a simulated ride. | Spoken 150 m warnings in a ride mode. |
| City side | Ranked list, open GeoJSON and CSV feed, "send to the city" message. | Authority portal, department scoping, live sync, sign registry, CSV import. | Auto-assignment to agencies, deadlines and escalation, public scorecard, monthly committee report. |
| Pedestrians | Not a focus. | Not a focus. | Yes: school zones, walk check, dark spots. |
| Privacy | Two consent levels, no accounts, 30-day purge. | Accounts and roles. | Blur on photos and video, device ids. |
| Stated gaps | 0 hazards confirmed. Map accuracy, warning timing and the on/off test are not tested. | Thresholds unvalidated. Offline reports are not queued. | Video proof untested on real footage. |

## Where they are ahead of RoadRelay

These are the honest gaps, in rough order of how much a judge may care:

1. **Real field data (BumpAhead).** They rode 10.41 km and report precision, recall and per-type results. RoadRelay has no real-road data at all. This is the largest gap and I cannot close it by writing code.
2. **A working officer side with a shared database (RoadNexus).** Their officer and rider see the same records, live. RoadRelay's cases live on one device.
3. **Pedestrians (PagPahiya).** The theme names pedestrians. RoadRelay has crossings in the engine and a brake practice, but no school zones, walk check or dark-spot view.
4. **Measured repair proof (PagPahiya).** Their close rule uses measured near-miss rates from video. Ours uses riders passing cleanly, which is lighter and cheaper but weaker evidence.
5. **Route comparison, SOS contact preview, sign registry and an installable APK (RoadNexus).**

## What RoadRelay has that they do not

- **Offline relay between phones** by QR or SMS, with the server counting each observation once. None of the three describes anything like it. RoadNexus says offline report submission is excluded.
- **Three-rider confirmation inside one session, with the stopping maths shown** (the safest-action card and the braking comparison).
- **No video and no accounts.** The repair proof and the evidence pack work without video, which is easier on privacy and storage than PagPahiya's video pipeline.

## What I added in response

All three are implemented, tested and visible in the app.

| Gap | Feature | Where | Idea taken from (not code) |
| --- | --- | --- | --- |
| Phone must be handled to report | **Bump detection.** The phone's motion sensor notices a jolt above 8 km/h and puts it in an inbox. The rider files or dismisses it while parked. | Live GPS | BumpAhead's sensor approach. My detector is written from scratch, with its own thresholds. |
| No ranking, no feed for a city | **Fix-first list.** Confirmed hazards ranked by severity × riders reporting × night or rain, with the breakdown shown. GeoJSON and CSV download. A message the person sends themselves. | Hazard desk → Fix-first | BumpAhead's fix-first list and open feed. |
| Hazards never close or escalate | **Case lifecycle with proof of repair.** Open → Sent → Repair claimed → Verified fixed. Closes only after three different riders pass cleanly after the claim, reopens if reported again, deadlines by band, escalation when late, scorecard. | Hazard desk → Fix-first | PagPahiya's Proof of Safety and escalation, RoadNexus's verify-then-clear loop. |

## What is still open from this batch

- Clean passes come from the replay rider and the "Simulate another rider" button. **Real Live GPS riders do not yet add clean passes.** Until they do, "verified by riders" is demonstrated, not field-ready.
- Cases are stored per device. There is no shared case server or officer login.
- The bump detector has never run on a real road. Thresholds are my starting values.
- Danger weights, deadline lengths and the NHAI assignment are assumptions, labelled as such in the app.
- Pedestrian features are not built.

See [Known-Cons.md](Known-Cons.md) for the full list.

## An honest view of the competition

Nothing here makes RoadRelay a likely winner on its own. BumpAhead has the one thing judges can't argue with, real rides. RoadNexus has the most complete officer workflow. PagPahiya covers pedestrians and the broadest agency process. RoadRelay's honest position is offline relay plus a low-cost, video-free repair loop, and its biggest risk is that all of it is still simulation.

The most valuable next steps, in order: ride a real stretch with the bump detector and report the results whatever they are; wire real riders' clean passes into the repair proof; add a shared case server so a second phone can play the officer; then add pedestrian features.

## Engineering responses added on 20 Dec 2026

| Competitor strength | What changed in RoadRelay | Evidence | Still missing |
| --- | --- | --- | --- |
| BumpAhead: real rides with precision and recall | A bump keeps the time and place it was felt; an offline Random Forest / XGBoost pipeline with grouped splits is ready for labelled rides; the shipped detector is compared with wavelet and MAD detectors | `tests/motion.test.mjs`, `docs/results/research.json`, `research/ml` | Any real ride. Synthetic results say nothing about real potholes. |
| RoadNexus: complete officer workflow, but offline submission excluded | Measured what offline forwarding buys: +1.79 points of warnings before the braking point over ordinary delivery, with locked seeds and declared rules | `docs/results/effectiveness.json`, Relay lab (`#lab`) | A shared case server and officer login (N5). |
| PagPahiya: pedestrians and measured repair proof | A blind-crossing scenario is in the replay set and direction-aware warnings cut wrong alerts by 7.3 points against plain proximity | Relay lab preset 13, `docs/results/effectiveness.json` | Pedestrian-side features (N9). |
| All three: a cleaner story of how a report becomes trusted | Stop-confirmed reporting, exact 15-minute vote lifetime tests, one vote per observation however many paths it takes | `tests/contract.test.mjs` | Defence against one person with several profiles (T1). |
