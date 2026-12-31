const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { createServer } = require('node:http')
const { once } = require('node:events')
const { setTimeout: wait } = require('node:timers/promises')
const { updateHooks, eventFor } = require('../hooks.cjs')

// 只在隔离目录构造旧版实际读取的 v2 文件，不复制现有配置
module.exports = async function seed(data, storage) {
  const file = path.join(data, 'companion.json')
  const directory = path.join(data, 'Upgrade')
  const projects = [directory, path.join(directory, 'Paused')].map((folder, i) => {
    fs.mkdirSync(folder)
    const id = randomUUID()
    updateHooks(folder, id, true)
    return { id, path: folder, enabled: i === 0, share: i === 0 }
  })
  const auth = 'ExampleMigration.361'
  const calls = []
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const input = JSON.parse(JSON.parse(raw).messages[1].content)
    calls.push({ authorized: req.headers.authorization === 'Bearer ' + auth, input })
    const content = JSON.stringify({
      kind: 'answer',
      beats: [{ text: '旧项目的颜色是紫色。', cue: 'wink' }],
    })
    res.end(JSON.stringify({ choices: [{ message: { content } }] }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const old = {
    version: 2,
    projects,
    style: 'imp',
    predict: false,
    keys: 'Alt+Shift',
    auto: false,
    detail: 'brief',
    greet: false,
    greeted: '',
    logging: false,
    url: 'http://127.0.0.1:' + server.address().port + '/v1/chat/completions',
    model: 'migration-example',
    cipher: (await storage.encryptStringAsync(auth)).toString('base64'),
  }
  fs.writeFileSync(file, JSON.stringify(old), { flag: 'wx' })
  return async ({ companion, win, run, click, noticeText, capture, dpi, restartCompanion }) => {
    try {
      const { prefs, guard } = companion.fixture
      const actual = prefs.view()
      assert.equal(actual.invalid, false)
      assert.match(actual.persona, /小恶魔/)
      assert.ok(actual.hasKey)
      assert.equal(guard.view().enabled, false)
      assert.deepEqual(
        actual.projects,
        projects.map((p) => ({ ...p, prompt: false })),
      )
      for (const k of ['keys', 'auto', 'predict', 'detail', 'greet', 'logging', 'url', 'model'])
        assert.equal(actual[k], old[k])
      for (const k of ['llm', 'quota', 'todoText']) assert.equal(actual[k], false)
      assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), old)
      const w = await companion.open()
      const ui = (code) => w.webContents.executeJavaScript(code)
      await wait(200)
      const press = async (selector) => {
        await ui('document.querySelector(' + JSON.stringify(selector) + ').click()')
        await wait(110)
      }
      assert.equal(await ui("document.querySelector('#persona').value"), actual.persona)
      assert.equal(await ui("document.querySelectorAll('#persona').length"), 1)
      for (const id of ['llm', 'todoText', 'quota', 'prompt', 'predict', 'auto', 'logging']) {
        assert.equal(await ui("document.getElementById('" + id + "').checked"), false, id)
      }
      assert.equal((await ui('window.preferences.get()')).greet, false)
      await capture(w, 'daily-' + dpi + '-upgrade')
      await press('nav [data-panel=roots]')
      await press('#list [data-id="' + projects[0].id + '"]')
      await ui(
        "document.getElementById('path').textContent='D:/Demo/Upgrade';document.getElementById('prompt').scrollIntoView({block:'center'})",
      )
      await capture(w, 'daily-' + dpi + '-upgrade-root')
      await press('#projectMemory')
      assert.match(await ui("document.querySelector('#memoryRule').innerText"), /30 次总结/)
      await press('#memoryReturn')
      assert.equal(calls.length, 0)
      const event = (name, folder = directory) =>
        eventFor(
          {
            session_id: 'switch',
            turn_id: 'migration',
            cwd: folder,
            hook_event_name: name,
            prompt: '未授权的旧版用户问题',
            last_assistant_message: '虚构旧项目的主题颜色是紫色。',
          },
          actual.projects,
          projects[0].id,
        )
      assert.equal(event('Stop', projects[1].path), undefined)
      assert.equal(Object.hasOwn(event('UserPromptSubmit'), 'prompt'), false)
      await companion.deck.event(event('UserPromptSubmit'))
      await companion.deck.event(event('Stop'))
      await wait(90)
      assert.match(await noticeText(), /旧项目的颜色是紫色/)
      assert.equal(calls.length, 1)
      assert.equal(calls[0].authorized, true)
      assert.equal(calls[0].input.persona, actual.persona)
      assert.equal(Object.hasOwn(calls[0].input, 'question'), false)
      assert.doesNotMatch(JSON.stringify(calls), /未授权|ExampleMigration|Upgrade|Paused/)
      assert.equal(companion.fixture.history.view().rows.length, 0)
      assert.equal(companion.fixture.memory.view().summaries.length, 1)
      await click('close')
      await press('nav [data-panel=profile]')
      const custom = '叫我队长，语气轻松一点。'
      await ui(
        'document.getElementById("persona").value=' +
          JSON.stringify(custom) +
          ';document.getElementById("persona").dispatchEvent(new Event("input",{bubbles:true}))',
      )
      await press('#apply')
      const migrated = JSON.parse(fs.readFileSync(file, 'utf8'))
      assert.equal(migrated.persona, custom)
      assert.ok(!Object.hasOwn(migrated, 'style'))
      assert.equal(migrated.cipher, old.cipher)
      assert.equal(migrated.projects[0].share, true)
      assert.ok(migrated.projects.every((p) => !p.prompt))
      assert.ok(!migrated.llm && !migrated.quota && !migrated.todoText)
      w.close()
      await wait(60)
      const reloaded = restartCompanion()
      const next = reloaded.fixture.prefs
      assert.equal(next.get().persona, custom)
      assert.equal(next.get().greet, false)
      assert.equal(reloaded.fixture.memory.view().summaries[0].summary, '旧项目的颜色是紫色。')
      assert.equal(reloaded.fixture.recent.view().length, 0)
      // 在升级后的同一实例显式切回通用回归所需选项
      for (const p of projects) next.detach(p.id)
      await next.apply({
        projects: [],
        persona: custom,
        keys: '',
        predict: true,
        greet: true,
        auto: true,
        detail: 'auto',
        url: '',
        model: '',
        key: '',
        forget: true,
      })
      next.logging(true)
      reloaded.fixture.history.set(true)
      reloaded.fixture.restart()
      const memory = reloaded.fixture.memory
      assert.equal(memory.view().summaries[0].active, false)
      memory.change({
        op: 'clear',
        layer: 'summaries',
        rootId: projects[0].id,
        version: memory.view().revision,
      })
      assert.equal(memory.view().summaries.length, 0)
      assert.equal(reloaded.fixture.guard.view().enabled, false)
      assert.equal(calls.length, 1)
      assert.equal(win.isFocused(), false)
      assert.equal(await run("document.querySelector('#notice').hidden"), true)
      const result = {
        from: '0.6.0',
        migrated: true,
        retainedKey: true,
        existingProjectCalls: calls.length,
        newPermissions: false,
        logging: actual.logging,
        paused: true,
        reopened: true,
      }
      console.log('Upgrade', JSON.stringify(result))
      return { companion: reloaded, result }
    } finally {
      server.closeAllConnections()
      server.close()
    }
  }
}
