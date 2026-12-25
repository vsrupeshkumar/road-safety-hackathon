import { inr, s1 } from "./figures.mjs";
import { resultSentence } from "./results.mjs";

const n = (x) => x.toLocaleString("en-IN");
const css = `
@page{size:210mm 297mm;margin:0}
body{width:210mm;height:297mm;padding:13mm 15mm 11mm;font-size:10.4pt;line-height:1.45;overflow:hidden}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.4pt solid var(--orange);padding-bottom:3.4mm;margin-bottom:4.5mm}
h1{font-size:24pt;letter-spacing:-.03em;line-height:1;font-weight:800}h1 em{font-size:1.05em}
.meta{font-size:8.4pt;white-space:nowrap;text-align:right;color:var(--mute);line-height:1.45}
.pull{font-family:Instrument;font-style:italic;font-size:17pt;line-height:1.2;color:var(--orange);margin-bottom:4mm}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:5mm 8mm}
h2{font-size:11.6pt;font-weight:800;margin-bottom:.8mm;color:var(--navy)}
p{margin-bottom:1.4mm}.wide{grid-column:1/-1}
.num{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;background:var(--navy);color:#fff;border-radius:3mm;padding:4mm 5mm}
.num b{display:block;font-size:19pt;letter-spacing:-.03em;line-height:1.1;color:#ff8a4d}
.num span{font-size:8.6pt;line-height:1.35;display:block;color:#dbe3f7}
footer{border-top:.6pt solid #cdbfb5;margin-top:4mm;padding-top:2.4mm;font-size:8.6pt;color:var(--mute)}
`;
export function idea(f, style) {
  const { audit, withReview, two, cost } = f;
  const blind = audit.blind.reduce((a, b) => a + b);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>RoadRelay Crossing Check · one-page idea</title><style>${style}${css}</style><body>
<header><h1>RoadRelay <em>Crossing Check</em></h1><div class="meta">Road Safety Hackathon 2027 · CoERS, IIT Madras<br>Theme 2 · Two-wheeler riders and pedestrians<br>Team Autominds: Rupesh Kumar V S (lead), Rohit S, Abisheak S</div></header>
<div class="pull">The first rider of the morning reaches a blind crossing. The phone is offline. Who was supposed to send the third report?</div>
<div class="cols">
<section><h2>The problem</h2><p>RoadRelay warns a rider after three riders report the same spot within 15 minutes. That stops one false tap from alarming everyone. It also leaves the first riders with nothing. In our own lab, ${audit.blind[6]} of ${n(blind)} blind-crossing encounters were warned in time.</p></section>
<section><h2>Who it is for, and where</h2><p>Two-wheeler riders approaching a crossing whose view is blocked by a wall, a parked vehicle or a bend, and the people walking across it. The demo uses a mapped 6.5 km stretch of NH 16 in Bhubaneswar. The crossing in it is invented, not a surveyed hazard.</p></section>
<section><h2>The idea</h2><p>A blocked view is a lasting fact, so a person records it, and a second person checks it without seeing the first answer. The record says which stretch, which direction, why, and until when. It is stored on the phone. If a rider approaches from that direction with a good GPS fix, the phone can say: “Blind crossing ahead. View may be blocked.”</p></section>
<section><h2>What is different</h2><p>The record never counts as a rider's vote. ${two.peakCommunityCount} reports stay ${withReview.peakCommunityCount} reports. Each advisory names its source. When a record expires or is withdrawn, the advisory stops, and an old file cannot bring it back. The app never says the road is clear and never claims to have seen a pedestrian.</p></section>
<section class="wide num"><div><b>${s1(withReview.any.marginMs)} s</b><span>advisory before the modelled braking point in the demo case: two reports, phone offline. Without the record: ${two.any.outcome}.</span></div>${resultSentence(f, "cards")}</section>
<section><h2>How we tested it</h2>${resultSentence(f, "text")}</section>
<section><h2>What it cannot do</h2><p>It does nothing at a crossing nobody has reviewed. A wrong record gives a wrong advisory until someone withdraws it, and an offline phone cannot learn of a withdrawal. Real parallel roads are not solved. No rider, pedestrian or real crossing has been involved, and we claim no crash or injury reduction.</p></section>
<section><h2>Data and software</h2><p>Road deaths and shares: MoRTH, Road Accidents in India 2024. Map: OpenStreetMap contributors, ODbL. Scenarios, sites and reports: synthetic, with seeds in the repository. React, TypeScript, one Node process and a local offline cache. No API key and no account.</p></section>
<section><h2>Pilot and cost</h2><p>Owner: a pilot operator, for example a campus or fleet safety lead, with a named site reviewer, withdrawal owner and privacy contact. About ${inr(cost.perApproach.firstYear)} per approach in year one for ${cost.assumptions.approaches} approaches, at ₹${cost.assumptions.hourly} per person-hour. These are planning assumptions. No partner has agreed to a pilot.</p></section>
</div>
<footer>Next step: two parked phones, then a closed course with a screen and cones. Try it: run the app, choose “Test a blind crossing”. Code and evidence: github.com/vsrupeshkumar/road-safety-hackathon</footer></body></html>`;
}
