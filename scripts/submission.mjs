// Renders the pitch deck and idea page to PDF. Needs a Chromium (set CHROMIUM_PATH if it is not Playwright's).
// npm run submission
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { deck } from "./submission/deck.mjs";
import { idea } from "./submission/idea.mjs";
import { figures } from "./submission/figures.mjs";
import { style } from "./submission/style.mjs";

const f = figures();
const out = process.argv[2] ?? "docs/submission";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage();
async function pdf(html, name, options) {
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: `${out}/${name}`, printBackground: true, preferCSSPageSize: true, ...options });
  console.log(`${out}/${name}`);
}
await pdf(deck(f, style()), "RoadRelay-Crossing-Check-Deck.pdf", { width: "1280px", height: "720px" });
await pdf(idea(f, style()), "RoadRelay-Crossing-Check-Idea.pdf", { width: "210mm", height: "297mm" });
await browser.close();
