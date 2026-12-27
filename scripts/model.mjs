import { createHash } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const local = fileURLToPath(new URL('../assets/models/CatIdle/CatIdle.p2lrt', import.meta.url))
const expected = 'f53a351bd7781a3af7cfa1d0397e025c2b2a39c7869d5d5e17ddfc905f2910c9'
function validate(file) {
  const bytes = readFileSync(file)
  if (createHash('sha256').update(bytes).digest('hex') !== expected)
    throw Error('Expected the CatIdle v3 export. Check the file and model version.')
  return bytes
}
function run() {
  if (process.argv[2] === 'import') {
    const source = process.argv[3] || process.env.CATIDLE_WEB
    if (!source) throw Error('Usage: npm run assets:import -- <CatIdle.p2lrt or export_web directory>')
    const file = resolve(source)
    const bytes = validate(statSync(file).isDirectory() ? join(file, 'CatIdle.p2lrt') : file)
    if (!existsSync(local)) {
      mkdirSync(dirname(local), { recursive: true })
      writeFileSync(local, bytes, { flag: 'wx' })
    }
  }
  if (!existsSync(local))
    throw Error(
      'Missing local model. See assets/models/README.md and run npm run assets:import -- <path>.',
    )
  validate(local)
  console.log('CatIdle v3 model verified.')
}
try {
  run()
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
