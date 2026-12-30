const { randomUUID } = require('node:crypto')
const { clean } = require('./privacy.cjs')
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
  if (p.origin === 'reminder')
    return [
      'close',
      'list',
      ...(p.single ? ['complete'] : []),
      ...(p.more ? ['next'] : []),
      ...(p.canBack ? ['back'] : []),
    ]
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
function notices({
  render,
  copy,
  makeResult,
  config,
  received,
  history,
  memory,
  questionOptions,
  markers = () => {},
  voice = {},
  canShow = () => true,
}) {
  const offers = new Map()
  const low = (entry) => ['idle', 'greeting'].includes(entry?.kind)
  let held
  function badges() {
    markers([...offers.values()].map(({ id, kind }) => ({ id, kind })))
  }
  function end(entry) {
    if (!entry) return
    if (!entry.displayed) entry.record?.('expired')
    if (entry.played.size) voice.onCancel?.(entry.id)
    entry.onClose?.()
  }
  function prepare(entry) {
    const pages = entry.result.beats.flatMap(({ text }, beatIndex) =>
      split(text).map((text) => ({ text, beatIndex })),
    )
    return { id: randomUUID(), ...entry, pages, index: 0, played: new Set() }
  }
  function take(kind) {
    const item = offers.get(kind)
    if (!item) return
    if (item.valid && !item.valid()) {
      offers.delete(kind)
      badges()
      end(item)
      return
    }
    if (item.pending) return
    offers.delete(kind)
    badges()
    return item
  }
  function choose() {
    if (!shown || !canShow()) return
    if (held) {
      const prior = held
      held = null
      return prior
    }
    const due = take('reminder')
    if (due || offers.has('reminder')) return due
    return take('quota') ?? queue.shift()
  }
  function resume() {
    if (!shown || !canShow()) return
    if (current && low(current) && offers.size) {
      end(current)
      current = null
    }
    if (!current && (queue.length || held || offers.size || page)) {
      current = choose()
      paint()
    }
  }
  function offer(entry) {
    if (!['quota', 'reminder'].includes(entry.kind) || !entry.id) return
    if (current?.id === entry.id) return
    const old = offers.get(entry.kind)
    if (old && old.id !== entry.id) end(old)
    offers.set(entry.kind, prepare(entry))
    badges()
    resume()
  }
  function openMarker(id) {
    let item = offers.get('reminder')
    if (!item || item.id !== id || !shown || !canShow() || held || current?.kind === 'reminder')
      return
    if (item.pending) {
      item.flush?.()
      item = offers.get('reminder')
      if (!item || item.id !== id) return
    }
    item = take('reminder')
    if (!item) return
    if (current) {
      current.hover = false
      held = current
    }
    current = item
    paint()
  }
  function withdraw(id) {
    for (const [kind, entry] of offers)
      if (entry.id === id) {
        offers.delete(kind)
        badges()
        end(entry)
      }
    if (held?.id === id) {
      end(held)
      held = null
    }
    if (current?.id === id) {
      end(current)
      current = choose()
      paint()
    } else resume()
  }
  let current,
    queue = [],
    rev = 0,
    timer,
    shown = true,
    page
  const latest = new Map()
  const questions = require('./questions.cjs').questions(questionOptions)
  function schedule() {
    clearTimeout(timer)
    if (
      !shown ||
      !page ||
      current.kind === 'reminder' ||
      current.hover ||
      page.stage ||
      page.expanded ||
      current.manual
    )
      return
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
    if (playCue) {
      played.add(beatIndex)
      if (!['reminder', 'quota'].includes(current.kind))
        voice.onBeat?.({
          noticeId: current.id,
          index: beatIndex,
          text: clean(result.beats[beatIndex].text),
          cue,
        })
    }
    page = {
      rev,
      id: current.id,
      origin: current.kind,
      single: !!current.single,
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
      demo: current.kind === 'demo',
      copied,
    }
    render(page)
    schedule()
  }
  function enqueue(input) {
    if (input.result.mode === 'quiet') return
    const entry = prepare(input)
    if (low(entry) && !idle()) return end(entry)
    const interaction = entry.kind === 'interaction'
    if (interaction) {
      queue = queue.filter((e) => {
        if (e.kind !== 'interaction') return true
        end(e)
        return false
      })
    }
    if (
      low(current) ||
      (current?.kind === 'interaction' && interaction) ||
      (entry.kind === 'demo' && current?.kind === 'demo' && !current.stage)
    ) {
      end(current)
      current = null
    }
    if (!current && shown && (canShow() || entry.kind === 'demo') && !offers.size) {
      current = entry
      paint()
      return
    }
    queue.push(entry)
    if (queue.length > 8) end(queue.shift())
    if (queue.length === 1 && page && page.beatIndex + 1 < page.beatCount) paint()
  }
  function idle() {
    return (
      shown &&
      canShow() &&
      !current &&
      !queue.length &&
      !offers.size &&
      ![...latest.values()].some((s) => s.generating)
    )
  }
  function remove(match, expire = false) {
    queue = queue.filter((e) => {
      if (!match(e)) return true
      end(e)
      return false
    })
    if (held && match(held)) {
      end(held)
      held = null
    }
    if (!current || !match(current)) return
    end(current)
    if (expire && current.stage) current.stage = 'expired'
    else current = choose()
    paint()
  }
  function invalidate(thread) {
    remove((e) => e.thread === thread, true)
  }
  async function event({ rootId, thread, turn, stop, text, prompt, promptTruncated, truncated }) {
    if (!rootId || !thread || !turn || typeof stop !== 'boolean') return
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
      (state.stopped && (stop || !questions.waiting(state))) ||
      state.controller.signal.aborted ||
      (!stop && state.prompted)
    )
      return
    if (!state.stopped) received?.(rootId, stop)
    if (!stop) {
      state.prompted = true
      questions.submit(
        state,
        project.share && project.prompt && typeof prompt === 'string' && prompt.trim()
          ? { question: prompt, questionTruncated: !!promptTruncated }
          : undefined,
      )
      return
    }
    state.stopped = true
    const { persona, predict, url, model, detail } = settings
    let record
    try {
      record = history?.begin({ thread, turn, project, url, model })
    } catch {}
    state.generating = true
    const pending = questions.take(state, !!(project.share && project.prompt && text?.trim()))
    const answer = pending instanceof Promise ? await pending : pending
    const latestSettings = config()
    const live = latestSettings.projects.find((p) => p.id === rootId)
    if (
      state.controller.signal.aborted ||
      latest.get(thread) !== state ||
      !live?.enabled ||
      live.share !== project.share ||
      latestSettings.url !== url ||
      latestSettings.model !== model
    ) {
      state.generating = false
      record?.('cancelled', 'superseded')
      return
    }
    const question = live.prompt && live.share ? answer?.question : undefined
    const context = project.share
      ? memory?.snapshot({ source: 'codex', rootId, question })
      : undefined
    state.ticket = context?.ticket
    const result = await makeResult(
      {
        project,
        persona,
        predict,
        url,
        model,
        detail,
        context,
        question,
        questionTruncated: answer?.questionTruncated,
        truncated,
      },
      project.share ? text : '',
      state.controller.signal,
      record,
    )
    state.generating = false
    if (latest.get(thread) !== state || state.controller.signal.aborted) return record?.('expired')
    if (state.ticket) {
      if (!memory.valid(state.ticket)) return record?.('expired')
      memory.commit(state.ticket, result)
      state.ticket = null
    }
    const base = path.basename(project.path)
    const same = settings.projects.filter((p) => path.basename(p.path) === base)
    const name =
      (same.length > 1 ? path.basename(path.dirname(project.path)) + '/' : '') +
      (base || project.path)
    enqueue({
      kind: 'agent',
      record,
      result,
      thread,
      rootId,
      multi: settings.projects.length > 1,
      target: name + ' · ' + thread.slice(-8),
      fullTarget: project.path + ' · ' + thread,
    })
  }
  function action(name, revision, id = current?.id) {
    if (!shown || !current || revision !== rev || id !== current.id) return
    if (name === 'shown') {
      if (current.displayed) return
      if (current.valid && !current.valid()) return withdraw(current.id)
      current.displayed = true
      current.record?.('displayed')
      current.onShown?.()
      return
    }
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
      if (['close', 'list', 'complete'].includes(name)) {
        if (c.onAction?.(name) === false) return
        if (current !== c) return
        end(c)
        current = choose()
      }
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
  function clear(affected) {
    for (const s of latest.values()) if (!affected || affected(s.rootId)) s.controller.abort()
    if (affected) return remove((e) => e.kind === 'agent' && affected(e.rootId))
    for (const item of offers.values()) end(item)
    offers.clear()
    badges()
    remove(() => true)
    if (!current) paint()
  }
  return {
    event,
    action,
    clear,
    paint,
    offer,
    withdraw,
    openMarker,
    revoke() {
      for (const s of latest.values())
        if (s.generating && s.ticket && !memory.valid(s.ticket)) s.controller.abort()
    },
    resume,
    idle,
    enqueue,
    remove,
    visible(value) {
      if (current) {
        current.hover = false
        if (!value) voice.onCancel?.(current.id)
      }
      shown = value
      if (value && !current) current = choose()
      paint()
    },
    replay(sample, options = config()) {
      const result = demo(options, sample)
      enqueue({
        result,
        kind: 'demo',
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
