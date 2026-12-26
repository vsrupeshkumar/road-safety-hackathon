import { inr, s1 } from "./figures.mjs";
import { resultSlide, controlSlide } from "./results.mjs";

const n = (x) => x.toLocaleString("en-IN");
const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;

const css = `
@page{size:1280px 720px;margin:0}
.slide{width:1280px;height:720px;position:relative;overflow:hidden;padding:52px 64px 56px;page-break-after:always;break-after:page;background:var(--cream)}
.slide:last-child{page-break-after:auto;break-after:auto}
.dark{background:var(--navy);color:#fff}
.k{font-size:15px;font-weight:700;color:var(--orange);margin-bottom:10px}
h1{font-size:74px;line-height:1.02;font-weight:800;letter-spacing:-.035em}
h2{font-size:43px;line-height:1.08;font-weight:800;letter-spacing:-.03em;max-width:1120px}
h1 em{font-size:1.08em;letter-spacing:-.01em}h2 em{font-size:1.1em;letter-spacing:-.01em}
.lead{font-size:21px;line-height:1.45;margin-top:14px;max-width:1050px;color:var(--mute)}
.dark .lead{color:#c5cfe8}
.foot{position:absolute;left:64px;right:64px;bottom:22px;display:flex;justify-content:space-between;font-size:13.5px;color:var(--mute)}
.dark .foot{color:#9fadcf}
.foot b{font-weight:700}
.big{font-size:60px;font-weight:800;letter-spacing:-.04em;line-height:1}
.small{font-size:16px;line-height:1.45;color:var(--mute)}
.dark .small{color:#c5cfe8}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px 24px}
.dark .card{background:var(--navy2);border-color:#2a4487}
.grid{display:grid;gap:22px}
svg{display:block}svg text{font-family:Manrope,sans-serif}
table{border-collapse:collapse;width:100%;font-size:18px}
th{font-size:15px;text-align:right;font-weight:700;color:var(--mute);padding:8px 10px;border-bottom:2px solid var(--ink)}
td{padding:11px 10px;text-align:right;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
th:first-child,td:first-child{text-align:left;padding-left:0}
.hot td{font-weight:800}.hot td:first-child{color:var(--orange)}
li{margin:0 0 9px 20px}
`;
const foot = (i, source) => `<div class="foot"><span>${source}</span><span><b>RoadRelay</b> · Team Autominds · ${i} / 8</span></div>`;

