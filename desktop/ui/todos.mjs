import { dateKey, relativeDay, mountSchedule } from './schedule.mjs'

const api = window.todos
const $ = (id) => document.getElementById(id)
const still = matchMedia('(prefers-reduced-motion: reduce)')
const schedule = mountSchedule($('schedule'), modified)
const ref = ({ id, revision }) => ({ id, revision })
const el = (tag, text, cls) => {
  const node = document.createElement(tag)
  node.textContent = text
  if (cls) node.className = cls
  return node
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS(svg.namespaceURI, 'use')
  use.setAttribute('href', '#' + name)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.append(use)
  return svg
}
function button(label, click, cls, symbol) {
  const b = el('button', symbol ? '' : label, cls)
  if (symbol) {
    b.append(icon(symbol))
    b.title = label
    b.setAttribute('aria-label', label)
  }
  b.onclick = click
  return b
}
let data, editing, original, confirmId, snooze
let dirty = false,
  busy = false,
  composing = false,
  important = false,
  seq = 0

function hint(text, error = false) {
  $('status').textContent = text
  $('status').classList.toggle('error', error)
}
function localSchedule(item) {
  if (!item?.reminder) return { date: item?.date || '', time: '' }
  const local = new Date(item.reminder.at)
  const time = [local.getHours(), local.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return { date: dateKey(local), time }
}
function stamp({ date, time }) {
  const day =
    date === relativeDay(0, data.now) ? '今天' : date === relativeDay(1, data.now) ? '明天' : date
  return time ? day + ' ' + time : day
}
function keepReminder({ date, time }) {
  return !!editing?.reminder && date === original.date && time === original.time
}
function preview() {
  const n = Array.from($('title').value).length
  $('counter').hidden = n <= data.limit - 20
  $('counter').textContent = n + ' / ' + data.limit
  $('counter').classList.toggle('error', n > data.limit)
  $('save').disabled = busy || data.invalid || n > data.limit || !$('title').value.trim()
  $('cancel').hidden = !dirty && !editing
  $('important').setAttribute('aria-pressed', important)
  const value = schedule.get()
  const shown = keepReminder(value) && editing.reminder.shownAt !== null
  const prefix = !value.date ? '' : !value.time ? '日期 ' : shown ? '已提醒 ' : '提醒 '
  const label = prefix + stamp(value)
  $('stamp').textContent = label
  $('stamp').toggleAttribute('data-alarm', !!value.time)
  $('schedule').classList.toggle('set', !!value.date)
  $('schedule').toggleAttribute('data-alarm', !!value.time)
  $('schedule').title = label || '日期与提醒'
  $('schedule').setAttribute('aria-label', '日期与提醒 ' + label)
  return n
}
function draft(item) {
  editing = item
  dirty = false
  important = !!item?.important
  $('title').value = item?.text ?? ''
  original = localSchedule(item)
  schedule.set(original, !!item?.done)
  $('editor').setAttribute('aria-label', item ? '编辑便签' : '新建便签')
  $('save').title = item ? '保存便签' : '添加便签'
  $('save').setAttribute('aria-label', $('save').title)
  $('save')
    .querySelector('use')
    .setAttribute('href', item ? '#tick' : '#plus')
  preview()
}
function modified() {
  if (!data) return
  if (editing && !dirty) {
    // 不重建列表或表单，保留输入法组词与光标位置
    for (const button of document.querySelectorAll('li[data-id="' + editing.id + '"] button'))
      button.disabled = true
  }
  dirty = true
  const length = preview()
  if (data.error) hint(data.error, true)
  else if (length > data.limit) hint('请写一行 1～200 字的便签。', true)
  else hint(editing ? '正在编辑 · 尚未保存' : '')
}
function edit(item) {
  if (busy) return
  if (dirty) return hint('请先保存或取消正在编辑的便签。', true)
  draft(item)
  $('title').focus()
  $('title').select()
  hint(item.done ? '编辑已完成便签' : '正在编辑')
}
function row(item) {
  const li = el('li', '')
  li.dataset.id = item.id
  const check = button(item.done ? '恢复' : '完成', () => run('toggle', ref(item)), 'check', 'tick')
  check.setAttribute('role', 'checkbox')
  check.setAttribute('aria-checked', item.done)
  check.setAttribute('aria-label', check.title + ' ' + item.text)
  const body = el('div', '', 'body')
  body.append(el('span', item.text, 'caption'))
  const r = item.reminder
  if (r) {
    const prefix = r.shownAt !== null ? '已提醒 · ' : r.at <= data.now ? '已到期 · ' : ''
    const label = el('small', prefix + stamp(localSchedule(item)), 'reminder')
    label.prepend(icon('bell'))
    body.append(label)
  } else if (item.date) body.append(el('small', stamp(localSchedule(item))))
  li.append(check, body)
  if (item.id === confirmId) {
    li.className = 'confirm'
    li.append(
      button('确定删除', () => run('remove', ref(item)), 'danger'),
      button(
        '取消',
        () => {
          confirmId = null
          render()
        },
        'dismiss',
      ),
    )
  } else {
    const pin = button(
      '标为重要',
      () =>
        run('pin', {
          ...ref(item),
          text: item.text,
          date: item.date || '',
          time: '',
          keep: true,
          important: !item.important,
        }),
      'pin',
      'flag',
    )
    pin.setAttribute('aria-pressed', item.important)
    li.append(
      button('编辑', () => edit(item), 'edit', 'pencil'),
      button(
        '删除',
        () => {
          confirmId = item.id
          render()
        },
        'danger',
        'trash',
      ),
      pin,
    )
  }
  if (data.invalid || (editing?.id === item.id && dirty))
    li.querySelectorAll('button').forEach((b) => (b.disabled = true))
  return li
}

const dueNow = (item) =>
  !item.done && item.reminder && item.reminder.at <= data.now && item.reminder.shownAt === null
function dueButton() {
  const n = data.items.filter(dueNow).length
  $('due').hidden = !n
  $('due').textContent = n + ' 条到期 · ' + ($('pendingList').hidden ? '查看' : '知道了')
}
function showDue() {
  const first = data.items.find(dueNow)
  if (first)
    $('active')
      .querySelector('li[data-id="' + first.id + '"]')
      ?.scrollIntoView({ block: 'nearest' })
}
function selectList(done) {
  for (const [name, selected] of [
    ['pending', !done],
    ['done', done],
  ]) {
    const tab = $(name + 'Tab')
    tab.setAttribute('aria-selected', selected)
    tab.tabIndex = selected ? 0 : -1
    $(name + 'List').hidden = !selected
  }
  for (const li of $('active').querySelectorAll('.completed')) li.remove()
  $('empty').hidden = !!$('active').childElementCount
  if (data) dueButton()
  if (confirmId) {
    confirmId = null
    render()
  }
}
$('pendingTab').onclick = () => selectList(false)
$('doneTab').onclick = () => selectList(true)
document.querySelector('.note-tabs').onkeydown = (event) => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const done = event.key === 'End' || (event.key !== 'Home' && event.target === $('pendingTab'))
  selectList(done)
  $(done ? 'doneTab' : 'pendingTab').focus()
}
function count(id, n) {
  const value = $(id)
  if (value.textContent === String(n)) return
  if (value.textContent && !still.matches)
    value.animate([{ scale: 0.84 }, { scale: 1.11 }, { scale: 1 }], { duration: 240 })
  value.textContent = n
}

