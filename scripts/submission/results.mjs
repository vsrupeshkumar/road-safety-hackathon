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
  const N = f.posthoc.connected.N;
  const bars = [
    ["Riders' reports only", t.D, a.D],
    ["Reports + site review", t.E, a.E],
    ["Reports + simple 300 m alert", t.S, a.S],
    ["300 m alert + direction check*", N.timing, N.alerts],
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
  ${foot(6, "Synthetic, 6 held-out seeds, 95% intervals. *Added after the trial, following a review. docs/Crossing-Protocol.md")}</section>`;
}

export function controlSlide(f, foot) {
  const { recordWrong, recordTrue } = connected(f).alerts.E.falseFromReviews;
  const total = recordWrong + recordTrue;
  const first = f.firstRun.gates.gate1_noLeaksNoRepeats.repeatedAlertsForOneMatchedApproach;
  const now = f.evaluation.gates.gate1_noLeaksNoRepeats.repeatedAlertsForOneMatchedApproach;
  const item = (title, text) => `<div style="border-top:1px solid #2a4487;padding:15px 0 14px"><p style="font-size:19px;font-weight:800;margin-bottom:4px">${title}</p><p class="small">${text}</p></div>`;
  const w = (recordWrong / total) * 500;
  return `<section class="slide dark">
  <div class="k">What the failure taught us</div>
  <h2>Most wrong alerts <em>start with a wrong record.</em></h2>
  <div class="grid" style="grid-template-columns:500px 1fr;gap:64px;margin-top:36px">
    <div>
      <div class="big" style="color:var(--orange)">${Math.round((100 * recordWrong) / total)}%</div>
      <p class="small" style="margin:8px 0 20px;font-size:18px">of the ${n(total)} wrong review alerts came from a record that was wrong: a bad position, a wrong direction, a view that had been cleared, or a crossing that never existed.</p>
      <svg width="500" height="92" viewBox="0 0 500 92"><rect width="${w}" height="40" fill="#f25a12"/><rect x="${w + 3}" width="${497 - w}" height="40" fill="#3a539b"/><text y="66" font-size="16" font-weight="700" fill="#fff">Record wrong, ${n(recordWrong)}</text><text x="500" y="66" text-anchor="end" font-size="16" font-weight="700" fill="#fff">Record right, alert wrong, ${n(recordTrue)}</text></svg>
      <p class="small" style="margin-top:12px">So the pilot starts with two people at the site, an expiry date, and one named person who can withdraw a record.</p>
    </div>
    <div>
      ${item("A reviewer beat our baseline", `One direction check on the simple alert nearly matches us: ${n(f.posthoc.connected.N.timing.timely)} in time, ${p1(f.posthoc.connected.N.alerts.falsePer100Traversals)} wrong per 100 rides. The record and its direction matter more than our extra logic.`)}
      ${item("A bug we kept on the record", `The first held-out run alerted ${first} approaches twice. We fixed the cause and ran the same trial again: ${now}. Both result files are in the repository.`)}
      ${item("A record can leave", "Drafts never warn. Records expire. A withdrawal beats every older file.")}
      ${item("What we cannot fix yet", "An offline phone does not hear about a withdrawal. A crossing nobody reviewed stays silent. Parallel roads can fool a phone.")}
      ${item("What we never say", "“Road clear”, “pedestrian detected”, or a safe speed.")}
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
  return `<p>We fixed the rules first, then ran ${n(f.evaluation.comparisons[0].alerts.D.traversals)} simulated rides with a site list that contains mistakes. ${Math.round((100 * recordWrong) / (recordWrong + recordTrue))}% of wrong review alerts came from wrong records, so the pilot starts with the survey, not the app. A plain 300 m alert with one direction check did nearly as well as our full logic, so the record matters most.</p>`;
}
