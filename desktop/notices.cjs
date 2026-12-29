const path = require('node:path')
const { demo } = require('./generate.cjs')

function available(page) {
  if (!page) return []
  if (page.expanded) return ['close', 'source']
  if (page.stage === 'expired') return ['close', 'source']
  if (page.stage === 'saved') return ['copy', 'cancel', 'close', 'source']
  if (page.kind === 'choice') return ['back', 'copy', 'adopt', 'close', 'source']
  return ['close', ...(page.hasChoice ? ['next'] : []), ...(page.multi ? ['source'] : [])]
}
function notices({ render, copy, makeResult, config, received }) {
  let current,
    queue = [],
    rev = 0,
    timer,
    shown = true,
    page
  const latest = new Map()
  function paint() {
    clearTimeout(timer)
    rev++
    if (!current) {
      page = null
      render(null)
      return
    }
    const { result, choice, stage, target, fullTarget, thread, copied, expanded, multi, manual } =
      current
    page = {
      rev,
      kind: choice ? 'choice' : 'line',
      text: choice ? result.suggestions[0] : result.line,
      hasChoice: !!result.suggestions.length,
      stage,
      target,
      fullTarget,
      expanded,
      multi,
      demo: !thread,
      copied,
    }
    render(page)
    if (!shown || stage || expanded) return
    const advance = config().auto && !manual && !choice
    const delay = advance
      ? Math.max(page.hasChoice ? 3500 : 6500, Array.from(page.text).length * 180)
      : 45000
    timer = setTimeout(() => action(advance && page.hasChoice ? 'next' : 'close', page.rev), delay)
    timer.unref?.()
  }
  function enqueue(entry) {
    if (entry.result.mode === 'quiet') return
    if (!current || (!entry.thread && current.demo && !current.stage)) current = entry
    else {
      queue.push(entry)
      queue = queue.slice(-8)
      return
    }
    paint()
  }
  function invalidate(thread) {
    queue = queue.filter((q) => q.thread !== thread)
    if (current?.thread !== thread) return
    if (current.stage) current.stage = 'expired'
    else current = queue.shift()
    paint()
  }
  async function event({ rootId, thread, turn, stop, text }) {
    const settings = config()
    const project = settings.projects.find((p) => p.id === rootId)
    if (!project?.enabled) return
    const old = latest.get(thread)
    if (old?.turn !== turn) {
      const ordered = (id) => /^[\da-f]{8}-[\da-f]{4}-7/i.test(id)
      if (old && (old.seen.has(turn) || (ordered(turn) && ordered(old.turn) && turn < old.turn)))
        return
      old?.controller.abort()
      const seen = old?.seen ?? new Set()
      seen.add(turn)
      if (seen.size > 64) seen.delete(seen.values().next().value)
      latest.set(thread, { turn, rootId, seen, controller: new AbortController() })
      invalidate(thread)
    }
    const state = latest.get(thread)
    if (
      state.rootId !== rootId ||
      state.stopped ||
      state.controller.signal.aborted ||
      (!stop && state.prompted)
    )
      return
    received?.(rootId, stop)
    if (!stop) {
      state.prompted = true
      return
    }
    state.stopped = true
    const { style, predict, url, model } = settings
    const result = await makeResult(
      { project, style, predict, url, model },
      project.share ? text : '',
      state.controller.signal,
    )
    if (latest.get(thread) !== state || state.controller.signal.aborted) return
    const base = path.basename(project.path)
    const same = settings.projects.filter((p) => path.basename(p.path) === base)
    const name =
      (same.length > 1 ? path.basename(path.dirname(project.path)) + '/' : '') +
      (base || project.path)
    enqueue({
      result,
      thread,
      rootId,
      multi: settings.projects.length > 1,
      target: name + ' · ' + thread.slice(-8),
      fullTarget: project.path + ' · ' + thread,
    })
  }
  function action(name, revision) {
    if (!shown || !current || revision !== rev || !available(page).includes(name)) return
    const c = current
    c.copied = undefined
    if (name === 'source') c.expanded = !c.expanded
    else {
      c.expanded = false
      if (name === 'close') current = queue.shift()
      if (name === 'copy') c.copied = copy(page.text) ? '已复制' : '复制失败'
      if (name === 'cancel') c.stage = undefined
      if (name === 'adopt') c.stage = 'saved'
      if (name === 'next') c.choice = true
      if (name === 'back') {
        c.choice = false
        c.manual = true
      }
    }
    paint()
  }
  function clear(affected = () => true) {
    for (const s of latest.values()) if (affected(s.rootId)) s.controller.abort()
    queue = queue.filter((q) => !affected(q.rootId))
    if (current && affected(current.rootId)) current = queue.shift()
    paint()
  }
  return {
    event,
    action,
    clear,
    paint,
    visible(value) {
      shown = value
      paint()
    },
    replay(sample, options = config()) {
      const result = demo(options, sample)
      enqueue({
        result,
        demo: true,
        target: 'CatIdle · 示例 01',
        fullTarget: 'CatIdle · 高 DPI 拖动验证 · 示例 01',
      })
      return result.mode
    },
  }
}
module.exports = { notices, available }
