// Slides 6 and 7 and the result lines of the idea page, all from the committed trial result.
const n = (x) => x.toLocaleString("en-IN");
const p1 = (x) => x.toFixed(1);
const connected = (f) => f.evaluation.comparisons.find((c) => c.id === "connected-100");
const cut = (f) => f.evaluation.comparisons.find((c) => c.id === "disconnected-100");

export function resultSlide(f, foot) {
  const c = connected(f);
  const t = c.timing.blindCrossings;
  const a = c.alerts;
  const d = c["E-minus-D"];
  const t2 = cut(f).timing.blindCrossings;
  const bars = [
    ["Riders' reports only", t.D, a.D],
    ["Reports + site review", t.E, a.E],
    ["Reports + simple 300 m alert", t.S, a.S],
    ["300 m alert + direction check", t.N, a.N],
  ];
  const most = Math.max(...bars.map((b) => b[2].falsePer100Traversals));
  const row = ([name, time, wrong], i) => {
    const ours = i === 1;
    const w = (time.timelyPer100 / 100) * 300;
    const v = (wrong.falsePer100Traversals / most) * 300;
    return `<g transform="translate(0 ${46 + i * 60})"><text y="28" font-size="20" font-weight="${ours ? 800 : 500}" fill="#141a2e">${name}</text>
    <rect x="330" y="4" width="${w}" height="34" rx="4" fill="${ours ? "#1f8a4c" : "#0b1f4d"}"/><text x="${342 + w}" y="28" font-size="20" font-weight="800" fill="#141a2e">${p1(time.timelyPer100)}%</text>
    <rect x="752" y="4" width="${v}" height="34" rx="4" fill="#f25a12"/><text x="${764 + v}" y="28" font-size="20" font-weight="800" fill="#141a2e">${p1(wrong.falsePer100Traversals)}</text></g>`;
  };
  return `<section class="slide">
  <div class="k">Pre-declared simulation, ${n(c.alerts.D.traversals)} rides per arm</div>
  <h2>More riders were warned in time. <em>More were also warned wrongly.</em></h2>
  <svg width="1152" height="270" viewBox="0 0 1152 270" style="margin-top:22px">
    <text x="330" y="24" font-size="16" font-weight="700" fill="#5a6078">Blind crossings warned in time</text><text x="752" y="24" font-size="16" font-weight="700" fill="#5a6078">Wrong alerts per 100 rides</text>
    ${bars.map(row).join("")}
  </svg>
  <div class="grid" style="grid-template-columns:1fr 1fr 1fr;gap:36px;margin-top:20px">
    <div><p style="font-size:19px;font-weight:800;margin-bottom:6px;color:#c23f05">Our own gate failed</p><p class="small">We allowed ${f.margin} extra wrong alerts per 100 rides. Reviews added ${p1(d.falseAlerts.estimate)} (95% interval ${p1(d.falseAlerts.low)} to ${p1(d.falseAlerts.high)}).</p></div>
    <div><p style="font-size:19px;font-weight:800;margin-bottom:6px">The gain in timing</p><p class="small">${n(t.D.timely)} to ${n(t.E.timely)} of ${n(t.E.eligible)} encounters, +${p1(d.timelyBlindCrossings.estimate)} points. By crossing instead of by morning, the interval is ${p1(d.timelyBlindCrossingsBySite.low)} to ${p1(d.timelyBlindCrossingsBySite.high)}.</p></div>
    <div><p style="font-size:19px;font-weight:800;margin-bottom:6px">With data cut</p><p class="small">Reports only fall to ${n(t2.D2.timely)} of ${n(t2.D2.eligible)}. With reviews already on the phone: ${n(t2.E2.timely)}.</p></div>
  </div>
  ${foot(6, "Synthetic, 6 held-out seeds, 95% intervals. Second trial: docs/Crossing-Protocol.md")}</section>`;
}