function cover() {
  return `<section class="slide dark">
  <div class="k">Road Safety Hackathon 2027 · IIT Madras · Theme 2, two-wheeler riders and pedestrians</div>
  <h1 style="max-width:800px;margin-top:26px">Two riders reported it. <em>Who sends the third report?</em></h1>
  <p class="lead" style="max-width:640px;font-size:23px">RoadRelay warns a rider when three others agree. The first rider of the morning reaches a blind crossing with two reports and no network. <b style="color:#fff">Crossing Check</b> is what the phone can still say.</p>
  <svg width="430" height="560" viewBox="0 0 430 560" style="position:absolute;right:40px;top:88px" aria-label="A rider approaches a blind crossing with two of three reports">
    <path d="M150 560 L195 60 L265 60 L330 560Z" fill="#20387a"/>
    <g stroke="#fff" stroke-width="4" stroke-dasharray="26 24" opacity=".55"><path d="M240 560 L231 200"/></g>
    <g fill="#fff">${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${193 + i * 14} 118h8l3 40h-9z"/>`).join("")}</g>
    <path d="M60 60h112l-13 145H40z" fill="#3a539b"/><text x="104" y="138" fill="#dbe3f7" font-size="16" font-weight="700" text-anchor="middle">wall</text>
    <g transform="translate(240 430)"><ellipse cx="0" cy="44" rx="30" ry="8" fill="#0b1f4d" opacity=".5"/><rect x="-7" y="-20" width="14" height="66" rx="7" fill="#fff"/><path d="M-26 -2h52" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cy="-6" r="15" fill="#f25a12"/></g>
    <g transform="translate(290 210)"><rect width="136" height="186" rx="18" fill="#fff"/><text x="68" y="38" text-anchor="middle" font-size="15" font-weight="700" fill="#5a6078">No data</text><g transform="translate(26 62)"><circle cx="12" cy="12" r="12" fill="#0b1f4d"/><circle cx="42" cy="12" r="12" fill="#0b1f4d"/><circle cx="72" cy="12" r="10.5" fill="none" stroke="#f25a12" stroke-width="3" stroke-dasharray="5 4"/></g><text x="68" y="126" text-anchor="middle" font-size="23" font-weight="800" fill="#0b1f4d">2 of 3</text><text x="68" y="152" text-anchor="middle" font-size="14.5" fill="#5a6078">no warning yet</text></g>
  </svg>
  <div style="position:absolute;left:64px;bottom:64px;font-size:17px;line-height:1.6"><b>Team Autominds</b> · Rupesh Kumar V S (lead), Rohit S, Abisheak S<br><span style="color:#c5cfe8">github.com/vsrupeshkumar/road-safety-hackathon</span></div>
  ${foot(1, "Working prototype. All results are simulated. No field trial yet.")}</section>`;
}

function problem({ audit }) {
  const labels = ["Fewer than three riders reported at all", "Three existed, but not observed in time", "Never three fresh reports at one poll", "Reports made, not delivered in time", "Delivered, but not one matching group", "Group visible, no timely direction", "Warned in time"];
  const max = Math.max(...audit.all);
  const first = audit.all.slice(0, 3).reduce((a, b) => a + b);
  const bar = (v, i) => `<g transform="translate(0 ${i * 50})"><text x="0" y="25" font-size="17" font-weight="${i === 6 ? 800 : 500}" fill="#141a2e">${labels[i]}</text><rect x="350" y="6" width="${(v / max) * 300}" height="28" rx="4" fill="${i === 6 ? "#1f8a4c" : i < 3 ? "#f25a12" : "#0b1f4d"}"/><text x="${362 + (v / max) * 300}" y="27" font-size="18" font-weight="800" fill="#141a2e">${n(v)}</text></g>`;
  return `<section class="slide">
  <div class="k">The first-rider problem</div>
  <h2>Our own lab says most warnings fail <em>before the network matters.</em></h2>
  <div class="grid" style="grid-template-columns:740px 1fr;margin-top:34px;align-items:start">
    <svg width="740" height="352" viewBox="0 0 740 352">${audit.all.map(bar).join("")}</svg>
    <div class="grid" style="gap:18px">
      <div><div class="big" style="color:var(--orange)">${n(first)}</div><p class="small" style="margin-top:8px">of ${n(audit.totals.missed)} untimely encounters never had three fresh reports to send. A faster network cannot fix those.</p></div>
      <div><div class="big">${audit.blind[6]}<span style="font-size:28px;letter-spacing:-.02em">&nbsp;of ${n(audit.blind.reduce((a, b) => a + b))}</span></div><p class="small" style="margin-top:8px">blind-crossing encounters were warned in time (${pct(audit.blind[6], audit.blind.reduce((a, b) => a + b))}).</p></div>
    </div>
  </div>
  <p class="small" style="position:absolute;left:64px;bottom:62px;max-width:1120px">Three reports stay the rule, because one tap can be wrong or malicious. A blind wall does not change every morning, so it should not need three witnesses every morning.</p>
  ${foot(2, `${n(audit.totals.eligible)} synthetic encounters, first failed step counted once. scripts/roadrelay-audit.mjs`)}</section>`;
}

