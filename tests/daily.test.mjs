import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { reminders } from '../desktop/reminders.cjs'
import { todoStore } from '../desktop/todos.cjs'
import { daily } from '../desktop/daily.cjs'
import { notices } from '../desktop/notices.cjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { generate, companionReply } from '../desktop/generate.cjs'
import { history } from '../desktop/history.cjs'
import { clean, clipped, retiredKeys } from '../desktop/privacy.cjs'

const signal = () => new AbortController().signal
const secret = () => 'Imaginary.375'
const tagged = '请保留这段普通中文 Imaginary.375 C:\\Data\\hidden.txt'
const fallback = { mode: 'bubble', beats: [{ text: '本地预设', cue: 'nod' }], suggestions: [] }
const project = { id: 'fixture', path: 'D:/private/Alpha', enabled: true, share: false }
const wheel = { source: 'wheel', id: 'wheel-1', action: 'hello', at: 1000 }
test('C1 五种来源使用同一人设，改口吻不改系统规则、不变更授权', async (t) => {
  const { receipts, cfg } = await service(t)
  for (const persona of ['叫我老板', '请叫我店长，少说喵']) {
    const settings = { ...cfg, persona, project: { ...project, share: true }, llm: true }
    for (const event of [
      wheel,
      { source: 'idle' },
      { source: 'greeting' },
      { source: 'reminder', items: [{ at: 100 }] },
    ])
      await companionReply(settings, event, fallback, signal(), secret)
    await generate(settings, '需要汇报的情况。', signal(), secret)
    assert.equal(settings.persona, persona)
    assert.equal(settings.project.share, true)
    assert.ok(receipts.slice(-5).every((r) => r.data.persona === persona))
  }
  assert.equal(receipts.length, 10)
  for (let n = 0; n < 5; n++) {
    assert.deepEqual(receipts[n].messages[0], receipts[n + 5].messages[0])
    assert.doesNotMatch(receipts[n].messages[0].content, /叫我老板|请叫我店长/)
  }
})
async function service(t, respond) {
  const receipts = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const b of req) body += b
    const { messages } = JSON.parse(body)
    const data = JSON.parse(messages[1].content)
    receipts.push({ data, messages, auth: req.headers.authorization })
    if (respond) return respond(res, data)
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                kind: 'answer',
                beats: [{ text: '好呀！', cue: 'other' }],
                action: 'send',
                settings: 'illegal',
              }),
            },
          },
        ],
      }),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return {
    receipts,
    cfg: { url: 'http://127.0.0.1:' + server.address().port, model: 'demo', persona: tagged },
  }
}
test('C0 模式与项目许可四种组合在真实回环服务分别计数', async (t) => {
  const { receipts, cfg } = await service(t)
  for (const llm of [false, true])
    for (const share of [false, true]) {
      const log = history()
      const start = receipts.length
      const settings = { ...cfg, llm, project: { ...project, share } }
      const daily = await companionReply(settings, wheel, fallback, signal(), secret, {
        record: log.begin({ ...cfg, source: 'wheel', eventId: wheel.id }),
      })
      const middle = receipts.length
      await generate(settings, tagged, signal(), secret, {
        record: log.begin({ ...cfg, project, thread: 't', turn: 'r' }),
      })
      assert.deepEqual([middle - start, receipts.length - middle], [+llm, +share])
      assert.deepEqual(
        log.view().rows.map((r) => r.source),
        ['codex', 'wheel'],
      )
      assert.equal(log.view().rows.filter((r) => r.phase === 'http_response').length, +llm + +share)
      assert.equal(log.view().rows[1].project, undefined)
      assert.equal(daily.beats[0].text, llm ? '好呀！' : '本地预设')
      if (llm) assert.deepEqual(daily.beats, [{ text: '好呀！', cue: 'none' }])
      assert.doesNotMatch(JSON.stringify(log.view()), /Imaginary|保留|private|hidden|好呀/)
    }
  for (const r of receipts) {
    assert.equal(r.auth, 'Bearer ' + secret())
    assert.match(r.data.persona, /普通中文/)
    assert.doesNotMatch(JSON.stringify(r.messages), /Imaginary|hidden|private|wheel-1|fixture/)
  }
})
test('C0 全部来源先去凭据和绝对路径再裁剪，普通问题与网址不受影响', () => {
  for (const item of [
    'C:\\Users\\PrivateDir\\cat.txt',
    'd:/PrivateDir/cat.txt',
    '\\\\host\\PrivateDir\\cat',
    '\\\\?\\C:\\PrivateDir\\cat',
    '\\\\?\\UNC\\host\\PrivateDir\\cat',
    '~/PrivateDir/cat',
    '%USERPROFILE%\\PrivateDir\\cat',
    '$HOME/PrivateDir/cat',
    '/opt/PrivateDir/cat',
    'file:///C:/PrivateDir/cat',
    'file://localhost/home/PrivateDir/cat',
    '"C:\\Program Files\\PrivateDir\\cat.txt"',
    'C:\\Program Files (x86)\\PrivateDir\\cat.txt',
    '%APPDATA%\\App Data\\PrivateDir\\cat.txt',
    'file:///D:/My Work/PrivateDir/cat.txt',
    '\\\\server\\Shared Drive\\PrivateDir\\cat.txt',
    'D:/Demo/Imaginary.375/PrivateDir/cat.txt',
    '/home/me/Folder With Spaces/PrivateDir/cat.txt',
    'Bearer PrivateDir',
    'Authorization: Basic PrivateDir',
    'x-api-key: PrivateDir',
    'token=PrivateDir',
    'sk-proj-PrivateDir1234567890',
    'ghp_PrivateDir1234567890',
    'AIzaPrivateDir012345678912345678901234',
    'Imaginary.375',
  ]) {
    const value = clean('请解释 ' + item + '，谢谢', secret())
    assert.doesNotMatch(value, /PrivateDir|Imaginary/, item)
    assert.match(value, /请解释.*谢谢/, item)
  }
  const normal = '把图 A/B 和 1/3 解释给我，API Key 缺失时怎么办？https://example.invalid/guide'
  assert.equal(clean(normal), normal)
  for (const hint of [
    'A/B',
    'or A/B',
    '1/3',
    'https://example.invalid/guide',
    '换个说法解释给我',
  ]) {
    assert.equal(clean('E:/Program Files/PrivateDir/cat.txt ' + hint), '[路径] ' + hint)
  }
  assert.equal(clean('<em>纯文本</em> 检查结果。'), '<em>纯文本</em> 检查结果。')
  const text = '甲'.repeat(3996) + 'Imaginary.375' + '乙'.repeat(5996)
  for (const [n, tail] of [
    [4000, false],
    [6000, true],
  ]) {
    const { text: value, truncated } = clipped(text, n, tail, secret())
    assert.equal(truncated, true)
    assert.doesNotMatch(value, /Imag|\.375/)
    assert.equal(Array.from(value).length, n)
  }
})
test('X9 同次运行撤回的密钥不能换个服务再发，重叠片段、中文和相邻值也遮盖', () => {
  const masks = retiredKeys()
  masks.retire('Old.Sample.77')
  masks.retire('示例二')
  const actual = masks.hide(
    '保留 Old.Sample.777XYZ，示例二、Old.Sample.77Old.Sample.77',
    'Old.Sample.777XYZ',
  )
  assert.equal(actual, '保留 [已隐去密钥]，[已隐去密钥]、[已隐去密钥][已隐去密钥]')
  assert.equal(masks.hide('Old.Sample.78 A/B'), 'Old.Sample.78 A/B')
  assert.equal(retiredKeys().hide('Old.Sample.77'), 'Old.Sample.77')
})
test('C0 仅四类事件可外发，提醒正文与历史按场景选取、控制字段无效', async (t) => {
  const { receipts, cfg } = await service(t)
  const input = {
    ...cfg,
    llm: true,
    context: {
      moments: [{ event: '摸头', secondsAgo: 30 }],
      notes: [tagged],
      summaries: ['项目机密'],
    },
  }
  const reminder = {
    source: 'reminder',
    items: [{ at: 500, important: true, text: '待办标题 ' + tagged, id: '内部标识' }],
  }
  for (const source of ['touch', 'drag', 'pet', 'wheel-open', 'demo', 'quota', 'replay'])
    await companionReply(input, { source }, fallback, signal(), secret)
  for (const event of [wheel, { source: 'idle' }, { source: 'greeting' }, reminder])
    await companionReply(input, event, fallback, signal(), secret)
  await companionReply({ ...input, todoText: true }, reminder, fallback, signal(), secret)
  assert.equal(receipts.length, 5)
  const rows = receipts.map((r) => JSON.stringify(r.messages[1]))
  for (const r of rows) assert.doesNotMatch(r, /内部标识|项目机密|Imaginary|hidden/)
  assert.deepEqual(
    rows.map((s) => s.includes('摸头')),
    [true, true, false, false, false],
  )
  assert.deepEqual(
    rows.map((s) => s.includes('待办标题')),
    [false, false, false, false, true],
  )
  assert.equal(receipts[3].data.items[0].important, true)
  assert.ok(!Object.hasOwn(receipts[3].data.items[0], 'text'))
})
test('C0 断网、超时、非 JSON、空结果、错误动作、撤销和缺配置不补发', async (t) => {
  const { receipts, cfg } = await service(t, (res) => {
    switch (receipts.length) {
      case 1:
        return res.destroy()
      case 2:
        return
      case 3:
        return res.end('invalid')
      case 4:
        return res.end('{"choices":[]}')
      case 5:
        res.writeHead(429)
        return res.end('secret')
      case 6:
        return res.end(
          JSON.stringify({ choices: [{ message: { content: '{"beats":[{"text":""}]}' } }] }),
        )
    }
  })
  const log = history()
  const attempt = (settings, signal, timeout = 2000) =>
    companionReply({ ...cfg, llm: true, ...settings }, wheel, fallback, signal, secret, {
      timeout,
      record: log.begin({ ...cfg, source: 'wheel', eventId: 'e' }),
    })
  for (const [i, reason] of [
    'network',
    'timeout',
    'invalid_reply',
    'invalid_reply',
    'http_error',
    'invalid_reply',
    'config',
  ].entries()) {
    assert.deepEqual(
      await attempt(i === 6 ? { model: '' } : {}, signal(), i === 1 ? 150 : 2000),
      fallback,
    )
    assert.equal(log.view().rows[0].reason, reason)
  }
  const controller = new AbortController()
  const pending = attempt({}, controller.signal)
  for (let i = 0; i < 100 && receipts.length < 7; i++) await delay(5)
  controller.abort()
  assert.equal((await pending).mode, 'quiet')
  assert.equal(receipts.length, 7)
  assert.equal(log.view().rows[0].outcome, 'cancelled')
  assert.equal(log.view().rows[0].phase, 'api_started')
})
test('C3 四种开关组合，服务只收已到期批次，时间与事项均由本地控制', async (t) => {
  const { receipts, cfg } = await service(t)
  for (const llm of [true, false])
    for (const todoText of [true, false]) {
      let now = new Date(2026, 3, 1, 8).getTime()
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-'))
      t.after(() => fs.rmSync(dir, { force: true, recursive: true }))
      const store = todoStore(dir, { now: () => now })
      for (const [text, time] of [
        ['到期番茄', '09:31'],
        ['未到期葡萄', '17:00'],
      ])
        store.save({ text, time, date: '2026-04-01', important: true })
      const config = () => ({ ...cfg, llm, todoText, auto: true })
      let page
      const log = history()
      const deck = notices({ config, render: (p) => (page = p) })
      const flow = daily({ deck, config, history: log, secret })
      const clock = reminders({ store, deck, daily: flow })
      const previous = receipts.length
      now += 7200000
      clock.resume()
      clock.check()
      for (let i = 0; i < 100 && !page; i++) await delay(10)
      assert.match(page.text, /09:31.*到期番茄/)
      assert.equal(receipts.length - previous, +llm)
      if (llm) {
        assert.equal(receipts.at(-1).data.items.length, 1)
        assert.equal(receipts.at(-1).data.items[0].text, todoText ? '到期番茄' : undefined)
        assert.doesNotMatch(JSON.stringify(receipts.at(-1).messages), /葡萄/)
      }
      assert.doesNotMatch(JSON.stringify(log.view()), /番茄|葡萄/)
      assert.equal(log.view().rows[0].source, 'reminder')
      deck.action('shown', page.rev)
      deck.action('close', page.rev)
      clock.dispose()
      assert.equal(todoStore(dir).view().items[0].done, false)
    }
})
