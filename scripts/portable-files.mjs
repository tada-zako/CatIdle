import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { version, name, productName, main, type } = require('../package.json')
export const label = 'CatIdle-Pet-' + version + '-win-' + process.arch
export const manifest = JSON.stringify({ version, name, productName, main, type })
export function output(name = '') {
  if (
    name &&
    (!/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(name) || /^(?:con|nul|aux|prn|com\d|lpt\d)$/i.test(name))
  )
    throw Error('无效的 CATIDLE_OUTPUT 子目录名')
  return path.resolve('dist', name)
}
export const guide = () =>
  readFileSync('docs/desktop.zh-CN.md', 'utf8').replace(
    '../assets/models/README.md',
    'notices/assets/models/README.md',
  )

// 显式列出资源和包内自检入口，个人配置、开发脚本、测试产物都不随目录递归复制
export const appFiles = [
  ...Object.keys(require('../desktop/files.cjs')),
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
    'glass.cjs',
    'drag.cjs',
    'icon.cjs',
    'preload.cjs',
    'selftest/index.cjs',
    'selftest/wheel.cjs',
    'selftest/todos.cjs',
    'selftest/quota.cjs',
    'selftest/cross.cjs',
    'selftest/recall.cjs',
    'selftest/edge.cjs',
    'selftest/upgrade.cjs',
    'selftest/integration.cjs',
    'quotes.txt',
  ].map((x) => 'desktop/' + x),
  ...[
    'package.json',
    'index.cjs',
    'src/koffi/index.cjs',
    'src/koffi/src/static.cjs',
    'LICENSE.txt',
  ].map((x) => 'node_modules/koffi/' + x),
  ...['index.js', 'package.json', 'win32_' + process.arch + '/koffi.node'].map(
    (x) => 'node_modules/@koromix/koffi-win32-' + process.arch + '/' + x,
  ),
]
export const notices = [
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'assets/models/README.md',
  'vendor/psd2live/LICENSE',
  ...[
    'adler2-2.0.1-LICENSE-0BSD',
    'miniz_oxide-0.8.9-LICENSE-MIT.md',
    'ruzstd-0.8.3-LICENSE',
    'twox-hash-2.1.5-LICENSE.txt',
  ].map((x) => 'vendor/psd2live/licenses/' + x),
]
export const runtime = [
  'chrome_100_percent.pak',
  'chrome_200_percent.pak',
  'd3dcompiler_47.dll',
  'dxcompiler.dll',
  'electron_wer.dll',
  'ffmpeg.dll',
  'icudtl.dat',
  'LICENSE',
  'LICENSES.chromium.html',
  'resources.pak',
  'snapshot_blob.bin',
  'v8_context_snapshot.bin',
  'version',
  'vk_swiftshader_icd.json',
  'vk_swiftshader.dll',
  'vulkan-1.dll',
]
export const locale = /^locales\/[a-z]{2,3}(?:-(?:[A-Z]{2}|\d{3}))?\.pak$/
export function checkArchive(entries) {
  const files = [
    'CatIdle.exe',
    'README.md',
    'resources/app/package.json',
    ...runtime,
    'locales/en-US.pak',
    'locales/zh-CN.pak',
    ...appFiles.map((name) => 'resources/app/' + name),
    ...notices.map((name) => 'notices/' + name),
  ]
  const root = label + '/'
  const dirs = new Set([''])
  for (const file of files) {
    for (let dir = path.posix.dirname(file); dir !== '.'; dir = path.posix.dirname(dir))
      dirs.add(dir + '/')
  }
  const required = new Set(files)
  const seen = new Set()
  for (const entry of entries) {
    const rel = entry.slice(root.length)
    if (
      !entry.startsWith(root) ||
      seen.has(rel.toLowerCase()) ||
      !(required.delete(rel) || dirs.has(rel) || locale.test(rel))
    )
      throw Error('意外的归档项 ' + entry)
    seen.add(rel.toLowerCase())
  }
  if (required.size) throw Error('便携包缺少 ' + [...required].join(', '))
}
