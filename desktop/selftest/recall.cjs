const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { setTimeout: wait } = require('node:timers/promises')
const { chatter } = require('../chatter.cjs')

// 仅用于隔离应用。服务实际收到的消息、本次请求记录和重新载入后的文件分别核对
module.exports = async function ({
  app,
  restart,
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
  route,
  answer,
  run,
  win,
  click,
  capture,
  until,
}) {
  const [a, b] = rootIds
  const invalid =
    /SecretGarden|Local\.Fiction|Windmill|TestFolder|到期以外|未许可提问|只在本机|North[\\/]|South[\\/]|CatIdle-test-|\.codex/
  const privateText = 'Local.Fiction.887 和 C:\\TestFolder\\Windmill.txt 以及 sk-SecretGarden810'
  const tool = () => app().fixture
  const offset = calls.length
  for (const rootId of [a, b])
    tool().memory.change({ op: 'clear', layer: 'summaries', rootId, version: current().revision })
  tool().memory.change({ op: 'clear', layer: 'notes', version: current().revision })
  const grants = (prompt, share = true) =>
    rootIds.map((id, i) => ({
      id,
      enabled: i < 2,
      share: i === 0 ? share : i === 1,
      prompt: i === 0 && prompt,
    }))
  const saved = () => JSON.parse(fs.readFileSync(path.join(dir, 'memory.json'), 'utf8'))
  const summary = (name, n) => name + '进度 ' + n + '，保留标点！\n第二段还有细节。'
  const notes = '喜欢先听结论'
  const persona = '叫我店长，' + notes + '。示例 ' + privateText
  route((input) => {
    if (input.source === 'wheel')
      return { ...answer('店长，我要收摸头补偿啦！'), preference: notes }
    if (input.source === 'greeting') return answer('早安，店长！先讲结论，今天也想和你待在一起。')
    if (input.source === 'idle') return answer('店长，陪我伸个懒腰吧。')
    if (input.source === 'reminder') return answer('有便签到时间啦！')
    const [, name, index] = input.final.match(/^(北区|南区)第(\d+)轮/)
    return {
      ...answer(...summary(name, index).split('\n')),
      ...(index === '1' ? { milestone: '首次完成双项目联调' } : {}),
    }
  })
  const updatePersona = async () => {
    const w = await app().open()
    const ui = (code) => w.webContents.executeJavaScript(code)
    await until(() => ui("document.querySelector('#persona').value.length>0"), '人设尚未载入')
    await ui(
      "const f=document.getElementById('persona');f.value=" +
        JSON.stringify(persona) +
        ";f.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#frequency [value=medium]').click();document.getElementById('apply').click()",
    )
    const sanitized = persona.replace('Local.Fiction.887', '[已隐去密钥]')
    await until(() => tool().prefs.get().persona === sanitized, '人设未保存或未移除误贴的密钥')
    assert.equal(await ui("document.getElementById('persona').value"), sanitized)
    assert.doesNotMatch(
      fs.readFileSync(path.join(dir, 'companion.json'), 'utf8'),
      /Local\.Fiction\.887/,
    )
    assert.equal(tool().prefs.get().frequency, 'medium')
    assert.ok(tool().prefs.get().projects[0].share)
    assert.equal(await ui("document.querySelectorAll('#persona').length"), 1)
    w.close()
    await wait(80)
  }
  await updatePersona()
  const waitFor = async (source) => {
    await until(
      () => page() && history()[0]?.source === source && history()[0]?.display === 'displayed',
      '未显示 ' + source,
    )
    assert.ok(!page().demo)
  }
  async function wheel() {
    await run("document.getElementById('star').click()")
    await until(() => run("!document.getElementById('wheel').hidden"), '展开轮盘')
    await run("document.querySelector('[data-wheel=bonk]').click()")
    await waitFor('wheel')
  }
  async function spontaneous(at, idle) {
    const { prefs, allowed, automatic } = tool()
    const timers = new Set()
    let time = at
    const c = chatter({
      config: prefs.get,
      greetOnce: prefs.greetOnce,
      allowed,
      fire: automatic,
      random: () => 0,
      now: () => time,
      schedule(fn, ms) {
        const t = { fn, ms }
        timers.add(t)
        return t
      },
      unschedule: (t) => timers.delete(t),
    })
    c.start()
    c.start()
    if (idle) {
      const next = [...timers].find((t) => t.ms === 8 * 60000)
      assert.ok(next)
      timers.delete(next)
      time += next.ms
      next.fn()
    }
    await waitFor(idle ? 'idle' : 'greeting')
    c.dispose()
    assert.equal(timers.size, 0)
  }
  const { time, store } = app().tasks.fixture
  time(base + 3 * 3600000)
  store.save({ date, text: '到期以外', time: '17:45', important: false })
  async function remind(n) {
    const task = store.save({
      date,
      time: '11:0' + n,
      important: true,
      text: (n === 3 ? '小花请喝水 ' : '只在本机 ') + privateText,
    })
    time(base + 3 * 3600000 + n * 60000)
    app().tasks.check()
    await waitFor('reminder')
    assert.ok(page().text.includes(n === 3 ? '小花' : '只在本机'))
    assert.ok(store.view().items.find((v) => v.id === task.id).reminder.shownAt)
  }
  const before = history().length
  for (const llm of [false, true]) {
    const start = calls.length
    await configure({ llm, greet: true, frequency: 'high' })
    const day = base + Number(llm) * 86400000
    const check = async (source) => {
      assert.equal(history()[0].source, source)
      assert.equal(history()[0].phase, llm ? 'http_response' : 'not_called')
      assert.equal(history()[0].outcome, llm ? 'ready' : 'local')
      if (llm) assert.equal(calls.at(-1).input.source, source)
      await click('close')
    }
    await spontaneous(day, false)
    await check('greeting')
    await spontaneous(day, true)
    await check('idle')
    await remind(llm ? 2 : 1)
    await check('reminder')
    if (llm) {
      assert.equal(Object.hasOwn(calls.at(-1).input.items[0], 'text'), false)
      const count = history().length
      const sent = calls.length
      for (let i = 0; i < 60; i++) app().touch(['stroke', 'tap', 'drag'][i % 3])
      assert.equal(current().recent.length, 12)
      assert.equal(history().length, count)
      assert.equal(calls.length, sent)
    }
    for (let i = 0; i < (llm ? 3 : 1); i++) {
      await wheel()
      if (llm) {
        const data = calls.at(-1).input
        assert.equal(data.moments.length, 12)
        assert.equal(data.moments.at(-1).count, i + 1)
        assert.equal(data.moments.at(-1).event, '敲头')
        assert.equal(Object.hasOwn(data, 'action'), false)
        assert.match(page().text, /店长/)
        if (i === 2) await capture(win, 'x9-bonk')
      }
      await check('wheel')
    }
    assert.equal(calls.length - start, llm ? 6 : 0)
  }
  assert.equal(history().length - before, 10)
  assert.equal(current().recent.length, 12)
  assert.equal(current().notes.filter((v) => v.text === notes && v.active).length, 1)
  await configure({ todoText: true })
  await remind(3)
  assert.equal(calls.at(-1).input.items.length, 1)
  assert.match(calls.at(-1).input.items[0].text, /小花请喝水/)
  assert.ok(history()[0].todoText)
  await click('close')
  await configure({ todoText: false })
  assert.equal(tool().prefs.get().todoText, false)
  const first = elapsed()
  assert.equal(first, calls.length - offset)
  const request = async (id, index, ask = false) => {
    const name = id === a ? '北区' : '南区'
    const thread = 'session-' + name.charCodeAt(0) + '-' + (index % 4)
    const turn = 'result-' + index
    await send(id, thread, turn, false, (ask ? '请概括本轮结果' : '未许可提问') + ' ' + privateText)
    const sent = calls.length
    const body =
      name +
      '第' +
      index +
      '轮 工作记录 ' +
      privateText +
      (index === 1 ? ' 首次完成双项目联调' : '')
    await send(id, thread, turn, true, body)
    await send(id, thread, turn, true, body)
    await waitFor('codex')
    const row = history()[0]
    if (
      !tool()
        .prefs.get()
        .projects.find((p) => p.id === id).share
    ) {
      assert.equal(calls.length, sent)
      assert.equal(row.phase, 'not_called')
      assert.equal(page().text, '这一轮结束了。')
      await click('close')
      return
    }
    assert.equal(calls.length - sent, 1)
    assert.equal(row.phase, 'http_response')
    assert.equal(row.outcome, 'ready')
    assert.equal(row.question, ask)
    assert.equal(page().beatCount, 2)
    assert.match(page().text, new RegExp(name + '进度 ' + index + '，保留标点！'))
    const input = calls.at(-1).input
    if (ask) assert.match(input.question, /请概括本轮结果/)
    else assert.equal(Object.hasOwn(input, 'question'), false)
    assert.equal(input.summaries.length + input.notes.length, row.memories)
    assert.equal(current().summaries.at(-1).summary, summary(name, index))
    app().deck.action('close', page().rev, page().id)
    return input
  }
  for (let i = 1; i <= 31; i++) {
    if (i === 31) await configure({ projects: grants(true) })
    const data = await request(a, i, i === 31)
    assert.deepEqual(
      data.summaries,
      Array.from({ length: Math.min(3, i - 1) }, (_, k) => summary('北区', Math.max(1, i - 3) + k)),
    )
  }
  const other = await request(b, 1)
  assert.deepEqual(other.summaries, [])
  assert.deepEqual(other.notes, [notes])
  const checkDisk = () => {
    const { summaries, notes } = saved()
    assert.deepEqual(
      summaries.filter((v) => v.rootId === a).map((v) => v.summary),
      Array.from({ length: 30 }, (_, i) => summary('北区', i + 2)),
    )
    assert.deepEqual(
      summaries.filter((v) => v.rootId === b).map((v) => v.summary),
      [summary('南区', 1)],
    )
    for (const id of [a, b])
      assert.equal(notes.filter((v) => v.rootId === id && v.kind === 'milestone').length, 1)
    assert.doesNotMatch(
      JSON.stringify({ summaries, notes }),
      /工作记录|请概括|未许可|Local\.Fiction|Windmill|SecretGarden|敲头/,
    )
  }
  checkDisk()
  const sentBefore = elapsed()
  assert.equal(sentBefore, calls.length - offset)
  assert.equal(sentBefore, 39)
  assert.doesNotMatch(
    JSON.stringify(history()),
    /进度|店长|北区|南区|敲头|小花|SecretGarden|Windmill|Local\.Fiction|请概括/,
  )
  restart()
  assert.equal(history().length, 0)
  assert.equal(current().recent.length, 0)
  assert.ok(tool().prefs.get().projects[0].prompt)
  await spontaneous(base + 2 * 86400000, false)
  assert.deepEqual(calls.at(-1).input.notes, [notes])
  assert.ok(!Object.hasOwn(calls.at(-1).input, 'moments'))
  await capture(win, 'x9-greeting')
  await click('close')
  checkDisk()
  const next = await request(a, 32, true)
  assert.deepEqual(
    next.summaries,
    [29, 30, 31].map((n) => summary('北区', n)),
  )
  let w = await app().open()
  const ui = (code) => w.webContents.executeJavaScript(code)
  const press = async (q) => {
    await ui('document.querySelector(' + JSON.stringify(q) + ').click()')
    await wait(85)
  }
  await until(() => ui("document.getElementById('persona').value.length>0"), '重启后设置未载入')
  await press('nav [data-panel=roots]')
  await press('#list [data-id="' + a + '"]')
  await press('#projectMemory')
  await until(
    () => ui("document.querySelectorAll('#memories article').length===30"),
    '汇总数量不正确',
  )
  assert.equal(await ui("document.querySelector('#memory').dataset.rootId"), a)
  assert.match(await ui("document.getElementById('memories').innerText"), /参考过提问/)
  await capture(w, 'x4-memory')
  const corrected = '手工修正第 30 份。\n两行都要保留！'
  await press('#memories article:nth-child(3) [data-memory=edit]')
  await ui('document.getElementById("memoryText").value=' + JSON.stringify(corrected))
  await ui("document.getElementById('memoryText').dispatchEvent(new Event('input'))")
  await press('#saveMemory')
  assert.equal(
    current()
      .summaries.filter((v) => v.rootId === a)
      .at(-3).summary,
    corrected,
  )
  await press('#memoryReturn')
  await press('#leaveRoot')
  await press('nav [data-panel=profile]')
  await press('#openSummaries')
  await ui(`(() => {
    const picker = document.getElementById('memoryScope')
    picker.value = ${JSON.stringify(b)}
    picker.dispatchEvent(new Event('change'))
  })()`)
  assert.equal(await ui("document.querySelector('#memory').dataset.rootId"), b)
  assert.equal(await ui("document.querySelectorAll('#memories article').length"), 1)
  assert.doesNotMatch(await ui("document.getElementById('memories').innerText"), /北区|手工修正/)
  await capture(w, 'x4-other')
  w.close()
  await wait(80)
  await configure({ projects: grants(false) })
  const clean = await request(a, 33)
  assert.deepEqual(clean.summaries, [summary('北区', 28), summary('北区', 29), corrected])
  await configure({ projects: grants(false, false) })
  await request(a, 34)
  assert.ok(
    current()
      .summaries.filter((v) => v.rootId === a)
      .every((v) => !v.active),
  )
  await configure({ projects: grants(true), todoText: true })
  const beforeSwitch = tool().prefs.get()
  // 修改期间仍使用原地址，点击保存后一次切换到新的回环路径
  w = await app().open()
  await until(() => ui("document.getElementById('url').value.length>0"), '服务未载入')
  await press('nav [data-panel=service]')
  await ui(`const endpoint=document.getElementById('url')
    endpoint.value=${JSON.stringify(url + '/other')}
    endpoint.dispatchEvent(new Event('input',{bubbles:true}))`)
  assert.equal(tool().prefs.get().url, beforeSwitch.url)
  assert.ok(await ui("document.getElementById('changed').hidden"))
  await capture(w, 'x4-switch')
  await press('#apply')
  assert.ok(await ui("!document.getElementById('decision').open"))
  await until(() => tool().prefs.get().url === url + '/other', '新地址未保存')
  w.close()
  await wait(80)
  const afterSwitch = tool().prefs.get()
  assert.ok(afterSwitch.llm && afterSwitch.todoText && afterSwitch.cipher)
  assert.equal(afterSwitch.cipher, beforeSwitch.cipher)
  assert.deepEqual(afterSwitch.projects, beforeSwitch.projects)
  assert.ok(current().summaries.every((v) => !v.active))
  const firstAfterSwitch = await request(b, 2)
  assert.deepEqual(firstAfterSwitch.summaries, [])
  assert.deepEqual(firstAfterSwitch.notes, [])
  await configure({ projects: grants(false) })
  const fresh = await request(b, 3)
  assert.deepEqual(fresh.summaries, [summary('南区', 2)])
  assert.deepEqual(fresh.notes, [])
  assert.equal(elapsed() + sentBefore, calls.length - offset)
  assert.equal(history().length, 6)
  for (const { input, messages } of calls.slice(offset)) {
    assert.match(input.persona, /店长/)
    assert.doesNotMatch(JSON.stringify(messages), invalid)
    if (input.source !== 'codex')
      assert.doesNotMatch(JSON.stringify(input), /北区|南区|进度|工作记录/)
  }
  assert.doesNotMatch(JSON.stringify(history()), invalid)
  return {
    sent: calls.length - offset,
    beforeRestart: sentBefore,
    afterRestart: elapsed(),
    retained: [30, 1],
    recalled: next.summaries.length,
    edited: true,
    revoked: true,
    redacted: true,
    gestures: 60,
  }
}
