const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const { randomUUID } = require('node:crypto')

function atomic(file, value) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
    fs.renameSync(tmp, file)
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

const helper = path.join(__dirname, 'hook.cjs').replaceAll('\\', '/')
const commandFor = (id) => 'node "' + helper + '" --catidle-v4 ' + id
const events = ['UserPromptSubmit', 'Stop']

// A portable upgrade may leave an approved command pointing at a previous build.
function installationIssue(project) {
  try {
    const file = path.join(project.path, '.codex', 'hooks.json')
    const config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    for (const name of events) {
      const handler = config.hooks[name]
        .flatMap((group) => group.hooks)
        .find((h) => h?.command?.endsWith(' --catidle-v4 ' + project.id))
      if (!handler) return '项目缺少 CatIdle Hook，请撤销后重新接入。'
      if (handler.command !== commandFor(project.id))
        return 'Hook 指向其他安装目录。请撤销后重新接入，并在 Codex 审核新命令。'
    }
    return ''
  } catch {
    return '无法核对项目 Hook，请检查 .codex/hooks.json。'
  }
}

function updateHooks(project, id, enable) {
  const dir = path.join(project, '.codex')
  const file = path.join(dir, 'hooks.json')
  if (!enable && !fs.existsSync(project)) return
  if (!fs.statSync(project).isDirectory()) throw Error('Project unavailable')
  if (enable) fs.mkdirSync(dir, { recursive: true })
  for (const entry of [dir, file])
    if (fs.lstatSync(entry, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error('Linked config')
  const exists = fs.existsSync(file)
  if (!enable && !exists) return
  const original = exists ? fs.readFileSync(file, 'utf8') : null
  const config = original === null ? {} : JSON.parse(original.replace(/^\uFEFF/, ''))
  const record = (v) => v && typeof v === 'object' && !Array.isArray(v)
  if (!record(config)) throw Error('Invalid config')
  if (!enable && !Object.hasOwn(config, 'hooks')) return
  if (!Object.hasOwn(config, 'hooks')) config.hooks = {}
  if (!record(config.hooks)) throw Error('Invalid hooks')
  if (enable && /["$%\x60!\r\n]/.test(helper)) throw Error('Unsafe command path')
  const tag = ' --catidle-v4 ' + id
  const command = commandFor(id)
  let found = false
  for (const name of events) {
    const groups = config.hooks[name] ?? []
    if (!Array.isArray(groups)) throw Error('Invalid groups')
    const keep = []
    for (const group of groups) {
      if (!Array.isArray(group?.hooks)) throw Error('Invalid group')
      const other = group.hooks.filter(
        (h) => !(typeof h?.command === 'string' && h.command.endsWith(tag)),
      )
      if (other.length === group.hooks.length) keep.push(group)
      else {
        found = true
        if (other.length) keep.push({ ...group, hooks: other })
      }
    }
    if (enable) keep.push({ hooks: [{ type: 'command', command, async: true, timeout: 3 }] })
    if (keep.length || (groups.length === 0 && Object.hasOwn(config.hooks, name)))
      config.hooks[name] = keep
    else delete config.hooks[name]
  }
  if (!enable && !found) return
  if ((fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null) !== original)
    throw Error('Concurrent edit')
  if (!enable && !Object.keys(config.hooks).length && Object.keys(config).length === 1) {
    fs.unlinkSync(file)
    return
  }
  atomic(file, config)
}

const validId = (s) => typeof s === 'string' && /^[\w-]{1,100}$/.test(s)
function eventFor(raw, project, allowText) {
  if (
    !project?.enabled ||
    !validId(raw?.session_id) ||
    !validId(raw.turn_id) ||
    typeof raw.cwd !== 'string' ||
    !path.isAbsolute(raw.cwd) ||
    raw.agent_id ||
    !['Stop', 'UserPromptSubmit'].includes(raw.hook_event_name)
  )
    return
  // Windows Codex can supply \\?\ paths even when the folder picker returns a drive path.
  const rel = path.relative(path.toNamespacedPath(project.path), path.toNamespacedPath(raw.cwd))
  if (path.isAbsolute(rel) || rel.split(path.sep)[0] === '..') return
  const stop = raw.hook_event_name === 'Stop'
  return {
    thread: raw.session_id,
    turn: raw.turn_id,
    stop,
    text:
      stop && allowText && typeof raw.last_assistant_message === 'string'
        ? raw.last_assistant_message.slice(-6000).trim()
        : '',
  }
}

// Only publish a fresh, unpredictable local pipe while a project is listening.
function listen(data, project, onEvent, onError) {
  const key = randomUUID()
  const file = path.join(data, 'listener.json')
  const pipe = '\\\\.\\pipe\\CatIdle-' + key
  let closed = false
  const server = net.createServer((socket) => {
    let body = ''
    socket.setTimeout(1200, () => socket.destroy())
    socket.setEncoding('utf8')
    socket.on('error', () => {})
    socket.on('data', (chunk) => {
      body += chunk
      if (body.length > 48000) socket.destroy()
    })
    socket.on('end', () => {
      if (closed || body.length > 48000) return
      try {
        const event = eventFor(JSON.parse(body), project, project.share)
        if (event) onEvent(event)
      } catch {}
    })
  })
  const stop = () => {
    closed = true
    server.close()
    try {
      if (JSON.parse(fs.readFileSync(file, 'utf8')).key === key) fs.unlinkSync(file)
    } catch {}
  }
  server.on('error', () => {
    stop()
    onError()
  })
  server.listen(pipe, () => {
    if (closed) return
    try {
      atomic(file, { key, project })
    } catch {
      stop()
      onError()
    }
  })
  return stop
}
module.exports = { atomic, updateHooks, eventFor, listen, installationIssue }
