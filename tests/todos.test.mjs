import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { todoStore, parseReminder, dueAt } from '../desktop/todos.cjs'
import { reminders } from '../desktop/reminders.cjs'
import { notices } from '../desktop/notices.cjs'
import { daily } from '../desktop/daily.cjs'
import { atomic } from '../desktop/hooks.cjs'
const start = new Date(2026, 0, 8, 8).getTime()
test('C3 夏令时切换时拒绝不存在或有歧义的本地时间，时区仅限独立子进程', () => {
  const output = spawnSync(
    process.execPath,
    [
      '-e',
      `
   const assert=require('node:assert/strict')
   const {parseReminder}=require('./desktop/todos.cjs')
   assert.throws(()=>parseReminder('2026-03-08','02:30'))
   assert.throws(()=>parseReminder('2026-11-01','01:30'))
   assert.equal(parseReminder('2026-11-01','02:30'),Date.UTC(2026,10,1,7,30))
 `,
    ],
    { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8', windowsHide: true },
  )
  assert.equal(output.status, 0, output.stderr)
})
const input = (text, hhmm, date = '2026-01-08') => ({
  text,
  time: hhmm || '',
  date,
  important: false,
})
const ref = (item) => ({ id: item.id, revision: item.revision })
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-todos-'))
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }))
  return dir
}
test('C3 空白输入、日期校验、日期排序、撤销提醒、旧版本和完成恢复', (t) => {
  const dir = temp(t)
  let now = start
  const s = todoStore(dir, { now: () => now })
  for (const value of [
    input('  '),
    input('字'.repeat(201)),
    input('两行\n正文'),
    input('a', '8:00'),
    input('b', '12:04', ''),
    input('c', '07:02'),
    input('d', '', '2026-02-30'),
    input('e', '25:28'),
  ])
    assert.throws(() => s.save(value))
  const undated = s.save(input('无日期', '', ''))
  const future = s.save(input('晚一点', '', '2026-01-09'))
  const a = s.save({ ...input('先做', '08:30'), important: true })
  assert.deepEqual(
    s.view().items.map((i) => i.id),
    [a.id, future.id, undated.id],
  )
  assert.equal(future.reminder, null)
  const b = s.save({ ...ref(a), ...input('先做这件事', '08:30') })
  assert.equal(a.reminder.id, b.reminder.id)
  assert.throws(() => s.save({ ...ref(a), ...input('旧表单', '12:30') }))
  assert.throws(() => s.remove(ref(a)))
  const c = s.save({ ...ref(b), ...input('改时间', '09:30') })
  assert.notEqual(c.reminder.id, b.reminder.id)
  now += 7200000
  assert.equal(dueAt(s.view().items, now).length, 1)
  const completed = s.toggle(ref(c))
  assert.equal(s.view().items.at(-1).id, c.id)
  const restored = s.toggle(ref(completed))
  assert.equal(restored.reminder, null)
  const d = s.save({ ...ref(restored), ...input('再次启用', '11:00') })
  const e = s.save({ ...ref(d), ...input('关掉提醒') })
  assert.equal(e.reminder, null)
  s.remove(ref(e))
  assert.equal(todoStore(dir).view().items.length, 2)
  assert.equal(parseReminder('2026-01-08', '10:01'), start + 7260000)
})

