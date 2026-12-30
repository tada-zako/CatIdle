import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { memory, extracted } from '../desktop/memory.cjs'
import { moments } from '../desktop/lines.cjs'
import { notices } from '../desktop/notices.cjs'
import { history } from '../desktop/history.cjs'
import { generate, companionReply } from '../desktop/generate.cjs'
const A = { id: 'first', path: 'D:/a/Sample', enabled: true, share: true, prompt: true }
const B = { id: 'second', path: 'D:/b/Sample', enabled: true, share: true, prompt: true }
function harness(t) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-'))
  t.after(() => fs.rmSync(data, { force: true, recursive: true }))
  let at = 1
  const cfg = {
    persona: '叫我老板，喜欢先听结论',
    serviceId: 'current',
    llm: true,
    todoText: true,
    model: 'fixture',
    projects: [{ ...A }, { ...B }],
  }
  const config = () => cfg
  const recent = moments(() => ++at)
  const create = () => memory({ data, config, recent, now: () => ++at })
  const db = create()
  const get = (rootId = A.id, question) => db.snapshot({ source: 'codex', rootId, question })
  const put = (ticket, entry) => db.commit(ticket, { mode: 'bubble', memory: entry })
  const change = (op, layer, extra) =>
    db.change({ op, layer, version: db.view().revision, ...extra })
  return { db, data, create, config, cfg, get, put, change, recent }
}
test('C4 两个同名根 31+1 次总结，跨线程重启原文与实际第 32 轮收包', async (t) => {
  const { data, config, cfg, db, create } = harness(t)
  const calls = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const input = JSON.parse(JSON.parse(body).messages[1].content)
    calls.push(input)
    const i = input.final.split('#')[1]
    const content = JSON.stringify({
      kind: 'open',
      beats: [{ text: '进展 ' + i + ' 顺利！', cue: 'nod' }, { text: '不过，窗口还要再测一遍。' }],
    })
    res.end(JSON.stringify({ choices: [{ message: { content } }] }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  cfg.url = 'http://127.0.0.1:' + server.address().port
  const log = history()
  let page
  const make = (memory) =>
    notices({
      config,
      memory,
      history: log,
      render: (v) => (page = v),
      makeResult: (c, text, s, record) => generate(c, text, s, () => '', { record }),
    })
  let deck = make(db)
  async function send(id, i) {
    const event = {
      rootId: id,
      thread: 'thread-' + i,
      turn: 'turn-' + i,
      stop: true,
      text: '原始不保存的工作报告 #' + i,
    }
    await deck.event({ ...event, stop: false, text: '', prompt: '请报告这一次的结果。' })
    await deck.event(event)
    await deck.event(event)
    assert.match(page.text, /进展/)
    deck.action('shown', page.rev, page.id)
    deck.action('close', page.rev, page.id)
  }
  for (let i = 1; i <= 31; i++) await send(A.id, i)
  await send(B.id, 'other')
  const file = fs.readFileSync(path.join(data, 'memory.json'), 'utf8')
  assert.doesNotMatch(file, /原始不保存|thread-|turn-|persona|Sample|http:/)
  assert.deepEqual(calls.at(-1).summaries, [])
  const next = create()
  const records = next.view().summaries
  const a = records.filter((s) => s.rootId === A.id)
  const summary = (i) => '进展 ' + i + ' 顺利！\n不过，窗口还要再测一遍。'
  assert.deepEqual(
    a.map((v) => v.summary),
    Array.from({ length: 30 }, (_, i) => summary(i + 2)),
  )
  assert.deepEqual(
    records.filter((s) => s.rootId === B.id).map((v) => v.summary),
    [summary('other')],
  )
  deck = make(next)
  await send(A.id, 32)
  assert.equal(calls.length, 33)
  assert.equal(calls.at(-1).question, '请报告这一次的结果。')
  assert.deepEqual(calls.at(-1).summaries, [29, 30, 31].map(summary))
  assert.doesNotMatch(JSON.stringify(calls.at(-1)), /other|D:|Sample|rootId|thread/)
  assert.equal(log.view().rows.at(0).memories, 3)
  assert.doesNotMatch(JSON.stringify(log.view()), /进展|窗口|原始不保存/)
})
test('C4 正文派生权限沿多轮和通用偏好传递，先过滤再选，换服务和同名重接不恢复', (t) => {
  const { cfg, db, get, put, change } = harness(t)
  put(get().ticket, { summary: '无问题时的总结' })
  put(get(A.id, '问题').ticket, { summary: '含提问', preference: '喜欢先听结论' })
  put(get().ticket, { summary: '间接参考' })
  put(get().ticket, { summary: '继续间接参考' })
  const note = db.view().notes[0]
  assert.equal(note.usedPrompt, true)
  assert.deepEqual(get(B.id).notes, [])
  change('promote', 'notes', { id: note.id, rootId: A.id })
  const shared = get(B.id)
  assert.deepEqual(shared.notes, ['喜欢先听结论'])
  put(shared.ticket, { summary: '经通用偏好生成' })
  cfg.projects[0].prompt = false
  assert.deepEqual(get().summaries, ['无问题时的总结'])
  assert.deepEqual(get(B.id).notes, [])
  assert.deepEqual(get(B.id).summaries, [])
  assert.equal(db.view().summaries.length, 5)
  const before = get()
  cfg.projects[0].enabled = false
  assert.equal(db.valid(before.ticket), false)
  assert.deepEqual(get().summaries, [])
  cfg.projects[0] = { ...A, id: 'new' }
  assert.deepEqual(get('new').summaries, [])
  cfg.projects[0] = { ...A }
  const previous = get().ticket
  cfg.serviceId = 'new-service'
  assert.deepEqual(get().summaries, [])
  assert.deepEqual(db.snapshot({ source: 'greeting' }).notes, [])
  put(previous, { summary: '过时回包' })
  assert.equal(db.view().summaries.length, 5)
})
test('C4 长期记录 51 留 50，手改优先、最多 4 条、编辑删除清空不复活，近期互动不跨次', (t) => {
  const { data, config, recent, db, put, change } = harness(t)
  const snap = () => db.snapshot({ source: 'idle' })
  for (let i = 1; i <= 51; i++) put(snap().ticket, { milestone: '第 ' + i + ' 次正式发布' })
  assert.equal(db.view().notes.length, 50)
  assert.equal(db.view().notes[0].text, '第 2 次正式发布')
  assert.equal(snap().notes.length, 4)
  const note = db.view().notes[2]
  const ticket = snap().ticket
  change('edit', 'notes', { id: note.id, text: '纪念第一次搭建' })
  put(ticket, { milestone: '迟到的节点' })
  assert.doesNotMatch(JSON.stringify(db.view()), /迟到/)
  change('add', 'notes', { text: '喜欢先听结论' })
  put(snap().ticket, { preference: '喜欢先听细节再给结论' })
  assert.equal(snap().notes.at(-1), '喜欢先听结论')
  const marked = snap().ticket
  change('delete', 'notes', { id: note.id })
  put(marked, { preference: '已删除内容' })
  assert.ok(!db.view().notes.find((v) => v.id === note.id))
  for (let i = 0; i < 13; i++) recent.add('bonk')
  assert.equal(snap().moments.length, 12)
  assert.equal(snap().moments.at(0).count, 2)
  const next = memory({ data, config, recent: moments() })
  assert.equal(next.view().recent.length, 0)
  assert.equal(next.snapshot({ source: 'greeting' }).notes.at(-1), '喜欢先听结论')
  change('clear', 'notes')
  assert.equal(db.view().notes.length, 0)
  assert.equal(db.view().recent.length, 12)
  change('clear', 'recent')
  assert.equal(db.view().recent.length, 0)
})
test('C4 便签正文依赖、主题更新和自动记忆依据，不保留动作或猜测', (t) => {
  const { cfg, db, put } = harness(t)
  assert.deepEqual(
    extracted(
      { preference: '喜欢先听结论', milestone: '第一次发布' },
      { persona: cfg.persona },
      '',
    ),
    { preference: '喜欢先听结论' },
  )
  for (const preference of [
    '喜欢听摇滚',
    '刚刚敲头三次',
    '喜欢刚才的菜单',
    {},
    42,
    '叫我老板 D:/Private/secret',
  ])
    assert.deepEqual(extracted({ preference }, { persona: cfg.persona }, ''), {})
  const reminder = db.snapshot({ source: 'reminder' })
  put(reminder.ticket, { preference: '喜欢先听摘要' })
  const idle = db.snapshot({ source: 'idle' })
  put(idle.ticket, { preference: '希望先说结论' })
  assert.equal(db.view().notes.length, 1)
  assert.equal(db.view().notes[0].usedTodoText, true)
  cfg.todoText = false
  assert.deepEqual(db.snapshot({ source: 'greeting' }).notes, [])
  assert.deepEqual(db.snapshot({ source: 'codex', rootId: A.id }).notes, [])
  assert.equal(db.view().notes.length, 1)
})
test('C4 不截掉偏好里的否定，不把计划写成节点，便签正文不能借偏好进入项目', (t) => {
  for (const persona of [
    '不喜欢先听结论',
    '我并不喜欢先听结论',
    '喜欢先听结论的说法有误',
    '以前喜欢先听结论，现在更爱先听细节',
  ]) {
    assert.deepEqual(extracted({ preference: '喜欢先听结论' }, { persona }, ''), {})
  }
  assert.deepEqual(
    extracted({ preference: '不喜欢先听结论' }, { persona: '我不喜欢先听结论' }, ''),
    { preference: '不喜欢先听结论' },
  )
  for (const final of [
    '计划首次发布',
    '还未首次发布',
    '第一次发布仍未完成',
    '如果第一次发布能成功',
  ]) {
    const milestone = final.includes('首次') ? '首次发布' : '第一次发布'
    assert.deepEqual(extracted({ milestone }, { final }, ''), {})
  }
  const title = '喜欢周末去郊游'
  assert.deepEqual(extracted({ preference: title }, { items: [{ text: title }] }, ''), {})
  const { db, put, get } = harness(t)
  put(db.snapshot({ source: 'reminder' }).ticket, { preference: title })
  assert.deepEqual(get().notes, [])
})
test('C4 回包已重排也保存通过校验的原始顺序，兜底、静默和无效输出不记', async (t) => {
  const { get, cfg, db } = harness(t)
  const signal = new AbortController().signal
  const context = get()
  const source = '第一项工作全部通过。第二项工作仍未验证。'
  const result = await generate({ ...cfg, context, project: A }, source, signal, () => '', {
    provider: () => ({
      kind: 'open',
      beats: [{ text: '第一项工作全部通过。' }, { text: '第二项工作仍未验证。' }],
    }),
  })
  assert.equal(result.beats[0].text, '第二项工作仍未验证。')
  db.commit(context.ticket, result)
  assert.equal(db.view().summaries[0].summary, '第一项工作全部通过。\n第二项工作仍未验证。')
  for (const bad of [null, { kind: 'chat' }, { kind: 'done', line: '通过。' }]) {
    const next = await generate({ ...cfg, context, project: A }, '未通过。', signal, () => '', {
      provider: () => bad,
    })
    db.commit(context.ticket, next)
  }
  assert.equal(db.view().summaries.length, 1)
  const invalid = await companionReply(
    { ...cfg, url: 'http://localhost', context: db.snapshot({ source: 'greeting' }) },
    { source: 'greeting' },
    {},
    signal,
    () => '',
    { provider: () => ({ beats: [{ text: '早！' }], preference: 1, milestone: '我编的经历' }) },
  )
  assert.deepEqual(invalid.memory, {})
})
test('C4 精简只影响展示，仍保存校验过的全部原段，隐藏段含凭据也不能写入', async (t) => {
  const { get, cfg, db } = harness(t)
  const context = get()
  const run = (lead) =>
    generate(
      { ...cfg, detail: 'brief', context, project: A },
      '导航已修好。预览仍未验证。',
      new AbortController().signal,
      () => 'DemoSecret.120',
      {
        provider: () => ({ kind: 'open', beats: [{ text: lead }, { text: '预览仍未验证。' }] }),
      },
    )
  const valid = await run('导航已修好！')
  assert.deepEqual(
    valid.beats.map((b) => b.text),
    ['预览仍未验证。'],
  )
  assert.equal(valid.corrected, undefined)
  db.commit(context.ticket, valid)
  assert.deepEqual(
    db.view().summaries.map((s) => s.summary),
    ['导航已修好！\n预览仍未验证。'],
  )
  const unsafe = await run('导航已修好！DemoSecret.120')
  assert.equal(unsafe.memory, undefined)
  const wrong = await run('预览已通过。')
  assert.equal(wrong.memory, undefined)
})
test('C4 写入失败保留可用口述，损坏不覆盖', (t) => {
  const { config, data, recent } = harness(t)
  const broken = memory({
    config,
    data,
    recent,
    write: () => {
      throw Error('failed')
    },
  })
  const save = () =>
    broken.commit(broken.snapshot({ source: 'codex', rootId: A.id }).ticket, {
      mode: 'bubble',
      memory: { summary: '可见' },
    })
  save()
  assert.match(broken.view().error, /保存失败/)
  assert.equal(broken.view().summaries.length, 0)
  const file = path.join(data, 'memory.json')
  fs.writeFileSync(file, '{')
  broken.change({ op: 'reload' })
  assert.equal(broken.view().invalid, true)
  save()
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
})
test('C4 改正文不残留未知主题原文，手写偏好在更换服务后只留本地', (t) => {
  const { data, db, change, cfg } = harness(t)
  change('add', 'notes', { text: '喜欢蓝色杯子' })
  const note = db.view().notes[0]
  change('edit', 'notes', { id: note.id, text: '常用米色杯子' })
  assert.doesNotMatch(fs.readFileSync(path.join(data, 'memory.json'), 'utf8'), /蓝色杯子/)
  assert.deepEqual(db.snapshot({ source: 'idle' }).notes, ['常用米色杯子'])
  cfg.serviceId = 'different'
  assert.deepEqual(db.snapshot({ source: 'idle' }).notes, [])
  assert.equal(db.view().notes[0].active, false)
})
