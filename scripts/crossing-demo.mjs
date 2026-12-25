// Records the captioned Crossing Check demo from the running build. Silent on purpose:
// the captions carry the story and a team member can speak over them.
// npm run build && npm run crossing:demo      needs ffmpeg and a Chromium (CHROMIUM_PATH)
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { crossingCase, demoSites, pollEdges, replay } from "../src/evaluate/crossing.ts";
import trial from "../src/data/crossing-evaluation.json" with { type: "json" };
import looks from "../src/data/second-look.json" with { type: "json" };

const out = process.argv[2] ?? "demo/RoadRelay-Crossing-Check.mp4";
const port = 4390;
const url = `http://127.0.0.1:${port}/`;
const work = mkdtempSync(join(tmpdir(), "roadrelay-demo-"));
const s1 = (ms) => (ms / 1000).toFixed(1);
const n = (x) => x.toLocaleString("en-IN");

// Every figure in a caption is computed here, not typed.
const [edge] = pollEdges(crossingCase("edge", ""));
const seen = (side) => Math.round(side.replay.clientQuorumMs / 1000);
const offline = replay(crossingCase("two", "", { reports: 2, sites: demoSites, recipientOfflineFromMs: 240_000 }));
const wrong = (arm) => looks.results[arm].alerts.falsePer100Traversals.toFixed(1);
const c = trial.comparisons.find((x) => x.id === "connected-100");
const t = c.timing.blindCrossings;
const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();

const server = spawn("node", ["server.mjs"], { env: { ...process.env, PORT: String(port), DATA_DIR: join(work, "data") }, stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; ; i++) {
  if (await fetch(url).then((r) => r.ok, () => false)) break;
  if (i > 60) throw Error("Server did not start");
  await wait(100);
}

const size = { width: 1600, height: 900 };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1.2 });
const page = await context.newPage();
const lines = [];
let current = "";
// The caption bar sits outside the app and is put back after each page load.
async function draw() {
  await page.evaluate((text) => {
    let bar = document.getElementById("demoCaption");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "demoCaption";
      bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#0b1f4d;color:#fff;font:600 31px/1.32 Inter,sans-serif;padding:20px 60px 22px;min-height:124px;display:flex;align-items:center;justify-content:space-between;gap:50px;box-sizing:border-box";
      bar.innerHTML = '<span></span><small style="font:600 17px/1.3 Inter,sans-serif;background:#f2b01e;color:#141414;padding:7px 12px;white-space:nowrap">Simulation</small>';
      document.body.append(bar);
      document.body.style.paddingBottom = "140px";
    }
    bar.firstChild.textContent = text;
  }, current);
}
let started = 0;
async function say(text) {
  current = text;
  lines.push({ at: (Date.now() - started) / 1000, text });
  await draw();
}
/** Wait until this many seconds into the recording. A step that overruns is an error, not a longer film. */
async function until(seconds) {
  const left = started + seconds * 1000 - Date.now();
  if (left < 0) throw Error(`Step ran ${-left} ms past ${seconds} s`);
  await wait(left);
}
const button = (name) => page.getByRole("button", { name });
const show = (selector, block = "start") =>
  page.locator(selector).first().evaluate((el, where) => {
    const y = el.getBoundingClientRect().top + scrollY - (where === "start" ? 90 : 230);
    scrollTo({ top: y, behavior: "smooth" });
  }, block);
const press = async (name) => {
  await button(name).evaluate((el) => {
    el.style.boxShadow = "0 0 0 6px #f25a12";
    setTimeout(() => { el.style.boxShadow = ""; }, 900);
  });
  await wait(450);
  await button(name).click();
};

