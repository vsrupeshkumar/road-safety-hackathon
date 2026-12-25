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
| 6 | Timely blind-crossing warnings: 293 with reports only, 1,983 with site reviews, of 3,968. | simulated | [`docs/results/crossing-evaluation.json`](results/crossing-evaluation.json) | `npm run crossing:trial` | Depends on the survey assumptions in the [protocol](Crossing-Protocol.md). |
| 7 | Wrong alerts per 100 rides: 10.1 with reports only, 49.2 with site reviews. **The improvement gate fails.** | simulated | same | same | The survey error rates are guesses. |
| 8 | A simple 300 m alert is timely for 2,281 of 3,968 and gives 234.1 wrong alerts per 100 rides. | simulated | same | same | One simple rule. Row 9 shows a better one. |
| 9 | The same 300 m alert with one direction check is timely for 1,982 and gives 51.9 wrong alerts per 100 rides. Crossing Check has 1 more timely warning and 2.8 fewer wrong alerts per 100 rides (95% interval 1.3 to 4.3). So most of the benefit comes from the record and its direction, not from our longer logic. | simulated, post hoc | [`docs/results/crossing-posthoc.json`](results/crossing-posthoc.json) | `npm run crossing:posthoc` | Chosen after the result was known. |
| 10 | The first held-out run repeated 27 alerts. After the fix, the same trial repeats 0. | verified | [`docs/results/first-run`](results/first-run/crossing-evaluation.json) | `npm run crossing:trial` | A repair check on seeds we had already seen. |
| 11 | The page and the saved record work after a real network cut and reload. | verified in a browser test | [`tests/crossing.spec.ts`](../tests/crossing.spec.ts) | `npm run test:e2e` | Desktop Chromium. Not tried on a phone in flight mode. |
| 12 | An old file cannot bring back a withdrawn or newer record. A failed import changes nothing. | verified | [`src/crossingPack.ts`](../src/crossingPack.ts) | `npm test` | An offline phone still cannot learn of a withdrawal. |
| 13 | A developer can add a second crossing by adding a record. | verified | [`examples/crossing`](../examples/crossing/README.md) | `node --experimental-strip-types examples/crossing/consumer.mjs` | Same corridor only. A new road needs its own map. |
| 14 | One decision over 20 installed reviews takes about 9 µs (median), and over 1,000 about 0.5 ms. No index is used. | verified on one machine | [`scripts/crossing-bench.mjs`](../scripts/crossing-bench.mjs) | `npm run crossing:bench` | Intel Xeon 2.1 GHz, Node 22.24. Not measured on a phone. |
| 15 | A maintained approach costs about ₹3,067 in the first year and ₹2,567 later, for 20 approaches. | proposed | [`scripts/pilot-cost.mjs`](../scripts/pilot-cost.mjs) | `node scripts/pilot-cost.mjs` | Our assumptions, not quotes. |
| 16 | Field trial, partner, real crossing survey, rider behaviour. | **not done** | [`docs/Pilot.md`](Pilot.md) | none | No crash or injury claim is made anywhere. |

## What we do not claim

That this is the first system of its kind. Scheduled zone alerts exist, for example [in Waze](https://support.google.com/waze/answer/14964557?hl=EN). That it prevents crashes. That a silent phone means a clear road. That it sees pedestrians.
