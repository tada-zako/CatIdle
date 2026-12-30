const api = window.todos
const $ = (id) => document.getElementById(id)
const dateText = (at) => new Date(at).toLocaleDateString('sv-SE')
const timeText = (at) =>
  new Date(at).toLocaleTimeString('zh-CN', { hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
const when = (at) => dateText(at) + ' ' + timeText(at)
const ref = ({ id, revision }) => ({ id, revision })
const el = (tag, text, cls) => {
  const node = document.createElement(tag)
  node.textContent = text
  if (cls) node.className = cls
  return node
}
let data,
  editing,
  important = false,
  changedTime = false,
  dirty = false,
  confirmId,
  busy = false,
  composing = false,
  seq = 0
function hint(text, error = false) {
  $('status').textContent = text
  $('status').classList.toggle('error', error)
}
function expand(show) {
  $('when').hidden = !show
  $('schedule').setAttribute('aria-expanded', show)
}
function preview() {
  const n = Array.from($('title').value).length
  $('counter').textContent = n + ' / ' + data.limit
  $('counter').classList.toggle('error', n > data.limit)
  $('save').disabled = busy || data.invalid || n > data.limit || !$('title').value.trim()
  $('cancel').hidden = !dirty && !editing
  $('save').textContent = editing ? '保存' : '添加'
  $('editor').setAttribute('aria-label', editing ? '编辑便签' : '新建便签')
  $('important').textContent = important ? '★ 重要' : '☆ 重要'
  $('important').setAttribute('aria-pressed', important)
  const date = $('date').value,
    time = $('time').value
  $('time').disabled = !!editing?.done
  $('clearTime').disabled = !time
  $('preview').textContent = time
    ? date
      ? '按本地时间提醒 · ' + date + ' ' + time
      : '还需要选一个日期。'
    : '只选日期不会收到提醒。'
  if (time && editing?.reminder && !changedTime)
    $('preview').textContent =
      (editing.reminder.shownAt ? '已提醒 · ' : '提醒 · ') + when(editing.reminder.at)
  $('schedule').textContent = date ? date.slice(5) + (time ? ' ' + time : '') : '日期与提醒'
}
function draft(item) {
  editing = item
  changedTime = false
  dirty = false
  $('title').value = item?.text ?? ''
  $('date').value = item?.date ?? ''
  $('time').value = item?.reminder ? timeText(item.reminder.at) : ''
  important = !!item?.important
  expand(!!item?.date)
  preview()
}
function modified() {
  if (editing && !dirty) {
    // 不重建列表或表单，保留输入法组词与光标位置
    for (const button of document.querySelectorAll('li[data-id="' + editing.id + '"] button'))
      button.disabled = true
  }
  dirty = true
  preview()
  if (data.error) hint(data.error, true)
  else if ($('save').disabled) hint('请写一行 1～200 字的便签。', true)
  else hint('尚未保存')
}
function button(text, click, cls) {
  const b = el('button', text, cls)
  b.onclick = click
  return b
}
function row(item) {
  const li = el('li', '')
  li.dataset.id = item.id
  const check = button(item.done ? '✓' : '', () => run('toggle', ref(item)), 'check')
  check.setAttribute('role', 'checkbox')
  check.setAttribute('aria-checked', item.done)
  check.setAttribute('aria-label', (item.done ? '恢复' : '完成') + '这条便签')
  const body = el('div', '', 'body'),
    title = el('p', item.text)
  if (item.important) title.prepend(el('span', '★ 重要', 'pin'))
  body.append(title)
  const r = item.reminder
  if (r) {
    const due = r.at <= data.now
    body.append(
      el(
        'small',
        (r.shownAt ? '已提醒' : due ? '已到期' : '提醒') + ' · ' + when(r.at),
        due ? 'late' : '',
      ),
    )
  } else if (item.date) body.append(el('small', item.date))
  li.append(check, body)
  if (item.id === confirmId) {
    li.append(
      button('确定删除', () => run('remove', ref(item)), 'danger'),
      button('取消', () => {
        confirmId = null
        render()
      }),
    )
  } else {
    li.append(
      button('编辑', () => {
        if (dirty) {
          hint('请先保存或取消正在编辑的便签。', true)
          return
        }
        draft(item)
        $('title').focus()
        $('title').select()
        hint(item.done ? '编辑已完成便签' : '正在编辑')
      }),
      button(
        '删除',
        () => {
          confirmId = item.id
          render()
        },
        'danger',
      ),
    )
  }
  if (editing?.id === item.id && dirty)
    li.querySelectorAll('button').forEach((b) => (b.disabled = true))
  return li
}
function render() {
  $('today').textContent = new Date(data.now).toLocaleDateString('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
  const active = data.items.filter((v) => !v.done),
    done = data.items.filter((v) => v.done)
  $('active').replaceChildren(...active.map(row))
  $('done').replaceChildren(...done.map(row))
  $('archive').hidden = !done.length
  $('finished').textContent = '已完成 · ' + done.length
  $('count').textContent = '待办 · ' + active.length
  $('empty').hidden = !!active.length
  $('empty').textContent = data.invalid
    ? '请先恢复便签文件。'
    : done.length
      ? '都划掉啦，休息一会儿吧。'
      : '还没有待办。写一句话，按回车就能记下。'
  const due = active.filter((i) => i.reminder && i.reminder.at <= data.now && !i.reminder.shownAt)
  $('due').hidden = !due.length
  $('due').textContent = due.length + ' 条到期 · 知道了'
  $('reload').hidden = !data.invalid
  if (data.error) hint(data.error, true)
  preview()
}
async function refresh(opened = false) {
  const ticket = ++seq
  const value = await api.get()
  if (ticket !== seq || busy) return
  data = value
  render()
  if (opened && data.ticket && document.visibilityState === 'visible') {
    const id = data.ticket
    requestAnimationFrame(() => {
      if (data.ticket === id) api.seen(id)
    })
  }
}
async function run(op, input) {
  if (busy) return
  if (dirty && editing && editing.id === input?.id && ['toggle', 'remove'].includes(op)) {
    hint('请先保存或取消正在编辑的便签。', true)
    return
  }
  busy = true
  ++seq
  document.body.inert = true
  try {
    const value = await api[op](input)
    data = value
    if (data.problem) hint(data.problem, true)
    else {
      confirmId = null
      if (op === 'save' || (op !== 'reload' && editing && editing.id === input?.id && !dirty))
        draft()
      hint(
        dirty
          ? '尚未保存'
          : { toggle: '已更新', remove: '已删除', save: '已保存', reload: '已重新载入' }[op],
      )
    }
  } catch {
    hint('保存失败，输入已保留。请重试。', true)
  } finally {
    busy = false
    document.body.inert = false
    if (data) render()
  }
}
function save() {
  if (!data || busy || composing) return
  if ($('save').disabled) {
    modified()
    return
  }
  run('save', {
    ...(editing ? ref(editing) : {}),
    text: $('title').value,
    important,
    date: $('date').value,
    time: $('time').value,
    keep: !!editing?.reminder && !changedTime,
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
$('time').oninput = $('date').oninput = () => {
  changedTime = true
  modified()
}
$('clearTime').onclick = () => {
  $('time').value = ''
  changedTime = true
  modified()
}
$('important').onclick = () => {
  important = !important
  modified()
}
$('schedule').onclick = () => expand($('when').hidden)
$('save').onclick = save
$('cancel').onclick = () => {
  draft()
  hint('')
  render()
}
$('reload').onclick = () => run('reload')
$('due').onclick = () => {
  if (data.ticket) api.seen(data.ticket)
}
api.onChange(() => {
  if (!busy) refresh()
})
api.onOpen(() => refresh(true))
await refresh()
if (data && !data.invalid) $('title').focus()