try {
  await page.goto(url);
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  await wait(800);
  const frames = [];
  const cdp = await context.newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = join(work, `f${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, at: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  started = Date.now();
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080 });

  await say("The first rider of the morning reaches a blind crossing. Who was supposed to send the third report?");
  await until(6.5);
  await page.getByRole("link", { name: "Test a blind crossing" }).click();
  await page.locator(".cxAnswer").waitFor();
  await say("RoadRelay warns a rider after three people report the same place. Here only two did. The rider gets no warning.");
  await until(13);
  await show(".cxFollow");
  await say("The view of the crossing is blocked. The phone says only that no warning is confirmed. It never says the road is clear.");
  await until(19);

  await show(".cxPollPanel");
  await say(`What if the third report comes late? The phone asks every 5 seconds. This one lands just in time: seen at ${seen(edge.onTime)} s.`);
  await until(26);
  await press("Move receipt past the poll");
  await say(`One millisecond later, the phone sees it at ${seen(edge.oneMsLater)} s. That is after the modelled braking point. Too late.`);
  await until(34);

  await show(".cxSitePanel");
  await say("A blocked view does not change every morning. So a person can check the site while parked and save it on the phone.");
  await until(40);
  await press("Save draft");
  await say("But one person can be wrong. So a second person looks too, and the first answer is hidden from them.");
  await until(44.5);
  await press("Ask a second person");
  await wait(1200);
  await page.getByLabel("Blocked for some riders").check();
  await wait(500);
  await page.getByRole("group", { name: "Blocked for riders coming from" }).getByText("Baramunda toward").click();
  await page.getByLabel("Starts at (metres)").pressSequentially("3905", { delay: 110 });
  await page.getByLabel("Ends at (metres)").pressSequentially("3945", { delay: 110 });
  await until(51);
  await press("Save my answer");
  await say("Both name the same approach and the same place. If they differ, a third person decides.");
  await until(56);
  await press("Mark reviewed and install");
  await say("Now the record is on the phone. Next we cut this browser's network for real and reload the page.");
  await until(61);
  await page.locator(".cxDevice", { hasText: "stored here" }).waitFor();
  await context.setOffline(true);
  // With a recorder attached, Chromium forgets the offline flag on reload unless this session sets it too.
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.locator(".cxDevice", { hasText: "network off" }).waitFor();
  await page.reload();
  await page.locator(".cxAnswer").waitFor();
  await page.locator(".cxDevice", { hasText: "network off" }).waitFor();
  await say("Network off. The page and the record came back from this device.");
  await until(65.5);
  await press("Disconnect the rider");
  await say(`The rider's phone has no data either. The advisory comes ${s1(offline.any.marginMs)} s before the braking point. Still 2 of 3 reports: a review is not a vote.`);
  await until(75);
  await press("Expire the review");
  await say("Now try to break it. The review expires, and the advisory is gone.");
  await until(79.5);
  await press("Expire the review");
  await wait(700);
  await page.getByText("More inputs").click();
  await page.getByLabel("Reverse the approach").check();
  await say("With a valid date it is back. But it covers one direction. From the other side, the phone stays silent.");
  await until(86.5);

  await show("[aria-labelledby=cxTrialTitle]");
  await say(`Does it hold up? In ${n(trial.traversals)} simulated rides, timely warnings rose from ${n(t.D.timely)} to ${n(t.E.timely)} of ${n(t.E.eligible)} blind crossings.`);
  await until(94);
  await say(`Wrong alerts rose too, from ${c.alerts.D.falsePer100Traversals.toFixed(1)} to ${c.alerts.E.falsePer100Traversals.toFixed(1)} per 100 rides. That failed our own limit. Most came from wrong site records.`);
  await until(102.5);
  await show("#cxPeople");
  await say(`That is why a second person checks. On ${looks.worlds} other invented roads, wrong alerts fell from ${wrong("E1")} to ${wrong("E3")} per 100 rides. Still above our limit.`);
  await until(111.5);
  await say("Next: two parked phones, then a closed course. Would an operator still send a reviewer in month twelve?");
  await until(118);
  await cdp.send("Page.stopScreencast");
  const ended = frames.at(-1).at;
  const start = frames[0].at;
  const total = 118;

  // Frames arrive only when the picture changes, so each one is held until the next.
  const list = frames.map((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].at : Math.max(ended, start + total);
    return `file '${f.file}'\nduration ${Math.max(next - f.at, 0.001).toFixed(4)}`;
  });
  writeFileSync(join(work, "list.txt"), `${list.join("\n")}\nfile '${frames.at(-1).file}'\n`);
  mkdirSync(join(out, ".."), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(work, "list.txt"),
    "-vf", "fps=30,scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0b1f4d,format=yuv420p",
    "-t", String(total), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-movflags", "+faststart",
    "-metadata", `comment=RoadRelay build ${commit}. Simulation.`, out], { stdio: "inherit" });

  const stamp = (x) => {
    const ms = Math.round(x * 1000);
    const p = (v, w = 2) => String(v).padStart(w, "0");
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
  };
  const cues = lines.map((l, i) => `${stamp(l.at)} --> ${stamp(i + 1 < lines.length ? lines[i + 1].at : total)}\n${l.text}`);
  writeFileSync(out.replace(/\.mp4$/, ".vtt"), `WEBVTT\n\n${cues.join("\n\n")}\n`);
  console.log(`${out}: ${frames.length} frames, build ${commit}`);
} finally {
  await browser.close();
  server.kill();
  rmSync(work, { recursive: true, force: true });
}
