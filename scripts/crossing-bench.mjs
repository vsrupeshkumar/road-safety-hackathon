// How long one decision takes, by number of installed reviews. No index is used: the list
// is scanned once per decision. Results depend on the machine, so it is printed with them.
// npm run crossing:bench [-- --json]
import { gzipSync } from "node:zlib";
import { cpus } from "node:os";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { corridorId, decideCrossing, initialState } from "../src/crossing.ts";
import { demoSites, scenarioEpochMs } from "../src/evaluate/crossing.ts";

const t0 = scenarioEpochMs;
const makeSites = (count, overlap) =>
  Array.from({ length: count }, (_, i) => {
    const fromM = overlap ? 3000 + (i % 40) : Math.round(((i + 0.5) * 6300) / count);
    return { ...demoSites[0], siteId: `bench-${i}`, fromM, toM: fromM + 50, direction: i % 2 ? -1 : 1 };
  });
const at = (list, q) => list[Math.min(list.length - 1, Math.floor(q * list.length))];
const us = (ns) => +(ns / 1000).toFixed(1);

/** One ride at 10 m/s, one decision per second. */
function ride(sites, times) {
  let ahead = 0;
  let state = initialState();
  for (let s = 0; s < 400; s++) {
    const nowMs = t0 + s * 1000;
    const fix = { m: 1200 + s * 10, accuracy: 8, t: nowMs, speed: 10 };
    const start = process.hrtime.bigint();
    const { decision, next } = decideCrossing({ nowMs, fix, road: "matched", corridorId, community: [], sites }, state);
    times.push(Number(process.hrtime.bigint() - start));
    state = next;
    if (decision.site.state === "ahead") ahead++;
  }
  // A ride that never meets a review would only time the early exits.
  if (!ahead) throw Error("The bench ride produced no advisory, so its timings mean nothing");
}
const rows = [];
let coldNs = null;
for (const [count, overlap] of [[1, false], [20, false], [100, false], [100, true], [1000, false], [1000, true]]) {
  const sites = makeSites(count, overlap);
  const first = [];
  ride(sites, first);
  coldNs ??= first[0];
  const times = [];
  const rounds = count === 1000 ? 5 : 25;
  for (let i = 0; i < rounds; i++) ride(sites, times);
  times.sort((a, b) => a - b);
  rows.push({ sites: count, allOverlapping: overlap, decisions: times.length, medianUs: us(at(times, 0.5)), p95Us: us(at(times, 0.95)), p99Us: us(at(times, 0.99)), listBytes: JSON.stringify(sites).length });
}
const bundle = existsSync("dist/assets")
  ? readdirSync("dist/assets").filter((f) => /^(RelayLab|index)-.*\.(js|css)$/.test(f)).map((f) => {
      const b = readFileSync(`dist/assets/${f}`);
      return { file: f, bytes: b.length, gzipBytes: gzipSync(b).length };
    })
  : "run npm run build first";
const out = { node: process.version, cpu: cpus()[0]?.model, coldFirstDecisionUs: us(coldNs), rows, bundle };
if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 1));
else {
  console.log(`${out.cpu}, Node ${out.node}. First decision after start: ${out.coldFirstDecisionUs} µs`);
  console.table(rows);
  console.table(bundle);
}
