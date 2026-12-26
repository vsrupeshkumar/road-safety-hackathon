// Every number on the slides and the idea page comes from here: recomputed from the code or
// read from a committed result file. Nothing is typed into the slides by hand.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { crossingCase, demoSites, pollEdges, replay } from "../../src/evaluate/crossing.ts";
import { pilotCost } from "../pilot-cost.mjs";

export const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const s1 = (ms) => (ms / 1000).toFixed(1);

export function figures() {
  const audit = JSON.parse(
    execFileSync("node", ["--experimental-strip-types", "scripts/roadrelay-audit.mjs", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
  );
  const cut = 235_000;
  const two = replay(crossingCase("two", "", { reports: 2, sites: demoSites, recipientOfflineFromMs: cut }), { useSites: false });
  const withReview = replay(crossingCase("two", "", { reports: 2, sites: demoSites, recipientOfflineFromMs: cut }));
  const [edge] = pollEdges(crossingCase("edge", ""));
  const evaluation = JSON.parse(readFileSync("docs/results/crossing-evaluation.json", "utf8"));
  const firstRun = JSON.parse(readFileSync("docs/results/trial-1/first-run.json", "utf8"));
  const people = JSON.parse(readFileSync("docs/results/second-look.json", "utf8"));
  const voice = JSON.parse(readFileSync("docs/results/live-voice.json", "utf8")).total;
  // Gate 3 of docs/Crossing-Protocol.md.
  const margin = 0.5;
  return { people, voice, firstRun, margin, audit, two, withReview, edge, evaluation, cost: pilotCost(), cut };
}
