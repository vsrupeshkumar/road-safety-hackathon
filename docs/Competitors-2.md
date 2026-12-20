# Competitor analysis, batch 2

Written on 2026-12-20 from the public README text of three more Theme 2 entries, as pasted by the team. **I read only those README files. I did not run their code, open their demos or verify any number they report.** Where I say a competitor "has" something, that is what its own README claims. Batch 1 is in [Competitors.md](Competitors.md).

## What each one is building

| | RideSaathi | RoadGuard360 | nearmiss-network-poc |
| --- | --- | --- | --- |
| Core idea | A rider app that detects a fall, asks "Are you okay?" and sends an SOS. Also finds near-miss hotspots from fleet GPS. | An offline-first Android app: helmet check, rider session, speed and road alerts, crash countdown with emergency contacts. | A detector and dispatcher: finds hard brakes, swerves, potholes and crashes, scores 200 m road segments, sends the nearest ambulance and trained bystanders. |
| Crash and fall | Tells a fall from a pothole. Hindi and English prompt with a 20-second cancel. | Crash and SOS countdown, emergency contacts. | Crash detection in the detector. |
| Emergency routing | Trauma-capable hospital routing. 32-byte SOS packet with a dead-zone relay. | Bluetooth relay (README). | Nearest ambulance plus trained bystanders. |
| Data | A near-miss engine on fleet GPS, with honesty tables (about 6 false checks per hour on real data, no real crash recall). | Partly complete. Not tested on hardware. | Stdlib Python, 17 tests, a browser field logger and a written data-collection protocol. |
| Rider side | Camera time-to-contact alerts. | Helmet check on the front camera (TFLite), single riding session that gates features, profile and translations. | Field logger in the browser. |
| City side | City dashboard, SOS inbox, pilot server. | Web demo. | Segment risk with empirical-Bayes smoothing. |

## Where they are ahead of RoadRelay

1. **Crash and fall detection with an "Are you okay?" prompt (RideSaathi, RoadGuard360).** RoadRelay has a fall prompt in its older ride monitor, but no emergency contacts, no SOS packet and no hospital routing from a detected crash. I did **not** build crash detection this round. A detector that sends help without field data is a safety claim I cannot back, so it stays an open gap.
2. **Near-miss hotspot mapping from fleet data (RideSaathi, nearmiss-network-poc).** RoadRelay ranks reported hazards, not near misses.
3. **A field protocol (nearmiss-network-poc).** They wrote how to collect data. RoadRelay still has none of its own real-road data.
4. **Helmet check on a camera (RoadGuard360).** Not built.
5. **Honesty tables (RideSaathi).** Their false-alarm numbers set the bar for how RoadRelay should report its own detectors once it has field data.

## What this round added (from the same request)

The request that came with this batch also asked for a login page, a proper database for history, and a written procedure with authentic sources. All three are built and tested. None of them copies a competitor.

| Asked for | What was built | Where |
| --- | --- | --- |
| Login page | Optional account page: create account, sign in, sign out, download my data, delete my account. Riding never needs it. | `#account`, `src/Account.tsx`, `scripts/accounts.mjs` |
| Database for history | Accounts, sessions and history in the server's SQLite file. Four kinds: trip score, evidence digest, case status change, procedure review. | `scripts/accounts.mjs`, `src/history.ts` |
| Procedure with real sources | Three step-by-step procedures (a crash, a road hazard, a field test), each step cited or labelled "our own design choice". 12 primary sources opened on 2026-12-20. | `#procedure`, [Procedure.md](Procedure.md) |

## What stays open

- Crash and fall detection, "Are you okay?", emergency contacts, hospital routing, SOS packet.
- Near-miss hotspots from fleet GPS, and the field logger and protocol.
- Helmet check, Bluetooth relay.
- Email verification, password reset, two-factor sign-in, an officer role, and a persistent login throttle (see [Known-Cons.md](Known-Cons.md)).
- Real-road data for any detector.
