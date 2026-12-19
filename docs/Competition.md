# Which warning should a rider see next?

**Historical comparison at revision 4cc072b · NH 16, Bhubaneswar · 19 December 2026**

The [recovery update](Recovery.md) supersedes the performance figures below. The competitor review and original benchmark remain available for comparison.

A rider has just passed a pothole. It is 75 m behind them. A blind crossing lies 175 m ahead. The old app put the pothole first. The new app highlights the crossing. Turn around, and the pothole becomes useful again.

**The niche is private hazard warnings for two-wheeler groups on a known road with intermittent mobile data.** One stopped rider can pass an observation to another phone by QR or SMS. The receiving phone can relay it using its own connection. Each phone can then rank recent group reports locally using its direction of travel. A continuous GPS trail never needs to leave the phone. This combination is the pitch. Each underlying technique has prior art.

In a balanced stress test, **85.19% of decisions matched the scenario** against 56.62% for the former nearest-report rule. The new rule issued far fewer irrelevant priorities. It also missed 3,536 of 10,000 opportunities to highlight the correct hazard ahead. These are simulation results. No reduction in road injuries has been demonstrated.

## Try it while parked

Open **Hazard desk → Compare warnings**. Switch between **Outbound**, **Return** and **Weak GPS**. This offline exercise uses the same decision code as Live ride. It needs no location permission. The two pins and the GPS sequence are simulated.

![Outbound in the production build. The closest pin is behind the rider.](screens/direction.png)

![Weak signal on a phone viewport. The nearest report remains available.](screens/weak.png)

## What changed on the phone

1. **Locate.** Match each fix to the local NH 16 centreline. Ignore direction outside the 80 m corridor or with reported accuracy worse than 50 m. Use at most 17 fixes from eight seconds of travel in memory. Clear history on a GPS stop or error and start fresh after gaps longer than five seconds.
2. **Estimate motion.** Take the median of pairwise rates of change in distance along the road, using pairs at least a second apart. This adapts the [Theil–Sen slope](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.theilslopes.html). Require three fixes over at least two seconds, sufficient travel relative to positional uncertainty and agreement with recent motion. Two sustained reverse intervals can override the older trend. Weak evidence leaves direction unknown.
3. **Prioritize.** Consider confirmed segments within 500 m. A segment centre within 25 m plus the phone’s reported uncertainty is labelled nearby. A nearby segment can appear alongside the next hazard ahead. With uncertain direction, give proximity only. More distant reports stay in the group list.
4. **Limit the claim.** Reports apply to the corridor. A divided carriageway, parallel service road or flyover can defeat this projection. The app cannot identify the rider’s lane. It cannot discover a new report when all phones are offline and nobody transfers it. GPS history is local, but a shared report discloses its road segment and time to the group. Three browser profiles can corroborate a report. They do not establish three independent witnesses.

## Results on the same inputs

Each row used the same 24,000 synthetic snapshots, except that the last row also receives the true direction and stopped state. **Decision accuracy** counts exact selections plus correct decisions to issue no directional priority. **Precision** asks how many priorities were correct. **Recall** asks how many real opportunities got the correct priority. **F1** is their harmonic mean. A wrong hazard counts as a false selection and a missed opportunity when another hazard was expected. A neutral proximity cue earns no credit as an ahead warning.

| Priority rule | Precision | Recall | F1 | Decision accuracy |
|:--|--:|--:|--:|--:|
| Previous nearest pin | 42.16% | **75.88%** | 54.20% | 56.62% |
| 45° cone with two-fix phone course | 60.89% | 39.17% | 47.67% | 68.89% |
| Last two fixes along road | 60.74% | 51.40% | 55.68% | 71.79% |
| Window displacement | 70.61% | 59.55% | 64.61% | 77.00% |
| Ordinary least squares | 70.62% | 59.61% | 64.65% | 77.01% |
| Least squares with identical safeguards | 99.46% | 64.66% | 78.37% | 85.19% |
| **RoadRelay Live ride** | **99.48%** | **64.64%** | **78.36%** | **85.19%** |
| Cone given ideal course and stop state | 100% | 100% | 100% | 100% |

The old interface described the nearest report as relevant in both directions. We evaluated its **choice of top report** against the new task. It made no explicit claim that the pin was ahead. Its 18,000 selections included 7,588 correct priorities. Live ride made 6,498 directional selections, of which 6,464 were correct. That leaves 34 wrong priorities. All 34 occurred after abrupt reversals.

