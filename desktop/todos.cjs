const { randomUUID } = require('node:crypto')
const { localStore, problem } = require('./store.cjs')
const limit = 200
const uuid = (s) => typeof s === 'string' && /^[a-f0-9-]{36}$/i.test(s)
const time = (n) => Number.isSafeInteger(n) && Number.isFinite(new Date(n).getTime())
function day(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false
  const result = new Date(value + 'T00:00:00.000Z')
  return !isNaN(result) && result.toISOString().slice(0, 10) === value
}
function parseReminder(date, hhmm) {
  if (!day(date) || typeof hhmm !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm))
    throw problem('提醒需要完整日期和本地时间。')
  const [y, m, d] = date.split('-').map(Number)
  const [hour, minute] = hhmm.split(':').map(Number)
  const exact = (t) =>
    t.getFullYear() === y &&
    t.getMonth() === m - 1 &&
    t.getDate() === d &&
    t.getHours() === hour &&
    t.getMinutes() === minute
  const when = new Date(y, m - 1, d, hour, minute)
  if (!exact(when)) throw problem('这个本地时间不存在，请改用其他时刻。')
  const offset = new Date(+when + 86400000).getTimezoneOffset() - when.getTimezoneOffset()
  if (offset > 0 && exact(new Date(+when + offset * 60000)))
    throw problem('这个本地时间有两个可能时刻，请避开时钟回拨。')
  return +when
}
function validText(value) {
  return (
    typeof value === 'string' &&
    value.trim() &&
    Array.from(value).length <= limit &&
    !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)
  )
}
function validate(data) {
  if (data?.version !== 1 || !Array.isArray(data.items)) throw Error('Invalid todos')
  const ids = new Set()
  for (const { id, revision, text, important, done, date, createdAt, reminder: r } of data.items) {
    if (
      !uuid(id) ||
      ids.has(id) ||
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      !validText(text) ||
      typeof important !== 'boolean' ||
      typeof done !== 'boolean' ||
      (date !== null && !day(date)) ||
      !time(createdAt)
    )
      throw Error('Invalid todo')
    ids.add(id)
    if (r === null) continue
    if (
      done ||
      !date ||
      !uuid(r.id) ||
      ids.has(r.id) ||
      !time(r.at) ||
      (r.shownAt !== null && (!time(r.shownAt) || r.shownAt < r.at))
    )
      throw Error('Invalid reminder')
    ids.add(r.id)
  }
}
const sorted = (a, b) =>
  Number(a.done) - Number(b.done) ||
  (a.date || 'z').localeCompare(b.date || 'z') ||
  (a.reminder?.at ?? Infinity) - (b.reminder?.at ?? Infinity) ||
  a.createdAt - b.createdAt
const pending = (item) => !item.done && item.reminder && item.reminder.shownAt === null
const dueAt = (items, now) => items.filter((t) => pending(t) && t.reminder.at <= now).sort(sorted)
function todoStore(dir, { now = Date.now, write } = {}) {
  const db = localStore(dir, 'todos.json', { version: 1, items: [] }, validate, write)
  const all = () => db.get().items
  function find({ id, revision }) {
    const item = all().find((v) => v.id === id)
    if (!item || item.revision !== revision) throw problem('这条便签已更新，请重新打开再试。')
    return item
  }
  function update(before, next) {
    const items = before
      ? all()
          .map((v) => (v === before ? next : v))
          .filter(Boolean)
      : [...all(), next]
    db.commit({ version: 1, items })
    return structuredClone(next)
  }
  function save(form) {
    const old = form.id === undefined ? null : find(form)
    if (!validText(form.text)) throw problem('请写一行 1～200 字的便签。')
    if (typeof form.important !== 'boolean' || typeof form.time !== 'string')
      throw problem('请检查重要程度和提醒时间。')
    const date = form.date === '' ? null : form.date
    if (date !== null && !day(date)) throw problem('请填写有效的年月日。')
    let reminder = null
    if (form.keep === true && old?.reminder && date === old.date) reminder = old.reminder
    else if (form.time) {
      if (old?.done) throw problem('请先恢复这条便签，再设置提醒。')
      const at = parseReminder(date, form.time)
      if (old?.reminder?.at === at) reminder = old.reminder
      else {
        if (at <= now()) throw problem('提醒时间已经过去，请选择未来的时刻。')
        reminder = { id: randomUUID(), at, shownAt: null }
      }
    }
    return update(old, {
      id: old?.id ?? randomUUID(),
      revision: (old?.revision ?? 0) + 1,
      text: form.text.trim(),
      important: form.important,
      date,
      createdAt: old?.createdAt ?? now(),
      done: old?.done ?? false,
      reminder,
    })
  }
  const refs = (items) =>
    items.map(({ id, revision, reminder }) => ({ id, revision, reminderId: reminder.id }))
  function matches(list) {
    return (
      list.length > 0 &&
      list.every((ref) =>
        all().some(
          (v) =>
            v.id === ref.id &&
            v.revision === ref.revision &&
            !v.done &&
            v.reminder?.id === ref.reminderId &&
            v.reminder.at <= now(),
        ),
      )
    )
  }
  function mark(list) {
    if (!matches(list)) return false
    const ids = new Set(list.map((ref) => ref.reminderId))
    const at = now()
    if (dueAt(all(), at).filter((v) => ids.has(v.reminder.id)).length !== list.length) return false
    db.commit({
      version: 1,
      items: all().map((v) =>
        ids.has(v.reminder?.id) ? { ...v, reminder: { ...v.reminder, shownAt: at } } : v,
      ),
    })
    return true
  }
  return {
    view: () => ({ ...db.status(), items: structuredClone(all()).sort(sorted), limit, now: now() }),
    save,
    refs,
    mark,
    matches,
    reload: db.reload,
    toggle(ref) {
      const old = find(ref)
      return update(old, { ...old, done: !old.done, revision: old.revision + 1, reminder: null })
    },
    remove(ref) {
      return update(find(ref), null)
    },
  }
}
module.exports = { todoStore, parseReminder, dueAt, pending }
