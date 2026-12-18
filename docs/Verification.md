# RoadRelay engineering report

## A. Outcome

The production build replays a 6.5 km NH 16 ride, exchanges local road evidence, evaluates a pressure trend and preserves a synthetic fall handoff while offline. The reviewer can inspect every decision from confirmation through the demo server receipt.

## B. Findings

The target repository was empty. The main design risk was losing the ability to inspect or transfer evidence when the network drops. Keeping decision logic and route geometry in the browser makes warnings, countdowns and the QR independent of server availability after setup. A 50 m segment on one route makes direction explicit for this exercise. Other roads and the opposite carriageway are outside the model.

## C. Implementation

The TypeScript decision engine takes an explicit timestamp. Playback speed affects position only. A fall stores a fresh identifier and timestamp before the check opens. The check and the handoff survive serialisation. The pending case is retained until a matching server receipt arrives. The request is idempotent because the server stores one row per identifier and rejects changed contents. A separate path merges validated hazard files locally. Inspect [the walkthrough and assumptions](../README.md) and [the map source](map.md).

## D. Verification evidence

Local checks on Node 24.22.3 and headless Chromium 156.0.8078.79, Linux. The browser network tests use isolated contexts and test coordinates.

| Verification | Result | Evidence |
| --- | --- | --- |
| Clean dependency install | Passed | `npm ci` installed the locked versions. |
| Lint | Passed | `npm run lint` checked 23 files with Biome. |
| Type checking | Passed | `npx tsc --noEmit` ran in `npm run build`. |
| Production build | Passed | `npm run check` produced the browser assets and content-keyed service worker. Vite printed two nonfatal Lucide client directive notices. |
| Logic | Passed | `npm test` ran 13 engine tests including distinct riders, expiry, reimport, zero-distance rounding, hazard order, pressure, stopping, cancellation and deadline recovery. |
| Server integration | Passed | The same command ran 2 API tests. Ten concurrent copies produced one 201 and nine 200 responses. After reopening the SQLite database, replay returned 200 and conflicting data returned 409. |
| Browser | Passed | `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e` ran 11 tests against the production server. They cover loss of connectivity, reload, cancellation, local file exchange, replay, inspection, repair and map drag accuracy, mobile controls and resizing from 320 to 1440 CSS pixels. |
| Runtime | Passed | With Chromium set offline, reload during the rider check preserved the deadline. A second reload preserved the handoff. Reconnection produced one 201 receipt. An independent QR decoder read the drill warning, location, time, impact and identifier from the captured handoff. |
| Dependency and size checks | Completed | `npm audit --omit=dev` reported zero known issues. The built directory contains about 1.21 MB before packaging. No field latency measurement was made. |
| Live relay | Passed | Three browser contexts, one offline reload, a forwarded report and automatic retry resulted in three votes. Requests excluded phone coordinates. The test inspected a draft URL without sending any SMS. |
| New unit coverage | Passed | Six additional tests cover inverse map projection, segmented replay and braking, transfer integrity and expiry, vote isolation, weather validation and recovery after a provider outage. |
| Field data | Partial | Open-Meteo responded for Bhubaneswar. A direct browser refresh succeeded after the hosted preview server fell back to its saved reading. Browser location tests covered denial, poor accuracy, stale fixes and a fix outside the corridor using synthetic GPS inputs. Hospital points are mapped records only. |

## E. Remaining risks

These tests use synthetic scenarios. They cannot establish crash detection accuracy, stopping performance or lives saved. No physical-device field test, hospital integration or emergency communication took place. The browser needs an initial successful load and storage. A bystander needs physical access to the displayed QR. The manual offline switch pauses uploads and does not change operating-system connectivity.

The server is for private review, with no user authentication or rate limiting. Avoid public deployment or sensitive data. Use one active tab. Browser storage eviction, clock skew and background suspension can affect the exercise. A field design would need a durable background service, calibrated inputs, authenticated reports, consent, a retention policy and a supervised emergency workflow.

## F. Repository quality

The lockfile, browser suite, temporary database restart checks, continuous integration workflow and typed event transitions allow reviewers to reproduce the local checks. The map, fonts and instruments ship locally. Weather uses Open-Meteo when online. The replay needs no third-party service.

## G. Readiness

Ready for hackathon review as a replay and phone-to-phone proof of concept. A real-world pilot requires independent validation and local partner approval.
