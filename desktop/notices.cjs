const path = require('node:path')
const { demo } = require('./generate.cjs')

function split(text, limit = 46) {
  const pages = []
  const chars = Array.from(text)
  while (chars.length > limit) {
    let cut = limit
    while (cut > limit / 2 && !/[。！？；，、.!? ]/.test(chars[cut - 1])) cut--
    pages.push(chars.splice(0, cut <= limit / 2 ? limit : cut).join(''))
  }
  return [...pages, chars.join('')]
}
function pagesFor(result) {
  const pages = []
  const add = (title, text) => {
    if (text) for (const line of split(text)) pages.push({ title, text: line })
  }
  add('进展', result.summary)
  add('猫猫', result.speech)
  if (Math.random() < 0.5) add('提醒', result.reminder)
  result.suggestions.forEach((text, i) =>
    pages.push({ title: '猫猫建议你', text, choice: i + 1, count: result.suggestions.length }),
  )
  return pages
}

// The main process owns the displayed revision. Buttons never supply text or destinations.
function notices({ render, copy, makeResult, config, onPrompt }) {
  let current,
    queue = [],
    rev = 0,
    timer,
    shown = true,
    auto = true
  const latest = new Map()
  function paint() {
    clearTimeout(timer)
    rev++
    if (!current) {
      render(null)
      return
    }
    const { pages, index, stage, target, demo, copied } = current
    const page = pages[index]
    render({ ...page, index, total: pages.length, stage, target, demo, copied, auto, rev })
    if (!shown || stage === 'saved' || stage === 'expired') return
    const next = auto && !stage && !page.choice && index < pages.length - 1
    const delay = next
      ? Math.max(3400, Array.from(page.text).length * 175)
      : stage === 'done'
        ? 5000
        : auto && !page.choice
          ? Math.max(6500, page.text.length * 175)
          : 45000
    timer = setTimeout(() => action(next ? 'next' : 'close', rev), delay)
    timer.unref?.()
  }
  function enqueue(result, target, thread) {
    const entry = { pages: pagesFor(result), target, thread, demo: !thread, index: 0 }
    if (!current) current = entry
    else if (!thread && !current.stage) current = entry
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
    if (current.stage === 'saved' || current.stage === 'expired') current.stage = 'expired'
    else current = queue.shift()
    paint()
  }
  async function event({ thread, turn, stop, text }) {
    const old = latest.get(thread)
    if (old?.turn !== turn) {
      // Current Codex uses time-ordered UUIDv7. Remember opaque IDs already seen as well.
      const ordered = (id) => /^[\da-f]{8}-[\da-f]{4}-7/i.test(id)
      if (old && (old.seen.has(turn) || (ordered(turn) && ordered(old.turn) && turn < old.turn)))
        return
      old?.controller.abort()
      const seen = old?.seen ?? new Set()
      seen.add(turn)
      if (seen.size > 64) seen.delete(seen.values().next().value)
      latest.set(thread, { turn, seen, controller: new AbortController() })
      invalidate(thread)
      if (!stop) onPrompt?.()
    }
    const state = latest.get(thread)
    if (!stop || state.stopped) return
    state.stopped = true
    const settings = config()
    const result = await makeResult(settings, text, state.controller.signal)
    if (latest.get(thread) !== state) return
    enqueue(result, path.basename(settings.project.path) + ' · ' + thread.slice(-8), thread)
  }
  function action(name, revision) {
    if (!shown || !current || revision !== rev) return
    const c = current,
      page = c.pages[c.index]
    if (name === 'close') current = queue.shift()
    else if (name === 'copy' && page.choice) {
      c.copied = copy(page.text) ? '已复制' : '复制失败'
    } else if (name === 'cancel' && c.stage === 'saved') c.stage = undefined
    else if (name === 'confirm' && c.demo && c.stage === 'saved') c.stage = 'done'
    else if (c.stage) return
    else if (name === 'adopt' && page.choice) c.stage = 'saved'
    else if (name === 'next' && c.index + 1 < c.pages.length) c.index++
    else if (name === 'back' && c.index > 0) c.index--
    else if (name === 'auto') auto = !auto
    else return
    if (name !== 'copy') c.copied = undefined
    paint()
  }
  function clear() {
    for (const s of latest.values()) s.controller.abort()
    latest.clear()
    queue = []
    current = null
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
    replay() {
      enqueue(demo(config()), 'CatIdle · 拖动优化')
    },
  }
}
module.exports = { notices, split }
