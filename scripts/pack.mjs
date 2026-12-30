import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { NtExecutable, NtExecutableResource, Data, Resource } from 'resedit'
import bitmap from '../desktop/icon.cjs'
import {
  appFiles,
  checkArchive,
  guide,
  label,
  locale,
  manifest,
  notices,
  output as outputDir,
  runtime,
} from './portable-files.mjs'
const require = createRequire(import.meta.url)
const { version, productName } = require('../package.json')
const electron = require('electron')
const base = path.dirname(electron)
if (process.platform !== 'win32') throw Error('Build this edition on Windows')
const output = outputDir(process.env.CATIDLE_OUTPUT)
fs.mkdirSync(output, { recursive: true })
// 每次在独立目录中组装，旧文件不会混入新包
const staging = fs.mkdtempSync(path.join(output, 'build-'))
const dest = path.join(staging, label)
const bundle = path.join(dest, 'resources/app')
fs.mkdirSync(bundle, { recursive: true })
for (const f of runtime) fs.cpSync(path.join(base, f), path.join(dest, f))
for (const file of fs.readdirSync(path.join(base, 'locales'))) {
  const rel = 'locales/' + file
  if (locale.test(rel)) fs.cpSync(path.join(base, rel), path.join(dest, rel))
}
for (const f of appFiles) fs.cpSync(f, path.join(bundle, f))
for (const f of notices) fs.cpSync(f, path.join(dest, 'notices', f))
fs.writeFileSync(path.join(bundle, 'package.json'), manifest)
fs.writeFileSync(path.join(dest, 'README.md'), guide())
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
checkArchive(list.trimEnd().split(/\r?\n/))
const digest = createHash('sha256')
for await (const chunk of fs.createReadStream(path.join(output, label + '.zip')))
  digest.update(chunk)
fs.writeFileSync(
  path.join(output, 'SHA256SUMS.txt'),
  digest.digest('hex') + '  ' + label + '.zip\n',
)
console.log('Archive and SHA256SUMS.txt ready in', output)
