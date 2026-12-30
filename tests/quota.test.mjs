import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { setImmediate as drain } from 'node:timers/promises'
import { weekly, quota } from '../desktop/quota.cjs'
import { notices } from '../desktop/notices.cjs'

const epoch = Date.UTC(2026, 9, 1)
const edge = epoch / 1000 + 86400
const week = (usedPercent = 69, resetsAt = edge) => ({
  usedPercent,
  windowDurationMins: 10080,
  resetsAt,
})
const short = { usedPercent: 98, windowDurationMins: 300, resetsAt: edge }
const bucket = (primary = short, secondary = null, limitId = 'codex') => ({
  limitId,
  primary,
  secondary,
})
const legacy = (...args) => ({ rateLimits: bucket(...args) })
const table = (primary, secondary) => ({
  rateLimits: bucket(week(99)),
  rateLimitsByLimitId: {
    codex: bucket(primary, secondary),
    review: bucket(week(100), short, 'review'),
  },
})
test('C6 仅唯一可辨认的 Codex 周窗口有效，原值判定，重置时间按秒读取', () => {
  for (const value of [
    table(week(), short),
    table(short, week()),
    legacy(week(), short),
    legacy(short, week()),
    { rateLimitsByLimitId: { codex: { secondary: week() } } },
  ])
    assert.deepEqual(weekly(value, epoch), { remaining: 31, at: epoch, reset: edge * 1000 })
  for (const value of [
    {},
    null,
    { rateLimits: { primary: week() } },
    legacy(week(), null, 'review'),
    legacy(week(), week()),
    { rateLimitsByLimitId: { codex: bucket(week(), short, 'other') } },
    legacy(short, null),
    legacy({ ...week(), windowDurationMins: 43200 }),
    legacy({ ...week(), windowDurationMins: '10080' }),
    { rateLimitsByLimitId: { review: bucket(week()) }, rateLimits: bucket(week(99)) },
    ...[101, -1, NaN, Infinity, null, '70'].map((used) => legacy(week(used))),
    ...['123', -1, 0, 123.4, epoch / 1000, Infinity, 1e16].map((t) => legacy(week(70, t))),
  ]) {
    assert.ok(weekly(value, epoch).reason, JSON.stringify(value))
    assert.equal(weekly(value, epoch).remaining, undefined)
  }
  assert.equal(weekly(legacy(week(100, null)), epoch).reset, null)
  assert.equal(weekly(legacy(week(100)), epoch).remaining, 0)
  assert.ok(weekly(legacy(week(69.999)), epoch).remaining > 30)
})
function setup(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catidle-quota-'))
  const file = path.join(dir, 'quota.json'),
    procs = [],
    packets = [],
    shown = []
  const state = {
    account: { type: 'chatgpt', email: 'sample@example.invalid' },
    snapshot: table(short, week()),
  }
  let page,
    markers = [],
    blocked = false,
    reader
  const deck = notices({
    render: (p) => {
      page = p
    },
    markers: (m) => {
      markers = m
    },
    config: () => ({ auto: false, predict: true, projects: [] }),
    canShow: () => !blocked,
  })
  function start() {
    const child = new EventEmitter()
    procs.push(child)
    child.stdout = new PassThrough()
    child.stdin = new PassThrough()
    child.kill = () => {
      child.killed = true
      child.emit('exit', 1)
    }
    child.reply = (payload) => child.stdout.write(JSON.stringify(payload) + '\n')
    child.stdin.on('data', (text) => {
      const msg = JSON.parse(text)
      packets.push(msg)
      if (msg.id == null || state.hold === msg.method) return
      if (state.error === msg.method)
        return child.reply({ id: msg.id, error: { code: -32601, message: '秘密错误体' } })
      const result =
        msg.method === 'account/read'
          ? { account: state.account }
          : msg.method === 'account/rateLimits/read'
            ? state.snapshot
            : { userAgent: 'local' }
      child.reply({ id: msg.id, result })
    })
    return child
  }
  const newReader = () => {
    reader?.dispose()
    reader = quota({ data: dir, deck, start, timeout: 1000 })
    reader.start()
    reader.set(true)
    return reader
  }
  const push = (params, child = procs.at(-1)) =>
    child.reply({ method: 'account/rateLimits/updated', params })
  const update = () =>
    procs.at(-1).reply({ method: 'account/updated', params: { authMode: 'chatgpt' } })
  const act = (name) => deck.action(name, page.rev, page.id)
  function see() {
    assert.equal(page?.origin, 'quota')
    shown.push(page.text)
    act('shown')
    act('close')
  }
  const tick = async (ms = 0) => {
    t.mock.timers.tick(ms)
    await drain()
  }
  t.after(() => {
    reader?.dispose()
    deck.clear()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  return {
    state,
    dir,
    deck,
    file,
    procs,
    packets,
    shown,
    newReader,
    see,
    act,
    push,
    update,
    tick,
    page: () => page,
    markers: () => markers,
    block: (v) => {
      blocked = v
      deck.resume()
    },
    count: () => packets.filter((q) => q.method === 'account/rateLimits/read').length,
  }
}
test('C6 只读 stdio 握手，轮询、推送、阈值抖动、同周重启与新周期', async (t) => {
  const f = setup(t)
  const r = f.newReader()
  await drain()
  assert.deepEqual(
    f.packets.map((p) => p.method),
    ['initialize', 'initialized', 'account/read', 'account/rateLimits/read'],
  )
  assert.deepEqual(f.packets[2].params, { refreshToken: false })
  assert.equal(r.view().remaining, 31)
  assert.ok(!f.page())
  for (const used of [69.999, 70, 72, 72, 68, 72]) {
    f.push(legacy(week(used), short))
    if (f.page()) f.see()
  }
  assert.deepEqual(f.shown, ['老板，这周的 Codex 额度还剩 30% 啦！'])
  assert.equal(r.view().remaining, 28)
  const body = fs.readFileSync(f.file, 'utf8')
  assert.doesNotMatch(body, /sample|example|Codex|email|remaining|chatgpt|usedPercent/)
  f.state.snapshot = legacy(week(72))
  await f.tick(299999)
  assert.equal(f.count(), 1)
  await f.tick(1)
  assert.equal(f.count(), 2)
  assert.ok(!f.page())
  const second = f.newReader()
  await drain()
  assert.ok(f.procs[0].killed)
  assert.equal(second.view().remaining, 28)
  assert.ok(!f.page())
  f.push(table(week(80, edge + 604800), short))
  f.see()
  assert.match(f.shown.at(-1), /20%/)
  assert.equal(f.shown.length, 2)
  f.push(legacy(week(99, null)))
  assert.ok(!f.page())
  assert.ok(
    f.packets.every((p) =>
      ['initialize', 'initialized', 'account/read', 'account/rateLimits/read'].includes(p.method),
    ),
  )
})
test('C6 短窗增量合并为一次复核，未知不能冒充读数，部分推送不覆盖周窗口', async (t) => {
  const f = setup(t),
    r = f.newReader()
  await drain()
  f.push(legacy(week(80), null, 'other'))
  assert.equal(r.view().remaining, 31)
  for (let i = 0; i < 8; i++) f.push({ rateLimits: { limitId: 'codex', primary: short } })
  assert.equal(r.view().valid, true)
  assert.equal(r.view().remaining, 31)
  f.state.snapshot = table(short, null)
  await f.tick(149)
  assert.equal(f.count(), 1)
  await f.tick(1)
  assert.equal(f.count(), 2)
  assert.equal(r.view().valid, false)
  assert.equal(r.view().at, epoch)
  assert.equal(r.view().remaining, 31)
  assert.match(r.view().reason, /一周/)
  f.push(legacy(week(85, null)))
  f.see()
  assert.equal(r.view().reset, null)
  f.push(legacy(week(95, null)))
  assert.ok(!f.page())
  assert.equal(fs.existsSync(f.file), false)
  f.push(legacy(week(), week()))
  assert.equal(r.view().valid, false)
  assert.ok(!f.page())
  f.state.snapshot = legacy(week(90, null))
  r.suspend()
  r.start()
  await drain()
  f.see()
  assert.equal(f.shown.length, 2)
  f.push(legacy(week(90, edge)))
  assert.ok(!f.page())
  assert.equal(fs.existsSync(f.file), true)
  f.push(legacy(week(90, edge + 604800)))
  f.see()
  assert.equal(f.shown.length, 3)
})
test('C6 同一时刻只读一次，旧轮询不得覆盖推送，关闭和断线后拒绝回包并退避', async (t) => {
  const f = setup(t),
    r = f.newReader()
  await drain()
  f.state.hold = 'account/rateLimits/read'
  for (let i = 0; i < 20; i++) r.refresh()
  await drain()
  assert.equal(f.count(), 2)
  const child = f.procs[0]
  const id = f.packets.at(-1).id
  child.reply({ id: id - 1, result: legacy(week(100)) })
  assert.equal(r.view().remaining, 31)
  f.push(legacy(week(70)))
  child.reply({ id, result: legacy(week(40)) })
  await drain()
  assert.equal(r.view().remaining, 30)
  f.see()
  r.refresh()
  await drain()
  await f.tick(1001)
  assert.ok(!r.view().valid)
  assert.match(r.view().reason, /超时/)
  assert.ok(child.killed)
  await f.tick(4999)
  assert.equal(f.procs.length, 1)
  await f.tick(1)
  assert.equal(f.procs.length, 2)
  const latest = f.procs.at(-1)
  f.push(legacy(week(80, edge + 12345)), child)
  assert.ok(!f.page())
  r.set(false)
  assert.ok(latest.killed)
  latest.reply({ id: f.packets.at(-1).id, result: legacy(week(100)) })
  f.push(legacy(week(100)))
  r.refresh()
  const total = f.packets.length
  await f.tick(2 * 86400000)
  assert.equal(f.packets.length, total)
  assert.equal(r.view().remaining, undefined)
  assert.ok(!f.page())
})
test('C6 暂存建议期间仅标记，额度恢复、换账号、到期、关闭撤回，显示后才记一次', async (t) => {
  const f = setup(t),
    r = f.newReader()
  await drain()
  f.deck.replay()
  f.act('jump')
  f.act('adopt')
  f.act('confirm')
  const before = { ...f.page() }
  f.push(table(short, week(70)))
  assert.equal(f.markers()[0].kind, 'quota')
  assert.equal(fs.existsSync(f.file), false)
  assert.deepEqual(f.page(), before)
  f.push(legacy(week(69)))
  assert.equal(f.markers().length, 0)
  f.push(legacy(week(73)))
  f.state.account = { type: 'chatgpt', email: 'b@example.invalid' }
  f.update()
  assert.equal(f.markers().length, 0)
  assert.equal(r.view().remaining, undefined)
  await f.tick()
  assert.equal(r.view().remaining, 31)
  f.push(legacy(week(73, epoch / 1000 + 10)))
  assert.equal(f.markers().length, 1)
  await f.tick(10000)
  assert.equal(f.markers().length, 0)
  assert.equal(f.count(), 3)
  f.push(legacy(week(71)))
  f.push(legacy(week(72)))
  assert.equal(f.markers().length, 1)
  assert.deepEqual(f.page(), before)
  f.act('close')
  f.see()
  assert.match(f.shown[0], /28%/)
  f.state.account = { type: 'chatgpt', email: 'sample@example.invalid' }
  f.state.snapshot = legacy(week(71))
  f.update()
  await f.tick()
  f.see()
  assert.match(f.shown[1], /29%/)
  f.push(legacy(week(94, edge + 333)))
  assert.equal(f.page().origin, 'quota')
  r.set(false)
  assert.ok(!f.page())
})
test('C6 切换发生在查询中，旧响应无效，未登录、无身份和不支持时不读额度', async (t) => {
  const f = setup(t),
    r = f.newReader()
  await drain()
  f.state.hold = 'account/rateLimits/read'
  r.refresh()
  await drain()
  f.update()
  f.state.account = null
  f.state.hold = null
  f.procs[0].reply({ id: f.packets.at(-1).id, result: legacy(week(100)) })
  await drain()
  await f.tick()
  assert.match(r.view().reason, /尚未登录/)
  for (const account of [{ type: 'apiKey' }, { type: 'chatgpt', email: null }, { other: 1 }]) {
    f.state.account = account
    await r.refresh()
    assert.ok(!r.view().valid)
    assert.ok(!f.page())
  }
  assert.equal(f.count(), 2)
  f.state.error = 'account/read'
  await r.refresh()
  assert.match(r.view().reason, /不支持/)
  assert.doesNotMatch(JSON.stringify(r.view()), /秘密|sample|example|chatgpt/)
})
test('C6 旧读数过期即不能在空档补报，去重文件损坏保留原件', async (t) => {
  const f = setup(t)
  fs.writeFileSync(f.file, 'invalid')
  f.state.snapshot = legacy(week(72))
  f.block(true)
  const r = f.newReader()
  await drain()
  assert.equal(f.markers().length, 1)
  t.mock.timers.setTime(epoch + 900001)
  f.block(false)
  assert.ok(!f.page())
  assert.equal(r.view().valid, false)
  assert.match(r.view().reason, /过期/)
  await f.tick()
  f.see()
  assert.match(r.view().warning, /保留原件/)
  assert.equal(fs.readFileSync(f.file, 'utf8'), 'invalid')
  assert.equal(f.count(), 2)
})
test('C6 未安装时显示本机原因，连续断线退避，退出后不创建子进程', async (t) => {
  const f = setup(t)
  f.state.hold = 'initialize'
  const r = f.newReader()
  f.procs[0].emit('error', Object.assign(Error('测试路径'), { code: 'ENOENT' }))
  await drain()
  assert.match(r.view().reason, /找不到 codex.exe/)
  await f.tick(5000)
  assert.equal(f.procs.length, 2)
  f.procs[1].emit('exit', 1)
  await f.tick(9999)
  assert.equal(f.procs.length, 2)
  await f.tick(1)
  assert.equal(f.procs.length, 3)
  r.dispose()
  await f.tick(2 * 86400000)
  assert.equal(f.procs.length, 3)
  assert.equal(f.count(), 0)
  assert.ok(f.procs.every((p) => p.killed))
})
