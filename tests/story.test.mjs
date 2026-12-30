import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, validate } from '../desktop/generate.cjs'
import { notices, split } from '../desktop/notices.cjs'

const config = {
  style: 'imp',
  predict: true,
  auto: true,
  projects: [{ path: 'demo', enabled: true, id: 'root' }],
}
function show(makeResult) {
  let page
  const deck = notices({ render: (p) => (page = p), config: () => config, makeResult })
  const act = (name) => deck.action(name, page.rev)
  return {
    deck,
    page: () => page,
    act,
    send: (thread, turn = '1', stop = true) => deck.event({ thread, turn, stop, rootId: 'root' }),
  }
}
test('one cue per beat, hover pause, jump anchor, manual review and stale timer', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, act, deck } = show()
  deck.replay('story')
  assert.equal(page().playCue, true)
  assert.equal(page().beatCount, 4)
  const rev = page().rev
  deck.paint()
  assert.ok(!page().playCue)
  deck.action('next', rev)
  assert.equal(page().beatIndex, 0)
  act('enter')
  t.mock.timers.tick(10000)
  assert.equal(page().beatIndex, 0)
  act('leave')
  t.mock.timers.tick(8000)
  assert.equal(page().beatIndex, 1)
  assert.ok(page().playCue)
  act('jump')
  assert.equal(page().kind, 'choice')
  act('back')
  assert.equal(page().beatIndex, 1)
  assert.ok(!page().playCue)
  act('back')
  t.mock.timers.tick(10000)
  assert.equal(page().beatIndex, 0)
  act('next')
  assert.ok(!page().playCue)
  act('close')
  assert.equal(page(), null)
})
test('layout pages retain punctuation, cue, queued thread and cancellation', async () => {
  for (const t of ['A'.repeat(80), '猫'.repeat(78) + '🐱。', '第一句。'.repeat(20)])
    assert.equal(split(t).join(''), t)
  const { send, act, page } = show(() => ({
    mode: 'bubble',
    beats: [
      { text: '测'.repeat(80), cue: 'nod' },
      { text: '第二段', cue: 'wink' },
    ],
    suggestions: [],
  }))
  await send('first')
  act('next')
  assert.equal(page().beatIndex, 0)
  assert.ok(!page().playCue)
  await send('second')
  assert.ok(page().canSkip)
  act('last')
  assert.equal(page().text, '第二段')
  await send('first', '2', false)
  assert.match(page().target, /second/)
  act('close')
  assert.equal(page(), null)
})
test('voice A/B facts, cue allowlist, budgets and fixed brief demo across legacy styles', () => {
  for (const style of ['imp', 'sweet', 'lazy']) {
    const story = demo({ ...config, style }, 'story')
    assert.equal(story.beats.length, 4)
    assert.deepEqual(story, demo(config, 'story'))
    assert.equal(demo({ style, detail: 'brief' }, 'story').beats.length, 1)
  }
  const fixture = (beats, source = '这是一条工作情况汇报。') =>
    validate({ kind: 'open', beats, action: 'send' }, true, source)
  const b = (text, cue = 'none') => ({ text, cue })
  assert.equal(fixture([b('这里是结果', 'script')]).beats[0].cue, 'none')
  for (const data of [
    [],
    [b('测'.repeat(81))],
    Array(7).fill(b('测')),
    Array(5).fill(b('测'.repeat(70))),
    [b('不合法\n标签')],
  ])
    assert.throws(() => fixture(data))
  for (const [source, beats, expected] of [
    ['未通过。', [b('通过')], '未通过。'],
    ['只是计划，还没有改代码。', [b('代码都改好了')], '只是计划，还没有改代码。'],
    ['构建'.repeat(200) + '缺少密钥，未执行测试。', [b('收工！')], '缺少密钥，未执行测试。'],
    [
      '拖动已修好，常规测试通过，150% 缩放仍会截断。',
      [b('常规测试通过。'), b('150% 缩放仍会截断。')],
      '150% 缩放仍会截断。',
    ],
    ['A 已完成，B 仍失败；可复现于 150% 缩放。', [b('B 失败。')], 'B 仍失败；可复现于 150% 缩放。'],
  ])
    assert.equal(fixture(beats, source).beats[0].text, expected)
  const repaired = fixture(
    [b('常规测试通过。'), b('150% 缩放仍会截断。')],
    '拖动已修好，常规测试通过，150% 缩放仍会截断。',
  )
  assert.deepEqual(
    repaired.beats.map((b) => b.text),
    ['150% 缩放仍会截断。', '拖动已修好。', '常规测试通过。'],
  )
})