The cone rows reproduce the [published HazardMesh distance and heading test](https://github.com/condense-io/hazard-mesh/blob/main/services/advisor/hazardmesh_advisor/advisor.py) in a local plane, with the nearest qualifying segment 15–500 m away and within 45° of course. Its actual fleet receives a heading field. The phone proxy estimates course from the two most recent accepted fixes. The ideal row supplies the simulated road tangent and true stopped state, even immediately after a gap. **The input quality changes the conclusion.** Neither row tests HazardMesh’s full pipeline, H3 indexing, report gathering, repeat suppression or network performance.

**The safeguards explain most of the improvement.** Ordinary least squares with the same checks virtually tied the median estimator. Giving the cone perfect motion information solved this particular synthetic geometry. A trusted heading sensor is a useful field comparison.

### Where the new rule struggles

| Scenario | Correct ahead / expected | Wrong priorities | Decision accuracy | Implication |
|:--|--:|--:|--:|:--|
| Ordinary movement | 1,997 / 2,000 | 0 | 99.92% | Simple regression reached 100% here. |
| Noisy location | 1,425 / 2,000 | 0 | 85.63% | Unfiltered regression reached 99.10% accuracy here. The uncertainty checks withhold useful warnings. |
| Single spike near the end | 1,991 / 2,000 | 0 | 99.78% | A two-fix course is particularly vulnerable to this error. |
| Seven-second gap | 0 / 2,000 | 0 | 50.00% | On the first returning fix the app knows proximity only. |
| Stationary | No ahead target | 0 | 100% | Nearby information can remain visible while stopped. |
| Sudden reversal | 1,051 / 2,000 | 34 | 75.80% | The two-fix cone performed better here at 87.67%. |

**How to read the stress test.** We used six equally sized groups of 4,000. Each balances directions and four layouts with a report ahead, behind, both or neither. Confirmed segment centres are 75–425 m away. Speed is 5–21 m/s on moving traces. GPS is sampled once a second for eight seconds. The program adds independent Gaussian coordinate noise on the mapped road, then calls the app’s projection. Standard deviation per axis is approximately half the assumed 10 m or 32 m accuracy. A spike offsets the penultimate reading by 38 m. A gap removes six readings. Half of stationary cases include measured zero speed. Reversals change sign two seconds before scoring, a mathematical stress test with no turning physics. The benchmark supplies accepted corridor fixes and pre-confirmed reports. It does not measure detection or corroboration.

The development run used seed 1602027. The table uses fresh seed 20261219. Repeating with seeds 20261219 through 20261224 gave **84.95–85.24%** accuracy, **99.48–99.55%** precision and **64.05–64.75%** recall for Live ride. These ranges describe sensitivity to random draws from one generator. They are not field confidence intervals. A real road will have a different mix of stops, reversals, report ages and GPS errors.

### Check against an actual drive

[Microsoft Research, Newson and Krumm, 2009](https://www.microsoft.com/en-us/research/publication/hidden-markov-map-matching-noise-sparseness/) published 7,531 GPS fixes and 576 ordered road-edge traversals from a car drive near Seattle. We reconstructed the approximately 80.1 km route, projected each fix onto its closest segment within 80 m and compared the sign of progress with the documented traversal order. One fix fell outside the corridor. All fixes remain in the denominator. The GPS file lacks per-fix accuracy, so these rows assume 10 m.

| Rule | Forward | Reverse | Unknown | Forward on moving subset |
|:--|--:|--:|--:|--:|
| Two fixes | 5,899 | 102 | 1,530 | 4,631 / 4,650 |
| Window displacement | 6,682 | 280 | 569 | 4,641 / 4,650 |
| Least squares | 6,687 | 290 | 554 | 4,641 / 4,650 |
| Least squares with safeguards | 5,187 | 0 | 2,344 | 4,628 / 4,650 |
| **Live ride** | **5,160** | **0** | **2,371** | **4,626 / 4,650** |

The moving subset requires at least 30 m of straight-line GPS displacement in exactly six seconds over six intervals. The new method abstained 24 times on that subset. With assumed 5 m, 10 m and 25 m accuracy, forward decisions on that subset numbered 4,628, 4,626 and 4,302. At 25 m one reverse decision occurred on the full drive.

**Zero reverse decisions at 10 m does not establish perfect accuracy.** The published route is known in advance. Stops, crossings and repeated road edges complicate projection. The drive has no per-fix travel-direction labels, motorcycles or labeled hazard encounters. This checks consistency with route order only. The Microsoft paper evaluates a different task, finding the driven path in a road network.

### Engineering checks

The local run used Node 24.22.3 and Chromium on Linux. All 56 Node checks and 41 browser tests passed, including a cached group with simulated GPS on the real corridor geometry, offline reload, direction changes, clearing history on stop and 320 px layout. The production build is about 1.87 MB before optional materials. With 3,000 warm-up iterations, the median compute time for heading and prioritization was 3.25 µs and the 95th percentile was 4.64 µs across 24,000 calls with zero to two reports. This excludes GPS acquisition, projection, rendering and network latency. Device battery use, delivery over actual mobile carriers and human reaction remain unmeasured.

## The 2026 field

The following results come from organizers unless a row says otherwise. Repository descriptions explain methods and often contain team-reported metrics. We did not run competitors’ services or train their models. This is a targeted review of public evidence available on 19 December 2026. A public repository cannot establish the full entrant list or a team’s eligibility.

### Configure 2026

The [organizer’s showcase](https://www.condense.io/configure-2026) confirms the three places. HazardMesh is the closest technical peer.

| Project and evidence | Method | Lesson for RoadRelay |
|:--|:--|:--|
| [Golden Hour, first](https://www.condense.io/showcase/golden-hour) · [Code](https://github.com/condense-io/golden-hour) | Streams detect impact of at least 3 g, a fall to at least 60° or a leaning speed drop. A 12-second verification window checks rider response and subsequent telemetry. | Separate a suspicious event from action. The authors report 792/792 simulated crashes answered and zero false dispatches on 1,411 designed negatives. A scripted scenario cannot validate real dispatch. Keep RoadRelay’s fall exercise separate from live phone warnings. |
| [HazardMesh, second](https://www.condense.io/showcase/hazardmesh) · [Code](https://github.com/condense-io/hazard-mesh) | Synthetic fleet shocks and hard braking, H3 resolution 10 cells, three vans within 15 minutes, expiry after 60 minutes without corroborating hits, approach cone and repeat suppression. | Directional warnings and a quorum already exist. The narrower contribution here is offline transfer between private rider phones plus on-device ranking without streaming vehicle positions. |
| [TripGuard, third](https://www.condense.io/showcase/tripguard) · [Code](https://github.com/condense-io/trip-guard) | Weighted least squares estimates effort-normalized wear. Hysteresis limits state changes. A 300-sample Monte Carlo simulation estimates trip outcomes against fault-code rules. | Show the simpler baseline, uncertainty and failure cases. The matched regression test above follows this principle. |
| [LiveLane](https://github.com/condense-io/livelane) · additional project | Three distinct vehicles braking hard within 100 m in five minutes can open a zone. Five qualifying normal passes can clear one. | Investigate explicit clearance evidence. A quiet network or riders avoiding the road can also cause silence. |

### Academic competition and research

The [AI City Challenge organizers](https://www.aicitychallenge.org/2026-challenge-winners/) report final results after code, eligibility and reproducibility checks at ECCV 2026. The [official repository index](https://github.com/NVIDIAAICITYCHALLENGE/2026AICITY_Code_From_Top_Teams) links to submissions. These tasks measure different outputs and scales. A pedestrian question-answering score cannot be converted into warning precision.

| Verified winner | Published approach | What the result means |
|:--|:--|:--|
| [Latent Painter – UTE](https://github.com/ThuongBuiRVC/Traffic-JEPA) | Frozen V-JEPA 2.1 features, bidirectional predictor and graph/temporal decoder for video questions. Qwen3-VL-8B with low-rank adaptation for captions. | Transportation safety simulation-to-real score S2 of 60.0853. Keep simulated and field results separate. |
| [UWIPL_ETRI](https://github.com/jxb1st/aicity2026-track3-7-8) | Video-language models including Cosmos-Reason1-7B and Qwen3-VL adapted with LoRA. | Egocentric dashcam pedestrian intent mean score 70.6397. It evaluates reasoning about video, beyond what a rider report can establish. |
| [MR-CAS](https://github.com/Roclp/UniTraffic-Agent) | Multimodal traffic reasoning from sampled frames using a common model interface. | Fisheye violations score 0.4884 public and 0.4848 verified. The verified result changed the award order. Preserve runnable inputs and logs. |
| [Stellarview AI](https://www.aicitychallenge.org/2026-challenge-winners/) | The listed paper describes specialist models with a language-model judge. Only its stated approach is attributed here. | Traffic anomaly reasoning mean 0.6788. An automated judge would still require independent crash labels to establish safety. |

Four academic references clarify the missing data.

- [RoadSens-4M, Scientific Data, May 2026](https://www.nature.com/articles/s41597-026-07072-y) combines smartphone inertial signals, video, location and weather in Rajshahi, Bangladesh. It examines sensor noise and cross-device consistency. The collection conditions limit transfer to Indian monsoon rides.
- [iWatchRoadv2, 2025 preprint](https://arxiv.org/abs/2510.16375) fine-tunes YOLO on over 7,000 Indian dashcam frames, joins OCR timestamps to GPS logs and maps detections for maintenance. This is a possible source of independently surveyed candidates. An image box alone cannot establish when another rider should be warned.
- [RDD2022](https://arxiv.org/abs/2209.08538) supplies 47,420 road images from six countries including India. Four damage categories support visual detection tests. The dataset lacks rider approaches and handoff outcomes.
- [Newson and Krumm, Microsoft Research](https://www.microsoft.com/en-us/research/publication/hidden-markov-map-matching-noise-sparseness/) use a hidden Markov model with GPS observation likelihoods and transitions based on network versus straight-line travel distance. Viterbi decoding selects a plausible road sequence. That would be a candidate for parallel roads. Our single-corridor projection uses neither the full network nor the HMM.

### Other public projects and the Bay Area

These project descriptions come from their repositories. Competition participation and rankings require separate verification.

| Repository | Method and relevance |
|:--|:--|
| [Safe Route Home](https://github.com/casimirnajsztat/google_hackathon_October_2026) · UC Berkeley, October 2026, per team | San Francisco walking routes on an OSMnx graph. Weighted A* combines user preference, source reliability and risk. Gemini interprets preferences and explains computed facts. Separate evidence from the explanation shown to the rider. |
| [RoadRelay, USC tiehub](https://github.com/Boxxelf/RoadRelay) · Origin Weekend 2026, per team | Impact observations and peak-based inspection priorities. GPS grouping is described as future work. The identical name makes a distinct subtitle useful. Use **RoadRelay · NH 16 rider warnings** in the pitch. No affiliation is implied. |
| [HoldSight](https://github.com/Ioplanet00/holdsight) · Incheon, South Korea, OpenCV AI Competition 2026, per team | YuNet, eye regions, CLAHE contrast enhancement, adaptive thresholds, contour moments and quality gates. Returns reasons for unusable measurements, an important behavior for safety tools. |
| [RoadSOSPS3](https://github.com/nishok22-max/RoadSOSPS3) · IIT Madras 2026, per team | Describes 50 Hz inertial signals and physics rules for crash detection. CNN-LSTM is a proposed extension. Hardware validation would be required before automated alerts. |
| [RoadSoS](https://github.com/MrDeepak211/RoadSoS) · BIMSTEC 2026, per team | Claude interprets descriptions for severity. Haversine distances support nearby-resource lookup. Straight-line distance does not establish ambulance availability. |

[IIT Madras lists the BIMSTEC AI Road Safety Hackathon](https://coers.iitm.ac.in/event/national-road-safety-hackathon-2026/). [Careers360](https://news.careers360.com/iit-madraas-hosts-first-bimstec-internatinal-ai-road-safety-hackathon-indian-teams-cipher-civics-forge-tejas-wins-top-honours) names Cipher, Civics Forge and Tejas in the top three. The evidence reviewed does not tie those teams to either RoadSOS repository.

[Microsoft’s 2026 Imagine Cup championship post](https://blogs.microsoft.com/bayarea/2026/05/29/meet-the-future-of-innovation-microsoft-imagine-cup-world-championship/) lists CopyFlag, Revora Health and SpoilSafe. None is described there as a road-safety finalist. Safe Route Home covers San Francisco, with Berkeley named as the hackathon location. We could not verify a San Francisco or Microsoft road-safety winner from these sources.

## Direct competition for IIT Madras 2027

These public project pages identify the challenge or its themes. They are potential peers. No selection or winner status is implied.

| Project | Method stated by the team | What distinguishes this pilot |
|:--|:--|:--|
| [VRU Pulse](https://github.com/akssraw/vru-pulse-coers-2027) | YOLOv8n, simple track assignment, helmet and near-miss analysis, OSRM route scoring against stored evidence. | Offline delivery for groups already riding one route. No camera is needed. |
| [SAFEGAP AI](https://github.com/ganapayogiraj-web/SAFEGAP-AI) | Planned OpenCV, YOLO, ByteTrack and trajectory conflict zones for blind spots. | A crossing report warns about a place. It cannot confirm a pedestrian is present. |
| [KAVACH-X](https://github.com/PrajjwalSingh8/KAVACH-X) | ESP32 bike and helmet units, Bluetooth Low Energy sync, visor LEDs and haptics. | Existing phones avoid a hardware requirement. Haptics and rider distraction still need physical evaluation. |
| [GatiRaksha](https://github.com/charry99/gatiraksha) | GPS speed, Haversine distances, speed-aware warning zones and offline cues. | Use signed progress and private, expiring group evidence. Offline GPS on its own is established practice. |
| [Blind Bend](https://github.com/snehasharmaa912-ops/blind-bend) | Fits a circle to three points 20 m apart, estimates curve speed and stopping sight distance, then proposes signage. | Treat geometry as survey evidence. Never infer that a road is safe just because no rider has reported it. |
| [VitaLink AI](https://github.com/emsanjay2008/VITALINK-AI) | Scaled features and multinomial logistic regression on synthetic urgency labels, with a separate San Francisco EMS data view. | Label the location and origin of every result. The Seattle drive above does not validate Odisha emergency decisions. |

## What to demonstrate to the judges

The [IIT Madras rubric](https://coers.iitm.ac.in/road-safety-hackathon-2027/) assigns 25% to safety impact and 20% to the proof of concept. Demonstrate a specific missed warning, the evidence transfer and the consequence of weak GPS.

1. **First 25 seconds.** Show the stopped rider’s offline handoff and the receiving phone relaying the same report. A reconnect should leave one original vote. Explain the three-profile confirmation threshold.
2. **Next 35 seconds.** On the hazard desk use the crossing example. Flip direction, then select weak GPS. Point out which claim disappears. These pins are a separate simulated exercise.
3. **Next 30 seconds.** Open brake practice at two speeds on wet pavement. Discuss the change in stopping margin as a modelled result. Avoid estimates of lives saved.
4. **Last 20 seconds.** Show both precision and recall. Name reversals and lost coverage as the most important remaining failures.

### The next meaningful benchmark

Before field deployment, use a closed course and consenting participants. Log ground truth with a separate observer and surveyed positions. Test low-cost phones from at least two vendors, two mobile carriers, both directions, a parallel service road, stops, slow turns, night and wet conditions. Use prerecorded playback for unsafe conditions. Keep all manual interaction stationary.

- Fix the thresholds before recording the evaluation set. Separate rides and locations used for tuning from final rides. Compare the former rule, two-fix cone, phone-reported heading when available, guarded regression and Live ride on the same observations.
- Count correct warnings delivered before a predefined stopping-distance boundary, misses per 100 approaches, false priorities per 100 km, time to recover after signal loss, warning lead time and rider comprehension. Report results by road and device with uncertainty intervals grouped by ride.
- Separately measure successful handoffs, duplicate votes after reconnection, expired reports rejected, time from first observation to confirmation, bytes and battery per hour. Record which carrier was available. A browser’s connection label cannot establish carrier performance.
- If a missed warning is caused by waiting for three independent reports, improve evidence collection and measure that delay. Avoid quietly lowering the threshold to improve a headline score.

## Reproduce the numbers

To repeat this historical report, use revision `4cc072b`. From the project root, use Node 22.14 or later and Python 3.10 or later. The simulation needs no downloaded trip. The optional Seattle replay reads three files from Microsoft. The repository contains aggregate results and code. It does not redistribute the raw drive.

~~~sh
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
node --experimental-strip-types scripts/benchmark.mjs
mkdir -p .data/seattle
base=https://www.microsoft.com/en-us/research/wp-content/uploads/2017/07
for file in gps_data.txt ground_truth_route.txt road_network.zip
do
  curl -fLsS "$base/$file" -o ".data/seattle/$file"
done
python3 scripts/seattle.py .data/seattle > .data/seattle.json
node --experimental-strip-types scripts/benchmark.mjs .data/seattle.json 20261219
for seed in 20261219 20261220 20261221 20261222 20261223 20261224
do
  node --experimental-strip-types scripts/benchmark.mjs - "$seed" > ".data/$seed.json"
done
~~~

The aggregate snapshot is in [benchmark.json](baseline/benchmark.json) and all six runs are in [benchmark.csv](baseline/benchmark.csv). Timing varies by machine. The CSV contains raw counts so each rate can be recalculated. Blank precision or recall means the denominator was zero.
