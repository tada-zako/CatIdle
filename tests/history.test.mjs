import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { history } from '../desktop/history.cjs'
import { generate } from '../desktop/generate.cjs'
import { notices } from '../desktop/notices.cjs'
import { createHash } from 'node:crypto'

const project = { id: 'fixture', path: 'D:/private/Demo', share: true, enabled: true }
const config = { style: 'imp', predict: true, model: 'sk-SECRET', project, projects: [project] }
const tag = (s) => createHash('sha256').update(s).digest('hex').slice(0, 6)
test('independent loopback receipts match individual Stops, not the last root status', async (t) => {
  const received = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const b of req) body += b
    const input = JSON.parse(JSON.parse(body).messages[1].content)
      .final.replace('case: ', '')
      .split('。')[0]
    received.push(input)
    if (input === 'limited') {
      res.writeHead(429)
      return res.end('SECRET')
    }
    if (input === 'broken') return res.end('invalid SECRET')
    if (input === 'headers') {
      res.writeHead(200)
      res.flushHeaders()
      return
    }
    if (input === 'timeout' || input === 'cancel') return
    if (input === 'slow') await wait(140)
    const reply =
      input === 'quiet'
        ? { kind: 'chat', beats: [] }
        : {
            kind: 'open',
            beats: [
              { text: 'SECRET', cue: 'wink' },
              { text: '下一步', cue: 'none' },
            ],
            suggestion: { text: '请复测这个案例。', evidence: '下一步请复测这个案例' },
          }
    res.end(
      JSON.stringify({
        usage: { prompt_tokens: 19, completion_tokens: 8, detail: 'SECRET' },
        choices: [{ message: { content: JSON.stringify(reply) } }],
      }),
    )
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const log = history()
  const settings = { ...config, url: 'http://127.0.0.1:' + server.address().port + '/private' }
  const deck = notices({
    config: () => settings,
    render() {},
    history: log,
    makeResult: (cfg, text, s, record) =>
      generate(
        cfg,
        text,
        s,
        async () => {
          if (text === 'case: badKey') throw Error('SECRET')
          if (text === 'case: before') await wait(80)
          return 'SECRET'
        },
        { record, timeout: ['case: timeout', 'case: headers'].includes(text) ? 220 : 2000 },
      ),
  })
  const stop = (name, text = name, stop = true, thread = name) =>
    deck.event({
      rootId: 'fixture',
      thread: 'private-session-' + thread,
      turn: 'private-turn-' + name,
      stop,
      text:
        text === name
          ? 'case: ' +
            text +
            (['slow', 'fast', 'ok'].includes(name) ? '。下一步请复测这个案例。' : '')
          : text,
    })
  const row = (name) => log.view().rows.find((r) => r.turnTag === tag('private-turn-' + name))
  await stop('greeting', '谢谢！')
  await stop('empty', '')
  project.share = false
  await stop('local')
  project.share = true
  await stop('badKey')
  const before = stop('before')
  await stop('replaceBefore', '', false, 'before')
  await before
  for (const name of ['ok', 'ok', 'quiet', 'limited', 'broken', 'timeout', 'headers'])
    await stop(name)
  const after = stop('cancel')
  for (let i = 0; i < 100 && !received.includes('cancel'); i++) await wait(5)
  await stop('replaceAfter', '', false, 'cancel')
  await after
  await Promise.all([stop('slow'), stop('fast')])
  const matrix = {
    greeting: ['not_called', 'greeting'],
    empty: ['not_called', 'empty'],
    local: ['not_called', 'local_only'],
    badKey: ['not_called', 'config'],
    before: ['not_called', 'superseded'],
    ok: ['http_response', 'ready', 200],
    quiet: ['http_response', 'model_quiet', 200],
    limited: ['http_response', 'http_error', 429],
    broken: ['http_response', 'invalid_reply', 200],
    timeout: ['api_started', 'timeout'],
    headers: ['http_response', 'timeout', 200],
    cancel: ['api_started', 'superseded'],
    slow: ['http_response', 'ready', 200],
    fast: ['http_response', 'ready', 200],
  }
  assert.equal(log.view().rows.length, Object.keys(matrix).length)
  for (const [name, [phase, outcome, status]] of Object.entries(matrix)) {
    const r = row(name),
      n = received.filter((input) => input === name).length
    assert.ok(r, name)
    console.log(name, n, r.phase, r.reason || r.outcome, r.status ?? '-', r.elapsedMs)
    assert.deepEqual(
      [n, r.phase, r.reason || r.outcome, r.status],
      [phase === 'not_called' ? 0 : 1, phase, outcome, status],
      name,
    )
  }
  assert.equal(received.length, 9)
  assert.equal(row('slow').beats, 2)
  assert.equal(row('fast').suggestions, 1)
  assert.equal(row('fast').inputTokens, 19)
  assert.equal(row('slow').outputTokens, 8)
  assert.equal(row('limited').inputTokens, undefined)
  assert.doesNotMatch(
    JSON.stringify(log.view()),
    /private|SECRET|下一步|试试这个案例|复测这个案例|谢谢/,
  )
})
test('rows cannot be revived after erasure, disable, detach, eviction or restart', () => {
  const log = history(true, () => {
    throw Error('diagnostic unavailable')
  })
  const start = (id = 'root') =>
    log.begin({
      ...config,
      project: { ...project, id },
      url: 'https://sk-SECRET.invalid/api',
      thread: 'full-thread',
      turn: 'full-turn',
    })
  const a = start()
  log.clear()
  a('api_started')
  assert.equal(log.view().rows.length, 0)
  const b = start()
  log.set(false)
  assert.equal(start(), undefined)
  log.set(true)
  b('http_response', 200)
  assert.equal(log.view().rows.length, 0)
  const c = start()
  start('other')
  log.clear('root')
  c('failed', 'SECRET')
  assert.equal(log.view().rows.length, 1)
  for (let i = 0; i < 101; i++) start()('local', 'local_only')
  assert.equal(log.view().rows.length, 100)
  assert.doesNotMatch(JSON.stringify(log.view()), /private|SECRET|full-thread|full-turn|other/)
  assert.equal(history().view().rows.length, 0)
})
test('missing CLI stays not_called, without a second provider', async (t) => {
  const { cliFixture } = await import('../scripts/cli-provider.mjs')
  const fs = await import('node:fs'),
    os = await import('node:os'),
    path = await import('node:path')
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-fixture-'))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const provider = cliFixture({ home, env: {}, executable: path.join(home, 'missing.exe') })
  const log = history()
  const record = log.begin({ ...config, thread: '1', turn: '2', provider: 'cli' })
  await generate(
    { ...config, provider: 'cli' },
    'a synthetic task',
    new AbortController().signal,
    null,
    { record, provider },
  )
  const [r] = log.view().rows
  assert.equal(r.phase, 'not_called')
  assert.equal(r.reason, 'cli_error')
})
test('discard a real late response after clearing, disabling or revoking a root', async (t) => {
  const server = createServer()
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => server.close())
  const log = history()
  for (const op of ['clear', 'stop', 'detach']) {
    const received = once(server, 'request', { signal: AbortSignal.timeout(500) })
    const record = log.begin({ ...config, thread: '1', turn: op })
    const req = generate(
      { ...config, url: 'http://127.0.0.1:' + server.address().port },
      'a synthetic task',
      new AbortController().signal,
      () => '',
      { record },
    )
    const [request, res] = await received
    request.resume()
    assert.equal(request.method, 'POST')
    assert.equal(log.view().rows[0].phase, 'api_started')
    if (op === 'stop') {
      log.set(false)
      log.set(true)
    } else log.clear(op === 'detach' ? project.id : undefined)
    res.end(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify({ kind: 'chat' }) } }] }),
    )
    await req
    assert.equal(log.view().rows.length, 0)
  }
})
