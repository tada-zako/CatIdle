const { randomUUID } = require('node:crypto')
const { dueAt, pending } = require('./todos.cjs')
const text = (value, cue = 'none') => ({
  mode: 'bubble',
  beats: [{ text: value, cue }],
  suggestions: [],
})
function describe(items) {
  const important = items.filter((v) => v.important).length
  const time = new Date(items[0].reminder.at).toLocaleString('zh-CN', {
    hour12: false,
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  return items.length === 1
    ? (important ? '★ ' : '') + time + ' · ' + items[0].text
    : items.length + ' 条便签到期' + (important ? '，其中 ' + important + ' 条重要' : '') + '。'
}
// 只维护一个到点计时器，待显示资格来自便签本身，不依赖普通通知队列
function reminders({
  store,
  deck,
  daily,
  ready = () => true,
  open = () => {},
  completed = () => {},
  changed = () => {},
  schedule = setTimeout,
  unschedule = clearTimeout,
}) {
  let timer,
    batch,
    version = 0,
    paused = true
  const attempted = new Set()
  function release() {
    if (!batch) return
    const { id } = batch
    batch = null
    daily.cancel((e) => e.id === id)
    deck.withdraw(id)
  }
  function confirm(refs) {
    try {
      const marked = store.mark(refs)
      if (marked) changed()
      return marked
    } catch {
      changed()
      return false
    }
  }
  function launch(items) {
    const job = { id: randomUUID(), refs: store.refs(items) }
    batch = job
    const id = job.id
    const valid = () => batch === job && store.matches(job.refs)
    const local = text('到时间啦！', 'peek')
    const decorate = (result) =>
      text(result.beats[0].text + ' ' + describe(items), result.beats[0].cue)
    const onShown = () => {
      if (valid() && !job.displayed) {
        job.displayed = true
        job.saved = confirm(job.refs)
      }
    }
    const onClose = () => {
      if (job !== batch) return
      batch = null
      queueMicrotask(check)
    }
    const onAction = (name) => {
      if (name === 'list') {
        open()
        return true
      }
      if (!valid()) return true
      if (name === 'complete' && items.length === 1) {
        try {
          store.toggle(job.refs[0])
          completed()
          changed()
        } catch {
          open()
          return false
        }
      } else if (!job.saved) {
        job.displayed = true
        job.saved = confirm(job.refs)
        if (!job.saved) {
          open()
          return false
        }
      }
      return true
    }
    const options = { valid, decorate, onShown, onAction, onClose }
    const already = items.every((v) => attempted.has(v.reminder.id))
    for (const v of items) attempted.add(v.reminder.id)
    if (already) {
      deck.offer({
        id,
        kind: 'reminder',
        result: decorate(local),
        single: items.length === 1,
        ...options,
      })
      return
    }
    const fields = items.map(({ text, important, reminder }) => ({
      at: reminder.at,
      text,
      important,
    }))
    daily.dispatch({ source: 'reminder', id, items: fields }, local, options)
  }
  function check() {
    if (paused) return
    unschedule(timer)
    const v = ++version
    const { items, now } = store.view()
    const due = dueAt(items, now)
    const keep = new Set(items.filter(pending).map((v) => v.reminder.id))
    for (const id of attempted) if (!keep.has(id)) attempted.delete(id)
    if (
      batch &&
      (!store.matches(batch.refs) ||
        (!batch.displayed && batch.refs.some((r) => !keep.has(r.reminderId))))
    )
      release()
    if (!batch && due.length && ready()) launch(due)
    if (v !== version || paused) return
    let ms = 60000
    for (const item of items)
      if (pending(item) && item.reminder.at > now) ms = Math.min(ms, item.reminder.at - now)
    timer = schedule(() => {
      if (v !== version || paused) return
      check()
      changed()
    }, ms)
    timer?.unref?.()
  }
  function suspend() {
    paused = true
    version++
    unschedule(timer)
  }
  return {
    check,
    suspend,
    resume() {
      paused = false
      check()
    },
    acknowledge(refs) {
      const ok = refs.length > 0 && confirm(refs)
      if (ok && batch && batch.refs.every((r) => refs.some((a) => a.reminderId === r.reminderId)))
        release()
      check()
      return ok
    },
    dispose() {
      suspend()
      release()
      attempted.clear()
    },
  }
}
module.exports = { reminders, describe }
