# Who would run RoadRelay, and what it takes after the pilot

Theme 2, **Protecting Two-Wheeler Riders and Pedestrians**. Road users protected: motorcycle and scooter riders on the 6.5 km NH 16 stretch from Baramunda to Vani Vihar, Bhubaneswar. Pedestrians are protected indirectly, because riders slow for a reported blind crossing. No effect on crashes has been measured.

## Who would use and operate it

| Role | What they do | What they need |
| --- | --- | --- |
| Riders (a delivery fleet, a college or an informal group) | Join a private group, receive warnings while parked or via a mounted phone, report hazards while stopped | A phone with a browser and an invite link. No account and no app store |
| Group organiser | Creates the group and shares the invite | Trusted members. The invite grants read and write access |
| Site operator (a fleet operator, a college IT cell or a volunteer) | Runs one Node process and watches it | A small Linux host with HTTPS in front |
| Road authority (a Bhubaneswar civic or NH 16 maintenance contact) | Receives confirmed hazards for repair | **Not built.** No export, authentication or agreement exists today |

## Running cost and footprint

The server is one Node process (Node 22.14 or later, built-in `node:sqlite`) with no external database, queue or API key. State is one SQLite file in `DATA_DIR`. It holds drill receipts, hashed group votes that expire after 15 minutes and one cached weather reading. The static build is cached by each phone's service worker. Weather is the only upstream call, to Open-Meteo for a fixed city grid point.

| Setting | Meaning |
| --- | --- |
| `HOST`, `PORT` | Bind address (default `127.0.0.1:3000`). Put a TLS-terminating proxy in front, since service workers and geolocation need HTTPS |
| `DATA_DIR` | Directory for `drills.db` (default `.data`). Back it up with SQLite's online backup. Votes are disposable and drill receipts are the only durable rows |
| `GET /api/health` | Returns `{"ok":true}` after a database read. Point the platform's health check or uptime monitor at it |

Capacity has **not been load-tested**. The relay writes one small row per report. The automated tests cover concurrent retries of the same record, not traffic from many groups. (`docs/stress.json` measures GPS direction errors, not server load.) Treat any user-count claim as unmeasured.

## What the pilot does not yet have

These are required before any use beyond a supervised trial. They match the limits already stated in [Verification](Verification.md) and the README.

1. **Participation control.** The invite link is the only credential. There is no per-member authentication or revocation, and no rate limit on `/api/relay`. A leaked link lets anyone add votes to that group. Needed: signed invites with expiry, per-IP and per-group rate limits.
2. **Physical-device validation.** All tests use browser emulation and test coordinates. Needed: a closed-course study with consenting riders, at least two phone vendors and two carriers, labelled turns, stops, night and wet conditions. Metrics are listed under "What needs field testing" in the README.
3. **Privacy and retention review.** Votes carry a hashed room, a group pseudonym, a 50 m segment and a time. The operator can still see source IP addresses. Needed: a stated retention period for proxy logs, a privacy notice for riders, and review against India's Digital Personal Data Protection Act, 2023.
4. **A road-authority path.** Confirmed hazards stay inside the group. A pilot partner (for example the Bhubaneswar municipal body or the NH 16 maintainer) would need a reviewed export, an agreed way to mark a hazard repaired, and a named owner for responding. Without this, warnings help only the riders who share them.
5. **Emergency services.** The rider check and handoff are drills. No dispatch, bed or trauma-capacity feed is connected. Calling 112 remains the only real emergency action.
6. **Corridors beyond NH 16.** The route geometry, 50 m segments and map extract are specific to this corridor. A second corridor means a new extract, new segment bounds and a fresh direction-estimator evaluation, as in [Validation](Validation.md).

## A realistic first step

A four-week supervised trial with one volunteer group of at most 20 riders on the NH 16 stretch, parked-only reporting, an operator on call during trial hours, and a weekly review of false and missed warnings against observer notes. Success criteria should be set before the trial starts. Measure warning lead time, false warnings per 100 km and reports lost across an outage. Results from that trial, not the simulated figures, would be the first real evidence of road-safety impact.
