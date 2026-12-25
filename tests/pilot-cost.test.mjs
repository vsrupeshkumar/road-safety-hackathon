import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pilotCost } from "../scripts/pilot-cost.mjs";

test("cost per approach adds up by hand and shared cost falls with more approaches", () => {
  const { perApproach: p, sharedYear } = pilotCost();
  assert.equal(Math.round(p.oneTime), 500); // 300 x (2 x 0.75 + 1/6)
  assert.equal(Math.round(p.reviews), 1317); // (365/30 + 1) visits x 100
  assert.deepEqual(sharedYear, { hosting: 7000, support: 14400, training: 3600 });
  assert.equal(p.shared, 1250);
  assert.equal(Math.round(p.firstYear), 3067);
  assert.ok(pilotCost({ approaches: 5 }).perApproach.firstYear > p.firstYear);
  assert.throws(() => pilotCost({ approaches: 0 }));
  assert.throws(() => pilotCost({ reviewDays: 0 }));
});

test("the pilot plan quotes the calculator's figures", () => {
  const plan = readFileSync(new URL("../docs/Pilot.md", import.meta.url), "utf8");
  const { perApproach: p } = pilotCost();
  for (const value of [p.oneTime, p.reviews, p.shared, p.firstYear, p.laterYear])
    assert.ok(plan.includes(`₹${Math.round(value).toLocaleString("en-IN")}`), String(value));
});
