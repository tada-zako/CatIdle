const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const { randomUUID } = require('node:crypto')
const { clipped } = require('./privacy.cjs')

function atomic(file, value) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(
      tmp,
      typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
      { flag: 'wx' },
    )
    fs.renameSync(tmp, file)
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

const helper = path.join(__dirname, 'hook.cjs').replaceAll('\\', '/')
function commandFor(id, node) {
  if (!node) return 'node "' + helper + '" --catidle-v4 ' + id
  if (
    !path.isAbsolute(node) ||
    path.basename(node).toLowerCase() !== 'node.exe' ||
    /["'$`%!\r\n]/.test(node + helper)
  )
    throw Error('Unsafe runtime path')
  return '& "' + node.replaceAll('\\', '/') + '" "' + helper + '" --catidle-unified ' + id
}
const events = ['UserPromptSubmit', 'Stop']

// Resolve both the spelling and the physical directory. An alias must not
// let a command cross a project boundary, including a paused child root.
function keyFor(dir) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw Error('Invalid path')
  const full = path.toNamespacedPath(path.resolve(dir))
  return process.platform === 'win32' ? full.toLowerCase() : full
}
function checkedDir(dir) {
  const key = keyFor(dir)
  if (!fs.statSync(dir).isDirectory() || keyFor(fs.realpathSync.native(dir)) !== key)
    throw Error('Ambiguous directory')
  return key
}
function owner(projects, cwd) {
  try {
    const key = checkedDir(cwd)
    let best,
      length = -1
    for (const p of projects) {
      const base = keyFor(p.path)
      const rel = path.relative(base, key)
      if (path.isAbsolute(rel) || rel.split(path.sep)[0] === '..') continue
      if (base.length === length) return
      if (base.length > length) {
        best = p
        length = base.length
      }
    }
    if (best && checkedDir(best.path)) return best
  } catch {}
}

