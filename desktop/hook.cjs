// Codex async command. No model, transcript lookup, stdout context or disk queue.
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const { eventFor, owner } = require('./hooks.cjs')

async function run() {
  if (process.env.CATIDLE_SUMMARY === '1') return
  const file = path.join(process.env.APPDATA, 'CatIdle', 'listener.json')
  const { key, projects, globalId } = JSON.parse(fs.readFileSync(file, 'utf8'))
  const entry = process.argv[3],
    unified = process.argv[2] === '--catidle-unified'
  if (
    (unified
      ? !globalId || entry !== globalId
      : process.argv[2] !== '--catidle-v4' ||
        !projects?.some((p) => p.id === entry && p.enabled && !p.unified)) ||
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
  const event = eventFor(raw, projects, entry, globalId)
  let proof = false
  if (
    !event &&
    unified &&
    !raw.agent_id &&
    ['UserPromptSubmit', 'Stop'].includes(raw.hook_event_name)
  ) {
    const p = owner(projects, raw.cwd)
    proof = p?.enabled && !p.unified
  }
  if (!event && !proof) return
  const socket = net.connect('\\\\.\\pipe\\CatIdle-' + key)
  socket.on('error', () => {})
  socket.on('connect', () =>
    socket.end(
      JSON.stringify(
        proof
          ? { rootId: entry, cwd: raw.cwd, proof: true, hook_event_name: raw.hook_event_name }
          : {
              rootId: entry,
              session_id: event.thread,
              turn_id: event.turn,
              cwd: raw.cwd,
              hook_event_name: raw.hook_event_name,
              ...(event.text
                ? { last_assistant_message: event.text, truncated: event.truncated }
                : {}),
              ...(event.prompt
                ? { prompt: event.prompt, promptTruncated: event.promptTruncated }
                : {}),
            },
      ),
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
