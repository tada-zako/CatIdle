import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { daily } from '../desktop/daily.cjs'
import { companionReply } from '../desktop/generate.cjs'
import { notices } from '../desktop/notices.cjs'
import { history } from '../desktop/history.cjs'

const events = [
  { source: 'wheel', action: 'hello' },
  { source: 'greeting', period: '早晨' },
  { source: 'idle', period: '下午' },
  { source: 'reminder', items: [{ at: Date.now(), important: true, text: '到期待办' }] },
]
const fallback = { mode: 'bubble', beats: [{ text: '本地措辞', cue: 'nod' }], suggestions: [] }
for (const base of events)
  test('X8 ' + base.source + ' 模式切换、超时与错误恰好一条气泡，取消后旧响应无效', async (t) => {
    const receipts = []
    let scenario,
      page,
      serial = 0,
      finish
    const server = createServer(async (req, res) => {
      let raw = ''
      for await (const chunk of req) raw += chunk
      const input = JSON.parse(JSON.parse(raw).messages[1].content)
      receipts.push(input.source)
      const send = () =>
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    beats: [{ text: '模型措辞', cue: 'wink' }],
                    switch: { llm: false },
                    suggestion: { text: '修改设置' },
                  }),
                },
              },
            ],
          }),
        )
      if (scenario === 'network') return res.destroy()
      if (scenario === 'timeout') return
      if (scenario === 'http_error') {
        res.writeHead(503)
        return res.end('秘密错误正文')
      }
      if (scenario === 'invalid_reply') return res.end('{"choices":[]}')
      if (scenario === 'late') {
        finish = send
        return
      }
      send()
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => {
      server.closeAllConnections()
      server.close()
    })
    const url = 'http://127.0.0.1:' + server.address().port
    const cfg = { model: 'loopback', url, todoText: false }
    const log = history(),
      displays = []
    const deck = notices({
      config: () => cfg,
      render: (p) => {
        page = p
        if (p?.playCue) displays.push(p.text)
      },
    })
    const act = (name) => deck.action(name, page.rev, page.id)
    const flow = daily({
      config: () => cfg,
      deck,
      history: log,
      make: (config, event, local, signal, record) =>
        companionReply(config, event, local, signal, () => '', {
          record,
          timeout: scenario === 'timeout' ? 250 : 3000,
        }),
    })
    for (const sample of [
      'off',
      'config',
      'ready',
      'network',
      'timeout',
      'http_error',
      'invalid_reply',
      'late',
      'off',
      'ready',
    ]) {
      scenario = sample
      const sent = receipts.length,
        shown = displays.length
      const expectedRequests = ['off', 'config'].includes(sample) ? 0 : 1
      cfg.llm = sample !== 'off'
      cfg.url = sample === 'config' ? '' : url
      const event = { ...base, id: base.source + '-' + ++serial }
      const posted =
        sample === 'late' ? once(server, 'request', { signal: AbortSignal.timeout(2000) }) : null
      const job = flow.dispatch(event, fallback)
      await flow.dispatch(event, fallback)
      if (posted) {
        await posted
        for (let n = 0; n < 100 && !finish; n++) await wait(5)
        assert.equal(typeof finish, 'function')
        cfg.url = url + '/other'
        cfg.llm = false
        flow.cancel(() => true, true)
        finish()
      }
      await job
      assert.equal(receipts.length - sent, expectedRequests)
      assert.equal(displays.length - shown, 1)
      assert.equal(page.text, sample === 'ready' ? '模型措辞' : '本地措辞')
      assert.equal(page.hasChoice, false)
      assert.equal(page.id, event.id)
      act('shown')
      const row = log.view().rows[0]
      assert.equal(row.display, 'displayed')
      assert.equal(row.source, base.source)
      assert.equal(
        row.outcome,
        { off: 'local', config: 'local', ready: 'ready', late: 'cancelled' }[sample] ?? 'failed',
      )
      assert.equal(
        row.reason,
        { off: 'local_only', config: 'config', late: 'superseded' }[sample] ??
          (sample === 'ready' ? undefined : sample),
      )
      act('close')
      await flow.dispatch(event, fallback)
      assert.equal(page, null)
      assert.ok(!flow.busy())
      assert.equal(receipts.length - sent, expectedRequests)
    }
    assert.equal(log.view().rows.length, serial)
    assert.equal(receipts.length, 7)
    assert.equal(log.view().rows.filter((r) => r.phase !== 'not_called').length, receipts.length)
    assert.ok(receipts.every((x) => x === base.source))
    assert.doesNotMatch(JSON.stringify(log.view()), /到期待办|措辞|秘密错误|修改设置/)
    deck.clear()
  })
