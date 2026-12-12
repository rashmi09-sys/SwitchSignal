// Writes the synthetic sites as replay files for `npm run cli -- prospect <url> --replay tests/fixtures/synthetic`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { SYNTHETIC } from '../tests/helpers/sites.ts'

const dir = 'tests/fixtures/synthetic'
mkdirSync(dir, { recursive: true })
SYNTHETIC.forEach((f, i) => {
  const name = `${String(i).padStart(2, '0')}-${f.endpoint}-${new URL(f.url).hostname}${new URL(f.url).pathname.replace(/[^a-z0-9]+/gi, '-')}`.replace(/-+$/, '')
  writeFileSync(`${dir}/${name}.json`, JSON.stringify(f, null, 2) + '\n')
})
console.log(`Wrote ${SYNTHETIC.length} synthetic fixtures to ${dir}`)
