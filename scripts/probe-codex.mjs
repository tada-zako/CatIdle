// Opt-in. Disposable homes, synthetic input, loopback Responses fixture and local control socket.
import { setTimeout as wait } from 'node:timers/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { WebSocket } from 'undici'
import { randomUUID, createHash } from 'node:crypto'
import { updateHooks, listen } from '../desktop/hooks.cjs'
import os from 'node:os'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ci5-'))
const dirs = Object.fromEntries(['A', 'B', 'C'].map((name) => [name, path.join(root, name)]))
for (const dir of Object.values(dirs)) fs.mkdirSync(path.join(dir, '.git'), { recursive: true })
const { A, B, C } = dirs
let hold
const requests = []
const server = createServer(async (req, res) => {
  if (!req.url.startsWith('/v1/')) return
  if (req.method !== 'POST') {
    res.writeHead(404)
    res.end()
    return
  }
  let raw = ''
  for await (const chunk of req) raw += chunk
  const body = JSON.parse(raw)
  requests.push(body)
  const answer = process.argv.includes('--cli')
    ? JSON.stringify({ kind: 'answer', beats: [{ text: '42。', cue: 'none' }], suggestion: null })
    : JSON.stringify(body.input).includes('只回复 CATIDLE_OK')
      ? 'CATIDLE_OK'
      : 'Demo OK'
  if (hold) await hold
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const item = {
    type: 'message',
    id: 'msg_1',
    role: 'assistant',
    phase: 'final_answer',
    content: [{ type: 'output_text', text: answer }],
  }
  for (const data of [
    { type: 'response.created', response: { id: 'resp_1' } },
    { type: 'response.output_item.added', item: { ...item, content: [] } },
    { type: 'response.output_text.delta', delta: answer },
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
cli_auth_credentials_store = "file"
check_for_update_on_startup = false
analytics.enabled = false
model_provider = "fixture"
[model_providers.fixture]
name="fixture"
base_url="http://127.0.0.1:${server.address().port}/v1"
wire_api="responses"

${Object.values(dirs)
  .map((dir) => "[projects.'" + dir + '\']\ntrust_level="trusted"')
  .join('\n')}
`,
)
// 只继承启动本地运行时需要的系统变量，模拟服务不读取真实账号或网络凭据
const env = {
  ...Object.fromEntries(
    [
      'PATH',
      'SystemRoot',
      'WINDIR',
      'COMSPEC',
      'PATHEXT',
      'ProgramFiles',
      'ProgramFiles(x86)',
      'ProgramData',
      'PROCESSOR_ARCHITECTURE',
    ].map((k) => [k, process.env[k]]),
  ),
  CODEX_HOME: root,
  APPDATA: root,
  LOCALAPPDATA: root,
  USERPROFILE: root,
  HOME: root,
  TMP: root,
  TEMP: root,
  POWERSHELL_TELEMETRY_OPTOUT: '1',
}
const data = path.join(root, 'CatIdle')
fs.mkdirSync(data)
const projects = [],
  events = []
let close, owner, globalId
const verified = new Set()
const token = randomUUID() + randomUUID()
let address
const clients = new Set()
function launch(args) {
  const p = spawn('codex', args, {
    env,
    cwd: A,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  clients.add(p)
  p.once('exit', () => clients.delete(p))
  p.stderr.on('data', (chunk) => {
    if (String(chunk).includes('failed to connect')) console.log('test socket not ready')
  })
  p.stdin.on('error', () => {})
  return p
}
async function connect(proxy = false) {
  const proc = proxy ? null : launch(['app-server'])
  const ws = proxy
    ? new WebSocket(address, { headers: { Authorization: 'Bearer ' + token } })
    : null
  if (ws)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = (e) => reject(e.error || Error('ws'))
    })
  let id = 0
  const pending = new Map(),
    seen = []
  const send = (value) =>
    ws ? ws.send(JSON.stringify(value)) : proc.stdin.write(JSON.stringify(value) + '\n')
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id
      const timeout = setTimeout(() => reject(Error('timeout ' + method)), 10000)
      pending.set(key, (error, result) => {
        clearTimeout(timeout)
        error ? reject(Error(method + ' ' + error.message)) : resolve(result)
      })
      send({ method, params, id: key })
    })
  const receive = (line) => {
    const { id, method, params, error, result } = JSON.parse(line)
    if (method) seen.push({ method, params })
    else {
      pending.get(id)?.(error, result)
      pending.delete(id)
    }
  }
  if (ws) ws.onmessage = (e) => receive(e.data)
  else createInterface({ input: proc.stdout }).on('line', receive)
  const init = await call('initialize', {
    clientInfo: { name: 'catidle_probe', version: '0.6' },
    capabilities: { experimentalApi: true },
  })
  send({ method: 'initialized' })
  return { proc, call, seen, version: init.userAgent }
}
const listenNow = () => {
  close?.()
  close = listen(
    data,
    projects.slice(),
    (event, cwd) => events.push({ ...event, dir: path.basename(cwd) }),
    () => assert.fail('pipe'),
    globalId,
    (id, name) => verified.add(id + name),
  )
}
const hooks = async (client, params) =>
  (await client.call('hooks/list', params)).data
    .flatMap((x) => x.hooks)
    .filter((h) => h.command?.includes('--catidle-'))
const describe = (rows) =>
  rows.map(
    (h) =>
      path.basename(path.dirname(path.dirname(h.sourcePath))) +
      '/' +
      h.eventName +
      '/' +
      h.trustStatus,
  )
async function install(dir) {
  const p = { path: dir, id: randomUUID(), enabled: true, share: dir === A }
  projects.push(p)
  updateHooks(dir, p.id, true)
  const inspector = await connect()
  const entries = await hooks(inspector, { cwds: [dir] })
  console.log('Before fixture approval', describe(entries))
  assert.equal(entries.length, 2)
  for (const hook of entries) {
    assert.equal(hook.sourcePath, path.join(dir, '.codex/hooks.json'))
    assert.ok(hook.command.endsWith(' --catidle-v4 ' + p.id))
    fs.appendFileSync(
      path.join(root, 'config.toml'),
      `\n[hooks.state.'${hook.key}']\ntrusted_hash="${hook.currentHash}"\n`,
    )
  }
  inspector.proc.kill()
  listenNow()
}
const start = async (client, cwd, roots = [cwd]) =>
  (await client.call('thread/start', { cwd, runtimeWorkspaceRoots: roots, sandbox: 'read-only' }))
    .thread
const turn = async (client, threadId) =>
  (await client.call('turn/start', { threadId, input: [{ type: 'text', text: 'Reply Demo OK' }] }))
    .turn
async function finish(client, id) {
  for (let i = 0; i < 180; i++) {
    const end = client.seen.find((n) => n.method === 'turn/completed' && n.params.turn.id === id)
    if (end) {
      assert.equal(end.params.turn.status, 'completed')
      return
    }
    await wait(50)
  }
  throw Error('missing receipt')
}
async function matrix(client, cwd, roots, shell = false) {
  const thread = await start(client, cwd, roots)
  let loaded
  try {
    loaded = describe(await hooks(client, { threadId: thread.id }))
  } catch {
    loaded = 'unknown'
  }
  if (shell)
    assert.equal(
      execFileSync(process.execPath, ['-p', 'process.cwd()'], { cwd: B, encoding: 'utf8' }).trim(),
      B,
    )
  const t = await turn(client, thread.id)
  await finish(client, t.id)
  const expected = projects.find((p) => p.path === cwd)
  for (let i = 0; i < 30 && expected && events.filter((e) => e.turn === t.id).length < 2; i++)
    await wait(60)
  await wait(240)
  const got = events.filter((e) => e.turn === t.id)
  console.log({
    cwd: path.basename(thread.cwd),
    roots: roots.map((p) => path.basename(p)),
    shellB: shell,
    loaded,
    events: got.map((e) => [e.dir, e.stop ? 'stop' : 'submit', e.text.length]),
  })
  if (expected && !got.length)
    console.log(
      client.seen.filter((n) => n.method === 'hook/completed').map((n) => n.params.run.entries),
    )
  assert.equal(got.length, expected ? 2 : 0)
  for (const e of got) {
    assert.equal(e.thread, thread.id)
    assert.equal(e.rootId, expected.id)
    assert.equal(e.text, e.stop && expected.share ? 'Demo OK' : '')
    assert.equal(
      e.prompt,
      !e.stop && expected.share && expected.prompt ? 'Reply Demo OK' : undefined,
    )
  }
  return thread.id
}
async function shared() {
  const port = createServer()
  await new Promise((r) => port.listen(0, '127.0.0.1', r))
  address = 'ws://127.0.0.1:' + port.address().port
  await new Promise((r) => port.close(r))
  owner = launch([
    'app-server',
    '--listen',
    address,
    '--ws-auth',
    'capability-token',
    '--ws-token-sha256',
    createHash('sha256').update(token).digest('hex'),
  ])
  if (owner.exitCode !== null) throw Error('Owner exited')
  await wait(1500)
  const one = await connect(true),
    two = await connect(true)
  console.log('shared', one.version)
  const first = await start(one, A),
    second = await start(one, A)
  const ids = (await two.call('thread/loaded/list')).data
  assert.ok(ids.includes(first.id) && ids.includes(second.id))
  const read = async (id) =>
    (await two.call('thread/read', { threadId: id, includeTurns: true })).thread
  const baseline = await turn(one, second.id)
  await finish(one, baseline.id)
  const initial = await turn(one, first.id)
  await finish(one, initial.id)
  const snapshot = await read(first.id)
  assert.equal(snapshot.id, first.id)
  console.log('owner visible to peer', snapshot.status, snapshot.source)
  // A new user turn races the peer snapshot. Do not send into the active turn.
  let release
  hold = new Promise((r) => (release = r))
  const busy = await turn(one, first.id)
  const immediate = await read(first.id)
  await wait(450)
  console.log(
    'immediate',
    immediate.status,
    'late receipt still pending',
    !one.seen.some((n) => n.method === 'turn/completed' && n.params.turn.id === busy.id),
  )
  const state = await read(first.id)
  console.log('busy', state.status, 'changed', busy.id !== initial.id)
  release()
  hold = null
  await finish(one, busy.id)
  const after = await read(first.id)
  assert.equal(after.turns.at(-1).id, busy.id)
  assert.equal(after.status.type, 'idle')
  const sent = await turn(two, first.id)
  await finish(one, sent.id)
  const final = await read(first.id)
  assert.deepEqual(
    final.turns.map((t) => t.id),
    [initial.id, busy.id, sent.id],
  )
  console.log(
    'same owner A turns',
    final.turns.length,
    'owner received completions',
    one.seen.filter((n) => n.method === 'turn/completed' && n.params.turn.id === sent.id).length,
    'peer completions',
    two.seen.filter((n) => n.method === 'turn/completed' && n.params.turn.id === sent.id).length,
  )
  assert.deepEqual(
    (await read(second.id)).turns.map((t) => t.id),
    [baseline.id],
  )
  console.log('B unchanged')
}
try {
  if (process.argv.includes('--cli'))
    await (await import('./cli-probe.mjs')).probeCli({ root, env, requests })
  else if (process.argv.includes('--unified')) {
    await install(A)
    globalId = randomUUID()
    const file = path.join(root, 'hooks.json')
    const undo = updateHooks(root, globalId, true, fs.realpathSync.native(process.execPath))
    const inspector = await connect()
    const entries = (await hooks(inspector, { cwds: [A] })).filter((h) => h.sourcePath === file)
    console.log('user scope', describe(entries))
    assert.equal(entries.length, 2)
    for (const h of entries)
      fs.appendFileSync(
        path.join(root, 'config.toml'),
        "\n[hooks.state.'" + h.key + '\']\ntrusted_hash="' + h.currentHash + '"\n',
      )
    inspector.proc.kill()
    listenNow()
    const c = await connect()
    await matrix(c, A, [A])
    console.log('project overlap proof', verified.size)
    projects.push({ id: randomUUID(), path: B, enabled: true, share: false, unified: true })
    listenNow()
    await matrix(c, B, [B])
    await matrix(c, C, [C])
    assert.equal(verified.size, 2)
    projects[0] = { ...projects[0], unified: true, prompt: true }
    listenNow()
    await matrix(c, A, [A])
    assert.ok(!fs.existsSync(path.join(B, '.codex/hooks.json')))
    undo()
    assert.ok(!fs.existsSync(file))
    assert.equal(requests.length, 4)
    console.log('隔离回环收包', requests.length)
    console.log('H3 OK')
  } else if (process.argv.includes('--stop'))
    await (
      await import('./stop-probe.mjs')
    ).probeStop({ root, A, server, connect, start, turn, finish, requests })
  else if (!process.argv.includes('--shared-only')) {
    await install(B)
    const client = await connect()
    console.log('static B only', describe(await hooks(client, { cwds: [A, B, C] })))
    await matrix(client, A, [A])
    await matrix(client, B, [B])
    await matrix(client, A, [A, B])
    await matrix(client, A, [A], true)
    client.proc.kill()
    await install(A)
    const both = await connect()
    console.log('static A+B', describe(await hooks(both, { cwds: [A, B, C] })))
    await matrix(both, A, [A, B])
    await matrix(both, B, [B, A])
    await matrix(both, C, [C])
    both.proc.kill()
    console.log('H1 OK')
  }
  if (
    !process.argv.includes('--cli') &&
    !process.argv.includes('--stop') &&
    !process.argv.includes('--unified')
  )
    await shared()
} finally {
  close?.()
  for (const p of clients) p.kill()
  server.close()
}
