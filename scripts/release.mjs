// Builds release/RoadRelay-source.zip from the committed tree, then checks what went in.
// npm run release      Exit 0 = archive written and clean, 1 = a check failed, 2 = cannot run.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const required = [
  "README.md", "package.json", "package-lock.json", "server.mjs", "vite.config.ts", "playwright.config.ts",
  "src/crossing.ts", "src/evaluate/crossing.ts", "scripts/check-crossing.mjs", "scripts/crossing-evaluation.mjs",
  "docs/Crossing-Protocol.md", "docs/Claims.md", "docs/Pilot.md",
];
const forbiddenPath = /(^|\/)(\.git|node_modules|\.data|dist|release|test-results|playwright-report|\.claude)(\/|$)|\.(sqlite3?|db|pem|key|p12)(-\w+)?$|(^|\/)\.env/;
const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{36}\b|\bsk-[A-Za-z0-9_-]{32,}\b|\bAIza[0-9A-Za-z_-]{35}\b/;
const media = /\.(mp4|webm|pdf|pptx|webp|png|jpg|woff2?)$/;

const problems = [];
let commit;
try {
  commit = git("rev-parse", "HEAD").trim();
} catch {
  console.error("Run this inside a git checkout.");
  process.exit(2);
}
const dirty = git("status", "--porcelain", "--untracked-files=no").trim();
if (dirty) problems.push(`uncommitted changes would be left out:\n${dirty}`);

const entries = git("ls-tree", "-r", "-l", "HEAD").trim().split("\n").map((line) => {
  const [, mode, , , size, path] = /^(\d+) (\w+) (\w+)\s+(\S+)\t(.*)$/.exec(line);
  return { mode, size: Number(size), path };
});
const names = new Set(entries.map((e) => e.path));
for (const path of required) if (!names.has(path)) problems.push(`missing: ${path}`);
for (const { path, size, mode } of entries) {
  if (forbiddenPath.test(path)) problems.push(`must not ship: ${path}`);
  if (mode === "120000") problems.push(`symbolic link: ${path}`);
  if (media.test(path)) {
    if (size < 200) problems.push(`media file is a pointer or empty: ${path} (${size} bytes)`);
  } else if (size < 4e6 && secret.test(git("show", `HEAD:${path}`))) problems.push(`looks like a secret: ${path}`);
}
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join("\n"));
  process.exit(1);
}

mkdirSync("release", { recursive: true });
const zip = "release/RoadRelay-source.zip";
const note = "release/RELEASE.txt";
rmSync(zip, { force: true });
writeFileSync(note, `RoadRelay source\ncommit ${commit}\ncommitted ${git("show", "-s", "--format=%cI", "HEAD").trim()}\nfiles ${entries.length}\n\nStart with README.md.\n`);
git("archive", "--format=zip", "--prefix=RoadRelay/", `--add-file=${note}`, "-o", zip, "HEAD");
const bytes = readFileSync(zip);
const sha256 = createHash("sha256").update(bytes).digest("hex");
writeFileSync(`${zip}.sha256`, `${sha256}  RoadRelay-source.zip\n`);
console.log(JSON.stringify({ zip, commit, files: entries.length, megabytes: +(bytes.length / 1e6).toFixed(1), sha256 }, null, 2));
