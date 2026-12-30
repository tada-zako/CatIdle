import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setImmediate as drain } from 'node:timers/promises'
import { chatter } from '../desktop/chatter.cjs'
import { notices } from '../desktop/notices.cjs'
import { history } from '../desktop/history.cjs'
import { daily } from '../desktop/daily.cjs'
import { reminders } from '../desktop/reminders.cjs'
import { todoStore, dueAt } from '../desktop/todos.cjs'
import { generate } from '../desktop/generate.cjs'

test('C7 连续两天切档、跨日休眠、隐藏恢复、重复 Stop 与到期交错，调度和通知不累积', async (t) => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-clock-'))
  const start = +new Date(2026, 4, 4, 23, 45)
  let now = start,
    ready = true,
    page,
    peak = 0
  const timers = new Map(),
    displays = [],
    greetings = [],
    emitted = []
  const scheduler = {
    now: () => now,
    schedule(fn, ms) {
      const id = Symbol()
      timers.set(id, { fn, due: now + ms })
      peak = Math.max(peak, timers.size)
      return id
    },
    unschedule: (id) => timers.delete(id),
  }
  const item = { id: 'one', path: 'Example', enabled: true, share: false }
  const cfg = {
    auto: false,
    projects: [item],
    llm: false,
    frequency: 'high',
    greet: true,
    greeted: '',
  }
  const config = () => cfg,
    log = history()
  const deck = notices({
    config,
    canShow: () => ready,
    history: log,
    render: (value) => {
      page = value
    },
    makeResult: (c, text, signal, record) => generate(c, text, signal, null, { record }),
  })
  const flow = daily({ config, deck, history: log })
  const store = todoStore(data, { now: () => now })
  const due = reminders({ store, daily: flow, deck, ready: () => ready, ...scheduler })
  for (const [date, time] of [
    ['2026-05-05', '00:02'],
    ['2026-05-05', '00:05'],
    ['2026-05-05', '08:02'],
    ['2026-05-06', '01:54'],
    ['2026-05-06', '14:58'],
  ])
    store.save({ date, time, text: '虚构便签 ' + time, important: false })
  const clock = chatter({
    ...scheduler,
    config,
    random: () => 0,
    allowed: () => ready && deck.idle() && !flow.busy(),
    greetOnce: (date) => {
      greetings.push(date)
      cfg.greeted = date
      return true
    },
    fire: (event) => {
      emitted.push(event)
      flow.dispatch(event, {
        mode: 'bubble',
        beats: [{ text: event.period, cue: 'peek' }],
        suggestions: [],
      })
    },
  })
  t.after(() => {
    clock.dispose()
    due.dispose()
    flow.cancel()
    deck.clear()
    fs.rmSync(data, { recursive: true, force: true })
  })
  const action = (name) => deck.action(name, page.rev, page.id)
  async function settle() {
    await drain()
    for (let i = 0; i < 6 && page && ready; i++) {
      displays.push(page)
      action('shown')
      action('close')
      await drain()
    }
    assert.ok(!page)
  }
  async function advance(minutes, hold = false) {
    const end = now + minutes * 60000
    for (;;) {
      const row = [...timers.entries()].sort((a, b) => a[1].due - b[1].due)[0]
      if (!row || row[1].due > end) break
      const [id, { fn, due }] = row
      timers.delete(id)
      now = due
      fn()
      if (!hold) await settle()
    }
    now = end
  }
  clock.start()
  due.resume()
  await settle()
  for (let hour = 0; hour < 48; hour++) {
    const event = { rootId: item.id, thread: 'same', turn: 't' + hour, stop: true }
    cfg.frequency = ['high', 'medium', 'off', 'low'][hour % 4]
    clock.sync()
    clock.sync()
    if (hour % 6 === 0) {
      ready = false
      deck.visible(false)
      const old = [...timers.values()]
      clock.suspend()
      due.suspend()
      assert.equal(timers.size, 0)
      await advance(30)
      old.forEach((t) => t.fn())
      assert.equal(timers.size, 0)
      ready = true
      due.resume()
      deck.visible(true)
      clock.resume()
      clock.resume()
      await settle()
    } else {
      ready = false
      deck.visible(false)
      const before = emitted.length
      await advance(30)
      assert.equal(emitted.length, before)
      ready = true
      due.check()
      deck.visible(true)
      clock.check()
      await settle()
    }
    await deck.event({ ...event, stop: false })
    await deck.event(event)
    await deck.event(event)
    const current = page
    assert.equal(current.origin, 'agent')
    const calls = emitted.length
    await advance(15, true)
    assert.equal(page.id, current.id)
    assert.equal(emitted.length, calls)
    await settle()
    await advance(15)
    assert.equal(timers.size, cfg.frequency === 'off' ? 2 : 3)
    assert.equal(flow.busy(), false)
    assert.ok(log.view().rows.length <= 100)
  }
  assert.equal(now - start, 48 * 3600000)
  assert.deepEqual(greetings, ['2026-05-04', '2026-05-05', '2026-05-06'])
  const origins = (name) => displays.filter((p) => p.origin === name)
  assert.equal(origins('agent').length, 48)
  assert.equal(origins('greeting').length, 3)
  assert.equal(origins('reminder').length, 4)
  assert.match(origins('reminder')[0].text, /2 条便签到期/)
  assert.equal(store.view().items.filter((v) => !!v.reminder.shownAt).length, 5)
  assert.equal(dueAt(todoStore(data, { now: () => now }).view().items, now).length, 0)
  assert.ok(origins('idle').length > 0)
  assert.equal(new Set(displays.map((p) => p.id)).size, displays.length)
  assert.ok(log.view().rows.every((r) => r.phase === 'not_called' && r.display === 'displayed'))
  assert.ok(peak <= 3)
  clock.dispose()
  due.dispose()
  assert.equal(timers.size, 0)
})
