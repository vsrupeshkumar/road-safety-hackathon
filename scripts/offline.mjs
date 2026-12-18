import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { lengthM } from '../src/route.ts'
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name !== 'sw.js')
  .map(
    (e) => `./${(`${e.parentPath.replaceAll('\\', '/').slice(5)}/${e.name}`).replace(/^\//, '')}`,
  )
  .sort()
const source = readFileSync('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const f of files) hash.update(f).update(readFileSync(`dist/${f}`))
writeFileSync('dist/route-length.txt', String(lengthM))
writeFileSync(
  'dist/sw.js',
  source
    .replace('__HASH__', hash.digest('hex').slice(0, 16))
    .replace(/\[\s*['"]__ASSETS__['"]\s*\]/, JSON.stringify(files)),
)
