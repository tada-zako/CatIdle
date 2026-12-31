// Extra opt-in smoke pass. Only synthetic input, a temporary project and a loopback gateway.
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { createServer } = require('node:http')
const assert = require('node:assert/strict')
const { globalShortcut } = require('electron')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

module.exports = async function ({
  out,
  win,
  config,
  click,
  run,
  noticeText,
  prefs,
  restart,
  open,
  copied,
  fixture,
  capture,
}) {
  const data = path.dirname(config)
  const project = path.join(data, 'test project')
  fs.mkdirSync(project)
  let calls = 0
  const receipts = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls++
    assert.equal(req.headers.authorization, 'Bearer fixture')
    const input = JSON.parse(JSON.parse(body).messages[1].content)
    receipts.push(input)
    const text = input.final
    if (text === 'Too many') {
      res.writeHead(429)
      return res.end('SECRET ERROR')
    }
    if (text === 'See you') {
      return res.end(JSON.stringify({ choices: [{ message: { content: '{"kind":"chat"}' } }] }))
    }
    assert.equal(text, 'Synthetic result。下一步请检查结果。')
    const content = JSON.stringify({
      kind: 'open',
      line: '测试摘要',
      suggestion: { text: '<em>纯文本</em> 检查结果。', evidence: '下一步请检查结果' },
    })
    res.end(
      JSON.stringify({
        usage: { prompt_tokens: 92, completion_tokens: 24 },
        choices: [{ message: { content } }],
      }),
    )
  })
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  )
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/chat/completions'
  const appdata = path.join(data, 'test-profile')
  fs.mkdirSync(path.join(appdata, 'CatIdle'), { recursive: true })
  async function send(stop, turn, reply = 'Synthetic result。下一步请检查结果。') {
    // Redirect only the helper's profile, never the installed desktop listener.
    fs.copyFileSync(
      path.join(data, 'listener.json'),
      path.join(appdata, 'CatIdle', 'listener.json'),
    )
    const result = spawn(
      process.execPath,
      [path.join(__dirname, '..', 'hook.cjs'), '--catidle-v4', prefs.get().projects[0].id],
      {
        cwd: project,
        windowsHide: true,
        timeout: 4000,
        encoding: 'utf8',
        env: { ...process.env, APPDATA: appdata, ELECTRON_RUN_AS_NODE: '1' },
      },
    )
    const closed = require('node:events').once(result, 'close')
    let stdout = ''
    result.stdout.on('data', (chunk) => (stdout += chunk))
    result.stdin.end(
      JSON.stringify({
        cwd: path.toNamespacedPath(project),
        session_id: 'thread-A',
        turn_id: turn,
        hook_event_name: stop ? 'Stop' : 'UserPromptSubmit',
        prompt: '这次只需要计划吗？',
        last_assistant_message: reply,
      }),
    )
    assert.equal((await closed)[0], 0)
    assert.equal(stdout, '{}')
  }
  const foreground = require('koffi')
    .load('user32.dll')
    .func('uintptr_t __stdcall GetForegroundWindow()')
  try {
    const id = prefs.attach(project)
    const input = {
      url,
      persona: '叫我老板，先告诉我结论。',
      model: 'demo-small',
      key: 'fixture',
      projects: [{ id, enabled: true, share: true }],
      auto: true,
      predict: true,
      keys: 'Ctrl+Alt',
    }
    await prefs.apply(input)
    await prefs.apply({ ...input, key: '' })
    restart()
    await wait(180)
    let settings = await open()
    const ui = (code) => settings.webContents.executeJavaScript(code)
    const openProject = async () => {
      await ui(`document.getElementById('rootsMenu').click()
        document.querySelector('#list [data-id="${id}"]').click()`)
      await wait(100)
    }
    const read = () =>
      settings.webContents.executeJavaScript(
        "document.querySelector('#status').textContent+document.querySelector('#generation').textContent",
      )
    await wait(200)
    await openProject()
    assert.match(await read(), /尚未收到/)
    await send(false, 'one')
    await wait(100)
    assert.match(await read(), /UserPromptSubmit/)
    await ui("document.querySelector('#projectLog').click()")
    await wait(80)
    assert.match(
      await ui("document.querySelector('#lastEvent').textContent"),
      /尚未收到本轮结束事件/,
    )
    settings.close()
    await wait(100)
    const initial = foreground()
    win.showInactive()
    await send(true, 'one')
    for (let i = 0; i < 40 && !calls; i++) await wait(75)
    await wait(180)
    assert.equal(calls, 1)
    assert.match(await noticeText(), /测试摘要/)
    await run("document.querySelector('#notice').dispatchEvent(new PointerEvent('pointerenter'))")

    assert.equal(win.isFocused(), false)
    assert.ok(initial && initial === foreground(), 'Foreground window changed during notification')
    const registered = globalShortcut.isRegistered('Ctrl+Alt+Right')
    assert.ok(registered || (await noticeText()).includes('快捷键冲突'))
    console.log('Foreground unchanged. Shortcut:', registered ? 'registered' : 'conflict fallback')
    settings = await open()
    await wait(240)
    await openProject()
    assert.match(await read(), /Stop.*摘要已生成/)
    assert.match((await ui('window.preferences.memory()')).summaries.at(-1).summary, /测试摘要/)
    await ui("document.getElementById('projectMemory').click()")
    await wait(120)
    assert.match(await ui("document.getElementById('memories').innerText"), /测试摘要/)
    const shot = (name) => capture(settings, name)
    const press = async (selector) => {
      await ui(`document.querySelector('${selector}').click()`)
      await wait(100)
    }
    await shot('project-memory')
    await press('[data-memory=edit]')
    await ui(
      "document.getElementById('memoryText').value='修正过的项目总结。\\n第二段，保留标点！';document.getElementById('memoryText').dispatchEvent(new Event('input'))",
    )
    await press('#saveMemory')
    assert.equal(
      (await ui('window.preferences.memory()')).summaries[0].summary,
      '修正过的项目总结。\n第二段，保留标点！',
    )
    await press('[data-memory=delete]')
    await press('#confirmMemory')
    assert.equal((await ui('window.preferences.memory()')).summaries.length, 0)
    await press('nav [data-panel=profile]')
    await press('#openMemory')
    await press('#addMemory')
    await ui(
      "document.getElementById('memoryText').value='喜欢先听结论';document.getElementById('memoryText').dispatchEvent(new Event('input'))",
    )
    await press('#saveMemory')
    await shot('preferences')
    assert.equal((await ui('window.preferences.memory()')).notes[0].text, '喜欢先听结论')
    await press('#memoryReturn')
    assert.ok((await ui('window.preferences.memory()')).recent.length > 0)
    await shot('profile')
    const todos = fs.readFileSync(path.join(data, 'todos.json'), 'utf8')
    // 近期事件不再作为长期记忆的子页显示，原有清除隔离性仍通过同一接口核对
    await ui(
      "window.preferences.memory().then(m=>window.preferences.manageMemory({op:'clear',layer:'recent',version:m.revision}))",
    )
    assert.equal((await ui('window.preferences.memory()')).recent.length, 0)
    assert.equal(fs.readFileSync(path.join(data, 'todos.json'), 'utf8'), todos)
    assert.equal((await ui('window.preferences.history()')).rows.length, 1)
    await openProject()
    await ui("document.querySelector('#projectLog').click()")
    await wait(120)
    const snapshot = await ui('window.preferences.history()')
    assert.equal(snapshot.rows.length, 1)
    assert.equal(snapshot.rows[0].phase, 'http_response')
    assert.equal(snapshot.rows[0].inputTokens, 92)
    assert.doesNotMatch(JSON.stringify(snapshot), /Synthetic result|fixture|thread-A|\.codex|<em>/)

    await ui(
      "document.querySelector('#phaseFilter').value='error';document.querySelector('#phaseFilter').dispatchEvent(new Event('change'))",
    )
    assert.match(await ui("document.querySelector('#records').innerText"), /没有符合/)
    await run("document.querySelector('#notice').dispatchEvent(new PointerEvent('pointerleave'))")
    await click('next')
    assert.match(await noticeText(), /<em>纯文本<\/em>/)
    assert.equal(await run("document.querySelector('#notice em')===null"), true)
    await click('copy')
    assert.equal(copied(), '<em>纯文本</em> 检查结果。')
    assert.match(await noticeText(), /已复制/)
    await click('adopt')
    assert.doesNotMatch(await noticeText(), /确认模拟发送/)
    await send(false, 'two')
    await wait(160)
    assert.match(await noticeText(), /已失效/)
    assert.match(await read(), /UserPromptSubmit/)
    await click('close')
    await ui("document.querySelector('#openLog').click()")
    for (const [turn, reply] of [
      ['two', 'Too many'],
      ['three', 'See you'],
      ['four', '谢谢！'],
      ['five', 'Synthetic result。下一步请检查结果。'],
      ['five', 'Synthetic result。下一步请检查结果。'],
    ]) {
      await send(true, turn, reply)
      await wait(70)
    }
    const rows = (await ui('window.preferences.history()')).rows
    assert.deepEqual(
      rows.map((r) => r.reason || r.outcome),
      ['ready', 'greeting', 'model_quiet', 'http_error', 'ready'],
    )
    assert.equal(rows.filter((r) => r.phase === 'http_response').length, calls)
    assert.equal(calls, 4)
    assert.doesNotMatch(JSON.stringify(rows), /SECRET|fixture|Synthetic|See you|Too many/)
    await ui("document.querySelector('#records details').open=true")
    await settings.webContents.capturePage(undefined, { stayHidden: true })
    await wait(160)
    const pic = await settings.webContents.capturePage(undefined, { stayHidden: true })
    fs.writeFileSync(
      path.join(out, 'v06-' + (await run('devicePixelRatio')) + '-history.png'),
      pic.toPNG(),
    )
    await ui("document.querySelector('#clearLog').click()")
    await press('#proceed')
    await wait(120)
    assert.match(await ui("document.querySelector('#records').innerText"), /清空后暂无/)
    await ui(
      "document.querySelector('#model').value='unsaved';document.querySelector('#logging').click()",
    )
    await wait(150)
    assert.equal((await ui('window.preferences.history()')).rows.length, 0)
    assert.equal(prefs.get().logging, false)
    assert.equal(await ui("document.querySelector('#model').value"), 'unsaved')
    await ui("document.querySelector('#logging').click()")
    await wait(120)
    assert.equal(calls, 4)
    await click('close')
    assert.ok(!globalShortcut.isRegistered('Ctrl+Alt+Right'))
    assert.ok(receipts.every((r) => !Object.hasOwn(r, 'question')))
    await ui("document.querySelector('#model').value='demo-small'")
    await openProject()
    await press('#prompt')
    await press('#apply')
    assert.equal(prefs.get().projects[0].prompt, true)
    await ui("document.getElementById('prompt').scrollIntoView({block:'center'})")
    await ui("document.getElementById('path').textContent='D:/Demo/test project'")
    await shot('grant')
    const listener = () => JSON.parse(fs.readFileSync(path.join(data, 'listener.json'), 'utf8')).key
    const key = listener()
    await press('nav [data-panel=pet]')
    await press('#llm')
    await press('#apply')
    assert.equal(listener(), key)
    assert.equal(prefs.get().llm, true)
    await send(false, 'six')
    assert.equal(calls, 4)
    await send(true, 'six')
    await wait(160)
    assert.equal(calls, 5)
    assert.equal(receipts.at(-1).question, '这次只需要计划吗？')
    assert.equal(receipts.at(-1).final, 'Synthetic result。下一步请检查结果。')
    assert.equal((await ui('window.preferences.memory()')).summaries.at(-1).usedPrompt, true)
    assert.equal((await ui('window.preferences.history()')).rows[0].question, true)
    await click('close')
    await openProject()
    await press('#prompt')
    await press('#apply')
    assert.equal(prefs.get().projects[0].prompt, false)
    await send(false, 'seven')
    await send(true, 'seven')
    await wait(160)
    assert.equal(calls, 6)
    assert.ok(!Object.hasOwn(receipts.at(-1), 'question'))
    const rowsAfter = (await ui('window.preferences.history()')).rows
    assert.deepEqual(
      rowsAfter.map((r) => r.question),
      [false, true],
    )
    assert.doesNotMatch(JSON.stringify(rowsAfter), /只需要计划|Synthetic/)
    const quota = await require('./quota.cjs')({
      win,
      fixture,
      ui,
      run,
      noticeText,
      press,
      click,
      shot,
      capture,
      data,
      foreground,
    })
    assert.equal(calls, 6)
    settings.close()
    return { quota, calls }
  } finally {
    win.hide()
    prefs.detach(prefs.get().projects[0].id)
    restart()
    server.close()
  }
}