function axis(from, to, width) {
  return (ms) => ((ms - from) / (to - from)) * width;
}
function comparison({ two, withReview, cut }) {
  const x = axis(220_000, 350_000, 1130);
  const at = withReview.site.firstAheadMs;
  const { brakeAtMs, arriveAtMs } = withReview.site;
  const lane = (y, title, note, mark) => `<g transform="translate(0 ${y})"><text x="0" y="-16" font-size="20" font-weight="800" fill="#fff">${title}</text><text x="1130" y="-16" font-size="17" text-anchor="end" fill="#c5cfe8">${note}</text><rect width="1130" height="46" rx="8" fill="#142c66"/><rect x="${x(cut)}" width="${x(arriveAtMs) - x(cut)}" height="46" fill="#1b3678"/>${mark}</g>`;
  const line = (ms, label, color, anchor = "middle") => `<path d="M${x(ms)} 52v46M${x(ms)} 166v100" stroke="${color}" stroke-width="2.5" stroke-dasharray="${color === "#f25a12" ? "0" : "6 5"}"/><text x="${x(ms)}" y="288" font-size="16" font-weight="700" fill="${color}" text-anchor="${anchor}">${label}</text><text x="${x(ms)}" y="309" font-size="15" fill="#c5cfe8" text-anchor="${anchor}">${s1(ms)} s</text>`;
  return `<section class="slide dark">
  <div class="k">The working comparison</div>
  <h2>Same rider, same two reports, no network. <em>One extra record on the phone.</em></h2>
  <svg width="1150" height="320" viewBox="0 0 1150 320" style="margin-top:42px">
    ${lane(52, "Community reports only", `${two.peakCommunityCount} of 3 reports. Outcome: ${two.any.outcome}`, `<text x="${x(at) + 14}" y="30" font-size="17" fill="#c5cfe8">silent all the way to the crossing</text>`)}
    ${lane(166, "Community reports plus a reviewed site", `still ${withReview.peakCommunityCount} of 3 reports. Outcome: ${withReview.any.outcome}`, `<rect x="${x(at)}" width="${x(brakeAtMs) - x(at)}" height="46" fill="#f25a12"/><text x="${x(at) + 14}" y="30" font-size="17.5" font-weight="800" fill="#fff">“Blind crossing ahead. View may be blocked.”</text>`)}
    ${line(cut, "phone loses data", "#9fadcf")}${line(at, "advisory", "#f25a12").replace("52v46M", "166v0M")}${line(brakeAtMs, "modelled braking point", "#ffffff", "end")}${line(arriveAtMs, "crossing", "#9fadcf", "start")}
  </svg>
  <div class="grid" style="grid-template-columns:auto 1fr 1fr;gap:44px;margin-top:20px;align-items:start">
    <div><div class="big" style="color:var(--orange)">${s1(withReview.any.marginMs)} s</div><p class="small" style="margin-top:6px">before the braking point</p></div>
    <p class="small"><b style="color:#fff">The review never votes.</b> The crowd count stays at ${withReview.peakCommunityCount}. The phone names its source, “Offline site review · simulation”.</p>
    <p class="small"><b style="color:#fff">It can be taken away.</b> Expire it, withdraw it, ride the other way or lose GPS, and the advisory goes. Silence never means the road is clear.</p>
  </div>
  ${foot(3, "One matched synthetic case, not an average. Open the app and choose “Test a blind crossing”.")}</section>`;
}

