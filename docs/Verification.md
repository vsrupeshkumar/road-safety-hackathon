# RoadRelay engineering report

## A. Outcome

Live ride now ranks confirmed hazards by direction and proximity. [The updated benchmarks](Validation.md) and [competition analysis](Competition.md) describe the change, the comparison against simple alternatives and the limitations of the Seattle drive. The offline exercise in **Hazard desk → Compare warnings** uses the production estimator.

A reviewer can now ride the 6.5 km NH 16 simulation from the helmet or three exterior cameras, inspect hazards on the route map, see where braking would need to start in the model and test the same scenario offline. A separate phone screen runs the opt-in GPS and group relay. The replay, map, screenshots and captioned walkthrough use the same app.

## B. Root cause and findings

The original revision, `21af05a`, passed its 21 Node tests and 11 browser tests. The new recovery scenarios failed on that revision. A partially readable ride could still contain unusable records. The startup countdown could expire in memory without being saved. A single permanent rejection held up later uploads. The replay button could erase the scenario at an inspection stop.

The map and phone reviews found overlapping facility links, unchecked GPS failures, an SMS draft that changed with subsequent fixes and an invitation that could reappear after dismissal. The safety model repeatedly rounded the projected tyre distance and could change its conclusion near the end of the route. A partial server receipt could clear a local vote. The new cache initially missed the Live ride fragment during offline reload. The three-browser test caught this, and a second test now exercises a URL with both a query and a fragment.

## C. Implementation

- [Brake practice](../src/Practice.tsx) uses a separate clock, a variable cue and a 42 m crossing. Each [stop](../src/practice.ts) uses input time, initial speed and the deceleration from the forecast. The interactive exercise replaces the forecast’s default 1.5-second reaction interval. The [overhead view](../src/scene/review.ts) keeps the two stops in world metres. The numerical difference uses the displayed distances to avoid tenths-of-a-metre rounding discrepancies.
- [Helmet camera](../src/scene/cockpit.ts) shares one small rear view between the two mirrors. Reduced motion holds the road still during practice. If the approach cannot sustain a smooth frame rate the road holds at the cue, leaving the input control responsive.

- [Hazard review](../src/HazardDesk.tsx) uses the same filtered observations for its map pins and report list. Offset markers retain a leader back to their source. The replay shortcut computes the warning position using the current speed and road surface.
- [Stopping comparison](../src/BrakeTest.tsx) runs both bikes on one timeline. Opening the forecast pauses the ride. Changing the target only previews it until the user applies it. Both lanes use constant speed during the 1.5-second reaction followed by constant deceleration until each vehicle stops. The display rounds stopping distances up to whole metres.
- The [navigation dock](../src/Dock.tsx) keeps the same hit targets as its icons move. The [film](../src/RideStory.tsx) reuses those icons and renders a separate 48 km/h tracking shot from the local street model. Seeking moves only the film clock. The on-screen distance in that shot is illustrative.
- [Ride monitor](../src/RoadStage.tsx) draws the original motorcycle and street locally with [instanced geometry](../src/scene/model.ts). It loads the renderer on demand. Live GPS stays on the [map](../src/Map.tsx). WebGL failure preserves the active ride on that map.
- [Safety engine](../src/engine.ts) calculates one inspection point and uses a consistent warning threshold. The map, advisory, event log and 3D stopping line use the same ride state. The renderer adds no measured road or vehicle data.
- [Ride restoration](../src/rideStorage.ts) checks individual records. [Demo uploads](../src/useHandoffs.ts) verify receipts, back off on temporary failures and leave rejected drills available for manual retry. The browser and server share one [drill validator](../src/drill.mjs).
- [Phone controls](../src/Live.tsx) capture one expiring location per draft. [Group delivery](../src/relay.ts) validates the returned evidence. The [database](../scripts/relay.mjs) remembers the first observation time, so retrying a fast phone's vote cannot extend its lifetime.
- [Offline installation](../scripts/worker.js) uses asset hashes, recovers missing files and waits for existing tabs before changing versions. The offline pack excludes API data and submission downloads.

## D. Verification evidence

The browser tests include the route inset, a 320-pixel hazard map, event search, opening a report in 3D and scrubbing the offline brake test.

Local Linux checks used Node 24.22.3 and Chromium 156.0.8078.79. The production tests used isolated browser sessions and a separate SQLite test directory.

