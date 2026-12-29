// Opt-in integration test. Disposable Codex home, two synthetic threads and local SSE only.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { updateHooks, listen } from '../desktop/hooks.cjs'
import os from 'node:os'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catidle-session-')),
  project = path.join(root, 'project')
fs.mkdirSync(path.join(project, '.codex'), { recursive: true })
fs.mkdirSync(path.join(project, '.git'))
const server = createServer((req, res) => {
  req.resume()
  if (req.method !== 'POST') {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const item = {
    type: 'message',
    id: 'msg_1',
    role: 'assistant',
    phase: 'final_answer',
    content: [{ type: 'output_text', text: 'Demo OK' }],
  }
  for (const data of [
    { type: 'response.created', response: { id: 'resp_1' } },
    { type: 'response.output_item.added', item: { ...item, content: [] } },
    { type: 'response.output_text.delta', delta: 'Demo OK' },
    { type: 'response.output_item.done', item },
    { type: 'response.completed', response: { id: 'resp_1', status: 'completed', output: [item] } },
  ])
    res.write('data: ' + JSON.stringify(data) + '\n\n')
  res.end()
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
fs.writeFileSync(
  path.join(root, 'config.toml'),
  `model = "gpt-5"
model_provider = "fixture"
[model_providers.fixture]
name="fixture"
base_url="http://127.0.0.1:${server.address().port}/v1"
wire_api="responses"
[projects.'${project}']
trust_level="trusted"
`,
)

const data = path.join(root, 'CatIdle')
fs.mkdirSync(data)
const id = randomUUID()
updateHooks(project, id, true)
const events = []
const close = listen(
  data,
  { id, path: project, enabled: true, share: true },
  (event) => events.push(event),
  () => assert.fail('pipe'),
)
const clients = []
async function connect() {
  const proc = spawn('codex', ['app-server'], {
    cwd: project,
    env: { ...process.env, CODEX_HOME: root, APPDATA: root },
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  let id = 0
  const pending = new Map()
  const call = (method, params) =>
    new Promise((resolve, reject) => {
      proc.stdin.write(JSON.stringify({ method, params, id: ++id }) + '\n')
      pending.set(id, { resolve, reject })
    })
  let done
  createInterface({ input: proc.stdout }).on('line', (line) => {
    const { method, params, id, error, result } = JSON.parse(line)
    if (error) pending.get(id)?.reject(error)
    if (result) pending.get(id)?.resolve(result)
    if (method === 'error') console.log(params)
    if (method === 'turn/completed') done(params.turn)
  })

  clients.push(proc)
  await call('initialize', {
    clientInfo: { name: 'catidle_probe', version: '0.4' },
    capabilities: { experimentalApi: true },
  })
  proc.stdin.write('{"method":"initialized"}\n')
  const hooks = (await call('hooks/list', { cwds: [project] })).data[0].hooks
  console.log(hooks.map((h) => [h.eventName, h.trustStatus]))
  return { proc, call, hooks, finished: () => new Promise((resolve) => (done = resolve)) }
}
// Fail closed on a stalled transport.
const timer = setTimeout(() => {
  for (const proc of clients) proc.kill()
  process.exit(1)
}, 45000)
try {
  const inspect = await connect()
  inspect.proc.kill()
  // Only trust the two test commands generated above, inside this isolated fixture.
  assert.equal(inspect.hooks.length, 2)
  for (const hook of inspect.hooks) {
    assert.equal(hook.sourcePath, path.join(project, '.codex/hooks.json'))
    assert.ok(hook.command.endsWith(' --catidle-v4 ' + id))
    fs.appendFileSync(
      path.join(root, 'config.toml'),
      `\n[hooks.state.'${hook.key}']\ntrusted_hash="${hook.currentHash}"\n`,
    )
  }
  const { call, finished, proc: owner } = await connect()
  const start = async (cwd) =>
    (await call('thread/start', { cwd, sandbox: 'read-only' })).thread.id
  const a = await start(project),
    b = await start(path.toNamespacedPath(project))
  assert.notEqual(a, b)
  const turns = []
  for (const threadId of [a, b, a]) {
    const end = finished()
    await call('turn/start', { threadId, input: [{ type: 'text', text: 'Reply Demo OK' }] })
    const turn = await end
    assert.equal(turn.status, 'completed')
    turns.push(turn.id)
  }
  await new Promise((r) => setTimeout(r, 900))
  for (const threadId of [a, b])
    assert.deepEqual(
      (await call('thread/read', { threadId, includeTurns: true })).thread.turns.map((t) => t.id),
      threadId === a ? [turns[0], turns[2]] : [turns[1]],
    )
  console.log('Thread routing A/B/A OK. Received', events.length, 'hook events.')
  const other = await connect()
  try {
    const resumed = await other.call('thread/resume', { threadId: a })
    console.log('Second server resume:', resumed.thread.status)
  } catch (err) {
    console.log(
      'Second server resume:',
      err.message.includes('active writer') ? 'active writer refused' : 'unavailable',
    )
  }
  for (const [i, turn] of turns.entries()) {
    const matches = events.filter((e) => e.turn === turn && e.thread === (i === 1 ? b : a))
    assert.equal(matches.length, 2)
    assert.equal(matches.find((e) => e.stop).text, 'Demo OK')
    assert.equal(matches.find((e) => !e.stop).text, '')
  }
  console.log('Codex hooks OK')
  // Distinguish an occupied desktop thread from persisted history with no writer.
  const exited = new Promise((resolve) => owner.once('exit', resolve))
  owner.kill()
  await exited
  const resumed = await other.call('thread/resume', { threadId: a })
  assert.equal(resumed.thread.id, a)
  assert.deepEqual(
    resumed.thread.turns.map((t) => t.id),
    [turns[0], turns[2]],
  )
  const end = other.finished()
  await other.call('turn/start', { threadId: a, input: [{ type: 'text', text: 'Reply Demo OK' }] })
  const last = await end
  assert.equal(last.status, 'completed')
  for (const threadId of [a, b]) {
    const { thread } = await other.call('thread/read', { threadId, includeTurns: true })
    assert.deepEqual(
      thread.turns.map((t) => t.id),
      threadId === a ? [turns[0], turns[2], last.id] : [turns[1]],
    )
  }
  console.log('After owner exit: resumed A exactly once, B unchanged.')
} finally {
  clearTimeout(timer)
  for (const proc of clients) proc.kill()
  close()
  server.close()
}