export function controlSlide(f, foot) {
  const { recordWrong, recordTrue } = connected(f).alerts.E.falseFromReviews;
  const total = recordWrong + recordTrue;
  const first = f.firstRun.gates.gate1_noLeaksNoRepeats.repeatedAlertsForOneMatchedApproach;
  const now = f.evaluation.gates.gate1_noLeaksNoRepeats.repeatedAlertsForOneMatchedApproach;
  const item = (title, text) => `<div style="border-top:1px solid #2a4487;padding:15px 0 14px"><p style="font-size:19px;font-weight:800;margin-bottom:4px">${title}</p><p class="small">${text}</p></div>`;
  const w = (recordWrong / total) * 500;
  const looks = f.people.results;
  const change = f.people.differences["E3-minus-E1"];
  const failed = Object.values(f.people.gates).filter((g) => g.pass === false).length;
  const bars = [["One person writes the record", "E1"], ["Two agree, 1 look in 4 copied", "E3"], ["Two agree, nobody copies", "E3-copy0"]].map(([name, arm], i) => {
    const v = looks[arm].alerts.falsePer100Traversals;
    const long = (v / looks.E1.alerts.falsePer100Traversals) * 190;
    return `<g transform="translate(0 ${i * 38})"><text y="21" font-size="15.5" font-weight="${i === 1 ? 800 : 500}" fill="#fff">${name}</text><rect x="258" y="3" width="${long}" height="26" fill="${i === 0 ? "#3a539b" : "#f25a12"}"/><text x="${266 + long}" y="22" font-size="17" font-weight="800" fill="#fff">${p1(v)}</text></g>`;
  }).join("");
  return `<section class="slide dark">
  <div class="k">What the failure taught us, and what we changed</div>
  <h2>Most wrong alerts start with a wrong record. <em>So a second person checks it.</em></h2>
  <div class="grid" style="grid-template-columns:500px 1fr;gap:64px;margin-top:26px">
    <div>
      <div class="big" style="color:var(--orange)">${Math.round((100 * recordWrong) / total)}%</div>
      <p class="small" style="margin:6px 0 14px">of the ${n(total)} wrong review alerts came from a record that was wrong: a bad position, a wrong direction, a view that had been cleared, or a crossing that never existed.</p>
      <svg width="500" height="92" viewBox="0 0 500 92"><rect width="${w}" height="40" fill="#f25a12"/><rect x="${w + 3}" width="${497 - w}" height="40" fill="#3a539b"/><text y="66" font-size="16" font-weight="700" fill="#fff">Record wrong, ${n(recordWrong)}</text><text x="500" y="66" text-anchor="end" font-size="16" font-weight="700" fill="#fff">Record right, alert wrong, ${n(recordTrue)}</text></svg>
      <p style="font-size:17px;font-weight:800;margin:8px 0 8px">Wrong alerts per 100 rides, ${f.people.worlds} other invented roads</p>
      <svg width="500" height="112" viewBox="0 0 500 112">${bars}</svg>
    </div>
    <div>
      ${item("The second person cannot see the first answer", `If they differ, a third decides. Wrong alerts fell by ${p1(-change.falseAlerts.estimate)} per 100 rides (${p1(-change.falseAlerts.high)} to ${p1(-change.falseAlerts.low)}). Warnings in time fell from ${p1(looks.E1.timing.timelyPer100)}% to ${p1(looks.E3.timing.timelyPer100)}%. ${failed} of its 4 pre-declared gates still fail.`)}
      ${item("A simple rule comes close", `A 300 m alert with one direction check: ${n(connected(f).timing.blindCrossings.N.timely)} in time, ${p1(connected(f).alerts.N.falsePer100Traversals)} wrong per 100 rides. The record and its direction matter more than our extra logic.`)}
      ${item("Reviews found bugs, so we ran a new trial", `The first trial alerted ${first} approaches twice, and slow riders could get the wrong direction. We fixed both and used new seeds: ${now} repeats. Both results are kept.`)}
      ${item("What we cannot fix yet", "An offline phone does not hear about a withdrawal. A crossing nobody reviewed stays silent. Parallel roads can fool a phone.")}
    </div>
  </div>
  ${foot(7, "The survey mistakes in the simulation are our assumptions. A real survey may be better or worse.")}</section>`;
}

export function resultSentence(f, form) {
  const c = connected(f);
  const t = c.timing.blindCrossings;
  const a = c.alerts;
  if (form === "cards")
    return `<div><b>${p1(t.D.timelyPer100)}% → ${p1(t.E.timelyPer100)}%</b><span>blind crossings warned in time in simulation, ${n(t.D.timely)} and ${n(t.E.timely)} of ${n(t.E.eligible)}.</span></div><div><b>${p1(a.D.falsePer100Traversals)} → ${p1(a.E.falsePer100Traversals)}</b><span>wrong alerts per 100 rides. This failed our own limit, so we claim no improvement yet.</span></div>`;
  const { recordWrong, recordTrue } = a.E.falseFromReviews;
  return `<p>We fixed the rules first, then ran ${n(f.evaluation.comparisons[0].alerts.D.traversals)} simulated rides with a flawed site list. ${Math.round((100 * recordWrong) / (recordWrong + recordTrue))}% of wrong review alerts came from wrong records. So we added a two-person check. On ${f.people.worlds} other invented roads it cut wrong alerts from ${p1(f.people.results.E1.alerts.falsePer100Traversals)} to ${p1(f.people.results.E3.alerts.falsePer100Traversals)} per 100 rides. That is still above our limit.</p>`;
}
