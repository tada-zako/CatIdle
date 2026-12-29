// Codex async command. No model, transcript lookup, stdout context or disk queue.
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const { eventFor } = require('./hooks.cjs')

async function run() {
  const file = path.join(process.env.APPDATA, 'CatIdle', 'listener.json')
  const { key, projects } = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (
    process.argv[2] !== '--catidle-v4' ||
    !projects?.some((p) => p.id === process.argv[3] && p.enabled) ||
    !/^[a-f0-9-]{36}$/.test(key)
  )
    return
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) {
    input += chunk
    if (input.length > 2_000_000) return
  }
  const raw = JSON.parse(input)
  const event = eventFor(raw, projects, process.argv[3])
  if (!event) return
  const socket = net.connect('\\\\.\\pipe\\CatIdle-' + key)
  socket.on('error', () => {})
  socket.on('connect', () =>
    socket.end(
      JSON.stringify({
        rootId: event.rootId,
        session_id: event.thread,
        turn_id: event.turn,
        cwd: raw.cwd,
        hook_event_name: raw.hook_event_name,
        last_assistant_message: event.text,
      }),
    ),
  )
  await new Promise((resolve) => socket.once('close', resolve))
}
const timeout = setTimeout(() => process.exit(0), 1200)
run()
  .catch(() => {})
  .finally(() => {
    clearTimeout(timeout)
    process.stdout.write('{}')
  })
