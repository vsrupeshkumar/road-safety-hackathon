# Which warnings survive poor GPS?

**RoadRelay · NH 16, Bhubaneswar · 19 December 2026**

Noisy GPS recall rose from **91.51% to 95.88%** in simulation. On public NH 16 tracks with artificial seven-second outages, recall on the first fix back rose from **93.31% to 96.59%**. Both tests also exceeded 95% accuracy.

**The 95% goal still fails on some road data.** All seven reversal windows initially pointed the wrong way. Each first showed the new direction within two to four seconds. Natural gaps, cold starts and some track batches also fell short. These are tests of which warning to prioritize. No crash, rider or physical U-turn has been independently labelled.

## What changed

- **Noisy GPS.** With at least seven readings over six seconds, the phone can fit a line to recent movement along the road. It compares the slope with both the reported uncertainty and the scatter around the line. For ranking, the estimated position can move by at most half the latest accuracy radius. The map pin and submitted location stay unchanged. The warning range remains 500 m and the uncertainty margin remains 25 m plus the reported accuracy.
- **Signal loss.** A GPS error or a fix over five seconds old pauses warnings. When a fresh fix arrives within ten seconds of the last, a median slope and median absolute deviation describe the earlier movement. With scattered fixes the app also fits movement across the gap. It checks the return against the earlier trend and the last observed position. A reported stop or a longer outage resets the history.
- **Reversals.** Alongside the fast turn check, the app looks for sustained movement into and away from a recent high or low point on the route. It checks for backtracking on both sides to reject isolated GPS jumps. All decisions use only information available at that instant. At most 17 fixes stay in memory.

## Six original runs

Each scenario has 24,000 trials on NH 16 geometry. Moving scenarios have 12,000 targets each. We kept the same random seeds, fixes, report locations and scoring. The phone, offline warning exercise and scoring scripts call the same ranking function. The previous figures come from revision `8ff483b`.

| Scenario | Accuracy | Prior recall | Recall | Correct / targets |
|:--|--:|--:|--:|--:|
| Ordinary movement | 99.68% | 99.40% | 99.40% | 11,928 / 12,000 |
| **Noisy GPS** | **97.94%** | **91.51%** | **95.88%** | 11,505 / 12,000 |
| One GPS spike | 99.87% | 99.73% | 99.73% | 11,968 / 12,000 |
| Seven-second gap | 99.88% | 99.77% | 99.77% | 11,972 / 12,000 |
| Stopped | 99.83% | — | — | No targets |
| Two seconds after a U-turn | 97.47% | 95.48% | 95.49% | 11,459 / 12,000 |
| **All 144,000** | **99.11%** | **97.18%** | **98.05%** | 58,832 / 60,000 |

All six runs exceeded 95% accuracy and recall in every moving scenario. The lowest recall on a single seed was 95.10% for a U-turn and 95.35% for noise. The noisy case uses 32 m reported accuracy and about 16 m standard deviation per coordinate. The turn is an instantaneous reversal after six seconds of travel. It is easier to label than an actual manoeuvre.

Overall precision reached 99.69% and F1 reached 98.87%. The app missed 1,168 targets and issued 181 incorrect priorities. **False priorities at a stop rose from 12 to 40 in 24,000 trials.** The simulation includes receivers without a speed reading. When no target exists, recall is undefined.

Accuracy counts the correct hazard or a correct decision to issue none. Recall divides correct hazards by all targets, including targets missed through abstention. Precision divides correct hazards by all directional priorities. A wrong choice can be both a missed target and an incorrect priority.

## Recorded movement on NH 16

The original three batches contain 27,984 timestamped GPS fixes across 183 segments on the Baramunda to Vani Vihar corridor. Data come from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). We projected the fixes onto the corridor, retained those within 80 m and removed exact duplicates. The source lacks device accuracy and vehicle class. We assumed 10 m for the main comparison.

The scorer uses five consecutive one-second intervals following each fix. At least 15 m of net progress defines direction. Staying within 3 m throughout defines a stop. As before, 4,637 incomplete and 3,179 ambiguous windows are excluded. The remaining 20,168 windows use simulated reports at 50 m cell centres about 150 m either side of the rider where the road permits. Overlapping windows cannot be treated as independent journeys.

| Original sample at 10 m | Decisions | Accuracy | Recall | Correct / targets |
|:--|--:|--:|--:|--:|
| All windows | 20,168 | 96.53% | 96.05% | 14,015 / 14,591 |
| Toward Vani Vihar | 5,911 | 95.35% | 95.25% | 5,519 / 5,794 |
| Toward Baramunda | 9,100 | 96.65% | 96.58% | 8,496 / 8,797 |
| Stationary | 5,157 | 97.69% | — | No targets |
| **Inserted outage** | **16,501** | **95.92%** | **96.59%** | 11,370 / 11,772 |
| Natural gaps | 11 | 81.82% | 85.71% | 6 / 7 |
| First one or two fixes | 155 | 33.55% | 0% | 0 / 103 |
| Exact reversal boundary | 7 | 0% | 0% | 0 / 7 |
| Original two-second follow-up | 1 | 0% | 0% | 0 / 1 |
| Sustained movement | 12,121 | 99.63% | 99.64% | 11,765 / 11,808 |

