# RoadRelay

**Road Safety Hackathon 2027 · Theme 2 · Protecting Two-Wheeler Riders and Pedestrians**

What happens if mobile data drops between a pothole warning and a rider falling? RoadRelay lets a reviewer explore both events on the same 6.5 km stretch of NH 16 in Bhubaneswar, from Baramunda to Vani Vihar. The browser calculates how much room the rider has to stop, predicts a tyre inspection point and keeps a crash location readable offline.

**Simulation only.** All telemetry, rider IDs, hazards, responders and bed availability are synthetic. The demo never calls, messages or dispatches anyone. Never operate it while riding. In a real emergency in India, call [112](https://112.gov.in/).

[One-page idea](docs/RoadRelay-Idea.pdf) · [7-slide pitch](docs/RoadRelay-Pitch.pptx) · [Captioned demo](docs/RoadRelay-Demo.mp4) · [Mobile view](docs/screens/mobile.png) · [Offline handoff](docs/screens/offline.png)

![RoadRelay desktop ride monitor on NH 16](docs/screens/desktop.png)

## Run the complete demo

Use Node.js 24 and npm. No API keys, Condense account, external database or map service are required.

```sh
npm ci
npm run build
npm start
```

Open **http://localhost:3000/** in a recent Chromium browser. Allow storage. Wait for **Offline ready** at the bottom before disconnecting. To use a phone, serve the app at the root of an HTTPS origin. Service workers require a secure context. Opening the HTML directly or over a plain LAN address will not exercise offline mode.

The packaged review ZIP includes a built copy in `dist/`. On a machine with Node 24 you can run that copy without installing anything by running `node server.mjs` from the extracted project root. The Git repository contains the sources and lockfile. Use the build commands above after cloning.

## Two-minute walkthrough

1. Press **Play**. The replay starts 2.81 km into the ride with a pothole 520 m ahead. Switch to 4× or 8×, pause and inspect the route. Select the route label to fit it again.
2. Open **Trip forecast**, switch to wet and compare 48 with 30 km/h. Apply the lower speed and check the log. **Simulate a slow leak** to find the projected 25 psi point. Stop for inspection, repair and resume.
3. Under **Simulate event**, select **Pothole hit**. A moving bump adds a report. In **Hazard desk**, select that report and simulate two more distinct riders. Confirm the warning appears for an approaching rider. For an immediately visible example ahead, use the pending report at 5,950 m. Try marking it cleared.
4. On **Ride monitor**, select **Online → Enable offline mode**. Trigger **Rider fall** and tap **I’m OK**. Try again and wait 12 real seconds. Scan the plain-text QR with a second device or copy the details. The handoff says **Queued offline**.
5. Close the dialog, disable offline mode and open **Event log**. Acknowledgement appears when the local demo server responds. Replay speed does not shorten the rider check. Use the circular arrow next to playback speed to restore the sample ride.

**Test a real outage.** After the first successful load, disable the browser network in DevTools, reload and repeat step 4 without the manual toggle. Reload during the countdown and after the QR appears. Restore connectivity and watch the same record sync. The manual toggle only pauses demo uploads.

## Exchange evidence without a server

In **Hazard desk → Exchange reports**, save a JSON file and move it to a second device by a local file transfer. Import it there. The receiving browser merges distinct evidence, rejects other corridors, skips stale records and ignores exact duplicates. Reimporting is safe. Each file contains synthetic rider numbers, distances, times and hazard types. It excludes crash records. Only import trusted files. Rider numbers are self-asserted and files are unsigned.

For a deterministic check, on the first device add two loose gravel reports at 4,200 m from riders 21 and 22. Export. On the second device add rider 23 at the same position and import the file within 15 minutes. The warning should become confirmed. Devices need reasonably aligned clocks. Clearing is local. An older file can restore reports that were cleared.

## What the calculations mean

| Decision | Rule in this proof of concept |
| --- | --- |
| Road warning | Group by hazard type and 50 m of distance along this route. Three distinct riders in a rolling 15 minutes confirm a report. Expire it one hour after the last corroboration. Only confirmed points ahead affect the forecast. |
| Braking | Round up reaction distance plus braking distance, `1.5v + v²/(2a)`, in metres. Speed is m/s. The demo assumes 4.5 m/s² dry and 2.6 wet. The stronger warning begins five seconds before the modelled braking point. At 48 vs 30 km/h on wet roads the results are 55 vs 26 m. This comparison assumes the new speed is already reached. |
| Tyre | Estimate the slope from three samples spaced 100 m apart. Reject inconsistent readings. A loss of 0.6 psi/100 m from 30.8 psi projects a 25 psi crossing in 967 m. The replay stops at the threshold. Use manufacturer specifications for real tyres. |
| Possible fall | Require a moving start, final speed at most 3 km/h, at least 60° lean and either a 3 g impact or a speed drop of at least 18 km/h. A parked drop is dismissed. A continued upright bump can add hazard evidence without opening a rider check. |
| Handoff | If the rider has not replied by the wall-clock deadline, save the event and render an offline QR. Rank available fictional units and level-2 centres by distance. Estimate travel time as straight-line distance × 1.4 at 30 km/h. No resource is actually reserved. |

These assumptions are illustrative. Distances use one simplified carriageway. They do not account for traffic, slope, grip, weather measurements or individual rider behaviour.

## Implementation and verification

- [Decision engine](src/engine.ts) runs synchronously on local inputs. [Route geometry](src/route.ts) drives both the [map](src/Map.tsx) and the coordinates in the [handoff](src/Panels.tsx).
- [Browser state](src/useRide.ts) stores a single active replay, deadline, local reports, recent log and pending handoffs in localStorage. The [build](scripts/offline.mjs) fingerprints the compiled shell, local fonts, illustration and [map extract](docs/map.md). The [service worker](scripts/worker.js) caches those files and excludes the API.
- [Node server](server.mjs) serves the build and accepts only small, validated synthetic packets at `POST /api/drills`. SQLite uses a primary key per drill. First insert returns 201, identical retry 200, conflicting payload 409. The browser retries pending uploads while open. The server exposes no list of incidents. Set `DATA_DIR`, `PORT` or `HOST` to override the defaults of `.data`, 3000 and loopback.
- Use one tab. A suspended or closed browser cannot execute the check until reopened. Browser storage can be evicted. Reset restores sample data, keeps pending records and retains the most recent 20 acknowledged drills. To wipe a private test, clear site data and remove your local SQLite test database after stopping the server. Never enter real incident data.
- `npm run dev` starts only Vite for UI iteration. Use the production build for offline and server tests.

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The Playwright suite starts a separate production server on port 4199. Set `CHROMIUM_PATH` to use a system browser. [Verification details](docs/Verification.md) cover the offline reload, cancellation, evidence exchange, screen sizes and duplicate uploads. CI runs these checks on pushes and pull requests.

## What needs field testing

This is a review tool. It uses scripted signals and no device sensors, background process or emergency-service links. A supervised study would first compare consented sensor traces against observer-labelled bumps and falls on a closed course. Measure warning lead time, missed falls, false checks per 100 km, time to read the location and records lost after an outage. Include low-end phones, night conditions, regional-language comprehension and rider distraction. Require privacy review, authenticated reports, calibrated sensors and emergency-service agreements before any live use.

## Sources and credits

The supplied Road Safety Hackathon 2027 brief reports that two-wheeler occupants accounted for 46.2% of fatalities in 2024. This motivates the theme. The prototype has no measured impact on crashes or mortality.

This independent implementation combines ideas from Configure 2026 projects [Golden Hour](https://github.com/condense-io/golden-hour) (rider checks), [HazardMesh](https://github.com/condense-io/hazard-mesh) (multi-rider corroboration) and [TripGuard](https://github.com/condense-io/trip-guard) (route-aware forecasting). It adds a local braking comparison, offline evidence exchange and a scannable handoff. Their source code, deployments and benchmark results are not part of RoadRelay.

Map data © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles, ODbL 1.0. See [map provenance](docs/map.md) and [dependency and font licences](public/third-party.txt). The rider illustration was generated for this project. The screenshots and video are captures of the running app.
