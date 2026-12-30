import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { notices } from '../desktop/notices.cjs'
import { eventFor, listen } from '../desktop/hooks.cjs'
import { history } from '../desktop/history.cjs'
import { generate } from '../desktop/generate.cjs'
import { fields } from '../desktop/context.cjs'
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'questions-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
const config = () => ({
  projects: ['A', 'B'].map((id) => ({
    id,
    path: id + '/same',
    enabled: true,
    share: true,
    prompt: true,
  })),
  url: 'http://localhost',
  model: 'test',
  auto: true,
})
const base = { rootId: 'A', thread: 'alice', turn: '1' }
function fixture(questionOptions = {}, make) {
  const cfg = config()
  const log = history()
  const calls = []
  const deck = notices({
    config: () => cfg,
    render() {},
    history: log,
    questionOptions,
    makeResult: (c, text, s, record) => {
      calls.push({ c, text, s })
      if (make) return make(c, text, s, record)
      record('local', 'local_only')
      return { mode: 'quiet' }
    },
  })
  return {
    cfg,
    log,
    deck,
    calls,
    ask: (prompt, opts) => deck.event({ ...base, stop: false, prompt, ...opts }),
    stop: (opts) => deck.event({ ...base, stop: true, text: '结果', ...opts }),
  }
}
test('C5 提问先后、混合根和重复事件只消费同轮一次，迟到不新开', async () => {
  const { calls, ask, stop, log } = fixture({ grace: 35 })
  await ask('第一个问题')
  await ask('重复改写')
  await ask('其他项目', { rootId: 'B', thread: 'bob' })
  assert.equal(calls.length, 0)
  await stop()
  await stop()
  await stop({ rootId: 'B', thread: 'bob' })
  const task = stop({ turn: '2' })
  await ask('错误项目', { rootId: 'B', turn: '2' })
  await ask('同轮赶上', { turn: '2' })
  await task
  await stop({ turn: '3' })
  await ask('过晚', { turn: '3' })
  await stop({ turn: '3' })
  await ask('离开本轮', { turn: '4' })
  await stop({ turn: '5' })
  await stop({ turn: '4' })
  assert.deepEqual(
    calls.map((c) => c.c.question),
    ['第一个问题', '其他项目', '同轮赶上', undefined, undefined],
  )
  assert.equal(log.view().rows.length, 5)
  assert.doesNotMatch(JSON.stringify(log.view()), /提问|问题|其他|同轮|过晚|离开/)
})
test('C5 33 个提问仅丢最旧正文，2 小时到期，暂停、撤权、换服务和退出释放', async () => {
  let now = 0
  const { cfg, calls, deck, ask, stop } = fixture({ now: () => now, grace: 0 })
  for (let i = 0; i < 33; i++) await ask('提问' + i, { thread: 'test' + i })
  for (const i of [0, 1, 32]) await stop({ thread: 'test' + i })
  assert.deepEqual(
    calls.map((v) => v.c.question),
    [undefined, '提问1', '提问32'],
  )
  now = 7200000
  await stop({ thread: 'test2' })
  assert.equal(calls.at(-1).c.question, undefined)
  cfg.projects[0].prompt = false
  await ask('未授权')
  cfg.projects[0].prompt = true
  await stop()
  assert.equal(calls.at(-1).c.question, undefined)
  await ask('准备暂停', { turn: '2' })
  cfg.projects[0].enabled = false
  deck.clear((id) => id === 'A')
  await stop({ turn: '2' })
  cfg.projects[0].enabled = true
  await stop({ turn: '2' })
  assert.equal(calls.length, 5)
  await ask('旧服务', { turn: '3' })
  cfg.url = 'http://localhost/other'
  deck.clear()
  await stop({ turn: '3' })
  await stop({ turn: '4' })
  assert.equal(calls.at(-1).c.question, undefined)
  deck.clear()
})
test('C5 等待提问时换轮或撤权不外发，等待解密时撤权也不发', async () => {
  const f = fixture()
  const pending = f.stop()
  await f.ask('新的问题', { turn: '2' })
  await pending
  assert.equal(f.calls.length, 0)
  const waitForQuestion = f.stop({ turn: '3' })
  f.deck.clear()
  await waitForQuestion
  assert.equal(f.calls.length, 0)
  assert.deepEqual(
    f.log.view().rows.map((r) => r.outcome),
    ['cancelled', 'cancelled'],
  )
  let resolve
  const g = fixture({ grace: 0 }, (cfg, text, s, record) =>
    generate(cfg, text, s, () => new Promise((r) => (resolve = r)), { record }),
  )
  await g.ask('正文')
  const task = g.stop()
  g.deck.clear()
  resolve('fictional')
  await task
  assert.equal(g.log.view().rows[0].phase, 'not_called')
})
test('C5 Hook 前后两次重验，码点边界、扩展路径和私有密钥片段不出站', (t) => {
  const root = { ...config().projects[0], path: temp(t) }
  const raw = {
    cwd: root.path,
    session_id: 's',
    turn_id: 't',
    hook_event_name: 'UserPromptSubmit',
    prompt: '请告诉我 🐱',
  }
  const submit = (value) => eventFor({ ...raw, ...value }, [root], root.id)
  assert.equal(submit().prompt, raw.prompt)
  assert.ok(!submit({ agent_id: 'agent' }))
  root.prompt = false
  assert.equal(Object.hasOwn(submit(), 'prompt'), false)
  root.prompt = true
  const key = 'UnusualConfiguredKey'
  const q = submit({ prompt: '😺'.repeat(3995) + key + '末尾' })
  const stop = submit({
    hook_event_name: 'Stop',
    last_assistant_message: '开头' + key + '图'.repeat(5995),
  })
  assert.equal(Array.from(q.prompt).length, 4000)
  assert.equal(Array.from(stop.text).length, 6000)
  assert.ok(q.promptTruncated && stop.truncated)
  const d = fields(
    {
      project: root,
      question: q.prompt,
      questionTruncated: q.promptTruncated,
      truncated: stop.truncated,
    },
    { source: 'codex', text: stop.text },
    key,
  )
  assert.doesNotMatch(JSON.stringify(d), /Unusu|edKey|末尾|开头/)
  assert.ok(d.finalTruncated && d.questionTruncated)
  const both = submit({
    prompt:
      '甲 '.repeat(1980) + ' \\\\?\\C:\\Users\\secret\\name ' + 'sk-proj-1234567890abcdefghij',
  })
  assert.doesNotMatch(both.prompt, /secret|sk-proj|1234567890/)
})
test('C5 真实异步命令只传获准的独立字段，统一入口验证无正文，监听配置无密钥', async (t) => {
  const root = temp(t)
  const data = path.join(root, 'CatIdle')
  fs.mkdirSync(data)
  const project = {
    ...config().projects[0],
    path: root,
    id: randomUUID(),
    persona: '秘密人设',
    cipher: '示例凭据',
  }
  const file = path.join(data, 'listener.json')
  const globalId = randomUUID()
  const close = listen(
    data,
    [project],
    () => assert.fail(),
    () => assert.fail(),
    globalId,
  )
  t.after(close)
  for (let i = 0; i < 80 && !fs.existsSync(file); i++) await wait(5)
  const listener = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.doesNotMatch(JSON.stringify(listener), /秘密|示例|cipher|persona/)
  assert.equal(listener.projects[0].prompt, true)
  close()
  const key = randomUUID()
  const messages = []
  const server = net.createServer((socket) => {
    let text = ''
    socket.setEncoding('utf8')
    socket.on('data', (b) => (text += b))
    socket.on('end', () => messages.push(JSON.parse(text)))
  })
  server.listen('\\\\.\\pipe\\CatIdle-' + key)
  await once(server, 'listening')
  t.after(() => server.close())
  async function run(grant, stop = false, proof = false) {
    fs.writeFileSync(
      file,
      JSON.stringify({ key, globalId, projects: [{ ...listener.projects[0], prompt: grant }] }),
    )
    const proc = spawn(
      process.execPath,
      [
        'desktop/hook.cjs',
        proof ? '--catidle-unified' : '--catidle-v4',
        proof ? globalId : project.id,
      ],
      { env: { ...process.env, APPDATA: root, CATIDLE_SUMMARY: '0' }, windowsHide: true },
    )
    const closed = once(proc, 'close')
    proc.stdin.end(
      JSON.stringify({
        cwd: root,
        session_id: 'a',
        turn_id: 'b',
        prompt: '本轮原文',
        last_assistant_message: '最终正文',
        hook_event_name: stop ? 'Stop' : 'UserPromptSubmit',
      }),
    )
    assert.equal((await closed)[0], 0)
  }
  await run(false)
  await run(true)
  await run(true, true)
  await run(true, false, true)
  assert.equal(messages.length, 4)
  assert.ok(
    !Object.hasOwn(messages[0], 'prompt') && !Object.hasOwn(messages[0], 'last_assistant_message'),
  )
  assert.equal(messages[1].prompt, '本轮原文')
  assert.ok(!Object.hasOwn(messages[1], 'last_assistant_message'))
  assert.equal(messages[2].last_assistant_message, '最终正文')
  assert.ok(!Object.hasOwn(messages[2], 'prompt'))
  assert.ok(messages[3].proof)
  assert.doesNotMatch(JSON.stringify(messages[3]), /prompt|本轮原文|最终正文|session_id|turn_id/)
  const receiver = eventFor(messages[1], [{ ...project, prompt: false }], project.id)
  assert.ok(!Object.hasOwn(receiver, 'prompt'))
})
