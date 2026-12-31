import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { eventFor, updateHooks, inspect } from '../desktop/hooks.cjs'
import { preferences } from '../desktop/preferences.cjs'
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'CatIdle hooks '))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
const folder = (root, name) => {
  const p = path.join(root, name)
  fs.mkdirSync(p)
  return p
}
const project = (path, share = false) => ({ path, enabled: true, share, id: randomUUID() })
test('most specific canonical root owns events, including paused children', (t) => {
  const parent = project(temp(t), true),
    child = project(folder(parent.path, 'app')),
    sibling = project(temp(t))
  const roots = [child, parent]
  const get = (cwd, p, extra = {}) =>
    eventFor(
      {
        cwd,
        session_id: 'a',
        turn_id: 'b',
        hook_event_name: 'Stop',
        last_assistant_message: 'x'.repeat(7000),
        prompt: 'private',
        ...extra,
      },
      roots,
      p.id,
    )
  const dir = folder(child.path, 'sub')
  assert.equal(get(dir, parent), undefined)
  assert.equal(get(dir, child).text, '')
  assert.equal(get(path.toNamespacedPath(parent.path), parent).text.length, 6000)
  const similar = folder(parent.path, 'app-plus')
  assert.equal(get(similar, child), undefined)
  assert.equal(get(similar, parent).text.length, 6000)
  assert.equal(get(sibling.path, parent), undefined)
  child.enabled = false
  assert.equal(get(dir, child), undefined)
  assert.equal(get(dir, parent), undefined)
  assert.equal(get(parent.path, parent, { agent_id: 'agent' }), undefined)
  assert.equal(get(parent.path, parent, { hook_event_name: 'UserPromptSubmit' }).text, '')
  const link = path.join(parent.path, 'other')
  fs.symlinkSync(sibling.path, link, 'junction')
  assert.equal(get(link, parent), undefined)
})
test('repair stale, missing, preserve other handlers and reject malformed files', (t) => {
  const p = project(temp(t)),
    dir = folder(p.path, '.codex'),
    file = path.join(dir, 'hooks.json')
  const original = {
    description: 'demo',
    hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo ok' }] }] },
  }
  fs.writeFileSync(file, JSON.stringify(original))
  assert.equal(inspect(p).install, 'missing')
  updateHooks(p.path, p.id, true)
  const data = JSON.parse(fs.readFileSync(file))
  data.hooks.Stop[1].hooks[0].command = 'node "old" --catidle-v4 ' + p.id
  fs.writeFileSync(file, JSON.stringify(data))
  assert.equal(inspect(p).install, 'stale')
  updateHooks(p.path, p.id, true)
  assert.equal(inspect(p).install, 'ok')
  updateHooks(p.path, p.id, false)
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), original)
  fs.writeFileSync(file, '{')
  assert.throws(() => updateHooks(p.path, p.id, true))
  assert.equal(inspect(p).install, 'invalid')
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
})
const storage = {
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async () => Buffer.from('ciphertext'),
  decryptStringAsync: async () => ({ result: 'dummy' }),
}
const form = (p) => {
  const { persona, predict, keys, auto, url, model, projects } = p.view()
  return {
    persona,
    predict,
    keys,
    auto,
    url,
    model,
    key: '',
    forget: false,
    projects: projects.map(({ id, enabled, share }) => ({ id, enabled, share })),
  }
}
test('X9 误贴密钥不会保存在人设，清除或更换后只在当前进程识别旧值', async (t) => {
  for (const mode of ['forget', 'replace', 'endpoint']) {
    const root = temp(t)
    const token = 'Local.Fiction.887'
    const engine = { ...storage, decryptStringAsync: async () => ({ result: token }) }
    const p = preferences(root, engine)
    await p.apply({
      ...form(p),
      url: 'http://127.0.0.1/first',
      model: 'demo',
      key: token,
      persona: '叫我店长，' + token,
    })
    assert.equal(p.get().persona, '叫我店长，[已隐去密钥]')
    const change =
      mode === 'forget'
        ? { forget: true }
        : mode === 'replace'
          ? { key: token + 'XYZ' }
          : { url: 'http://127.0.0.1/second' }
    await p.apply({
      ...form(p),
      persona: '不要再发 ' + token + (mode === 'replace' ? 'XYZ' : ''),
      ...change,
    })
    assert.equal(p.view().hasKey, mode !== 'forget')
    const active = mode === 'endpoint' ? await p.secret() : ''
    assert.equal(p.secret.hide('请先看' + token + '谢谢', active), '请先看[已隐去密钥]谢谢')
    assert.equal(p.get().persona, '不要再发 [已隐去密钥]')
    assert.doesNotMatch(
      fs.readFileSync(path.join(root, 'companion.json'), 'utf8'),
      /Local\.Fiction|XYZ|tags|salt/,
    )
    if (mode !== 'replace') assert.equal(await p.secret(), mode === 'endpoint' ? token : '')
  }
})
test('migrate v1 only on write, reject forged grants, switch endpoints, detach independently', async (t) => {
  const root = temp(t),
    file = path.join(root, 'companion.json'),
    a = project(folder(root, 'A'), true)
  a.enabled = false
  const old = {
    version: 1,
    project: null,
    style: 'imp',
    predict: true,
    keys: 'Alt+Shift',
    cipher: 'abc',
    url: 'https://example.invalid/test',
    model: 'test',
  }
  fs.writeFileSync(file, JSON.stringify(old))
  assert.deepEqual(preferences(root, storage).view().projects, [])
  fs.writeFileSync(file, JSON.stringify({ ...old, project: a }))
  const p = preferences(root, storage)
  assert.equal(p.view().auto, true)
  assert.equal(p.view().cipher, undefined)
  assert.equal(JSON.parse(fs.readFileSync(file)).version, 1)
  p.repair(a.id)
  const second = folder(root, 'B')
  const id = p.attach(second)
  assert.throws(() => p.attach(path.toNamespacedPath(second)))
  assert.throws(() => p.detach('unknown'))
  assert.deepEqual(p.view().projects[0], { ...a, prompt: false })
  assert.equal(p.view().keys, 'Alt+Shift')
  assert.equal(p.view().projects[1].share, false)
  assert.equal(await p.secret(), 'dummy')
  const v = form(p),
    [x, y] = v.projects
  for (const projects of [[x, x], [x], [x, { ...y, id: 'unknown' }], [x, { ...y, path: 'fake' }]])
    await assert.rejects(p.apply({ ...v, projects }))
  await p.apply({ ...v, auto: false, url: 'https://other.invalid/test' })
  assert.equal(p.view().hasKey, true)
  assert.deepEqual(
    p.view().projects.map((p) => p.share),
    [x.share, y.share],
  )
  await p.apply({ ...form(p), key: 'replacement', projects: [x, y] })
  assert.ok(p.view().projects[0].share)
  assert.equal(p.view().hasKey, true)
  assert.ok(!fs.readFileSync(file, 'utf8').includes('replacement'))
  p.detach(id)
  assert.equal(inspect(a).install, 'ok')
  const saved = preferences(root, storage).view()
  assert.equal(saved.version, 2)
  assert.equal(saved.auto, false)
  assert.equal(saved.projects.length, 1)
})
test('rollback project file when preferences write fails, keep corrupt configuration', (t) => {
  const dir = temp(t),
    file = path.join(dir, 'companion.json'),
    root = folder(dir, 'project')
  const p = preferences(dir, storage, () => {
    throw Error('write')
  })
  assert.throws(() => p.attach(root))
  assert.ok(!fs.existsSync(path.join(root, '.codex/hooks.json')))
  for (const data of ['{', '{"version":3}']) {
    fs.writeFileSync(file, data)
    const bad = preferences(dir, storage)
    assert.ok(bad.view().invalid)
    assert.throws(() => bad.attach(root))
    assert.equal(fs.readFileSync(file, 'utf8'), data)
  }
})
test('inactive desktop returns neutral JSON', (t) => {
  const result = spawnSync(process.execPath, ['desktop/hook.cjs', '--catidle-v4', 'test'], {
    env: { ...process.env, APPDATA: temp(t) },
    encoding: 'utf8',
    input: '{}',
    timeout: 2000,
  })
  assert.equal(result.stdout, '{}')
  assert.equal(result.stderr, '')
})
test('C1 三种 v0.6 口吻迁移一次，重启保留唯一人设，错误输入不落盘', async (t) => {
  const values = new Set()
  for (const [style, phrase] of [
    ['imp', '小恶魔'],
    ['sweet', '轻声说'],
    ['lazy', '等下班'],
  ]) {
    const root = temp(t)
    const file = path.join(root, 'companion.json')
    const old = {
      version: 2,
      projects: [],
      auto: false,
      style,
      greet: false,
      keys: 'Alt+Shift',
      predict: true,
      cipher: 'encrypted',
      url: 'https://example.invalid/',
      model: 'fixture',
    }
    fs.writeFileSync(file, JSON.stringify(old))
    const p = preferences(root, storage)
    assert.ok(p.view().persona.includes(phrase))
    values.add(p.view().persona)
    assert.ok(!Object.hasOwn(p.view(), 'style'))
    assert.equal(p.view().llm, false)
    assert.equal(p.view().greet, false)
    assert.equal(JSON.parse(fs.readFileSync(file)).style, style)
    for (const persona of ['', ' ', null, 1, '猫'.repeat(2001)])
      await assert.rejects(p.apply({ ...form(p), persona }))
    const persona = '🐈'.repeat(2000)
    await p.apply({ ...form(p), persona })
    const saved = JSON.parse(fs.readFileSync(file))
    assert.ok(!Object.hasOwn(saved, 'style'))
    assert.equal(saved.cipher, 'encrypted')
    assert.equal(saved.frequency, 'low')
    fs.writeFileSync(file, JSON.stringify({ ...saved, style }))
    const restored = preferences(root, storage)
    await restored.apply({ ...form(restored), frequency: 'high' })
    assert.equal(restored.view().persona, persona)
    assert.equal(restored.view().frequency, 'high')
    assert.equal(restored.view().keys, 'Alt+Shift')
  }
  assert.equal(values.size, 3)
})
test('unified setup, per-root migration, scope, rollback, uninstall and independent logging', (t) => {
  const home = temp(t),
    folderA = temp(t),
    folderB = folder(folderA, 'nested'),
    other = temp(t)
  const p = preferences(temp(t), storage)
  const id = p.attach(folderA)
  const node =
    process.platform === 'win32'
      ? fs.realpathSync.native(process.execPath)
      : path.join(home, 'node.exe')
  if (process.platform !== 'win32') fs.writeFileSync(node, '')
  const hooks = path.join(home, 'hooks.json')
  fs.writeFileSync(
    hooks,
    JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'echo other', type: 'command' }] }] } }),
  )
  p.install(home, node)
  const entry = p.get().global
  const original = fs.readFileSync(hooks, 'utf8')
  assert.ok(original.includes('--catidle-unified'))
  assert.ok(original.includes('echo other'))
  const b = p.addUnified([folderB, other])
  assert.equal(fs.readFileSync(hooks, 'utf8'), original)
  assert.throws(() => p.addUnified([other]))
  assert.throws(() => p.uninstall())
  assert.equal(inspect(p.get().projects[1], entry).install, 'ok')
  const raw = {
    cwd: folderB,
    session_id: 's',
    turn_id: 't',
    hook_event_name: 'Stop',
    last_assistant_message: 'secret',
  }
  const get = (id) => eventFor(raw, p.get().projects, id, entry.id)
  assert.equal(get(entry.id).text, '')
  assert.equal(get(id), undefined)
  assert.equal(get(b), undefined)
  p.switchMode(id)
  assert.equal(fs.existsSync(path.join(folderA, '.codex/hooks.json')), false)
  assert.equal(get(entry.id).rootId, b)
  p.switchMode(id)
  assert.equal(inspect(p.get().projects[0]).install, 'ok')
  p.detach(b)
  p.detach(p.get().projects.at(-1).id)
  p.uninstall()
  assert.match(fs.readFileSync(hooks, 'utf8'), /echo other/)
  assert.doesNotMatch(fs.readFileSync(hooks, 'utf8'), /catidle/)
  const undo = updateHooks(home, entry.id, true, node)
  fs.writeFileSync(hooks, '{}')
  assert.throws(undo)
  assert.equal(fs.readFileSync(hooks, 'utf8'), '{}')
})
test('logging and startup greeting persist independently of grants', async (t) => {
  const root = temp(t)
  const p = preferences(root, storage)
  assert.equal(p.view().greet, true)
  await p.apply({ ...form(p), greet: false })
  assert.equal(p.greetOnce('2026-01-01'), false)
  await p.apply({ ...form(p), detail: 'brief', greet: true })
  p.logging(false)
  assert.equal(p.greetOnce('2026-01-01'), true)
  const q = preferences(root, storage)
  assert.equal(q.get().logging, false)
  assert.equal(q.get().detail, 'brief')
  assert.equal(q.greetOnce('2026-01-01'), false)
  assert.equal(q.greetOnce('2026-01-02'), true)
})
test('C0 首次配置保留启用意图，换服务保留密钥与外发，频率和模型许可相互独立', async (t) => {
  const root = temp(t)
  const p = preferences(root, storage)
  const id = p.attach(folder(root, 'demo'))
  assert.equal(p.view().llm, false)
  assert.equal(p.view().quota, false)
  assert.equal(p.view().todoText, false)
  assert.equal(p.view().projects[0].prompt, false)
  await p.apply({ ...form(p), llm: true })
  await p.apply({ ...form(p), url: 'http://127.0.0.1/a', model: 'demo', key: 'example' })
  assert.equal(p.view().llm, true)
  const projects = [{ id, enabled: true, share: true, prompt: true }]
  await p.apply({ ...form(p), projects, todoText: true, frequency: 'high' })
  const restored = preferences(root, storage)
  assert.equal(restored.view().projects[0].prompt, true)
  assert.equal(restored.view().todoText, true)
  assert.equal(restored.view().hasKey, true)
  await restored.apply({ ...form(restored), frequency: 'off', llm: false })
  assert.equal(restored.view().projects[0].prompt, true)
  assert.equal(restored.view().projects[0].share, true)
  await restored.apply({
    ...form(restored),
    url: 'http://127.0.0.1/b',
    llm: true,
    todoText: true,
    projects,
  })
  const q = restored.view()
  assert.deepEqual(
    [q.llm, q.todoText, q.hasKey, q.projects[0].share, q.projects[0].prompt],
    [true, true, true, true, true],
  )
  assert.equal(q.frequency, 'off')
  for (const data of [
    { llm: 'yes' },
    { quota: 1 },
    { frequency: 'daily' },
    { todoText: 1 },
    { projects: [{ ...projects[0], prompt: 2 }] },
  ])
    await assert.rejects(restored.apply({ ...form(restored), ...data }))
})
