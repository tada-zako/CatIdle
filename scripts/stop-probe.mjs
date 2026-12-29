// Isolated synchronous Stop experiment. No command in this file is installed on a personal profile.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

export async function probeStop({ root, A, server, connect, start, turn, finish, requests }) {
  const nonce = randomUUID()
  const file = path.join(root, 'isolated-stop.cjs')
  const url = 'http://127.0.0.1:' + server.address().port + '/' + nonce
  fs.writeFileSync(
    file,
    `
  ;(async()=>{let input='';for await (const chunk of process.stdin) input+=chunk
  const payload=JSON.parse(input)
  fetch('${url}',{method:'POST',signal:AbortSignal.timeout(1200),body:JSON.stringify({
    thread:payload.session_id, turn:payload.turn_id, active:payload.stop_hook_active
  })}).then(r=>r.json()).catch(()=>({})).then(v=>process.stdout.write(JSON.stringify(v)))})()`,
  )
  const command = 'node "' + file.replaceAll('\\', '/') + '"'
  fs.mkdirSync(path.join(A, '.codex'), { recursive: true })
  const sourcePath = path.join(A, '.codex/hooks.json')
  fs.writeFileSync(
    sourcePath,
    JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command, timeout: 3 }] }] } }),
  )
  const inspector = await connect()
  const row = (await inspector.call('hooks/list', { cwds: [A] })).data
    .flatMap((x) => x.hooks)
    .find((x) => x.command === command && x.sourcePath === sourcePath)
  assert.ok(row?.currentHash)
  fs.appendFileSync(
    path.join(root, 'config.toml'),
    "\n[hooks.state.'" + row.key + '\']\ntrusted_hash="' + row.currentHash + '"\n',
  )
  inspector.proc.kill()
  const client = await connect()
  const a = await start(client, A),
    b = await start(client, A)
  let pending
  const stops = []
  const reason = '只回复 CATIDLE_OK'
  server.on('request', async (req, res) => {
    if (req.url !== '/' + nonce) return
    let body = ''
    for await (const c of req) body += c
    const event = JSON.parse(body)
    stops.push(event)
    const p = pending
    if (!event.active && p?.thread === event.thread && event.turn && !p.used) {
      p.used = true
      p.turn = event.turn
      if (p.mode === 'disconnect') return res.destroy()
      await wait(p.mode === 'timeout' ? 1400 : 120)
      if (p.mode === 'confirm' && p === pending && performance.now() < p.deadline)
        return res.end(JSON.stringify({ decision: 'block', reason }))
    }
    res.end('{}')
  })
  console.log(client.version)
  for (const [thread, mode] of [
    [a, 'confirm'],
    [b, 'cancel'],
    [a, 'timeout'],
    [b, 'disconnect'],
  ]) {
    const startTime = performance.now(),
      i = requests.length,
      j = stops.length
    pending = { thread: thread.id, mode, deadline: startTime + 2500 }
    const t = await turn(client, thread.id)
    await finish(client, t.id)
    const rows = stops.slice(j)
    const read = (await client.call('thread/read', { threadId: thread.id, includeTurns: true }))
      .thread
    const matches = requests.slice(i).map((r) => JSON.stringify(r.input).includes(reason))
    console.log({
      mode,
      thread: thread === a ? 'A' : 'B',
      turn: t.id.slice(-6),
      elapsed: Math.round(performance.now() - startTime),
      stops: rows.map((r) => [r.turn.slice(-6), r.active]),
      matches,
      hookMs: client.seen
        .filter((x) => x.method === 'hook/completed' && x.params.turnId === t.id)
        .map((x) => x.params.run.durationMs),
      turns: read.turns.length,
      items: read.turns.at(-1).items.map((x) => x.type),
    })
    assert.equal(rows[0].thread, thread.id)
    assert.equal(rows[0].turn, t.id)
    assert.equal(matches.length, mode === 'confirm' ? 2 : 1)
    if (mode === 'confirm') {
      assert.equal(matches[1], true)
      assert.equal(read.turns.length, 1)
      assert.equal(rows[1].turn, t.id)
      assert.deepEqual(
        rows.map((r) => r.active),
        [false, true],
      )
    } else assert.equal(rows.length, 1)
  }
}