function readProject(project, global = false) {
  checkedDir(project)
  const dir = global ? project : path.join(project, '.codex'),
    file = path.join(dir, 'hooks.json')
  for (const entry of [dir, file]) {
    const stat = fs.lstatSync(entry, { throwIfNoEntry: false })
    if (stat?.isSymbolicLink() || (entry === file && stat && !stat.isFile()))
      throw Error('Linked config')
  }
  const original = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
  const config = original === null ? {} : JSON.parse(original.replace(/^\uFEFF/, ''))
  const record = (v) => v && typeof v === 'object' && !Array.isArray(v)
  if (!record(config)) throw Error('Invalid project')
  if (!Object.hasOwn(config, 'hooks')) config.hooks = {}
  if (!record(config.hooks)) throw Error('Invalid hooks')
  for (const name of events) {
    if (!Object.hasOwn(config.hooks, name)) continue
    const groups = config.hooks[name]
    if (
      !Array.isArray(groups) ||
      groups.some((g) => !Array.isArray(g?.hooks) || g.hooks.some((h) => !record(h)))
    )
      throw Error('Invalid group')
  }
  return { dir, file, original, config }
}
function inspect(project, global) {
  if (project.unified) project = global
  let command
  try {
    command = commandFor(project.id, project.node)
  } catch {
    // 解压位置变化后仍要允许打开设置并撤销原来的统一接入
    return { install: 'unavailable', commands: [] }
  }
  const commands = events.map((name) => ({ name, command, state: 'missing' }))
  if ((project.node && !fs.existsSync(project.node)) || !fs.existsSync(project.path))
    return { install: 'unavailable', commands }
  try {
    const { config } = readProject(project.path, !!project.node)
    for (const row of commands) {
      const found = (config.hooks[row.name] ?? [])
        .flatMap((g) => g.hooks)
        .filter(
          (h) =>
            typeof h.command === 'string' &&
            h.command.endsWith(
              (project.node ? ' --catidle-unified ' : ' --catidle-v4 ') + project.id,
            ),
        )
      if (found.length)
        row.state =
          found.length === 1 &&
          found[0].command === row.command &&
          found[0].type === 'command' &&
          found[0].async === true
            ? 'ok'
            : 'stale'
    }
    const install =
      ['stale', 'missing'].find((s) => commands.some((row) => row.state === s)) ?? 'ok'
    return { install, commands }
  } catch {
    return { install: 'invalid', commands }
  }
}
function updateHooks(project, id, enable, node) {
  if (!enable && !fs.existsSync(project)) return () => {}
  const { dir, file, original, config } = readProject(project, !!node)
  if (enable && /["$%\x60!\r\n]/.test(helper)) throw Error('Unsafe command path')
  const tag = (node ? ' --catidle-unified ' : ' --catidle-v4 ') + id
  const command = enable ? commandFor(id, node) : undefined
  let found = false
  for (const name of events) {
    const groups = config.hooks[name] ?? []
    const keep = []
    for (const group of groups) {
      const other = group.hooks.filter(
        (h) => !(typeof h.command === 'string' && h.command.endsWith(tag)),
      )
      if (other.length === group.hooks.length) keep.push(group)
      else {
        found = true
        if (other.length) keep.push({ ...group, hooks: other })
      }
    }
    if (enable) keep.push({ hooks: [{ type: 'command', command, async: true, timeout: 3 }] })
    if (keep.length) config.hooks[name] = keep
    else if (groups.length) delete config.hooks[name]
  }
  if (!enable && !found) return () => {}
  const next =
    !enable && !Object.keys(config.hooks).length && Object.keys(config).length === 1
      ? null
      : JSON.stringify(config, null, 2) + '\n'
  function write(expected, value) {
    if (readProject(project, !!node).original !== expected) throw Error('Concurrent edit')
    if (value === null) fs.unlinkSync(file)
    else {
      fs.mkdirSync(dir, { recursive: true })
      atomic(file, value)
    }
  }
  write(original, next)
  return () => write(next, original)
}
const validId = (s) => typeof s === 'string' && /^[\w-]{1,100}$/.test(s)
function eventFor(raw, projects, rootId, globalId) {
  if (
    !validId(raw?.session_id) ||
    !validId(raw.turn_id) ||
    raw.agent_id ||
    !events.includes(raw.hook_event_name)
  )
    return
  const project = owner(projects, raw.cwd)
  if (!project?.enabled) return
  if (project.unified) {
    if (!globalId || rootId !== globalId) return
  } else if (project.id !== rootId) return
  const stop = raw.hook_event_name === 'Stop'
  const message =
    stop && project.share
      ? clipped(raw.last_assistant_message, 6000, true, null, raw.truncated === true)
      : null
  const question =
    !stop && project.share && project.prompt
      ? clipped(raw.prompt, 4000, false, null, raw.promptTruncated === true)
      : null
  return {
    rootId: project.id,
    thread: raw.session_id,
    turn: raw.turn_id,
    stop,
    text: message?.text?.trim() ?? '',
    ...(message?.truncated ? { truncated: true } : {}),
    ...(question?.text.trim()
      ? { prompt: question.text, promptTruncated: question.truncated }
      : {}),
  }
}
// Only publish a fresh, unpredictable local pipe while a project is listening.
function listen(data, projects, onEvent, onError, globalId, onProof) {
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
        const raw = JSON.parse(body)
        if (globalId && raw.rootId === globalId && raw.proof) {
          const p = owner(projects, raw.cwd)
          if (p?.enabled && !p.unified) onProof?.(p.id, raw.hook_event_name)
          return
        }
        const event = eventFor(raw, projects, raw.rootId, globalId)
        if (event) onEvent(event, raw.cwd)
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
      atomic(file, {
        key,
        globalId,
        projects: projects.map(({ id, path, enabled, share, prompt, unified }) => ({
          id,
          path,
          enabled,
          share,
          prompt: !!(enabled && share && prompt),
          unified,
        })),
      })
    } catch {
      stop()
      onError()
    }
  })
  return stop
}
module.exports = {
  atomic,
  updateHooks,
  eventFor,
  owner,
  listen,
  inspect,
  checkedDir,
  keyFor,
  commandFor,
}