function poll({ edge }) {
  const x = axis(300_000, 330_000, 1130);
  const brake = edge.onTime.replay.community.brakeAtMs;
  const polls = [300, 305, 310, 315, 320, 325].map((s) => (s + ((edge.pollMs / 1000) % 5)) * 1000).filter((t) => t <= 330_000);
  const lane = (y, side, title) => {
    const r = side.replay;
    const got = r.clientQuorumMs;
    const ok = r.community.outcome === "timely";
    return `<g transform="translate(0 ${y})"><text x="0" y="-18" font-size="20" font-weight="800" fill="#141a2e">${title}</text>
    <path d="M0 24H1130" stroke="#cbbdb3" stroke-width="3"/>${polls.map((t) => `<path d="M${x(t)} 12v24" stroke="#5a6078" stroke-width="3"/>`).join("")}
    <circle cx="${x(got)}" cy="24" r="13" fill="${ok ? "#1f8a4c" : "#f25a12"}"/><text x="${ok ? x(brake) - 14 : x(got) + 22}" y="60" font-size="18" font-weight="700" fill="${ok ? "#1f8a4c" : "#c23f05"}" text-anchor="${ok ? "end" : "start"}">${ok ? `phone sees it at ${got / 1000} s, ${s1(r.community.marginMs)} s to spare` : `phone sees it at ${got / 1000} s, too late`}</text></g>`;
  };
  return `<section class="slide">
  <div class="k">What a missed poll looks like</div>
  <h2>The third report arrives one millisecond later. <em>The rider gets no warning.</em></h2>
  <p class="lead">The phone asks for news every 5 seconds. A report that lands just after a check waits for the next one.</p>
  <svg width="1150" height="330" viewBox="0 0 1150 330" style="margin-top:34px">
    ${lane(48, edge.onTime, `Third report reaches the server at ${(edge.onTime.replay.serverQuorumMs / 1000).toFixed(3)} s`)}
    ${lane(178, edge.oneMsLater, `Third report reaches the server at ${(edge.oneMsLater.replay.serverQuorumMs / 1000).toFixed(3)} s`)}
    <path d="M${x(brake)} 20V270" stroke="#141a2e" stroke-width="3"/><text x="${x(brake)}" y="294" font-size="17" font-weight="800" text-anchor="middle" fill="#141a2e">modelled braking point, ${(brake / 1000).toFixed(3)} s</text>
    <text x="${x(polls[1])}" y="294" font-size="16" text-anchor="middle" fill="#5a6078">each mark is one check</text>
  </svg>
  <p class="small" style="margin-top:14px;max-width:1080px">A built edge case, found by running both sides of every poll. It says nothing about how common this delay is. It shows why a warning that depends on perfect timing needs something already on the phone.</p>
  ${foot(4, `Upload delays ${edge.onTime.uploadMs.toLocaleString("en-US")} ms and ${edge.oneMsLater.uploadMs.toLocaleString("en-US")} ms, frozen as a regression test`)}</section>`;
}

