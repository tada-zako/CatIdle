import test from 'node:test'
import assert from 'node:assert/strict'
import { chatter, period, frequency } from '../desktop/chatter.cjs'
import { moments, lines } from '../desktop/lines.cjs'

function harness() {
  const tasks = new Map(),
    events = [],
    rolls = []
  let now = new Date(2026, 1, 7, 23, 56).getTime(),
    busy = false,
    seq = 0
  const options = { greet: true, greeted: '', frequency: 'low', persona: '老板' }
  const control = chatter({
    config: () => options,
    now: () => now,
    random: () => rolls.shift() ?? 0.1,
    schedule: (fn, ms) => {
      tasks.set(++seq, { fn, at: now + ms, ms })
      return seq
    },
    unschedule: (id) => tasks.delete(id),
    allowed: () => !busy,
    fire: (e) => events.push(e),
    greetOnce: (date) => {
      if (date === options.greeted) return false
      options.greeted = date
      return true
    },
  })
  const advance = (ms) => {
    const end = now + ms
    for (;;) {
      const next = [...tasks.entries()].sort((a, b) => a[1].at - b[1].at)[0]
      if (!next || next[1].at > end) break
      const [id, { fn, at }] = next
      tasks.delete(id)
      now = at
      fn()
    }
    now = end
  }
  return {
    control,
    tasks,
    events,
    rolls,
    options,
    advance,
    block: (value) => (busy = value),
    skip: (ms) => (now += ms),
  }
}
test('C2 忙时不占问候，重复 ready、挂起、跨午夜、重启和切档不重复', () => {
  const { tasks, control, events, options, block, skip, advance } = harness()
  block(true)
  control.start()
  control.start()
  assert.equal(options.greeted, '')
  assert.equal(events.length, 0)
  block(false)
  control.check()
  assert.equal(events.length, 1)
  control.check()
  control.start()
  assert.equal(events.length, 1)
  const initialPlan = [...tasks.keys()]
  options.persona = '换口吻'
  control.sync()
  assert.deepEqual([...tasks.keys()], initialPlan)
  advance(6 * 60000)
  assert.equal(events.length, 2)
  assert.equal(events[1].source, 'greeting')
  const stale = [...tasks.values()].map((t) => t.fn)
  control.suspend()
  assert.equal(tasks.size, 0)
  skip(26 * 3600000)
  stale.forEach((fn) => fn())
  assert.equal(tasks.size, 0)
  control.resume()
  control.resume()
  assert.deepEqual(
    events.map((e) => e.source),
    ['greeting', 'greeting', 'greeting'],
  )
  assert.equal(tasks.size, 2)
  control.dispose()
  assert.equal(tasks.size, 0)
})
test('C2 先等随机区间再按各档概率触发，切关不复活旧句柄', () => {
  for (const [key, min, max, chance] of [
    ['high', 8, 15, 0.65],
    ['medium', 20, 35, 0.5],
    ['low', 40, 70, 0.4],
  ]) {
    assert.deepEqual(frequency[key], [min, max, chance])
    const { control, options, rolls, advance, events, tasks, block } = harness()
    options.frequency = key
    options.greet = false
    rolls.push(0, chance, 1, chance - 0.001, 0, 0)
    control.start()
    advance(min * 60000 - 1)
    assert.equal(events.length, 0)
    advance(1)
    assert.equal(events.length, 0)
    advance(max * 60000)
    assert.equal(events.length, 1)
    assert.equal(events[0].source, 'idle')
    block(true)
    advance(min * 60000)
    assert.equal(events.length, 1)
    const stale = [...tasks.values()].map((t) => t.fn)
    options.frequency = 'off'
    options.greet = true
    control.sync()
    block(false)
    stale.forEach((fn) => fn())
    control.check()
    assert.equal(events.at(-1).source, 'greeting')
    assert.equal(tasks.size, 1)
    control.dispose()
  }
})
test('C2 连敲、拜拜冷却和完成便签后问好，互动窗口只保留最近十二次', () => {
  let now = 90000
  const m = moments(() => now)
  const choose = lines(() => 0)
  const bonks = []
  for (let i = 1; i <= 3; i++) {
    const entry = m.add('bonk')
    assert.equal(entry.count, i)
    bonks.push(choose('bonk', undefined, m.view()).beats[0].text)
    now += 1000
  }
  assert.equal(new Set(bonks).size, 3)
  assert.match(bonks[2], /三|3/)
  m.add('bye')
  assert.equal(m.resting(), true)
  now += 899999
  assert.equal(m.resting(), true)
  now++
  assert.equal(m.resting(), false)
  m.add('complete')
  m.add('hello')
  assert.match(choose('hello', undefined, m.view()).beats[0].text, /划掉|完成|便签/)
  assert.equal(m.add('bonk').count, 1)
  for (let i = 0; i < 12; i++) m.add('tap')
  assert.equal(m.view().length, 12)
  assert.ok(m.view().every((e) => e.type === 'tap'))
  assert.deepEqual(moments().view(), [])
  m.clear()
  assert.equal(m.view().length, 0)
  assert.deepEqual(
    [2, 8, 14, 22].map((h) => period(new Date(2026, 1, 3, h).getTime())),
    ['深夜', '早晨', '下午', '晚上'],
  )
})
test('C2 快进 48 小时，随机触发不追补、重排不累积定时器', () => {
  const { tasks, control, options, events, advance } = harness()
  control.start()
  for (let i = 0; i < 48; i++) {
    options.frequency = i % 2 ? 'low' : 'high'
    control.sync()
    advance(3600000)
    assert.equal(tasks.size, 2)
  }
  assert.equal(events.filter((e) => e.source === 'greeting').length, 3)
  assert.equal(new Set(events.map((e) => e.id)).size, events.length)
  control.dispose()
  assert.equal(tasks.size, 0)
})
test('C2 单独重开问候后，旧回调不得新建复查计划', () => {
  const { control, tasks, options } = harness()
  control.start()
  const previous = [...tasks.values()].find((t) => t.ms === 60000)
  options.greet = false
  control.sync()
  options.greet = true
  control.sync()
  previous.fn()
  assert.equal(tasks.size, 2)
  control.dispose()
  assert.equal(tasks.size, 0)
})