**Cost of faster recovery.** The inserted outage hides six fixes and scores the first real reading seven seconds after the last visible one. It includes stationary cases. Correct choices increased from 10,984 to 11,370. Incorrect priorities rose from 177 to 278 and precision dropped from 98.41% to 97.61%. Opposite-direction calls stayed at six in this test. In the unmodified original tracks, opposite-direction calls rose from 16 to 20 and overall accuracy fell from 96.55% to 96.53%.

Natural gaps are separate. The app added one incorrect priority in the 11 eligible windows. With only one or two initial fixes, it shows proximity without a direction. The natural gaps and initial observations remain in the original overall score.

### Variation by batch

Each pair below gives accuracy followed by recall. We kept the additional 1,403 fixes from pages 20–22 separate to preserve the original comparison. They contain 994 scored windows in total. On these tracks, 34 of 57 missed targets occurred in the first two readings. No additional reversal windows qualified.

| OSM pages | Usual replay | First fix after inserted outage |
|:--|--:|--:|
| 0–9 | 96.82% / 96.29% | 97.11% / 97.42% |
| 10–14 | 95.05% / 94.52% | 93.03% / 94.96% |
| 15–19 | 97.02% / 96.63% | 95.87% / 96.21% |
| 20–22, separate | 94.06% / 94.03% | 97.86% / 98.01% |

We used the original replay during development and inspected the additional batch before final safety checks. Adjacent pages can split a trip. Independent field validation remains outstanding.

| Assumed GPS radius, pages 0–19 | Usual replay | First fix after inserted outage |
|:--|--:|--:|
| 5 m | 96.47% / 96.06% | 95.79% / 96.42% |
| 10 m | 96.53% / 96.05% | 95.92% / 96.59% |
| 25 m | 96.36% / 95.65% | 95.65% / 95.85% |

## The seven reversals

The original test compares the previous five seconds with the following five. Both must show at least 15 m of displacement in opposite directions. **The app scored 0/7 at the boundary, both before and after this change.** Previously six decisions pointed the wrong way and one was neutral. All seven now pointed the wrong way. In one example the rider advanced another 5.3 m over the next two seconds before moving back.

The separate delay check follows the seven original windows for five more seconds, comparing each live direction with the original label. The first match took a median of three seconds. **Two consecutive matches by five seconds improved from 2/7 to 7/7.** A match can later lapse. The original follow-up test requires its own clear five-second future label starting two seconds later, which only one case has.

| Segment / fix | Previous first match | New first match | Second consecutive match |
|:--|--:|--:|--:|
| 67 / 15 | None | 4 s | 5 s |
| 67 / 20 | 5 s | 3 s | 4 s |
| 74 / 17 | 2 s | 2 s | 3 s |
| 133 / 88 | 4 s | 4 s | 5 s |
| 133 / 89 | 3 s | 3 s | 4 s |
| 133 / 90 | 2 s | 2 s | 3 s |
| 11 / 94, pages 10–14 | 2 s | 2 s | 3 s |

The seven windows come from four segments and overlap. A trace that continues ahead and a trace that reverses can be identical up to the boundary. Reading later samples to decide at that instant would leak the answer. A field test should synchronise observer-labelled manoeuvres, GPS and angular velocity, then measure delay and incorrect alerts per kilometre.

## Additional checks

**Noise during an outage.** We also tested direction alone on a simulated straight road with no speed sensor, speeds of 5–21 m/s, independent Gaussian errors with standard deviation half the reported radius and a seven-second gap. Each row pools two seeds with 10,000 moving and 10,000 stopped cases. These rates measure direction decisions regardless of report availability.

| Radius | Correct while moving | Correct on return | False motion while stopped | False motion on return |
|:--|--:|--:|--:|--:|
| 10 m | 99.28% | 99.99% | 1.38% | 0.06% |
| 25 m | 99.12% | 98.65% | 4.51% | 0.54% |
| 32 m | 96.39% | 96.61% | 4.74% | 0.54% |

**Seattle check.** We repeated the [Microsoft Research GPS drive](https://www.microsoft.com/en-us/research/publication/hidden-markov-map-matching-noise-sparseness/) projection with 7,531 readings. At a 10 m radius the app followed the published route order on 4,599 of 4,650 moving samples, opposed it once and abstained 50 times. There are no hazard labels here.

**Reproducibility.** All 336 historical simulation control rows reproduced their raw counts. We also reran revision `8ff483b` and matched its saved synthetic and Indian tables byte for byte. In raw comparisons, `previous` refers to the older `4cc072b` control and `live` refers to the version under test. The project keeps the immediately preceding results in `docs/before-noise/`. The current Node timing over 24,000 ranking calls was 3.53 µs median and 12.13 µs at the 95th percentile, excluding the receiver, network and rendering.

## Reproduce and inspect

Use Python 3.10+ and Node 22.14+. Run the first command for the offline NH 16 tests. To include Seattle, use the second command with Microsoft's gps_data.txt, ground_truth_route.txt and road_network.zip in the given directory. Results go to `.data/results`.

~~~sh
python3 scripts/rerun.py
python3 scripts/rerun.py .data/seattle
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
~~~

[Simulation rows](benchmark.csv) · [Pooled results](pooled.json) · [Original seed and Seattle](benchmark.json) · [India rows](india.csv) · [India details](india.json) · [Additional tracks](additional.json) · [Reversal timings](reversals.json) · [Combined stress test](stress.json)