| Verification | Result | Evidence |
| --- | --- | --- |
| Clean installation | Passed | `npm ci --no-audit --no-fund` installed 44 packages in a separate copy. |
| Build | Passed | `npm run check` compiled the production site and generated the service worker. Two nonfatal Lucide client directive notices remain. |
| Type checking | Passed | `tsc --noEmit` checked the app, Playwright tests and build configurations. |
| Linting | Passed | `npm run lint` checked 74 files with Biome. |
| Unit tests | Passed | `npm test` passed 67 total Node checks. These include 18 direction and prioritization tests, 13 engine tests, 3 braking tests, 3 practice tests, 10 additional safety cases, 3 recovery tests and 6 relay and data checks. |
| Integration tests | Passed | The other 11 Node tests include SQLite restart, concurrent duplicates, a busy writer, provider outages, validation of UTF-8 requests and graceful CLI shutdown. |
| End-to-end tests | Passed 42 of 42 | `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e` covered a transient GPS failure during offline use, time-limited recovery, the offline direction walkthrough, GPS ranking after an offline reload, offline keyboard braking, early and missed taps, graphics fallback, film playback without data, keyboard focus, dock spacing, offline camera changes, two-tab upgrades, storage damage, rejected and mismatched receipts, inspection and repair, GPS errors, three-phone delivery, expiry and responsive layouts. |
| Runtime verification | Passed | At the same 106 m hazard gap and 48 km/h, the scene displayed 66 m to the modelled braking point on dry pavement and 51 m on wet pavement. The browser test also disabled connectivity, reloaded and moved between 3D and map views at the same distance. |
| Dependency and size checks | Completed | `npm audit --omit=dev` reported zero known production dependency issues. The build is about 1.87 MB before submission materials. The shared Three.js, street, profile and rider bundles total about 148 kB with gzip. No physical-device performance benchmark was run. |
| Submission media | Passed | `ffprobe` measured a 16-second film and a 105.04-second captioned walkthrough in H.264. Eight updated slides passed package and layout validation. The 12-image [gallery](screens/index.html) uses production Chromium captures. Desktop images measure 1440 × 900. Phone captures use a 390 × 844 CSS viewport at 2× pixel density. A scripted input triggered the recorded results. The captioned video and pitch cover the earlier replay and group relay workflows. |

The latest GPS benchmarks replay the four public NH 16 data batches. Seven new tests check bounded position correction, stale and noisy fixes, gaps, contradictory motion, causal decisions and the timing of all seven original reversal windows. The six original simulation seeds and the Seattle comparison also ran. See the [results and limitations](Validation.md).

## E. Remaining risks

The city scene is illustrative and repeats scenery. The map is a simplified one-direction extract. No result establishes crash recognition accuracy, an appropriate stopping speed, road condition, hospital availability or lives saved. A suspended browser cannot process a deadline until it resumes. Clock changes, storage eviction and unavailable graphics hardware can affect demonstrations. Use one active tab per phone for group reporting.

The browser exercises used test coordinates and network isolation. No physical phones, carrier failover, SMS delivery or emergency-service links were tested. The private demonstration server has no account authentication. Group members must be trusted. Never enter real incident details or handle the app while riding.

## F. Repository quality improvements

The lockfile, shared checks, isolated SQLite fixtures, browser tests for damaged state and cache upgrades, and stricter TypeScript coverage make the checks reproducible from the [README](../README.md). The existing CI workflow runs the Node and browser suites when the repository is published.

## G. Contribution and product readiness

Ready for private hackathon review as a proof of concept. A public pilot still needs physical-device validation, calibrated inputs, privacy and retention review, authenticated participation and supervised work with local partners.

## H. Crossing Check and spoken warnings (26 December 2026)

| Check | Result |
| --- | --- |
| Node tests | 310 passed |
| Browser tests, production build, Chromium | 97 passed, in two parallel parts |
| 21 crossing cases (`npm run crossing`) | All as recorded |
| Trial 2 (`npm run crossing:trial`) | Gates 1 and 2 pass. Gate 3, the improvement, **fails** |
| Trial 3, two people per record (`npm run crossing:looks`) | Two of four gates pass. The old limit and "warnings kept" **fail** |
| Spoken warnings, 10,000 simulated rides (`npm run voice`) | 9,720 in time, 274 silent, 19 with a line after passing |
| Two independent code reviews | Found defects in the policy, the storage and the baseline. Fixed, and tested again with new seeds. The two-person check and the spoken warnings came later and were not reviewed by them |
| Security scan with HawkScan | **Not run.** No API key |
| A real phone in flight mode, a road test, a partner | **Not done** |

Every claim with its command: [Claims.md](Claims.md).
