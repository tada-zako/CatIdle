// 仅测试独立解压后的进程间落盘，不接受现有用户目录
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const exe = process.argv[2]
const os = require('node:os')
const ownDir = /^CatIdle-reopen-[a-z0-9]{6}$/i
const appFile = (name) => path.join(path.dirname(exe), 'resources', 'app', name)
if (!process.argv[3]) {
  assert.ok(path.isAbsolute(exe))
  assert.equal(path.basename(exe), 'CatIdle.exe')
  assert.equal(JSON.parse(fs.readFileSync(appFile('package.json'), 'utf8')).productName, 'CatIdle')
  const parent = fs.realpathSync.native(os.tmpdir())
  const isolated = fs.mkdtempSync(path.join(parent, 'CatIdle-reopen-'))
  try {
    const phases = []
    for (const stage of ['write', 'recover', 'verify']) {
      const result = spawnSync(exe, [__filename, exe, stage], {
        cwd: isolated,
        encoding: 'utf8',
        windowsHide: true,
        timeout: 30000,
        env: {
          SystemRoot: process.env.SystemRoot,
          PATH: process.env.PATH,
          TEMP: isolated,
          TMP: isolated,
          USERPROFILE: isolated,
          APPDATA: isolated,
          LOCALAPPDATA: isolated,
          HOME: isolated,
          CODEX_HOME: isolated,
          ELECTRON_RUN_AS_NODE: '1',
        },
      })
      assert.equal(result.status, 0, result.stderr || result.error?.message)
      phases.push(JSON.parse(result.stdout))
    }
    assert.deepEqual(
      phases.map((x) => x.stage),
      ['write', 'recover', 'verify'],
    )
    console.log(JSON.stringify({ passed: true, phases }, null, 2))
  } finally {
    const target = fs.realpathSync.native(isolated)
    if (path.dirname(target) === parent && ownDir.test(path.basename(target)))
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 4 })
  }
} else {
  const data = process.cwd()
  assert.ok(ownDir.test(path.basename(data)))
  assert.equal(data, process.env.USERPROFILE)
  const fromApp = (name) => require(appFile('desktop/' + name + '.cjs'))
  const { memory } = fromApp('memory'),
    { moments } = fromApp('lines'),
    { preferences } = fromApp('preferences')
  const { todoStore, dueAt } = fromApp('todos')
  const now = () =>
    +new Date(process.argv[3] === 'write' ? '2026-08-01T10:00:00' : '2026-08-02T11:00:00')
  const prefs = preferences(data, {}),
    recent = moments(now)
  const db = memory({ data, config: prefs.get, recent, now })
  const todo = todoStore(data, { now })
  const output = { stage: process.argv[3], pid: process.pid }
  const root = (dir) => path.join(data, dir, 'Paper')
  const source = 'codex'
  const note = '喜欢先听结论'
  const text = (n) => '北边进度 ' + n + '。\n保留第二段！'
  const save = (id, summary) =>
    db.commit(db.snapshot({ source, rootId: id }).ticket, {
      mode: 'bubble',
      memory: { summary, status: 'answer' },
    })
  const report = () => console.log(JSON.stringify(output))
  async function main() {
    // 模拟隔夜关机后再次读取同一份数据，不启动用户环境或读取任何账号
    if (output.stage === 'write') {
      for (const name of ['North', 'South']) fs.mkdirSync(root(name), { recursive: true })
      const a = prefs.attach(root('North')),
        b = prefs.attach(root('South'))
      const apply = (share) =>
        prefs.apply({
          ...prefs.view(),
          key: '',
          model: 'sample',
          persona: '叫我店长',
          llm: true,
          url: 'http://127.0.0.1:1/example',
          projects: [a, b].map((id) => ({ id, enabled: true, share, prompt: false })),
        })
      await apply(false)
      await apply(true)
      assert.ok(prefs.greetOnce('2026-08-01'))
      for (let i = 1; i <= 13; i++) recent.add('bonk')
      assert.equal(db.view().recent.length, 12)
      db.change({ op: 'add', layer: 'notes', text: note, version: db.view().revision })
      for (let i = 1; i <= 31; i++) save(a, text(i))
      save(b, '南边独立总结。')
      const write = (text, time) => todo.save({ text, important: true, date: '2026-08-02', time })
      write('A', '09:30')
      write('B', '10:00')
      todo.toggle(write('C', '09:00'))
      todo.remove(write('D', '09:15'))
      const moved = write('E', '10:15')
      todo.save({ ...moved, time: '16:00' })
      output.summaries = db.view().summaries.length
      assert.equal(output.summaries, 31)
      output.recent = db.view().recent.length
    } else {
      const [a, b] = prefs.get().projects.map((p) => p.id)
      assert.equal(prefs.get().persona, '叫我店长')
      assert.equal(db.view().recent.length, 0)
      assert.deepEqual(db.snapshot({ source: 'greeting' }).notes, [note])
      output.recent = db.view().recent.length
      const due = dueAt(todo.view().items, now())
      output.due = due.length
      const current = (id) => db.snapshot({ source, rootId: id }).summaries
      if (output.stage === 'recover') {
        assert.equal(prefs.get().greeted, '2026-08-01')
        assert.equal(prefs.greetOnce('2026-08-02'), true)
        assert.deepEqual(current(a), [29, 30, 31].map(text))
        assert.deepEqual(current(b), ['南边独立总结。'])
        output.recalled = current(a).length
        assert.deepEqual(due.map((v) => v.text).sort(), ['A', 'B'])
        assert.ok(todo.mark(todo.refs(due)))
        const row = db.view().summaries.find((v) => v.summary === text(30))
        db.change({
          op: 'edit',
          id: row.id,
          layer: 'summaries',
          rootId: a,
          version: db.view().revision,
          text: '手工修订。',
        })
      } else {
        assert.equal(prefs.greetOnce('2026-08-02'), false)
        assert.deepEqual(current(a), [text(29), '手工修订。', text(31)])
        assert.deepEqual(current(b), ['南边独立总结。'])
        assert.equal(due.length, 0)
        output.edited = true
        output.duplicate = false
      }
    }
    report()
  }
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
}
