import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { NtExecutable, NtExecutableResource, Data, Resource } from 'resedit'
import bitmap from '../desktop/icon.cjs'
const require = createRequire(import.meta.url)
const { version, name, productName, main, type } = require('../package.json')
const files = require('../desktop/files.cjs')
const electron = require('electron')
const base = path.dirname(electron)
const output = path.resolve('dist')
const label = 'CatIdle-Pet-' + version + '-win-' + process.arch
fs.mkdirSync(output, { recursive: true })
// Stage in a fresh directory so leftover files cannot leak into a new ZIP.
const staging = fs.mkdtempSync(path.join(output, 'build-'))
const dest = path.join(staging, label)
const bundle = path.join(dest, 'resources/app')
if (process.platform !== 'win32') throw Error('Build this edition on Windows')
fs.mkdirSync(bundle, { recursive: true })
for (const f of fs.readdirSync(base)) {
  if (f === 'resources' || f === 'electron.exe') continue
  fs.cpSync(path.join(base, f), path.join(dest, f), { recursive: true })
}
for (const f of [
  ...Object.keys(files),
  ...[
    'main.cjs',
    'companion.cjs',
    'preferences.cjs',
    'settings-preload.cjs',
    'generate.cjs',
    'facts.cjs',
    'context.cjs',
    'daily.cjs',
    'lines.cjs',
    'chatter.cjs',
    'store.cjs',
    'memory.cjs',
    'questions.cjs',
    'todos.cjs',
    'reminders.cjs',
    'todo-panel.cjs',
    'todos-preload.cjs',
    'privacy.cjs',
    'history.cjs',
    'notices.cjs',
    'hook.cjs',
    'hooks.cjs',
    'trust.cjs',
    'quota-client.cjs',
    'quota.cjs',
    'files.cjs',
    'window.cjs',
    'drag.cjs',
    'icon.cjs',
    'preload.cjs',
    'smoke.cjs',
    'wheel-smoke.cjs',
    'todos-smoke.cjs',
    'quota-smoke.cjs',
    'cross-smoke.cjs',
    'recall-smoke.cjs',
    'edge-smoke.cjs',
    'upgrade-smoke.cjs',
    'integration.cjs',
    'quotes.txt',
  ].map((x) => 'desktop/' + x),
])
  fs.cpSync(f, path.join(bundle, f))
for (const f of [
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'assets/models/README.md',
  'vendor/psd2live/LICENSE',
  'vendor/psd2live/licenses',
]) {
  fs.cpSync(f, path.join(dest, 'notices', f), { recursive: true })
}
for (const f of [
  'package.json',
  'index.cjs',
  'src/koffi/index.cjs',
  'src/koffi/src/static.cjs',
  'LICENSE.txt',
]) {
  const file = path.join('node_modules/koffi', f)
  fs.cpSync(file, path.join(bundle, file))
}
const nativeModule = path.join('node_modules/@koromix', 'koffi-win32-' + process.arch)
fs.cpSync(nativeModule, path.join(bundle, nativeModule), { recursive: true })
fs.writeFileSync(
  path.join(bundle, 'package.json'),
  JSON.stringify({ version, name, productName, main, type }),
)
fs.writeFileSync(
  path.join(dest, 'README.md'),
  fs
    .readFileSync('docs/desktop.zh-CN.md', 'utf8')
    .replace('../assets/models/README.md', 'notices/assets/models/README.md'),
)
function icon(size) {
  const pixels = bitmap(size),
    row = Math.ceil(size / 32) * 4
  const data = Buffer.alloc(40 + pixels.length + row * size)
  data.writeUInt32LE(40)
  data.writeUInt32LE(size, 4)
  data.writeUInt32LE(size * 2, 8)
  data.writeUInt16LE(1, 12)
  data.writeUInt16LE(32, 14)
  for (let y = 0; y < size; y++) {
    const start = (size - 1 - y) * size * 4
    pixels.copy(data, 40 + y * size * 4, start, start + size * 4)
    for (let x = 0; x < size; x++)
      if (!pixels[start + x * 4 + 3])
        data[40 + pixels.length + y * row + (x >> 3)] |= 128 >> (x % 8)
  }
  return Data.IconItem.from(size, size, data)
}
const exe = NtExecutable.from(fs.readFileSync(electron))
const res = NtExecutableResource.from(exe)
for (const { id, lang } of Resource.IconGroupEntry.fromEntries(res.entries))
  Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    id,
    lang,
    [16, 32, 48, 64, 128, 256].map(icon),
  )
for (const vi of Resource.VersionInfo.fromEntries(res.entries)) {
  for (const lang of vi.getAllLanguagesForStringValues()) {
    vi.setFileVersion(version + '.0', lang.lang)
    vi.setProductVersion(version + '.0', lang.lang)
    vi.setStringValues(lang, {
      ProductName: productName,
      FileDescription: 'CatIdle Desktop Pet',
      OriginalFilename: 'CatIdle.exe',
      InternalName: 'CatIdle',
      CompanyName: '',
    })
  }
  vi.outputToResourceEntries(res.entries)
}
res.outputResource(exe)
fs.writeFileSync(path.join(dest, 'CatIdle.exe'), Buffer.from(exe.generate()))
console.log(dest)
execFileSync('tar.exe', ['-a', '-cf', path.join(output, label + '.zip'), label], { cwd: staging })
const list = execFileSync('tar.exe', ['-tf', label + '.zip'], { cwd: output, encoding: 'utf8' })
for (const file of [
  '/CatIdle.exe',
  ...Object.keys(files).map((name) => '/resources/app/' + name),
  '/notices/THIRD_PARTY_NOTICES.md',
  '/notices/assets/models/README.md',
  '/notices/vendor/psd2live/LICENSE',
  '/LICENSES.chromium.html',
  '/koffi/LICENSE.txt',
  '/quotes.txt',
  '/koffi.node',
])
  if (!list.includes(file)) throw Error(file + ' not packaged')
const digest = createHash('sha256')
for await (const chunk of fs.createReadStream(path.join(output, label + '.zip')))
  digest.update(chunk)
fs.writeFileSync(
  path.join(output, 'SHA256SUMS.txt'),
  digest.digest('hex') + '  ' + label + '.zip\n',
)
console.log('Archive and SHA256SUMS.txt ready in', output)
