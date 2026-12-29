import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { notices, split } from '../desktop/notices.cjs'
import { generate, validate, endpoint, demo } from '../desktop/generate.cjs'
import { preferences } from '../desktop/preferences.cjs'

const config = {
  style: 'sweet',
  predict: true,
  project: { path: 'sample', enabled: true, share: true },
}
const result = { summary: '已检查', speech: '喵', suggestions: ['再检查一次。'] }
const fallback = { summary: '这一轮结束了。', suggestions: [] }
function harness(makeResult = () => result) {
  const frames = [],
    copies = []
  const deck = notices({
    config: () => config,
    render: (p) => frames.push(p),
    copy: (s) => !!copies.push(s),
    makeResult,
  })
  const page = () => frames.at(-1)
  const act = (action, rev = page()?.rev) => deck.action(action, rev)
  const event = (thread, turn, stop = true) => deck.event({ thread, turn, stop, text: 'sample' })
  return { page, act, deck, event, copies }
}
test('demo stays offline, allows cancellation and requires a fresh confirmation', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, act, deck } = harness(() => assert.fail('demo called generator'))
  deck.replay()
  assert.equal(page().demo, true)
  t.mock.timers.tick(5000)
  assert.equal(page().title, '猫猫')
  t.mock.timers.tick(5000)
  assert.equal(page().choice, 1)
  t.mock.timers.tick(10000)
  assert.equal(page().choice, 1)
  act('next')
  assert.equal(page().choice, 2)
  act('confirm')
  assert.equal(page().stage, undefined)
  act('adopt')
  act('cancel')
  assert.equal(page().stage, undefined)
  const stale = page().rev
  act('adopt')
  deck.replay()
  act('confirm', stale)
  assert.equal(page().stage, 'saved')
  t.mock.timers.tick(90000)
  assert.equal(page().stage, 'saved')
  const current = page().rev
  act('confirm')
  act('confirm', current)
  assert.equal(page().stage, 'done')
  act('close')
  assert.equal(page().index, 0)
  act('auto')
  t.mock.timers.tick(44000)
  assert.equal(page().index, 0)
  t.mock.timers.tick(1100)
  assert.equal(page(), null)
})
test('real suggestion is copy-only, bound to thread, never confirmed, kept across competing events', async () => {
  const { page, act, event, copies } = harness()
  await event('A', 'one')
  act('next')
  act('next')
  assert.equal(page().count, 1)
  act('adopt')
  await event('B', 'two')
  act('confirm')
  assert.equal(page().stage, 'saved')
  assert.equal(page().target, 'sample · A')
  await event('A', 'next', false)
  assert.equal(page().stage, 'expired')
  act('confirm')
  act('copy')
  assert.deepEqual(copies, result.suggestions)
  act('close')
  assert.equal(page().target, 'sample · B')
})
test('duplicate events, late generation, reordered UUIDv7 and abort', async () => {
  let calls = 0,
    resolve,
    aborted
  const { page, event, deck } = harness((cfg, text, signal) => {
    calls++
    if (calls > 1) return fallback
    aborted = signal
    return new Promise((r) => (resolve = r))
  })
  const first = event('A', '00000001-0000-7000')
  await event('A', '00000001-0000-7000')
  await event('A', '00000003-0000-7000', false)
  await event('A', '00000002-0000-7000')
  resolve(result)
  await first
  assert.ok(aborted.aborted)
  assert.equal(page(), undefined)
  assert.equal(calls, 1)
  await event('A', '00000003-0000-7000')
  assert.equal(page().total, 1)
  assert.equal(page().text, fallback.summary)
  deck.clear()
})
test('plain text, bounded suggestions, no target field, evidence-only reminders, three styles', () => {
  for (const suggestions of [[], ['a'], ['a', 'b']]) {
    const valid = { ...result, suggestions }
    assert.deepEqual(validate(valid, true, '').suggestions, suggestions)
    assert.deepEqual(validate(valid, false, '').suggestions, [])
  }
  for (const bad of [
    { target: 'other' },
    { suggestions: ['a', 'b', 'c'] },
    { speech: 5 },
    { suggestions: ['a\u202eb'] },
    { summary: ' ' },
    { reminder: 0 },
  ])
    assert.throws(() => validate({ ...result, ...bad }, true, ''))
  assert.equal(validate({ ...result, reminder: '待检查' }, true, '缺少原文').reminder, null)
  assert.equal(validate({ ...result, reminder: '待检查' }, true, '待检查。').reminder, '待检查')
  const text = '已检查运行时和应用的联动逻辑。'.repeat(8) + '猫🐈'
  assert.equal(split(text).join(''), text)
  assert.ok(split(text).length > 2)
  const lines = ['sweet', 'lazy', 'imp'].map((style) => demo({ style, predict: false }))
  assert.ok(lines.every((r) => !r.suggestions.length))
  assert.equal(new Set(lines.map((r) => r.speech)).size, 3)
})
test('empty, unapproved, invalid, timeout or cancelled model call falls back without retry', async () => {
  const signal = new AbortController().signal
  let calls = 0
  const provider = () => {
    calls++
    return {}
  }
  for (const [cfg, text] of [
    [config, ''],
    [{ project: { enabled: true } }, 'sample'],
    [{}, 'sample'],
  ])
    assert.deepEqual(await generate(cfg, text, signal, null, { provider }), fallback)
  assert.equal(calls, 0)
  assert.deepEqual(await generate(config, 'test', signal, null, { provider }), fallback)
  assert.equal(calls, 1)
  const slow = () => new Promise((r) => setTimeout(() => r(result), 25))
  assert.deepEqual(
    await generate(config, 'test', signal, null, { provider: slow, timeout: 5 }),
    fallback,
  )
})
test('local compatible gateway gets one minimal request, bearer and no routing context', async (t) => {
  const requests = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push({ body: JSON.parse(body), auth: req.headers.authorization })
    res.end(
      JSON.stringify({
        choices: [{ message: { content: '```json\n' + JSON.stringify(result) + '\n```' } }],
      }),
    )
  })
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/chat/completions'
  const response = await generate(
    { ...config, url, model: 'fixture' },
    'test',
    new AbortController().signal,
    () => 'dummy',
  )
  assert.deepEqual(response.suggestions, result.suggestions)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].auth, 'Bearer dummy')
  assert.deepEqual(Object.keys(requests[0].body), ['model', 'messages'])
  assert.deepEqual(requests[0].body.messages[1], { role: 'user', content: 'test' })
  for (const invalid of [
    'http://example.org',
    'https://user:passwd@example.org',
    'https://example.org/?key=secret',
    'file:///x',
  ])
    assert.throws(() => endpoint(invalid))
})
test('project consent and key do not follow a different project or gateway', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'CatIdle-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const p = preferences(root, {
    isAsyncEncryptionAvailable: () => true,
    encryptStringAsync: () => Buffer.from('cipher'),
    decryptStringAsync: () => ({ result: 'dummy' }),
  })
  p.attach(root)
  assert.equal(p.view().project.share, false)
  const value = {
    style: 'imp',
    predict: false,
    keys: 'Ctrl+Alt',
    model: 'test',
    key: 'dummy',
    url: 'https://fixture.invalid/',
    share: true,
    enabled: true,
  }
  await p.apply(value)
  assert.equal(await p.secret(), 'dummy')
  assert.equal(p.view().cipher, undefined)
  assert.equal(p.view().hasKey, true)
  await p.apply({ ...value, url: 'https://other.invalid/', key: '', enabled: false })
  assert.equal(p.view().hasKey, false)
  assert.equal(p.view().project.enabled, false)
  p.detach()
  p.attach(root)
  assert.equal(p.view().project.share, false)
  p.detach()
  assert.equal(p.view().project, null)
})

