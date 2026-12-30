// Explicit, static inspection only. Never load a conversation or edit trust.
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const path = require('node:path')
const os = require('node:os')
const { commandFor, keyFor } = require('./hooks.cjs')
function trustFor(project, rows, global) {
  const target = global ?? project
  const file = keyFor(
    global ? path.join(global.path, 'hooks.json') : path.join(project.path, '.codex', 'hooks.json'),
  )
  const matches = rows.filter(
    (h) =>
      h.command === commandFor(target.id, target.node) &&
      h.sourcePath &&
      keyFor(h.sourcePath) === file,
  )
  if (
    matches.length !== 2 ||
    !['stop', 'userPromptSubmit'].every((e) => matches.some((h) => h.eventName === e))
  )
    return 'unknown'
  if (matches.some((h) => !h.enabled)) return 'disabled'
  if (matches.every((h) => h.trustStatus === 'trusted')) return 'trusted'
  return matches.some((h) => ['untrusted', 'modified'].includes(h.trustStatus))
    ? 'pending'
    : 'unknown'
}
function checkTrust(project, global) {
  return new Promise((resolve) => {
    const proc = spawn('codex.exe', ['app-server'], {
      cwd: os.homedir(),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    const timer = setTimeout(() => finish('unknown'), 7500)
    let done = false
    function finish(value) {
      if (done) return
      done = true
      clearTimeout(timer)
      proc.kill()
      resolve(value)
    }
    proc.once('error', () => finish('unknown'))
    proc.once('exit', () => finish('unknown'))
    proc.stdin.on('error', () => finish('unknown'))
    const send = (v) => proc.stdin.write(JSON.stringify(v) + '\n')
    createInterface({ input: proc.stdout }).on('line', (line) => {
      try {
        const { id, result, error } = JSON.parse(line)
        if (error) return finish('unknown')
        if (id === 1) {
          send({ method: 'initialized' })
          send({ method: 'hooks/list', id: 2, params: { cwds: [project.path] } })
        } else if (id === 2)
          finish(
            trustFor(
              project,
              result.data.flatMap((row) => row.hooks),
              global,
            ),
          )
      } catch {
        finish('unknown')
      }
    })
    send({
      id: 1,
      method: 'initialize',
      params: {
        clientInfo: { name: 'catidle_inspect', version: '0.5' },
        capabilities: { experimentalApi: true },
      },
    })
  })
}
module.exports = { checkTrust, trustFor }
