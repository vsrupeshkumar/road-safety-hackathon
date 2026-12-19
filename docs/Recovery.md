> Archived results for revision `8ff483b`. See the [current GPS benchmarks](Validation.md).

# Does the next warning survive a U-turn or a GPS gap?

**RoadRelay · NH 16, Bhubaneswar · 19 December 2026**

On the original 24,000 cases, recall rose from **64.64% to 97.26%** and decision accuracy from **85.19% to 98.76%**. RoadRelay now selects the correct hazard in 9,726 of 10,000 opportunities. It previously selected 6,464. The same input generator, route, scoring rules and report layouts were used.

On **recorded Bhubaneswar GPS movement with simulated hazards**, the pooled result was **96.55% accuracy and 96.05% recall** at an assumed 10 m accuracy. When we deliberately removed GPS readings from these tracks, recall on the first fix back fell to **93.31%**. This prototype has no verified crash, rider or physical U-turn labels.

## What changed

- **Turn detection.** Live ride compares two recent fixes with the incoming trend. It estimates where the rider turned and fits the outgoing motion using the actual time intervals. A surprising single jump can suspend the old direction. Stronger evidence is required to reverse it.
- **Short outages.** A receiver error hides the current position and warning immediately. After five seconds without a new fix, directional warnings pause. The phone can use a recent location history for up to ten seconds after the last fix. It needs a fresh reading and corroborating travel before restoring a warning. Contradictions and long gaps require new evidence.
- **Stopped traffic.** A slowing movement check reduces lingering alerts. Several consistent increments can detect a restart without waiting for earlier stationary fixes to disappear. Parked reporting retains its 30-second expiry. A delayed fix shows its age and asks the rider to confirm they are still parked in the same segment. An explicit location error disables reporting.
- **Privacy.** The estimator holds at most 17 points in memory. Ordinarily they span eight seconds, briefly up to fourteen while recovering. Stopping GPS, invalid readings and permission loss clear the history. The public test traces are separate from the live app.

Try **Hazard desk → Compare warnings** while parked. Choose **U-turn**, then **GPS lost** and **GPS back**. These offline examples use the production direction code.

![The desktop simulation prioritizes the pothole after turning.](screens/turn.png)

![The phone simulation restores the crossing warning after a fresh fix.](screens/restored.png)

## Six original benchmark runs

The 144,000 decisions comprise six seeds of 24,000 each. Each row below pools 24,000 cases. Exactly half of each moving group has a confirmed report ahead. The other layouts include a passed report or no report. The stop group has no positive target.

| Scenario | Old accuracy | New accuracy | Old recall | New recall | Correct ahead |
|:--|--:|--:|--:|--:|--:|
| Ordinary movement | 99.81% | 99.68% | 99.62% | 99.40% | 11,928 / 12,000 |
| Noisy GPS | 85.36% | 95.57% | 70.72% | 91.51% | 10,981 / 12,000 |
| Penultimate spike | 99.71% | 99.87% | 99.42% | 99.73% | 11,968 / 12,000 |
| First fix after seven seconds | 50.00% | 99.88% | 0.00% | 99.77% | 11,972 / 12,000 |
| Stopped | 100.00% | 99.95% | — | — | No target |
| Two seconds after reversal | 75.92% | 97.47% | 52.61% | 95.48% | 11,458 / 12,000 |
| **All decisions** | **85.13%** | **98.74%** | **64.47%** | **97.18%** | **58,307 / 60,000** |

The new estimator missed 1,693 opportunities and issued 251 wrong priorities, including 12 while stationary. Accuracy ranged from 98.61% to 98.80% and recall from 96.90% to 97.44% across the six runs. These cases overlap in design and do not describe the prevalence of hazards in traffic.

**Scoring.** Accuracy rewards the exact expected hazard or a correct decision to issue none. Recall divides correct ahead warnings by all opportunities. Precision divides correct warnings by all issued directional priorities. F1 is the harmonic mean of precision and recall. Uncertainty counts as a miss when a hazard is expected. The simulation assumes supplied, confirmed reports. It does not measure how many real road hazards riders discover.

**Controls.** All 336 historical rows matched the previous raw counts. The prior code from revision 4cc072b remains in the benchmark so a change to live filtering cannot alter control inputs. The synthetic U-turn is an abrupt sign change after six seconds at constant speed. The gap removes six one-second positions before the first returning fix. The noisy case assumes 32 m accuracy and adds approximately 16 m standard deviation per coordinate axis. Actual turns involve slowing, leaning and changing lanes.

| Method over all six seeds | Accuracy | Recall | Precision | F1 |
|:--|--:|--:|--:|--:|
| Nearest report | 56.32% | 75.17% | 41.76% | 53.70% |
| 45° cone with phone course | 68.91% | 39.03% | 60.99% | 47.60% |
| Two consecutive fixes | 71.89% | 51.44% | 60.98% | 55.81% |
| Eight-second displacement | 76.91% | 59.54% | 70.44% | 64.53% |
| Least squares | 76.92% | 59.59% | 70.44% | 64.56% |
| Least squares with prior checks | 85.15% | 64.52% | 99.53% | 78.29% |
| Previous RoadRelay | 85.13% | 64.47% | 99.53% | 78.26% |
| **Updated RoadRelay** | **98.74%** | **97.18%** | **99.57%** | **98.36%** |
| Cone with perfect simulated course and stop state | 100% | 100% | 100% | 100% |

The ideal row has extra information. The two cone rows reproduce a published geometric rule only. They cannot rank competing systems end to end.

## Real GPS movement in Odisha

