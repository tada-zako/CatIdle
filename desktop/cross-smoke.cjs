const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { once } = require('node:events')
const { createServer } = require('node:http')
const { setTimeout: wait } = require('node:timers/promises')
const { eventFor } = require('./hooks.cjs')
const { chatter } = require('./chatter.cjs')
const { todoStore, dueAt } = require('./todos.cjs')

async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await wait(30)
  }
  assert.fail(label)
}

const aReport = '归档面板已修好。导出窗口在 150% 缩放下仍截断。菜单已简化。下一步请复测导出窗口。'
const bReport = '南边的配色一共有三种。'
const slow = '延迟的北边报告，内容只在旧轮有效。'
const answer = (...beats) => ({
  kind: 'answer',
  beats: beats.map((text) => ({ text, cue: 'nod' })),
})
function provider(input) {
  if (input.source === 'reminder') return answer('有小纸条到点啦！')
  if (input.final === aReport)
    return {
      ...answer('归档面板已修好啦！', '导出窗口在 150% 缩放下仍截断。', '菜单已简化。'),
      kind: 'open',
      suggestion: { text: '请复测导出窗口。', evidence: '下一步请复测导出窗口' },
    }
  if (input.final === bReport) return answer('南边有三种配色。')
  if (input.final === slow) return answer('旧轮迟到，不该出现。')
  throw Error('收到了场景外请求')
}
module.exports = async function ({
  companion,
  restartCompanion,
  win,
  mover,
  config,
  run,
  click,
  noticeText,
  capture,
}) {
  const dir = path.dirname(config)
  const calls = [],
    replies = [],
    errors = []
  let held,
    route = provider
  const server = createServer(async (req, res) => {
    try {
      let raw = ''
      for await (const body of req) raw += body
      const { messages } = JSON.parse(raw)
      const input = JSON.parse(messages[1].content)
      calls.push({ input, messages })
      const value = route(input)
      const reply = () => {
        replies.push(value)
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }))
      }
      if (input.final === slow) held = reply
      else reply()
    } catch (error) {
      errors.push(error)
      res.writeHead(500)
      res.end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/chat/completions'
  const a = path.join(dir, 'North', 'Paper')
  const b = path.join(dir, 'South', 'Paper')
  const paused = path.join(a, 'Paused')
  for (const folder of [a, b, paused]) fs.mkdirSync(folder, { recursive: true })
  const rootIds = [a, b, paused].map((folder) => companion.fixture.prefs.attach(folder))
  const [north, south] = rootIds
  const configure = async (overrides = {}) => {
    const { prefs, restart } = companion.fixture
    const current = prefs.get()
    const { model, url, predict, persona, auto, keys } = current
    await prefs.apply({
      model,
      url,
      predict,
      persona,
      auto,
      keys,
      key: '',
      projects: current.projects.map(({ id, enabled, share, prompt }) => ({
        id,
        enabled,
        share,
        prompt,
      })),
      ...overrides,
    })
    restart()
  }
  const send = (id, thread, turn, stop, text, folder) => {
    const projects = companion.fixture.prefs.get().projects
    const event = eventFor(
      {
        session_id: thread,
        turn_id: turn,
        cwd: folder ?? projects.find((p) => p.id === id).path,
        hook_event_name: stop ? 'Stop' : 'UserPromptSubmit',
        [stop ? 'last_assistant_message' : 'prompt']: text,
      },
      projects,
      id,
    )
    if (!event) return false
    return companion.deck.event(event)
  }
  const page = () => companion.fixture.current()
  const history = () => companion.fixture.history.view().rows
  const current = () => companion.fixture.memory.view()
  const bounds = mover.bounds()
  const report = {}
  const today = new Date()
  const base = +new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 8)
  const date = new Date(base).toLocaleDateString('sv-SE')
  const { store, time } = companion.tasks.fixture
  const add = (text, hhmm, important = false) => store.save({ text, time: hhmm, date, important })
  const markers = () => run("document.querySelectorAll('#markers button').length")
  const elapsed = () =>
    history().filter((r) => ['api_started', 'http_response'].includes(r.phase)).length
  try {
    const receipt = companion.fixture
    receipt.history.clear()
    receipt.recent.clear()
    await configure({
      url,
      model: 'daily-loop',
      key: 'Local.Fiction.887',
      auto: false,
      greet: false,
      keys: '',
      frequency: 'high',
    })
    await configure({
      llm: true,
      todoText: false,
      projects: rootIds.map((id, i) => ({ id, enabled: i < 2, share: i < 2, prompt: false })),
    })
    assert.equal(send(north, 'A', 'withdrawn', true, '不应向父目录发送', paused), false)
    assert.equal(send(rootIds[2], 'C', 'paused', true, '暂停'), false)
    assert.equal(calls.length, 0)
    win.showInactive()
    await wait(150)
    assert.equal(receipt.allowed('idle'), true)
    const seen = []
    receipt.observe((p) => {
      if (p?.playCue) seen.push([p.id, p.beatIndex])
    })
    let now = base
    const timers = new Set()
    const ticker = chatter({
      config: receipt.prefs.get,
      now: () => now,
      random: () => 0,
      schedule(fn, ms) {
        const t = { fn, ms }
        timers.add(t)
        return t
      },
      unschedule: (t) => timers.delete(t),
      allowed: receipt.allowed,
      fire: receipt.automatic,
      greetOnce: receipt.prefs.greetOnce,
    })
    ticker.start()
    const attemptIdle = () => {
      assert.equal(timers.size, 1)
      const [t] = timers
      timers.delete(t)
      assert.equal(t.ms, 480000)
      now += t.ms
      t.fn()
      assert.equal(timers.size, 1)
    }
    for (const round of [1, 2]) {
      const turn = 'round-' + round,
        offset = calls.length
      time(base)
      const task = add(round === 1 ? '给小草浇水' : '取出小饼干', '09:00', true)
      await send(north, 'thread-north', turn, true, aReport)
      await send(north, 'thread-north', turn, true, aReport)
      const first = page()
      assert.equal(first.beatCount, 3)
      assert.match(first.target, /North\/Paper/)
      assert.equal(first.hasChoice, true)
      await click('next')
      const anchor = page()
      assert.equal(anchor.beatIndex, 1)
      assert.match(anchor.text, /150%/)
      await click('jump')
      await click('adopt')
      const saved = page()
      assert.equal(saved.stage, 'saved')
      assert.equal(saved.text, '请复测导出窗口。')
      await send(south, 'thread-south', turn, true, bReport)
      assert.equal(page().id, saved.id)
      assert.equal(receipt.allowed('idle'), false)
      attemptIdle()
      let resolveCopy,
        copies = 0
      if (round === 2) {
        receipt.copyAck(
          () =>
            new Promise((resolve) => {
              resolveCopy = resolve
              copies++
            }),
        )
        await click('copy')
        assert.equal(copies, 1)
        assert.doesNotMatch(await noticeText(), /已复制/)
      }
      time(base + 3600000)
      companion.tasks.check()
      await until(
        async () => (await markers()) === 1 && !companion.daily.busy(),
        '到期没有生成单个标记',
      )
      assert.equal(page().id, saved.id)
      assert.deepEqual(
        calls.slice(offset).map((c) => c.input.source),
        ['codex', 'codex', 'reminder'],
      )
      assert.ok(!Object.hasOwn(calls.at(-1).input.items[0], 'text'))
      await capture(win, 'x' + (round + 1) + '-saved')
      await run("document.querySelector('#markers button').click()")
      await until(() => page()?.origin === 'reminder', '无法从标记进入提醒')
      await capture(win, 'x' + (round + 1) + '-due')
      assert.match(await noticeText(), /有小纸条到点/)
      assert.ok(store.view().items.find((x) => x.id === task.id).reminder.shownAt)
      if (round === 1) {
        await click('close')
        assert.equal(page().id, saved.id)
        assert.equal(page().stage, 'saved')
        assert.equal(page().beatIndex, anchor.beatIndex)
        await click('cancel')
        await click('back')
        assert.equal(page().text, anchor.text)
        assert.equal(page().playCue, false)
        await capture(win, 'x2-return')
        await click('close')
        assert.equal(store.view().items.find((x) => x.id === task.id).done, false)
      } else {
        await send(north, 'thread-north', 'next', false, '再看一轮')
        const late = send(north, 'thread-north', 'next', true, slow)
        await until(() => held, '旧请求未到达服务')
        await send(north, 'thread-north', 'newest', false, '新一轮')
        await late
        await click('complete')
        const next = page()
        assert.match(next.target, /South\/Paper/)
        companion.deck.action('copy', saved.rev, saved.id)
        held()
        resolveCopy()
        await wait(120)
        assert.deepEqual(page(), next)
        assert.doesNotMatch(await noticeText(), /已复制|旧轮迟到|导出窗口/)
        assert.equal(copies, 1)
        assert.doesNotMatch(JSON.stringify(current().summaries), /旧轮迟到/)
        assert.equal(history()[0].outcome, 'cancelled')
        assert.equal(store.view().items.find((x) => x.id === task.id).done, true)
        receipt.copyAck(undefined)
      }
      assert.deepEqual(
        seen.filter((v) => v[0] === first.id).map((v) => v[1]),
        [0, 1],
      )
      assert.match(page().target, /South\/Paper/)
      assert.match(await noticeText(), /南边/)
      await capture(win, 'x' + (round + 1) + '-south')
      await click('close')
      assert.ok(!page())
      assert.deepEqual(mover.bounds(), bounds)
      assert.equal(win.isFocused(), false)
      assert.equal(calls.length, elapsed())
      assert.equal(history().filter((r) => r.source === 'idle').length, 0)
      report['x' + (round + 1)] = {
        calls: calls.length - offset,
        played: seen.filter((v) => v[0] === first.id).length,
        reminder: true,
        returned: round === 1,
        invalidated: round === 2,
        copies,
      }
    }
    ticker.dispose()
    assert.equal(timers.size, 0)
    assert.equal(new Set(seen.map(([id, index]) => id + '-' + index)).size, seen.length)
    receipt.observe(undefined)
    assert.equal(calls.length, 7)
    assert.equal(replies.length, 7)
    assert.equal(errors.length, 0)
    assert.equal(history().filter((r) => r.display === 'displayed').length, 6)
    assert.equal(history().filter((r) => r.outcome === 'cancelled').length, 1)
    assert.deepEqual(calls[1].input.summaries, [])
    assert.deepEqual(calls[3].input.summaries, [replies[0].beats.map((v) => v.text).join('\n')])
    assert.deepEqual(calls[4].input.summaries, [replies[1].beats[0].text])
    assert.doesNotMatch(
      JSON.stringify(history()),
      /饼干|浇水|归档面板|导出窗口|北边|Local\.Fiction/,
    )
    receipt.history.clear()
    await configure({ llm: false })
    companion.suspend()
    time(base)
    const finished = add('已处理', '10:01'),
      moved = add('移到下午', '10:02'),
      deleted = add('已删', '10:03')
    const real = [add('第一件', '10:04', true), add('第二件', '10:05')]
    store.toggle(finished)
    store.save({ ...moved, time: '16:30' })
    store.remove(deleted)
    time(base + 3 * 3600000)
    companion.resume()
    companion.resume()
    await until(() => page()?.origin === 'reminder', '唤醒后未合并')
    await capture(win, 'x5-batch')
    assert.match(page().text, /2 条便签到期，.*1 条重要/)
    assert.equal(history().length, 1)
    assert.equal(calls.length, 7)
    assert.equal(history()[0].phase, 'not_called')
    await click('close')
    assert.ok(!page())
    const copy = todoStore(dir, { now: () => base + 3 * 3600000 }).view()
    assert.equal(dueAt(copy.items, copy.now).length, 0)
    for (const task of real) assert.ok(copy.items.find((v) => v.id === task.id).reminder.shownAt)
    assert.equal(copy.items.find((v) => v.id === finished.id).done, true)
    assert.ok(!copy.items.find((v) => v.id === deleted.id))
    assert.equal(copy.items.find((v) => v.id === moved.id).reminder.shownAt, null)
    report.x5 = {
      eligible: real.length,
      batches: history().length,
      remaining: dueAt(copy.items, copy.now).length,
    }
    companion = restartCompanion()
    companion.tasks.fixture.time(copy.now)
    companion.tasks.check()
    await wait(120)
    assert.equal(history().length, 0)
    assert.equal(page(), undefined)
    assert.equal(companion.hasNotice(), false)
    assert.ok(await run("document.querySelector('#notice').hidden"))
    assert.equal(current().recent.length, 0)
    report.recall = await require('./recall-smoke.cjs')({
      app: () => companion,
      restart: () => {
        companion = restartCompanion()
      },
      configure,
      send,
      page,
      current,
      history,
      elapsed,
      rootIds,
      base,
      date,
      dir,
      url,
      calls,
      route: (fn) => {
        route = fn
      },
      answer,
      run,
      win,
      click,
      capture,
      until,
    })
    assert.deepEqual(errors, [])
    console.log('Daily cross', JSON.stringify(report))
    return report
  } finally {
    win.hide()
    const { prefs, restart } = companion.fixture
    for (const id of rootIds) if (prefs.get().projects.some((p) => p.id === id)) prefs.detach(id)
    restart()
    server.closeAllConnections()
    server.close()
  }
}