test('corrupt preferences stay offline and do not overwrite hook ownership', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'CatIdle-corrupt-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const file = path.join(root, 'companion.json')
  fs.writeFileSync(file, '{')
  const p = preferences(root, {})
  assert.equal(p.view().invalid, true)
  assert.equal(p.view().project, null)
  assert.throws(() => p.attach(root))
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
})

test('manual mode, no suggestions, and delayed work after disconnect', async () => {
  const { deck, page, event, act } = harness(() => fallback)
  await event('A', 'one')
  act('adopt')
  assert.equal(page().stage, undefined)
  assert.equal(page().total, 1)
  deck.visible(false)
  act('close')
  assert.equal(page().target, 'sample · A')
  deck.visible(true)
  act('close')
  const pending = event('B', 'one')
  deck.clear()
  await pending
  assert.equal(page(), null)
})

test('diagnostic status never includes reply text, secrets or provider error bodies', async () => {
  const status = []
  const options = { report: (message) => status.push(message) }
  const request = (provider, text = 'sensitive') =>
    generate(config, text, new AbortController().signal, () => '', { ...options, provider })
  await request(() => {
    throw Object.assign(Error('secret'), { status: 401 })
  })
  assert.match(status.at(-1), /HTTP 401/)
  await request(() => ({}))
  assert.match(status.at(-1), /格式/)
  await request(() => result, '')
  assert.match(status.at(-1), /没有/)
  await request(() => result)
  assert.match(status.at(-1), /摘要已生成/)
  assert.doesNotMatch(status.join(' '), /secret|sensitive|已检查/)
})
