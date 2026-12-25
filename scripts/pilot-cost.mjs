// Cost per maintained crossing approach. Every input is a planning assumption, not a quote.
// node scripts/pilot-cost.mjs [--json] [--approaches=20] [--hourly=300] [--reviewDays=30]
import { pathToFileURL } from "node:url";

export const assumptions = {
  approaches: 20, // crossing approaches kept under review
  hourly: 300, // INR per person-hour, all roles
  surveyPeople: 2, // site reviewer plus a second person watching traffic
  surveyHours: 0.75, // first inspection of one approach, travel included
  entryHours: 1 / 6, // entering, checking and approving one record
  reviewDays: 30, // the synthetic pack also expires after 30 days
  reviewHours: 1 / 3, // one repeat visit by one reviewer
  extraVisits: 1, // unscheduled visits per approach per year (complaint, works, withdrawal)
  hostingMonth: 500, // midpoint of the 0-1,000 range in docs/Pilot.md section 3
  domainYear: 1000,
  supportHoursMonth: 4,
  trainingPeople: 3,
  trainingHours: 4, // two 2-hour sessions a year
};

export function pilotCost(change = {}) {
  const a = { ...assumptions, ...change };
  for (const [key, value] of Object.entries(a))
    if (!Number.isFinite(value) || value < 0) throw new Error(`${key} must be zero or more`);
  if (!Number.isInteger(a.approaches) || a.approaches < 1) throw new Error("approaches must be a whole number from 1");
  if (a.reviewDays <= 0) throw new Error("reviewDays must be more than 0");
  const oneTime = a.hourly * (a.surveyPeople * a.surveyHours + a.entryHours);
  const visits = 365 / a.reviewDays + a.extraVisits;
  const reviews = visits * a.reviewHours * a.hourly;
  const shared = {
    hosting: a.hostingMonth * 12 + a.domainYear,
    support: a.supportHoursMonth * 12 * a.hourly,
    training: a.trainingPeople * a.trainingHours * a.hourly,
  };
  const sharedEach = (shared.hosting + shared.support + shared.training) / a.approaches;
  return {
    assumptions: a,
    perApproach: { oneTime, reviews, shared: sharedEach, firstYear: oneTime + reviews + sharedEach, laterYear: reviews + sharedEach },
    sharedYear: shared,
    programmeFirstYear: a.approaches * (oneTime + reviews + sharedEach),
  };
}

const cases = [
  ["Base: 20 approaches, review every 30 days", {}],
  ["Only 5 approaches", { approaches: 5 }],
  ["100 approaches, same shared effort (optimistic)", { approaches: 100 }],
  ["Review every 15 days", { reviewDays: 15 }],
  ["Labour at twice the rate", { hourly: 600 }],
];

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const change = {};
  for (const argument of process.argv.slice(2)) {
    if (argument === "--json") continue;
    const match = /^--(\w+)=([\d.]+)$/.exec(argument);
    if (!match || !(match[1] in assumptions)) {
      console.error(`Unknown option ${argument}. Use --json or one of: ${Object.keys(assumptions).join(", ")}`);
      process.exit(2);
    }
    change[match[1]] = Number(match[2]);
  }
  const custom = Object.keys(change).length > 0;
  const rows = (custom ? [["Your inputs", change]] : cases).map(([name, extra]) => [name, pilotCost(extra)]);
  if (process.argv.includes("--json")) console.log(JSON.stringify(Object.fromEntries(rows), null, 2));
  else {
    const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
    console.log("| Case | One-time inspection | Reviews / year | Shared / year | First year | Later years |");
    console.log("| --- | --: | --: | --: | --: | --: |");
    for (const [name, { perApproach: p }] of rows)
      console.log(`| ${name} | ${inr(p.oneTime)} | ${inr(p.reviews)} | ${inr(p.shared)} | ${inr(p.firstYear)} | ${inr(p.laterYear)} |`);
    console.log("\nINR per maintained approach. Planning assumptions, not quotes.");
  }
}