function engineering({ voice }) {
  const box = (x, y, w, h, title, lines, fill, ink = "#fff") => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="12" fill="${fill}"/><text x="20" y="34" font-size="19" font-weight="800" fill="${ink}">${title}</text>${lines.map((l, i) => `<text x="20" y="${62 + i * 25}" font-size="16.5" fill="${ink}" opacity=".88">${l}</text>`).join("")}</g>`;
  return `<section class="slide dark">
  <div class="k">Engineering</div>
  <h2>One pure function decides. <em>Everything else can be checked against it.</em></h2>
  <svg width="1152" height="262" viewBox="0 0 1152 262" style="margin-top:34px">
    <defs><marker id="a" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0L9 4.5L0 9z" fill="#9fadcf"/></marker></defs>
    ${box(0, 0, 320, 174, "What this phone knows now", ["its clock and last GPS fix", "speed and accuracy, if given", "last group snapshot", "installed site reviews"], "#142c66")}
    ${box(416, 0, 320, 174, "decideCrossing()", ["no network, no storage, no clock", "community and site kept apart", "one advisory per approach", "a reason code for every silence"], "#f25a12")}
    ${box(832, 0, 320, 174, "Three callers, same code", ["the lab in the browser", "a command-line check", "a small consumer, no React", "exit code 1 if a replay differs"], "#142c66")}
    <path d="M326 87H406" stroke="#9fadcf" stroke-width="3" marker-end="url(#a)"/><path d="M742 87H822" stroke="#9fadcf" stroke-width="3" marker-end="url(#a)"/>
    <g transform="translate(0 206)"><rect width="1152" height="52" rx="12" fill="none" stroke="#f25a12" stroke-width="2" stroke-dasharray="7 6"/><text x="20" y="33" font-size="17" fill="#fff"><tspan font-weight="800">Kept out of the function:</tspan> where the crossing really is, the true position, future reports, the scoring deadline.</text></g>
  </svg>
  <div class="grid" style="grid-template-columns:1.35fr 1fr 1fr 1fr;gap:30px;margin-top:40px">
    <p class="small"><b style="color:#ff9a66">The phone speaks.</b> On Live GPS it says confirmed group reports aloud, in English, Hindi, Odia or Tamil. It also says “GPS lost. No warnings until it returns.” In time in ${n(voice.heardInTime)} of ${n(voice.rides)} simulated rides. Not yet tried on the road.</p>
    <p class="small"><b style="color:#fff">Records have a life.</b> Draft, reviewed, withdrawn, expired. An old file cannot bring back a withdrawn site.</p>
    <p class="small"><b style="color:#fff">Imports are all or nothing.</b> A bad file leaves the last good set in place. A failed save is never shown as saved.</p>
    <p class="small"><b style="color:#fff">Works after a real cut.</b> The browser test drops the network, reloads the cached build and replays.</p>
  </div>
  ${foot(5, "src/crossing.ts, src/crossingPack.ts, scripts/check-crossing.mjs")}</section>`;
}

function pilot({ cost }) {
  const p = cost.perApproach;
  const a = cost.assumptions;
  return `<section class="slide dark">
  <div class="k">Pilot, cost and next step</div>
  <h2>The cost is a person coming back, <em>not the software.</em></h2>
  <div class="grid" style="grid-template-columns:480px 1fr;gap:48px;margin-top:32px">
    <div class="card"><div class="big" style="color:var(--orange)">${inr(p.firstYear)}</div><p class="small" style="margin:8px 0 16px">per maintained approach in year one, then ${inr(p.laterYear)}</p>
      <table style="color:#fff;font-size:17px"><tr><td>First inspection, two people</td><td>${inr(p.oneTime)}</td></tr><tr><td>Repeat visits, every ${a.reviewDays} days</td><td>${inr(p.reviews)}</td></tr><tr><td>Hosting, support, training (shared)</td><td>${inr(p.shared)}</td></tr></table>
      <p class="small" style="margin-top:14px">Assumes ${a.approaches} approaches and ₹${a.hourly} per person-hour. Planning figures, not quotes.</p></div>
    <div style="font-size:19px;line-height:1.45">
      <p style="font-weight:800;margin-bottom:10px">Three steps, each with a stop rule</p>
      <ol><li>Two parked phones. Stop if an expired or withdrawn record still speaks.</li><li>Closed course with a screen and cones, a marshal and written consent. No pedestrians.</li><li>An operator and a safety reviewer read every log, failures included.</li></ol>
      <p style="font-weight:800;margin:20px 0 8px">Then more places, by adding a file</p>
      <p class="small">A second site is a new record, not new code. A second road needs its own map and its own review.</p>
      <p style="font-weight:800;margin:20px 0 8px">The question only a pilot can answer</p>
      <p style="font-family:Instrument;font-style:italic;font-size:27px;line-height:1.2;color:#ff9a66">Will an operator still send a reviewer in month twelve?</p>
    </div>
  </div>
  ${foot(8, "docs/Pilot.md, scripts/pilot-cost.mjs. No partner has agreed to this yet.")}</section>`;
}

export const deck = (f, style) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>RoadRelay Crossing Check · Road Safety Hackathon 2027, IIT Madras</title><style>${style}${css}</style><body>${[cover(f), problem(f), comparison(f), poll(f), engineering(f), resultSlide(f, foot), controlSlide(f, foot), pilot(f)].join("")}</body></html>`;
