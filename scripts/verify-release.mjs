// 直接从 ZIP 读取并比对交付内容，避免校验到构建临时目录
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  appFiles,
  checkArchive,
  guide,
  label,
  manifest,
  notices,
  output,
} from './portable-files.mjs'
const dir = output(process.env.CATIDLE_OUTPUT)
const archive = path.join(dir, label + '.zip')
const digest = createHash('sha256')
for await (const bytes of createReadStream(archive)) digest.update(bytes)
assert.equal(
  readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').trim(),
  digest.digest('hex') + '  ' + label + '.zip',
)
const tar = process.platform === 'win32' ? 'tar.exe' : 'tar'
const entries = execFileSync(tar, ['-tf', archive], { encoding: 'utf8' }).trim().split(/\r?\n/)
checkArchive(entries)
assert.equal(entries.filter((name) => name.endsWith('.p2lrt')).length, 1)
assert.ok(!entries.some((name) => /\.(psd|psd2live|moc3|mp4|gif|png|jpg|jpeg|env)$/i.test(name)))
function unpack(file) {
  return execFileSync(tar, ['-xOf', archive, label + '/' + file], { maxBuffer: 24 * 1024 * 1024 })
}
assert.equal(unpack('resources/app/package.json').toString('utf8'), manifest)
assert.equal(unpack('README.md').toString('utf8'), guide())
for (const file of appFiles)
  assert.ok(unpack('resources/app/' + file).equals(readFileSync(file)), file)
for (const file of notices) assert.ok(unpack('notices/' + file).equals(readFileSync(file)), file)
for (const file of [
  'README.md',
  'notices/assets/models/README.md',
  'notices/THIRD_PARTY_NOTICES.md',
]) {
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
console.log(
  'Verified SHA-256,',
  entries.length,
  'archive entries,',
  appFiles.length,
  'application files, model, guide, licenses and character credits.',
)
