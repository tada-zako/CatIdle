// Verify the deliverable itself, including the attribution files inside the ZIP.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { version } = require('../package.json')
const label = 'CatIdle-Pet-' + version + '-win-' + process.arch
const archive = 'dist/' + label + '.zip'
const digest = createHash('sha256')
for await (const bytes of createReadStream(archive)) digest.update(bytes)
assert.equal(
  readFileSync('dist/SHA256SUMS.txt', 'utf8').trim(),
  digest.digest('hex') + '  ' + label + '.zip',
)
const tar = process.platform === 'win32' ? 'tar.exe' : 'tar'
const entries = execFileSync(tar, ['-tf', archive], { encoding: 'utf8' }).trim().split(/\r?\n/)
assert.ok(entries.every((name) => name.startsWith(label + '/') && !name.includes('../')))
assert.ok(entries.includes(label + '/CatIdle.exe'))
assert.equal(entries.filter((name) => name.endsWith('.p2lrt')).length, 1)
assert.ok(!entries.some((name) => /\.(psd|psd2live|moc3|mp4|gif|png|jpg|jpeg|env)$/i.test(name)))
function unpack(file) {
  return execFileSync(tar, ['-xOf', archive, label + '/' + file], { maxBuffer: 24 * 1024 * 1024 })
}
const model = 'assets/models/CatIdle/CatIdle.p2lrt'
assert.ok(unpack('resources/app/' + model).equals(readFileSync(model)))
for (const file of ['README.md', 'notices/assets/models/README.md', 'notices/THIRD_PARTY_NOTICES.md']) {
  const text = unpack(file).toString('utf8')
  for (const link of [
    'https://space.bilibili.com/4168597)',
    'https://x.com/shino_ojisan)',
    'https://x.com/shino_ojisan/status/2135037455304982661)',
    'https://github.com/shino369)',
  ]) {
    assert.ok(text.includes(link), file + ' missing ' + link)
  }
}
console.log('Verified SHA-256, archive layout, model bytes and character credits.')