We used public GPS tracks from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), projected onto the Baramunda–Vani Vihar corridor. Of 100,000 timed observations in the bounding box, 29,094 were within 80 m of the centreline. Removing 1,110 exact duplicates left **27,984 fixes** in 183 segments. The source lacks vehicle class, receiver accuracy and hazard ground truth. The replay assumes 10 m accuracy and tests sensitivity at 5 m and 25 m.

Only the scorer looks forward. It checks whether recorded progress over the next five consecutive one-second intervals reaches at least 15 m in either direction, or every subsequent point stays within 3 m for a stationary label. The scorer excluded 4,637 fixes with incomplete future intervals and 3,179 ambiguous windows. The remaining **20,168 windows** include 14,591 positive opportunities. Simulated confirmed 50 m segment centres about 150 m on either side test whether the app picks the right side. At route ends only valid centres are available. A stopped case expects no directional warning.

| Recorded movement | Scored windows | Accuracy | Recall | Precision |
|:--|--:|--:|--:|--:|
| Initial pages 0–9 | 10,602 | 96.86% | 96.29% | 99.26% |
| Development pages 10–14 | 3,923 | 95.05% | 94.52% | 98.34% |
| Later pages 15–19 | 5,643 | 97.02% | 96.63% | 99.19% |
| Pooled previous | 20,168 | 93.56% | 92.37% | 98.60% |
| **Pooled updated** | **20,168** | **96.55%** | **96.05%** | **99.07%** |
| Inserted seven-second gaps | 16,501 | 94.19% | 93.31% | 98.41% |
| Observed gaps over five through ten seconds | 11 | 90.91% | 85.71% | 100% |

The middle batch initially scored 92.28% accuracy and 92.31% recall. We used it to improve stop and restart handling. The last batch was kept separate for that check. It scored 97.04% and 96.63% before the final time-weighted turn adjustment. The table reports the rerun after that adjustment. Consecutive API pages can contain pieces of one journey. Overlapping windows and development use prevent a claim of independent field validation.

### Where it still fails

- **Loss of GPS.** Removing six intervening observations tests the first fix after seven seconds. The previous estimator recovered 0 of 11,772 positive opportunities on those Indian windows. The new one recovered 10,984. On the 11 natural gaps there were just seven positive opportunities and six correct warnings. The app makes no directional prediction while the signal is absent.
- **Actual reversals remain unverified.** In seven windows the signed displacement over the previous five seconds opposed the displacement over the next five seconds, with at least 15 m in both. The app got zero of seven at that boundary, gave the old direction six times and withheld once. This asks it to anticipate future motion from the approach. Only one example also met the two-second follow-up criteria, and the app missed it. These overlapping windows may be GPS jitter or service-road movements. None is a verified physical U-turn. The 95.48% turn recall belongs exclusively to the simulated test.
- **Trade-offs.** Indian moving windows with the wrong direction rose from 6 to 16, even as stationary priorities fell from 185 to 117. The estimator issued no ahead priorities in the first two observations of a new segment, missing 103 early opportunities. The noisy simulated group remains below 95% recall.
- **Accuracy sensitivity.** At 5 m, pooled Indian accuracy and recall were 96.48% and 96.06%. At 25 m they were 95.54% and 94.37%. The road model cannot distinguish adjacent service roads or lanes. A GPS trace alone cannot establish crash risk, dispatch performance or injuries prevented.

## Seattle and engineering checks

We repeated the [Microsoft Research Seattle drive](https://www.microsoft.com/en-us/research/publication/hidden-markov-map-matching-noise-sparseness/) check on 7,531 fixes. This tests consistency with the published route order. There are no per-fix labels. The moving subset requires at least 30 m displacement across six seconds.

| Assumption | Forward | Reverse | Unknown | Forward on 4,650 moving fixes |
|:--|--:|--:|--:|--:|
| Previous at 10 m | 5,160 | 0 | 2,371 | 4,626 |
| Updated at 5 m | 5,284 | 9 | 2,238 | 4,598 |
| Updated at 10 m | 5,284 | 3 | 2,244 | 4,599 |
| Updated at 25 m | 5,157 | 1 | 2,373 | 4,601 |

At 10 m the updated method made more forward decisions overall but 27 fewer on the moving subset. Median compute time for heading and hazard selection was 3.29 µs and the 95th percentile was 6.98 µs across 24,000 calls in Node 24.22.3 on Linux. This excludes GPS acquisition, UI rendering and network delays. Timing varies by machine.

All 60 Node checks and 42 Chromium tests passed. The browser tests exercise a transient GPS error, automatic recovery, parked reporting, offline replay, three phones and reconnect deduplication. A five-second reporting regression found during testing was fixed before packaging. A physical closed-course pilot with labeled turns and multiple phone models is still needed.

## Reproduce and inspect

Use Python 3.10 or later and Node 22.14 or later. The first command runs offline against the packaged Indian projections. Pass the optional directory containing Microsoft's gps_data.txt, ground_truth_route.txt and road_network.zip to repeat the Seattle check as well. The Microsoft page above provides the source files.

~~~sh
python3 scripts/rerun.py
python3 scripts/rerun.py .data/seattle
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
~~~

The script writes results under `.data/results`. A mismatch in a historical control fails the run. For the original simulation use seed 20261219. The six-run pool uses 20261219 through 20261224.

[All simulation rows](before-noise/benchmark.csv) · [Pooled metrics](before-noise/pooled.json) · [Indian results](before-noise/india.csv) · [India details](before-noise/india.json) · [Original seed and Seattle](before-noise/benchmark.json)
