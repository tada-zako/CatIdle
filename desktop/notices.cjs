const path = require('node:path')
const { demo } = require('./generate.cjs')

// Conservative three-line layout for the 236 DIP window. Preserve every code point.
function split(text) {
  const chars = Array.from(text),
    pages = []
  while (chars.length) {
    let width = 0,
      stop = 0,
      i = 0
    for (; i < chars.length; i++) {
      width += /[a-z0-9 .,:]/.test(chars[i]) ? 0.64 : 1
      if (width > 34) break
      if (width >= 14 && /[，。？！、：；,.!?;\s]/.test(chars[i])) stop = i + 1
    }
    pages.push(chars.splice(0, i === chars.length ? i : stop || i).join(''))
  }
  return pages
}
function available(p) {
  if (!p) return []
  if (p.expanded || p.stage === 'expired') return ['close', 'source']
  if (p.stage === 'saved') return ['copy', 'cancel', 'close', 'source']
  if (p.kind === 'choice') return ['back', 'copy', 'adopt', 'close', 'source']
  return [
    'close',
    ...(p.canNext ? ['next'] : []),
    ...(p.canBack ? ['back'] : []),
    ...(p.hasChoice ? ['jump'] : []),
    ...(p.canSkip ? ['last'] : []),
    ...(p.multi ? ['source'] : []),
  ]
}
function notices({ render, copy, makeResult, config, received, history }) {
  let current,
    queue = [],
    rev = 0,
    timer,
    shown = true,
    page
  const latest = new Map()
  function schedule() {
    clearTimeout(timer)
    if (!shown || !page || current.hover || page.stage || page.expanded || current.manual) return
    const advance = config().auto && page.kind === 'line'
    const delay = advance
      ? Math.max(2600, Math.min(8000, 1400 + 150 * Array.from(page.text).length))
      : 45000
    const version = page.rev
    timer = setTimeout(() => action(advance && page.canNext ? 'next' : 'close', version), delay)
    timer.unref?.()
  }
  function paint() {
    clearTimeout(timer)
    rev++
    if (!current) {
      page = null
      render(null)
      return
    }
    const {
      result,
      choice,
      stage,
      target,
      fullTarget,
      thread,
      copied,
      expanded,
      multi,
      pages,
      index,
      played,
    } = current
    const { text, beatIndex } = pages[index]
    const cue = result.beats[beatIndex].cue
    const hasChoice = !!result.suggestions.length
    const playCue = shown && !choice && !expanded && !played.has(beatIndex)
    if (playCue) played.add(beatIndex)
    page = {
      rev,
      kind: choice ? 'choice' : 'line',
      text: choice ? result.suggestions[0] : text,
      beatIndex,
      beatCount: result.beats.length,
      playCue,
      cue,
      hasChoice,
      more: index + 1 < pages.length,
      canNext: !choice && (index + 1 < pages.length || hasChoice),
      canBack: choice || index > 0,
      canSkip: !choice && beatIndex + 1 < result.beats.length && queue.length > 0,
      stage,
      target,
      fullTarget,
      expanded,
      multi,
      demo: !thread && !current.greeting,
      copied,
    }
    render(page)
    schedule()
  }
  function enqueue(entry) {
    if (entry.result.mode === 'quiet') return
    entry.pages = entry.result.beats.flatMap(({ text }, beatIndex) =>
      split(text).map((text) => ({ text, beatIndex })),
    )
    entry.index = 0
    entry.played = new Set()
    if (!current || current.greeting || (!entry.thread && current.demo && !current.stage))
      current = entry
    else {
      queue.push(entry)
      queue = queue.slice(-8)
      if (queue.length === 1 && page.beatIndex + 1 < page.beatCount) paint()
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
    const { style, predict, url, model, detail } = settings
    let record
    try {
      record = history?.begin({ thread, turn, project, url, model })
    } catch {}
    const result = await makeResult(
      { project, style, predict, url, model, detail },
      project.share ? text : '',
      state.controller.signal,
      record,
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
    if (!shown || !current || revision !== rev) return
    if (name === 'enter' || name === 'leave') {
      current.hover = name === 'enter'
      schedule()
      return
    }
    if (!available(page).includes(name)) return
    const c = current
    c.copied = undefined
    if (name === 'source') c.expanded = !c.expanded
    else {
      c.expanded = false
      if (name === 'close') current = queue.shift()
      if (name === 'copy') {
        if (c.copying) return
        c.copying = true
        const finish = (ok) => {
          c.copying = false
          if (current === c && rev === revision) {
            c.copied = ok ? '已复制' : '复制失败'
            paint()
          }
        }
        try {
          return Promise.resolve(copy(page.text)).then(finish, () => finish(false))
        } catch {
          return finish(false)
        }
      }
      if (name === 'cancel') c.stage = undefined
      if (name === 'adopt') c.stage = 'saved'
      if (name === 'jump') c.choice = true
      if (name === 'last')
        c.index = c.pages.findIndex((p) => p.beatIndex === c.result.beats.length - 1)
      if (name === 'next') {
        if (page.more) c.index++
        else c.choice = true
      }
      if (name === 'back') {
        if (!c.choice) c.index--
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
      if (current) current.hover = false
      shown = value
      paint()
    },
    greet() {
      if (current || !shown || queue.length || [...latest.values()].some((s) => !s.stopped)) return
      enqueue({ result: demo(config(), 'hello'), greeting: true })
    },
    replay(sample, options = config()) {
      const result = demo(options, sample)
      enqueue({
        result,
        demo: true,
        target: 'CatIdle · 示例 01',
        fullTarget:
          sample === 'story'
            ? 'CatIdle · 开发小故事 · 示例 01'
            : 'CatIdle · 高 DPI 拖动验证 · 示例 01',
      })
      return result.mode
    },
  }
}
module.exports = { notices, available, split }
