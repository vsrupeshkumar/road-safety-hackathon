# RoadRelay

**Road Safety Hackathon 2027 · Theme 2 · Protecting Two-Wheeler Riders and Pedestrians**

A rider with no data can still get a pothole report to the group. Another rider carries it over a different mobile network. When the original phone reconnects, the server counts the observation once. The pilot covers the 6.5 km stretch of NH 16 from Baramunda to Vani Vihar in Bhubaneswar, Odisha.

**Live ride** accepts optional phone GPS and reports from a private group. **Ride monitor**, **Hazard desk** and **Event log** run a separate simulation with fictional telemetry, hazards, response units and hospital capacity. Never operate the app while riding. No emergency service is connected. In India, call [112](https://112.gov.in/) in a real emergency.

[16-second film](docs/RoadRelay-Film.mp4) · [One-page idea](docs/RoadRelay-Idea.pdf) · [8-slide pitch](docs/RoadRelay-Pitch.pptx) · [Captioned demo](docs/RoadRelay-Demo.mp4) · [Brake test](docs/screens/braking.png) · [Mobile comparison](docs/screens/brakingPhone.png) · [Hazard desk](docs/screens/hazards.png) · [Live ride](docs/screens/live.png) · [Braking point](docs/screens/approach.png) · [Night mode](docs/screens/night.png) · [Mobile view](docs/screens/mobile.png) · [Offline handoff](docs/screens/offline.png)

![RoadRelay desktop ride monitor on NH 16](docs/screens/desktop.png)

## The landing page and its small tools

Open `/` for a page that explains the project and runs on the same engine as the demo. It holds three small tools:

- **Safest action.** `advise()` compares your speed and the next confirmed hazard. It says to hold your speed, or to slow to the highest whole km/h that still stops inside the gap (`safeSpeed()`).
- **Stopping-distance calculator.** Move the speed and distance sliders and switch between dry and wet. It uses the same `stopping()` function as the warnings.
- **Hazard confidence.** Each hazard shows how many of the three needed riders have reported it and how long ago the last report came.

Links: `#ride`, `#hazards`, `#events` and `#live` open those screens. The ride monitor opens on the flat route map. The 3D scene opens from the **3D ride** tab or with `?view=3d`.

## Ideas borrowed from Y Combinator road-safety startups

I looked at what YC-backed companies solve for drivers in the US and kept the parts that fit Indian two-wheeler riding. Only the public company descriptions on ycombinator.com were read; nothing was copied.

| YC problem (source) | What it does there | What RoadRelay does with it |
| --- | --- | --- |
| Weel (YC S24): a free phone app with navigation and a built-in dashcam that keeps trip evidence for incidents | The phone becomes the black box | **Evidence pack.** One JSON file with ride position, confirmed hazards, handoffs and the last 12 events, plus a SHA-256 digest. No video, so it works on a low-end phone with no storage cost. |
| Flai (YC S25): AI voice assistants that answer calls hands-free | Voice instead of a screen | **Voice calls.** At 400, 200 and 100 m the app speaks the hazard in English, Hindi or Odia while the replay runs. Each point speaks once. A rider's hands stay on the bars. |
| Driving safety scores (the Tesla Safety Score idea) | One number that changes behaviour | **Trip score.** Starts at 100 and loses up to 20 points for each hazard passed faster than 30 km/h. It updates as the replay passes hazards, with the cause listed. |

Where to find it: open **Event log** (`#events`). Turn on **Voice on**, press play on the Ride monitor, and come back.

![Event log with voice, score and evidence pack](docs/screens/feature-copilot.png)

*The score is 91 because the replay passed a pothole at 48 km/h (−9). The last spoken call and the evidence digest are live values from that run.*

![Ride monitor while a voice call is spoken](docs/screens/feature-voice-ride.png)

![Co-pilot cards on a 390 px phone](docs/screens/feature-copilot-mobile.png)

How each part is checked:

- `tests/copilot.test.mjs` covers the phrases in three languages, once-per-call-point logic, the score maths and a deterministic digest.
- `tests/copilot.spec.ts` stubs the browser speech API, plays the replay, waits for a spoken "Pothole ahead, N metres", then builds and downloads the pack.

Honest limits:

- Voices come from the device. Some phones have no Odia voice, and the text still shows on screen.
- The score formula is my own illustration. It is not validated, is not Tesla's formula and must not be used for insurance.
- The pack has no video. The digest only shows the file was not edited after it was built, not that the events really happened.
- Telemetry is simulated until the field tests listed below are done.

## Check which warning comes first

Open **Hazard desk → Compare warnings** while parked. Try **U-turn**, **GPS lost** and **GPS back**. The offline exercise uses the same direction estimator as Live ride. Directional priorities pause after five seconds without a fresh fix. Up to ten seconds after the last fix, a clear displacement consistent with earlier motion can restore a warning immediately. Contradictory fixes require new evidence. No continuous location history is sent to the group.

[Who would deploy it and what is missing](docs/Deployment.md) · [Chance of winning, estimated honestly](docs/Assessment.md) · [Current results and limitations](docs/Validation.md) · [NH 16 replay](docs/india.csv) · [Six simulated runs](docs/benchmark.csv) · [2026 competition research](docs/Competition.md)

Run `python3 scripts/rerun.py` with Python 3.10+ and Node 22.14+ to repeat the six original seeds, their controls, all four Indian GPS batches, the seven reversal delays and the combined noise and outage test offline. Results go to `.data/results`. For the optional Seattle comparison pass the Microsoft data directory described in the [research report](docs/Competition.md).

Across 144,000 simulated decisions, accuracy reached 99.11% and recall reached 98.05%. With simulated noisy GPS, recall rose from 91.51% to 95.88%. On public Bhubaneswar GPS tracks with simulated hazards and an assumed 10 m accuracy, the first reading after an inserted seven-second gap scored 95.92% accuracy and 96.59% recall. The original unmodified tracks scored 96.53% and 96.05%. The additional batch scored 94.06% and 94.03%.

All seven reversal windows still pointed the wrong way at the exact boundary. Each showed two consecutive correct directions within five seconds. These labels depend on future GPS movement. They cannot verify physical U-turns or crashes. See [per-window timings](docs/reversals.json) and [limitations](docs/Validation.md#the-seven-reversals).

## Practise at a crossing

**Brake practice** opens a separate exercise while the main ride stays paused. Use it while stationary. Choose 30, 40 or 48 km/h and either dry or wet pavement. Select **Start practice**, then tap **Brake** or press **Space** when **Brake now** appears. The cue comes after a variable delay. A premature tap and an unanswered cue have separate retry screens.

The crossing is 42 m away at the cue. The browser measures the interval to input. The model adds the distance travelled during that time to the braking distance at constant deceleration. An overhead camera places both stops on the same road. The second bike uses the same reaction time and surface. The exercise never submits a report or contacts emergency services.

[View the 12 screenshots](docs/screens/index.html) · [Helmet camera](docs/screens/helmet.png) · [Phone setup](docs/screens/phonePractice.png) · [Phone result](docs/screens/phoneResult.png)

![Practice result comparing travel at 48 km/h and 30 km/h after the same cue](docs/screens/result.png)

With WebGL unavailable, select **Simulate event → Practise at a crossing** from the map to use text mode. Reduced motion holds the approach still and skips the moving stop. Backgrounding the tab during an attempt returns it to setup. Device timing and rendering delays affect the measured interval. Use the model for education only.

## Try the brake test

1. With the sample ride paused, select **Trip forecast** and choose **Wet road**. Both motorcycles are approaching the same point. The upper lane shows the current speed. Set a lower comparison speed with the slider.
2. Select **Run test**. Pause or drag the timeline. At 1.5 seconds a rider travelling at 48 km/h has already covered 20 m. Both bikes start braking at the same time.
3. At 48 and 30 km/h the wet model displays 55 m and 26 m respectively. Select **Simulate 30 km/h** to change the replay speed. Closing the forecast without applying the new speed preserves the original speed. The chosen surface stays in effect.
4. Open **Hazards**. Pick a confirmed map pin or list entry, then **Review approach in 3D**. This jumps the paused simulation back or forward to that warning. Complete any tyre inspection first. **Events** lets you search titles and details. Exported event data respects the search and category filters. The accompanying hazard and handoff records remain complete.

The coloured lines represent the reaction and braking distances. The bike icons are enlarged for legibility. These calculations illustrate a model and cannot determine whether a particular manoeuvre is safe.

## Run the complete demo

Use Node.js 24 and npm. No API keys, Condense account, external database or map service are required.

```sh
npm ci
npm run build
npm start
```

Open **http://localhost:3000/** in a recent Chromium browser. Allow storage. Wait for **Offline ready** at the bottom before disconnecting. If updating a previously installed copy, close all RoadRelay tabs and reopen the site to activate the new offline pack. To use a phone, serve the app at the root of an HTTPS origin. Service workers require a secure context. Opening the HTML directly or over a plain LAN address will not exercise offline mode.

The packaged review ZIP includes a built copy in `dist/`. On a machine with Node 24 you can run that copy without installing anything by running `node server.mjs` from the extracted project root. The Git repository contains the sources and lockfile. Use the build commands above after cloning.

## Test two mobile networks

1. While parked, open the **same HTTPS site** on both phones. Use separate browser profiles. Mobile data or Wi-Fi works on either phone. Allow one load online and wait for **Offline ready**. A private preview requires access for each viewer. The local server can also be exercised with isolated Chromium contexts using the tests below.
2. Select **Live GPS → Create group**. The second phone can scan the QR or use **Join group** and paste the invite. The link grants read and write access. Share it only with trusted participants.
3. Select **Start GPS**. The page displays coordinates, reported accuracy, fix age and speed when supplied. Leave the page or select **Stop GPS** to end the watch. Reports require a fix under 30 seconds old with accuracy of 50 m or better and within 80 m of the sampled road. Detected speeds above 1 m/s block reporting. A missing speed cannot establish that the rider has stopped. Detected positions can match parallel roads. Off the route, GPS sharing still works.
4. Disconnect the first phone from data. Use **Report at my location** and choose a hazard. Open **Forward offline report** and choose the queued report. Present the text QR or open the SMS draft. For SMS, select a recipient and, on supported phones, a SIM in the native app. Check that the code was populated and send manually. A phone may charge for SMS. With no service, scan the QR and copy its text.
5. On the connected phone choose **Receive report**, paste the RR1 code, review it and press **Relay to group**. Reconnect the first phone. One original vote should remain. The second and third riders may independently report the same hazard. Three browser profiles reporting the same 50 m segment and type within 15 minutes trigger a warning. Reports cover both directions. With a recent GPS trend, Live ride prioritizes confirmed reports ahead within 500 m. If direction is uncertain, the nearest report within 500 m is labelled by proximity only. Group observations are unverified.
6. To exercise these steps away from Odisha, run the included browser tests. They supply a test fix near Nayapalli (20.28775, 85.81232) and use actual network isolation and SQLite. No real-world hazard or SMS is submitted.

**Separate location handoff.** With a fresh fix, **Share location by SMS or QR** opens a voluntary exact-coordinate handoff with accuracy and time. Review it first. The app never sends a message automatically. Browser network estimates can also reflect Wi-Fi. They cannot identify a carrier, read SIM slots or switch SIMs.

### Data sources and privacy

- The [phone view](src/Live.tsx) projects location locally. Group uploads contain a random room key, group-specific pseudonym, segment, type and time. The [relay](scripts/relay.mjs) hashes room and pseudonym before storing a vote in SQLite. Votes expire 15 minutes after the earlier of first receipt and the phone timestamp. A phone up to 30 seconds fast can leave a deduplication row for those extra seconds. Cleanup runs on startup, during writes and every minute. Group reads return aggregate counts and times. A server operator can observe source IP addresses. Use one active tab per profile.
- [SMS and QR transfer](src/transfer.ts) uses an ASCII code with a truncated HMAC-SHA256 tag keyed by the group invite. This checks the group and detects changed codes. Any member can generate codes. A profile is only a proxy for a rider. Reinstalling or clearing storage can create another identity. Keep the original report queued until acknowledged. The receiving phone submits the original pseudonym so retries cannot add a vote. An active tab retries every five seconds and prunes expired observations. Leaving removes the local group, cached results and pending votes. The local random seed stays to prevent duplicate voting after rejoining.
- The city weather button shows [Open-Meteo](https://open-meteo.com/) model estimates ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The Node server requests a fixed Bhubaneswar grid point (20.29, 85.82), caches for ten minutes and never forwards phone coordinates. The last successful reading survives server restarts in SQLite. Stale or offline readings show **Saved**. **Refresh from Open-Meteo** contacts the provider directly from this browser using the same fixed city coordinates. If unavailable, the replay remains usable. Weather does not establish road grip.
- **Hospitals** displays ten [OpenStreetMap points](docs/map.md) from a December 2026 extract. Distances are straight-line estimates. An external link opens the facility in OpenStreetMap. There is no bed, trauma capability, dispatch or live status feed.

## Controls

The dock stays at the bottom. **Ride** opens the simulation, **Hazards** shows the reports behind each warning and **Events** opens the log. Choose **Live GPS** for the separate phone view. The live screenshots and captioned demo use test coordinates in Bhubaneswar.

**Play film** opens a 16-second introduction. Drag the timeline to inspect a frame or use Escape to return to the dock. Opening the film pauses a running simulation and leaves the distance unchanged. Reduced-motion mode starts the film paused. The app renders it locally without audio, including offline. The downloadable MP4 includes music.

**3D ride** opens a motorcycle replay. Use the camera button to cycle through the helmet view and three external angles. The adjacent sun or rain control switches the simulated surface, independently of weather reports. The small map on wider screens opens the full route. Only confirmed warnings ahead appear on the small map. Within 150 m of a confirmed hazard, the orange line on the road marks the modelled point where stopping distance equals the remaining gap. Select the warning to inspect its evidence. Change the surface in **Trip forecast** to see the line move. A negative margin means the model predicts a shortfall. The illustration uses repeating scenery and simulated vehicles. The buildings, lane markings and direction board do not reproduce a surveyed road.

**Route** switches to the [local NH 16 map](docs/map.md) at the same replay position. Use **Hospitals** to see the ten mapped sites. Switch back with **3D ride**. If WebGL 2 is unavailable the replay continues on the map. **Live ride** uses the map throughout. **Recent events** shows the latest decisions. **Road ahead** lists upcoming hazards and lets you jump to an approach. Use the moon or sun to change the theme. The dial, lean and impact traces are replay signals. They never appear as phone sensor readings on the Live ride screen.

## Replay walkthrough

1. Press **Play**. The replay starts 2.81 km into the ride with a pothole 520 m ahead. Switch to 4× or 8×, pause and inspect the route. Drag the timeline or jump to a hazard. Select **Fit route** to reset a zoomed map. In **Rider view**, switch the replay prompts and rider check between English, Hindi and Odia.
2. Open **Trip forecast**, switch to wet and compare 48 with 30 km/h. Apply the lower speed and check the log. **Simulate a slow leak** to find the projected 25 psi point. Stop for inspection, repair and resume.
3. Under **Simulate event**, select **Pothole hit**. A moving bump adds a report. In **Hazards**, select that report and simulate two more distinct riders. Confirm the warning appears for an approaching rider. For an immediately visible example ahead, use the pending report at 5,950 m. Try marking it cleared.
4. On **Ride**, select **Online → Enable offline mode**. Trigger **Rider fall** and tap **I’m OK**. Try again and wait 12 real seconds. Scan the plain-text QR with a second device or copy the details. The handoff says **Queued offline**.
5. Close the dialog, disable offline mode and open **Events**. Acknowledgement appears when the local demo server responds. Replay speed does not shorten the rider check. Use the circular arrow next to playback speed to restore the sample ride.

**Test a real outage.** After the first successful load, disable the browser network in DevTools, reload and repeat step 4 without the manual toggle. Reload during the countdown and after the QR appears. Restore connectivity and watch the same record sync. The manual toggle pauses drill uploads, group sync and weather updates.

## Exchange evidence without a server

In **Hazards → Exchange reports**, save a JSON file and move it to a second device by a local file transfer. Import it there. The receiving browser merges distinct evidence, rejects other corridors, skips stale records and ignores exact duplicates. Reimporting is safe. Each file contains synthetic rider numbers, distances, times and hazard types. It excludes crash records. Only import trusted files. Rider numbers are self-asserted and files are unsigned.

For a deterministic check, on the first device add two loose gravel reports at 4,200 m from riders 21 and 22. Export. On the second device add rider 23 at the same position and import the file within 15 minutes. The warning should become confirmed. Devices need reasonably aligned clocks. Clearing is local. An older file can restore reports that were cleared.

## What the replay calculations mean

| Decision | Rule in this proof of concept |
| --- | --- |
| Road warning | Group by hazard type and 50 m of distance along this route. Three distinct riders in a rolling 15 minutes confirm a report. Expire it one hour after the last corroboration. Only confirmed points ahead affect the forecast. |
| Braking | Round the available gap down to whole metres and round up reaction distance plus braking distance, `1.5v + v²/(2a)`, in metres. Speed is m/s. The demo assumes 4.5 m/s² dry and 2.6 wet. The stronger warning begins five seconds before the modelled braking point. At 48 vs 30 km/h on wet roads the results are 55 vs 26 m. This comparison assumes the new speed is already reached. |
| Tyre | Estimate the slope from three samples spaced 100 m apart. Reject inconsistent readings. A loss of 0.6 psi/100 m from 30.8 psi projects a 25 psi crossing in 967 m. The replay stops at the threshold. Use manufacturer specifications for real tyres. |
| Possible fall | Require a moving start, final speed at most 3 km/h, at least 60° lean and either a 3 g impact or a speed drop of at least 18 km/h. A parked drop is dismissed. A continued upright bump can add hazard evidence without opening a rider check. |
| Handoff | If the rider has not replied by the wall-clock deadline, save the event and render an offline QR. Rank available fictional units and level-2 centres by distance. Estimate travel time as straight-line distance × 1.4 at 30 km/h. No resource is actually reserved. |

These assumptions are illustrative. Distances use one simplified carriageway. They do not account for traffic, slope, grip, weather measurements or individual rider behaviour.

## Implementation and verification

- [Decision engine](src/engine.ts) runs synchronously on local inputs. [Route geometry](src/route.ts) drives both the [map](src/Map.tsx) and the coordinates in the [handoff](src/Panels.tsx).
- [Browser state](src/useRide.ts) stores a single active replay, deadline, local reports, recent log and pending handoffs in localStorage. The [build](scripts/offline.mjs) fingerprints the compiled shell, local fonts and [map extract](docs/map.md). The [service worker](scripts/worker.js) checks the integrity of the offline pack during installation and checks for missing files before showing **Offline ready**. It also caches the 3D code. API responses and submission downloads stay outside this pack. A pending update activates after all tabs for the app close.
- [Brake comparison](src/BrakeTest.tsx) evaluates the same motion model for two starting speeds on a shared clock. It renders a side view from the local rider geometry once, with a vector fallback. The [wet pavement](src/scene/wetRoad.ts) uses one low-resolution reflection of the street, enabled only for the wet simulation.
- [3D replay](src/RoadStage.tsx) uses [Three.js](https://threejs.org/), instanced geometry, local canvas textures and an on-demand renderer. It shares distance, speed, surface and hazard data with the decision engine. The renderer drops to a lower resolution during motion on large screens. The operating system’s reduced-motion preference turns off frame interpolation.
- [Node server](server.mjs) serves the build and accepts only small, validated synthetic packets at `POST /api/drills`. SQLite uses a primary key per drill. First insert returns 201, identical retry 200, conflicting payload 409. Temporary failures back off from 8 to 60 seconds per record while the tab stays open. Rejected records remain on the device. Choose **Review sync → Retry pending handoffs** to retry them. Other uploads can proceed. The server exposes no list of incidents. Set `DATA_DIR`, `PORT` or `HOST` to override the defaults of `.data`, 3000 and loopback.
- Use one tab. A suspended or closed browser cannot execute the check until reopened. Browser storage can be evicted. Reset restores sample data, keeps pending records and retains the most recent 20 acknowledged drills. To wipe a private test, clear site data and remove your local SQLite test database after stopping the server. Never enter real incident data.
- `GET /api/health` returns `{"ok":true}` after a database read, for an operator's uptime probe. See [deployment notes](docs/Deployment.md).
- `npm run dev` starts only Vite for UI iteration. Use the production build for offline and server tests.

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

The Playwright suite starts a separate production server on port 4199. Set `CHROMIUM_PATH` to use a system browser. [Verification details](docs/Verification.md) cover the offline reload, cancellation, evidence exchange, screen sizes and duplicate uploads. CI runs these checks on pushes and pull requests.

## What needs field testing

The phone view uses geolocation. The crash and tyre exercises use scripted signals. There is no background process or emergency-service link. A supervised study would first compare consented sensor traces against observer-labelled bumps and falls on a closed course. Measure warning lead time, missed falls, false checks per 100 km, time to read the location and records lost after an outage. Include low-end phones, night conditions, regional-language comprehension and rider distraction. Require privacy review, authenticated reports, calibrated sensors and emergency-service agreements before any live use.

## Sources and credits

The supplied Road Safety Hackathon 2027 brief reports that two-wheeler occupants accounted for 46.2% of fatalities in 2024. This motivates the theme. The prototype has no measured impact on crashes or mortality.

This independent implementation combines ideas from Configure 2026 projects [Golden Hour](https://github.com/condense-io/golden-hour) (rider checks), [HazardMesh](https://github.com/condense-io/hazard-mesh) (multi-rider corroboration) and [TripGuard](https://github.com/condense-io/trip-guard) (route-aware forecasting). It adds a local braking comparison, offline evidence exchange and a scannable handoff. Their source code, deployments and benchmark results are not part of RoadRelay.

Map data © OpenStreetMap contributors via OpenFreeMap and OpenMapTiles, ODbL 1.0. See [map provenance](docs/map.md) and [dependency and font licences](public/third-party.txt). The screenshots and captioned demo are browser captures. The app draws the 3D scene locally from original geometry. No reference clips are embedded.
