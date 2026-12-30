import test from 'node:test'
import assert from 'node:assert/strict'
import { notices, available } from '../desktop/notices.cjs'
import { daily } from '../desktop/daily.cjs'
import { history } from '../desktop/history.cjs'
import { lines } from '../desktop/lines.cjs'
test('C1 四种本地互动均不连续重复，段落回看、来源展开、隐藏和撤权只取消不重播', async () => {
  const choose = lines(() => 0)
  for (const action of ['hello', 'love', 'bonk', 'bye'])
    assert.notEqual(choose(action).beats[0].text, choose(action).beats[0].text)
  const beats = [],
    cancelled = []
  const { deck, page, act, stop } = fixture({
    voice: { onBeat: (b) => beats.push(b), onCancel: (id) => cancelled.push(id) },
    makeResult: () => ({
      mode: 'bubble',
      beats: [
        { text: '猫'.repeat(70), cue: 'peek' },
        { text: '第二段 C:/private/demo', cue: 'nod' },
      ],
      suggestions: [],
    }),
  })
  await stop('A')
  const id = page().id
  act('next')
  act('back')
  act('source')
  act('source')
  deck.paint()
  assert.equal(beats.length, 1)
  while (page().more) act('next')
  assert.equal(beats.length, 2)
  assert.deepEqual(
    beats.map((b) => [b.noticeId, b.index, b.cue]),
    [
      [id, 0, 'peek'],
      [id, 1, 'nod'],
    ],
  )
  assert.doesNotMatch(beats[1].text, /private/)
  deck.visible(false)
  deck.visible(true)
  assert.deepEqual(cancelled, [id])
  assert.equal(beats.length, 2)
  deck.clear((root) => root === 'A')
  assert.equal(page(), null)
  await stop('B')
  const other = page().id
  await stop('B', '2', false)
  assert.ok(cancelled.includes(other))
  deck.offer({ kind: 'reminder', id: 'secret', result: line('便签私密正文') })
  act('close')
  assert.doesNotMatch(JSON.stringify(beats), /私密/)
})
const line = (text) => ({ mode: 'bubble', beats: [{ text, cue: 'nod' }], suggestions: [] })
const config = () => ({
  projects: [
    { id: 'A', path: 'A', enabled: true, share: true },
    { id: 'B', path: 'B', enabled: true, share: true },
  ],
  llm: true,
  url: 'http://localhost',
  model: 'fixture',
  auto: true,
})
function fixture({ copy, makeResult, voice } = {}) {
  const cfg = config(),
    log = history()
  let page,
    markers = []
  const deck = notices({
    config: () => cfg,
    render: (p) => (page = p),
    copy,
    makeResult: makeResult ?? ((c, text) => ({ ...line(text), suggestions: ['请复测' + text] })),
    markers: (m) => (markers = m),
    voice,
  })
  const act = (name, rev = page?.rev, id = page?.id) => deck.action(name, rev, id)
  const stop = (id, turn = '1', stop = true) =>
    deck.event({ rootId: id, thread: id, turn, stop, text: id + ' 的报告' })
  return { deck, act, stop, log, cfg, page: () => page, markers: () => markers }
}
test('C0 建议暂离后返回原位置，消息与动作不重播，旧按钮、旧计时器、迟到复制无效', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let finish
  const { deck, page, act, stop, markers } = fixture({
    copy: () => new Promise((r) => (finish = r)),
  })
  await stop('A')
  const initial = page()
  act('jump')
  act('adopt')
  const saved = page()
  const copying = act('copy')
  await stop('B')
  assert.equal(page().id, initial.id)
  let shown = 0
  deck.offer({ id: 'due', kind: 'reminder', result: line('便签到点啦'), onShown: () => shown++ })
  assert.equal(shown, 0)
  assert.equal(markers()[0].kind, 'reminder')
  assert.equal(page().stage, 'saved')
  deck.openMarker('due')
  assert.equal(page().origin, 'reminder')
  act('shown')
  act('shown')
  assert.equal(shown, 1)
  act('close', saved.rev, saved.id)
  act('close', page().rev, 'wrong')
  assert.equal(page().origin, 'reminder')
  finish(true)
  await copying
  assert.equal(page().copied, undefined)
  act('close')
  assert.equal(page().id, initial.id)
  assert.equal(page().stage, 'saved')
  assert.equal(page().copied, undefined)
  t.mock.timers.tick(60000)
  assert.equal(page().stage, 'saved')
  act('cancel')
  act('back')
  assert.equal(page().playCue, false)
  act('close')
  assert.match(page().text, /B/)
  act('close')
  assert.equal(page(), null)
})
test('C0 提醒期间用户换轮或项目撤权，旧页不可复制，空档先提醒再额度和普通队列', async () => {
  for (const change of ['next', 'revoke']) {
    const { deck, page, act, stop } = fixture({ copy: () => assert.fail() })
    await stop('A')
    act('jump')
    act('adopt')
    await stop('B')
    deck.offer({ kind: 'quota', id: 'q', result: line('低额度') })
    deck.offer({ kind: 'reminder', id: 'due', result: line('提醒') })
    assert.equal(page().stage, 'saved')
    deck.openMarker('q')
    assert.equal(page().stage, 'saved')
    deck.openMarker('due')
    if (change === 'next') await stop('A', '2', false)
    else deck.clear((id) => id === 'A')
    assert.equal(page().id, 'due')
    act('close')
    assert.ok(!available(page()).includes('copy'))
    assert.equal(page().id, 'q')
    act('close')
    assert.match(page().text, /B/)
    act('close')
    assert.equal(page(), null)
  }
})
test('C0 批次不被八条队列淘汰，恢复时重验，隐藏不占用展示', async () => {
  const { deck, page, act, cfg } = fixture()
  deck.visible(false)
  let valid = true
  deck.offer({ kind: 'quota', id: 'q', valid: () => valid, result: line('30%') })
  deck.offer({ kind: 'reminder', id: 'r', result: line('提醒') })
  for (let n = 0; n < 11; n++)
    await deck.event({
      rootId: cfg.projects[0].id,
      thread: 't' + n,
      turn: '1',
      stop: true,
      text: '项目' + n,
    })
  valid = false
  deck.visible(true)
  assert.equal(page().id, 'r')
  act('close')
  const seen = []
  while (page()) {
    seen.push(page().text)
    act('close')
  }
  assert.deepEqual(
    seen,
    Array.from({ length: 8 }, (_, i) => '项目' + (i + 3)),
  )
})
test('C0 每次明确选择只生成一次，旧响应、过期响应和撤权的结果不显示', async () => {
  const { deck, page, cfg, log, act } = fixture()
  const replies = []
  const flow = daily({
    deck,
    config: () => cfg,
    history: log,
    make: (_cfg, event, _fallback, s, record) => {
      record?.('api_started')
      return new Promise((resolve) => replies.push({ s, resolve }))
    },
  })
  const send = (id, source = 'wheel') => flow.dispatch({ id, source, action: 'bonk' }, line('本地'))
  const old = send('1')
  await send('1')
  const next = send('2')
  assert.equal(replies.length, 2)
  assert.ok(replies[0].s.aborted)
  replies[1].resolve(line('第二次'))
  await next
  replies[0].resolve(line('第一次'))
  await old
  assert.equal(page().text, '第二次')
  await send('idle', 'idle')
  assert.equal(replies.length, 2)
  act('close')
  const last = send('3')
  flow.cancel(() => true, true)
  assert.ok(replies[2].s.aborted)
  replies[2].resolve(line('撤回'))
  await last
  assert.equal(page().text, '本地')
  act('close')
  assert.equal(page(), null)
  assert.equal(log.view().rows.length, 3)
})
