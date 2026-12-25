# Use the crossing check without the app

Everything here is synthetic. No file describes a real or surveyed crossing.
You need Node 22.14 or newer and `npm ci`. Run the commands from the repository root.

## Run the example

```sh
node --experimental-strip-types examples/crossing/consumer.mjs
```

It reads `observations.jsonl` and `sites.json` and prints the advisory and the reason codes
for each observation. You can pass your own two files.

"No advisory" means that nothing can be claimed. It never means that the road is clear.

## Replay and check a case

```sh
CLI="node --experimental-strip-types scripts/check-crossing.mjs"
$CLI run examples/crossing/fixtures/two-reports-review-offline.json
$CLI verify examples/crossing/fixtures
$CLI edges examples/crossing/fixtures/third-report-2000ms.json
```

`npm run crossing` checks all the fixtures. Exit code 0 means as expected, 1 means the replay
gave something else, and 2 means the file or the command could not be used.

## Add a second crossing without changing code

For the example consumer:

1. Copy a record in `sites.json`.
2. Give it a new `siteId` and set `fromM` and `toM`, in metres along the corridor.
   A crossing can be 1 to 200 m long.
3. Set `direction`. 1 is Baramunda toward Vani Vihar, -1 is the other way. One record covers
   one direction.
4. Set `reviewedAtMs` and `expiresAtMs` in UTC milliseconds. They can be at most 180 days apart.
5. Run the consumer again. `demo-crossing-2100` was added in this way.

For a checked case:

1. Copy a file in `fixtures/` and give it a new `id`.
2. Add the record to `inputs.sites`. Move `inputs.rider.startM` so the ride passes it.
   Put the synthetic crossing in `truth.hazards`. The truth is only used for scoring.
3. Compute the expected values, then read them before you trust them:

```sh
$CLI record my-case.json --out examples/crossing/fixtures/my-case.json
$CLI run examples/crossing/fixtures/my-case.json
npm run crossing
```

`record` does not replace a file unless you add `--write`.

## Use it in other code

Import `decideCrossing` and `initialState` from `src/crossing.ts`. Call it once a second with the
handset clock, the newest fix or `null`, the road match, the group spots and the site records.
Keep the `next` state that it returns and pass it to the next call.

`road` must come from your own map matcher. This project has no parallel-road model, so send
`ambiguous` if you cannot tell. The policy then makes no claim from a review.
