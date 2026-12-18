import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { relative, sep } from 'node:path'
import { lengthM } from '../src/route.ts'

// Only ship the app. The review kit may also be present under dist/codex,
// while route-length.txt and sw.js are outputs of this very build step.
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => relative('dist', `${e.parentPath}/${e.name}`).split(sep).join('/'))
  .filter((path) => !/^(?:codex\/|api\/|sw\.js$|route-length\.txt$)/.test(path))
  .sort()
if (!files.includes('index.html')) throw Error('Missing dist/index.html. Run the Vite build first.')
const manifest = JSON.stringify(
  files.map((file) => {
    const digest = createHash('sha256')
      .update(readFileSync(`dist/${file}`))
      .digest('base64')
    return [file, `sha256-${digest}`]
  }),
)
const source = readFileSync('scripts/worker.js', 'utf8')
const version = createHash('sha256').update(source).update(manifest).digest('hex').slice(0, 16)
const worker = source
  .replace('__HASH__', version)
  .replace(/\[\s*['"]__ASSETS__['"]\s*\]/, () => manifest)
if (!worker.includes(manifest)) throw Error('Offline manifest missing from service worker')
writeFileSync('dist/route-length.txt', String(lengthM))
writeFileSync('dist/sw.js', worker)