// 只对确认落盘的完成动作演出，连续勾选时各行独立收起
function fold(id) {
  const li = $('active').querySelector('li[data-id="' + id + '"]')
  if (!li || $('pendingList').hidden || still.matches || $('active').querySelector('.confirm'))
    return false
  const check = li.querySelector('.check')
  if (li.contains(document.activeElement)) {
    const buttons = [...$('active').querySelectorAll('.check:enabled')]
    const i = buttons.indexOf(check)
    ;(buttons[i + 1] || buttons[i - 1] || $('pendingTab')).focus()
  }
  const cat = document.querySelector('.sleeping')
  clearTimeout(snooze)
  cat.classList.add('peek')
  snooze = setTimeout(() => cat.classList.remove('peek'), 1350)
  li.classList.add('completed')
  li.inert = true
  check.disabled = true
  check.setAttribute('aria-checked', 'true')
  check.animate([{ scale: 0.78 }, { scale: 1.17 }, { scale: 1 }], { duration: 230 })
  const animation = li.animate(
    [
      { height: li.offsetHeight + 'px', opacity: 1 },
      { height: '0px', paddingBlock: '0px', opacity: 0 },
    ],
    { delay: 340, duration: 150, easing: 'ease-out', fill: 'forwards' },
  )
  animation.onfinish = () => {
    li.remove()
    $('empty').hidden = !!$('active').childElementCount
  }
  return true
}
function render(completedId, addedId) {
  const today = new Date(data.now)
  $('today').dateTime = dateKey(today)
  const weekday = today.toLocaleDateString('zh-CN', { weekday: 'short' })
  $('today').textContent = `${today.getMonth() + 1} 月 ${today.getDate()} 日　${weekday}`
  const active = data.items.filter((v) => !v.done),
    done = data.items.filter((v) => v.done)
  // 刷新时只还原清单内部的键盘焦点，操作其他行不打断输入和月历
  const focused = document.activeElement
  const list = focused.closest('ul')
  const old = focused.closest('li')
  const index = old ? [...list.children].indexOf(old) : -1
  if (!completedId || !fold(completedId)) $('active').replaceChildren(...active.map(row))
  $('done').replaceChildren(...done.map(row))
  if (list && !focused.isConnected && !list.parentElement.hidden) {
    const same = list.querySelector('li[data-id="' + old.dataset.id + '"]')
    const next = same || list.children[Math.min(index, list.childElementCount - 1)]
    const control = same?.querySelector('.' + focused.className + ':enabled')
    ;(
      control ||
      next?.querySelector('.check:enabled') ||
      $(list.parentElement.getAttribute('aria-labelledby'))
    ).focus()
  }
  if (addedId) {
    const added = document.querySelector('li[data-id="' + addedId + '"]')
    added?.classList.add('new')
    added?.scrollIntoView({ block: 'nearest' })
  }
  count('left', active.length)
  count('count', done.length)
  $('empty').hidden = !!$('active').childElementCount
  $('empty').textContent = data.invalid
    ? '请先恢复便签文件。'
    : done.length
      ? '都划掉啦，休息一会儿吧。'
      : '还没有待办。写一句话，按回车就能记下。'
  $('noHistory').hidden = !!done.length
  dueButton()
  $('reload').hidden = !data.invalid
  if (data.error) hint(data.error, true)
  preview()
}
async function refresh(opened = false) {
  const ticket = ++seq
  const value = await api.get()
  if (ticket !== seq || busy) return
  data = value
  if (opened && data.ticket) selectList(false)
  render()
  if (opened && data.ticket && document.visibilityState === 'visible') {
    showDue()
    const id = data.ticket
    requestAnimationFrame(() => {
      if (data.ticket === id && !$('pendingList').hidden && $('when').hidden) api.seen(id)
    })
  }
}
async function run(op, input) {
  if (busy) return
  const same = editing && editing.id === input?.id
  if (dirty && same && ['toggle', 'remove', 'pin'].includes(op)) {
    hint('请先保存或取消正在编辑的便签。', true)
    return
  }
  busy = true
  ++seq
  let completedId, addedId
  const saving = op === 'save'
  if (saving) $('editor').inert = true
  try {
    const before = data.items
    data = await api[op === 'pin' ? 'save' : op](input)
    if (data.problem) hint(data.problem, true)
    else {
      confirmId = null
      if (op === 'toggle' && data.items.some((v) => v.id === input.id && v.done))
        completedId = input.id
      if (saving) {
        if (input.id) addedId = input.id
        else {
          const known = new Set(before.map((item) => item.id))
          addedId = data.items.find((item) => !known.has(item.id))?.id
        }
        selectList(!!editing?.done)
        draft()
      } else if (same && !dirty) draft()
      hint(
        dirty
          ? '尚未保存'
          : {
              toggle: '已更新',
              remove: '已删除',
              save: '已保存',
              pin: '已更新',
              reload: '已重新载入',
            }[op],
      )
    }
  } catch {
    hint('保存失败，输入已保留。请重试。', true)
  } finally {
    busy = false
    $('editor').inert = false
    render(completedId, addedId)
    if (saving) $('title').focus()
  }
}
function save() {
  if (!data || busy || composing) return
  if ($('save').disabled) {
    modified()
    return
  }
  const value = schedule.get()
  const keep = keepReminder(value)
  run('save', {
    ...(editing ? ref(editing) : {}),
    text: $('title').value,
    important,
    date: keep ? editing.date : value.date,
    time: value.time,
    keep,
  })
}
$('title').oncompositionstart = () => {
  composing = true
}
$('title').oncompositionend = () => {
  composing = false
  modified()
}
$('title').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing && !composing && e.keyCode !== 229 && !e.repeat) {
    e.preventDefault()
    save()
  }
}
$('title').oninput = modified
$('important').onclick = () => {
  important = !important
  modified()
}
$('save').onclick = save
$('cancel').onclick = () => {
  draft()
  hint('')
  render()
  $('title').focus()
}
$('reload').onclick = () => run('reload')
$('due').onclick = () => {
  if ($('pendingList').hidden) {
    selectList(false)
    showDue()
  } else if (data.ticket) api.seen(data.ticket)
}
$('dismiss').onclick = () => window.close()
$('minimize').onclick = () => api.minimize()
api.onChange(() => {
  if (!busy) refresh()
})
api.onOpen(() => refresh(true))
await refresh()
if (data && !data.invalid) $('title').focus()
