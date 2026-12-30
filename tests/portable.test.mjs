import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import {
  appFiles,
  checkArchive,
  guide,
  label,
  manifest,
  notices,
  output,
  runtime,
} from '../scripts/portable-files.mjs'

test('发布与日用验证各用自己的目录，不能从目录名跳到外部路径', () => {
  assert.equal(output(), path.resolve('dist'))
  assert.equal(output('daily-e2fdb99'), path.resolve('dist/daily-e2fdb99'))
  for (const value of [
    '..',
    '../private',
    'dir/subdir',
    'dir\\test',
    'C:\\app',
    'x:stream',
    'NUL',
    'PRN',
    '.git',
  ]) {
    assert.throws(() => output(value))
  }
})

test('主进程、预加载、交互页、依赖与署名文件均在打包清单', () => {
  for (const dir of ['desktop', 'desktop/ui', 'desktop/selftest']) {
    for (const name of readdirSync(dir)) {
      if (/\.(cjs|mjs|css|html)$/.test(name)) assert.ok(appFiles.includes(dir + '/' + name), name)
    }
  }
  assert.equal(new Set(appFiles).size, appFiles.length)
  assert.ok(appFiles.includes(JSON.parse(manifest).main))
  assert.ok(appFiles.some((f) => f.endsWith('/koffi.node')))
  assert.match(guide(), /\(notices\/assets\/models\/README\.md\)/)
  for (const name of readdirSync('vendor/psd2live/licenses'))
    assert.ok(notices.includes('vendor/psd2live/licenses/' + name), name)
})

test('归档拒绝遗漏、重复文件、跨目录项、个人数据与开发探针', () => {
  const prefix = label + '/'
  const zip = [
    '',
    'CatIdle.exe',
    'README.md',
    'resources/',
    'resources/app/package.json',
    ...runtime,
    'locales/en-US.pak',
    'locales/zh-CN.pak',
    'locales/es-419.pak',
    ...appFiles.map((x) => 'resources/app/' + x),
    ...notices.map((x) => 'notices/' + x),
  ].map((x) => prefix + x)
  checkArchive(zip)
  for (const file of [
    'todos-preload.cjs',
    'ui/todos.mjs',
    'quota-client.cjs',
    'memory.cjs',
    'selftest/wheel.cjs',
  ]) {
    assert.throws(() => checkArchive(zip.filter((x) => !x.endsWith('/' + file))), /缺少/)
  }
  for (const file of [
    '../x',
    'other/a',
    'catidle.EXE',
    'scripts/probe-codex.mjs',
    'resources/app/.env',
    'resources/app/desktop/companion.json',
    'resources/app/memory.json',
    'resources/app/todos.json',
    'tests/',
    'smoke/result.json',
    'locales/x.js',
  ]) {
    assert.throws(() => checkArchive([...zip, prefix + file]), /意外/)
  }
  assert.throws(() => checkArchive([...zip, 'private/config.json']), /意外/)
  assert.throws(() => checkArchive([...zip, zip[1]]), /意外/)
})