test('C3 损坏、未知版本和外部改动保留原件，写失败不丢旧项，可重试', (t) => {
  const dir = temp(t),
    file = path.join(dir, 'todos.json')
  for (const bad of ['{', '{"version":8,"items":[]}', '{"version":1,"items":[{"date":"bad"}]}']) {
    fs.writeFileSync(file, bad)
    const s = todoStore(dir, { now: () => start })
    assert.ok(s.view().invalid)
    assert.throws(() => s.save(input('禁止覆盖')))
    assert.equal(fs.readFileSync(file, 'utf8'), bad)
  }
  fs.writeFileSync(file, JSON.stringify({ version: 1, items: [] }))
  let fail = false
  const s = todoStore(dir, {
    now: () => start,
    write: (f, v) => {
      if (fail) throw Error('denied')
      atomic(f, v)
    },
  })
  const old = s.save(input('旧内容'))
  fail = true
  assert.throws(() => s.save({ ...input('新内容'), ...ref(old) }))
  assert.ok(s.view().error)
  assert.equal(s.view().items[0].text, '旧内容')
  fail = false
  s.save({ ...input('新内容'), ...ref(old) })
  assert.equal(s.view().items[0].text, '新内容')
  fs.writeFileSync(file, '外部改动')
  assert.throws(() => s.save(input('保持原件')))
  assert.equal(fs.readFileSync(file, 'utf8'), '外部改动')
  fs.writeFileSync(file, JSON.stringify({ version: 1, items: [] }))
  s.reload()
  assert.equal(s.save(input('恢复成功')).text, '恢复成功')
})
test('C3 展示后只改文字不会重发，旧确认无权操作新时间或版本，跨日重启不重复', (t) => {
  const dir = temp(t)
  let now = start
  const s = todoStore(dir, { now: () => now })
  const item = s.save(input('甲', '09:00'))
  const a = s.refs([item])
  assert.equal(s.mark(a), false)
  now += 3600000
  const b = s.save({ ...ref(item), ...input('乙', '09:00') })
  assert.equal(s.mark(a), false)
  const batch = s.refs([b])
  assert.equal(s.mark(batch), true)
  assert.equal(s.mark(batch), false)
  const c = s.save({ ...ref(b), ...input('丙', '09:00') })
  assert.equal(c.reminder.id, item.reminder.id)
  assert.equal(c.reminder.shownAt, now)
  now += 86400000
  const again = todoStore(dir, { now: () => now })
  assert.equal(dueAt(again.view().items, now).length, 0)
  const next = again.save({ ...ref(c), ...input('丁', '23:59', '2026-01-09') })
  assert.notEqual(next.reminder.id, item.reminder.id)
  assert.equal(next.reminder.shownAt, null)
})
function rig(dir, { make, write, now = start } = {}) {
  let at = now,
    page,
    marks = [],
    canShow = true,
    seq = 0,
    completed = 0
  const timers = new Map()
  const store = todoStore(dir, { now: () => at, write })
  const config = () => ({ llm: true, auto: true, projects: [] })
  const deck = notices({
    config,
    render: (p) => (page = p),
    markers: (m) => (marks = m),
    canShow: () => canShow,
  })
  const calls = []
  const flow = daily({
    config,
    deck,
    make: (cfg, event, fallback, signal) => {
      calls.push({ event, signal })
      return make ? make(event, fallback, signal) : fallback
    },
  })
  const clock = reminders({
    store,
    deck,
    daily: flow,
    ready: () => canShow,
    completed: () => completed++,
    schedule: (fn, ms) => {
      timers.set(++seq, { fn, ms })
      return seq
    },
    unschedule: (id) => timers.delete(id),
  })
  const action = (name) => deck.action(name, page?.rev, page?.id)
  return {
    store,
    clock,
    calls,
    deck,
    timers,
    action,
    completed: () => completed,
    marks: () => marks,
    page: () => page,
    set: (value) => (at = value),
    block: (value) => (canShow = !value),
  }
}
test('C3 多条到期只合并一次，时钟回拨、删除、完成、改期、重启与展示回执', async (t) => {
  const dir = temp(t)
  const r = rig(dir)
  const { clock, store, action, calls, page, timers } = r
  const [a, b, c, d, e] = ['保留', '改期', '删除', '已完成', '重要'].map((text, i) =>
    store.save({ ...input(text, '08:01'), important: i === 4 }),
  )
  clock.resume()
  const old = [...timers.values()][0]
  assert.equal(old.ms, 60000)
  clock.suspend()
  r.set(start + 3600000)
  old.fn()
  assert.equal(calls.length, 0)
  assert.equal(timers.size, 0)
  store.remove(ref(c))
  store.toggle(ref(d))
  store.save({ ...ref(b), ...input('以后再做', '23:59') })
  r.block(true)
  clock.resume()
  clock.check()
  assert.equal(calls.length, 0)
  r.block(false)
  clock.check()
  clock.check()
  await Promise.resolve()
  assert.equal(timers.size, 1)
  assert.deepEqual(
    calls.map((c) => c.event.items.map((v) => v.text)),
    [['保留', '重要']],
  )
  assert.match(page().text, /2 条便签到期.*1 条重要/)
  assert.equal(dueAt(todoStore(dir).view().items, start + 3600000).length, 2)
  action('shown')
  action('shown')
  assert.equal(dueAt(todoStore(dir).view().items, start + 3600000).length, 0)
  r.set(start)
  action('close')
  clock.check()
  r.set(start + 3600000)
  clock.check()
  assert.equal(calls.length, 1)
  clock.dispose()
  assert.equal(timers.size, 0)
  const next = rig(dir, { now: start + 3600000 })
  next.clock.resume()
  assert.equal(next.calls.length, 0)
  assert.equal(next.store.view().items.find((v) => v.id === a.id).done, false)
  assert.equal(next.store.view().items.find((v) => v.id === e.id).done, false)
  next.clock.dispose()
})
test('C3 慢响应期间从标记完成，不等模型，不因迟到而重开', async (t) => {
  let finish
  const r = rig(temp(t), { make: () => new Promise((resolve) => (finish = resolve)) })
  const { clock, store, deck, action, page, calls } = r
  store.save(input('慢速样例', '08:05'))
  r.set(start + 300000)
  clock.resume()
  assert.equal(r.marks().length, 1)
  assert.ok(!page())
  deck.openMarker(r.marks()[0].id)
  assert.match(page().text, /慢速样例/)
  assert.ok(calls[0].signal.aborted)
  action('complete')
  assert.equal(r.completed(), 1)
  assert.ok(store.view().items[0].done)
  finish({ mode: 'bubble', beats: [{ text: '迟到' }], suggestions: [] })
  await Promise.resolve()
  clock.check()
  assert.equal(page(), null)
  assert.equal(calls.length, 1)
  clock.dispose()
})
test('C3 跨午夜补发、编辑中失效不重复请求，回写失败能重试', async (t) => {
  let finish,
    fail = false
  const r = rig(temp(t), {
    write: (file, data) => {
      if (fail) throw Error('denied')
      atomic(file, data)
    },
    make: () => new Promise((resolve) => (finish = resolve)),
  })
  const { clock, store, calls, action, page } = r
  const a = store.save(input('原内容', '23:59'))
  r.set(start + 86400000)
  clock.resume()
  store.save({ ...ref(a), ...input('修正后的内容', '23:59') })
  clock.check()
  assert.ok(calls[0].signal.aborted)
  finish({ mode: 'bubble', beats: [{ text: '原内容' }], suggestions: [] })
  await Promise.resolve()
  assert.equal(calls.length, 1)
  assert.match(page().text, /修正后的内容/)
  fail = true
  action('shown')
  assert.ok(store.view().error)
  assert.equal(store.view().items[0].reminder.shownAt, null)
  fail = false
  action('close')
  assert.ok(store.view().items[0].reminder.shownAt)
  assert.equal(store.view().error, '')
  clock.dispose()
})
test('C3 展示回执之前改期、删除、清单确认及回拨均不留下无效气泡', async (t) => {
  for (const operation of ['reschedule', 'remove', 'list', 'back']) {
    const r = rig(temp(t))
    const a = r.store.save(input('提醒', '08:05'))
    r.set(start + 300001)
    r.clock.resume()
    await Promise.resolve()
    assert.ok(r.page())
    if (operation === 'reschedule') r.store.save({ ...ref(a), ...input('改期', '09:00') })
    if (operation === 'remove') r.store.remove(ref(a))
    if (operation === 'list') assert.equal(r.clock.acknowledge(r.store.refs([a])), true)
    if (operation === 'back') r.set(start)
    r.clock.check()
    assert.ok(!r.page())
    assert.equal(r.marks().length, 0)
    assert.equal(r.calls.length, 1)
    r.clock.dispose()
  }
})
