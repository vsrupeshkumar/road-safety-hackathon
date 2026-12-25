# Claims ledger

Each claim we make about Crossing Check, with the file, the command and the limit. All results are simulated unless a row says otherwise.

Labels: **verified** = the command below was run and gave this result. **simulated** = verified, but only in a simulation. **proposed** = a plan. **not done** = we say so.

| # | Claim | Label | File | Command | Limit |
| --- | --- | --- | --- | --- | --- |
| 1 | In the older lab, 289 of 3,524 hazard encounters got a timely warning. For blind crossings it was 92 of 1,109. | simulated | [`scripts/roadrelay-audit.mjs`](../scripts/roadrelay-audit.mjs) | `node --experimental-strip-types scripts/roadrelay-audit.mjs` | Invented reporting rates. |
| 2 | 2,830 of 3,235 untimely encounters never had three fresh reports at one poll. | simulated | same | same | Only the first failed step is counted. |
| 3 | With two reports and no data, a rider with a valid site review is advised 50.8 s before the modelled braking point. Without it, the rider gets nothing. | simulated | [`examples/crossing/fixtures`](../examples/crossing/fixtures) | `npm run crossing` | One matched case, not an average. |
| 4 | A site review never changes the vote count or the group decision. | verified | [`src/crossing.ts`](../src/crossing.ts) | `npm test`, and gate 2 of `npm run crossing:trial` | Holds for this code, not for a future server. |
| 5 | A third report that arrives 1 ms later is seen 5 s later and misses the braking point. | simulated | [`src/evaluate/crossing.ts`](../src/evaluate/crossing.ts), `pollEdges` | `npm run crossing` | A built edge case. It says nothing about how often it happens. |
| 6 | Timely blind-crossing warnings: 280 with reports only, 1,978 with site reviews, of 3,833. | simulated | [`docs/results/crossing-evaluation.json`](results/crossing-evaluation.json) | `npm run crossing:trial` | Depends on the survey assumptions in the [protocol](Crossing-Protocol.md). 1,769 more were not scored, because the ride before them was shorter than 500 m, and 126 because the rider was on a parallel road. |
| 7 | Wrong alerts per 100 rides: 9.8 with reports only, 40.0 with site reviews. **The improvement gate fails.** | simulated | same | same | The survey error rates are guesses. |
| 8 | A simple 300 m alert is timely for 2,221 of 3,833 and gives 235.1 wrong alerts per 100 rides. | simulated | same | same | One simple rule. Row 9 shows a better one. |
| 9 | The same 300 m alert with one direction check is timely for 1,977 and gives 51.3 wrong alerts per 100 rides. Crossing Check has 1 more timely warning and 11.3 fewer wrong alerts per 100 rides (95% interval 9.9 to 12.7). In eight other simulated worlds the difference went from 2.9 fewer to 2.1 more. So most of the benefit comes from the record and its direction, and we claim no general advantage for our longer logic. | simulated | same | same | Declared before the run. The main world is one invented corridor. |
| 10 | The first held-out run of trial 1 repeated 27 alerts. Trial 2, on new seeds, repeats 0. | verified | [`docs/results/trial-1`](results/trial-1/first-run.json) | `npm run crossing:trial` | Trial 1 is repeated by checking out commit `c41dbd3`. |
| 11 | The page and the saved record work after a real network cut and reload. | verified in a browser test | [`tests/crossing.spec.ts`](../tests/crossing.spec.ts) | `npm run test:e2e` | Desktop Chromium. Not tried on a phone in flight mode. |
| 12 | No file can bring back a review that was withdrawn on this phone, or an older revision. A failed import changes nothing. | verified | [`src/crossingPack.ts`](../src/crossingPack.ts) | `npm test` | An offline phone still cannot learn of a withdrawal. "Clear rehearsal data" also forgets withdrawals. A file can bring the same place back under a new id. |
| 13 | A developer can add a second crossing by adding a record. | verified | [`examples/crossing`](../examples/crossing/README.md) | `node --experimental-strip-types examples/crossing/consumer.mjs` | Same corridor only. A new road needs its own map. |
| 14 | One decision over 20 installed reviews takes about 9 µs (median), and over 1,000 about 0.5 ms. No index is used. | verified on one machine | [`scripts/crossing-bench.mjs`](../scripts/crossing-bench.mjs) | `npm run crossing:bench` | Intel Xeon 2.1 GHz, Node 22.24. Not measured on a phone. |
| 15 | A maintained approach costs about ₹3,067 in the first year and ₹2,567 later, for 20 approaches. | proposed | [`scripts/pilot-cost.mjs`](../scripts/pilot-cost.mjs) | `node scripts/pilot-cost.mjs` | Our assumptions, not quotes. |
| 16 | A record for the other direction gave a wrong alert in 11% of straight simulated rides at 25 to 50 km/h and in 59% at 10 to 25 km/h with policy 1. With policy 2 the tests allow at most 0.5% and 2%. | verified in a test | [`tests/crossing.test.mjs`](../tests/crossing.test.mjs) | `npm test` | Receiver noise is modelled. The policy 1 figures come from the second review. |
| 17 | When two of up to three people must agree on a record, wrong alerts fall from 62.4 to 40.7 per 100 rides, 21.7 fewer (95% interval 16.3 to 27.5). Timely warnings fall from 2,133 to 2,015 of 3,925. **Two of the four gates fail.** | simulated | [`docs/results/second-look.json`](results/second-look.json) | `npm run crossing:looks` | 40 invented roads. The mistake rates, and that 25% of later looks are copied, are guesses. Declared before the run. |
| 18 | If nobody copies the first answer, 23.1 wrong alerts per 100 rides remain. If half do, 49.9. | simulated | same | same | A side result, not the main one. |
| 19 | The page hides the first answer from the next person and blocks the installation while two people disagree. | verified | [`src/CrossingLook.tsx`](../src/CrossingLook.tsx) | `npm test` and `npm run test:e2e` | One person can still install without asking anyone. The record then says "One person only". |
| 20 | Field trial, partner, real crossing survey, rider behaviour. | **not done** | [`docs/Pilot.md`](Pilot.md) | none | No crash or injury claim is made anywhere. |

## What we do not claim

That this is the first system of its kind. Scheduled zone alerts exist, for example [in Waze](https://support.google.com/waze/answer/14964557?hl=EN). That it prevents crashes. That a silent phone means a clear road. That it sees pedestrians.
