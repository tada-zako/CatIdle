export function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((v) => String(v).padStart(2, '0'))
    .join('-')
}
export function relativeDay(days, at = Date.now()) {
  const now = new Date(at)
  now.setDate(now.getDate() + days)
  return dateKey(now)
}

// 月历和时分只改弹层中的草稿，确认后再交回便签
export function mountSchedule(trigger, onChange) {
  const popup = document.getElementById('when')
  const find = (selector) => popup.querySelector(selector)
  const [hour, minute] = popup.querySelectorAll('input')
  const confirm = find('.confirm')
  const status = find('[role="status"]')
  const dateLabel = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full' })
  const pad = (v) => String(v).padStart(2, '0')
  const local = (date) => new Date(date + 'T12:00')
  const inRange = (d) => d.getFullYear() >= 1000 && d.getFullYear() <= 9999
  let saved = { date: '', time: '' }
  let initial = saved
  let selected, month
  const days = Array.from({ length: 42 }, () => {
    const day = document.createElement('button')
    day.type = 'button'
    day.onclick = () => pick(day.dataset.date)
    find('.days').append(day)
    return day
  })

  // 保留六周的占位，跨月时操作区不随行数跳动
  function calendar(cursor) {
    const today = relativeDay(0)
    month = local(cursor)
    month.setDate(1)
    find('[data-move="-1"]').disabled = cursor.startsWith('1000-01')
    find('[data-move="1"]').disabled = cursor.startsWith('9999-12')
    find('.month').textContent = `${month.getFullYear()} 年 ${month.getMonth() + 1} 月`
    const start = 1 - ((month.getDay() + 6) % 7)
    for (const [i, day] of days.entries()) {
      const d = new Date(month)
      d.setDate(start + i)
      const date = dateKey(d)
      day.textContent = d.getDate()
      day.disabled = !inRange(d)
      day.dataset.date = date
      day.tabIndex = date === cursor ? 0 : -1
      day.classList.toggle('faint', d.getMonth() !== month.getMonth())
      day.setAttribute('aria-label', dateLabel.format(d))
      day.setAttribute('aria-pressed', date === selected)
      day.setAttribute('aria-current', date === today ? 'date' : 'false')
    }
    for (const b of popup.querySelectorAll('[data-offset]'))
      b.setAttribute('aria-pressed', selected === relativeDay(+b.dataset.offset))
  }
  function pick(date) {
    selected = date
    calendar(date || relativeDay(0))
    if (find('.days').contains(document.activeElement)) find('[tabindex="0"]').focus()
    update()
  }
  for (const b of popup.querySelectorAll('[data-offset]'))
    b.onclick = () => pick(relativeDay(+b.dataset.offset))
  for (const b of popup.querySelectorAll('[data-move]')) {
    b.onclick = () => {
      month.setMonth(month.getMonth() + +b.dataset.move)
      calendar(dateKey(month))
    }
  }
  find('.days').onkeydown = (event) => {
    const step = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    const d = local(event.target.dataset.date)
    d.setDate(d.getDate() + step)
    if (!inRange(d)) return
    calendar(dateKey(d))
    find('[tabindex="0"]').focus()
  }

  function readTime() {
    return hour.value || minute.value ? pad(hour.value) + ':' + pad(minute.value) : ''
  }
  function problem(time) {
    if (!time) return ''
    if (!hour.value || !minute.value) return '请填完整时分'
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return '请检查时分'
    // 编辑旧便签时允许保留原来的提醒，不把已到期的提醒重新排期
    if (selected === initial.date && time === initial.time) return ''
    const at = new Date(selected + 'T' + time)
    const exact = (d) =>
      dateKey(d) === selected && d.getHours() === +hour.value && d.getMinutes() === +minute.value
    if (!exact(at)) return '此刻不存在'
    // 避开本地时钟回拨后会出现两次的时分，与桌面版一致
    const shift = new Date(+at + 86400000).getTimezoneOffset() - at.getTimezoneOffset()
    if (shift > 0 && exact(new Date(+at + shift * 60000))) return '请避开时钟回拨'
    if (+at <= Date.now()) return '请选择未来的时间'
    return ''
  }
  function update() {
    const time = readTime()
    const error = problem(time)
    for (const b of popup.querySelectorAll('[data-time]'))
      b.setAttribute('aria-pressed', b.dataset.time === time && !error)
    confirm.disabled = !!error
    status.classList.toggle('error', !!error)
    status.textContent =
      error || (selected ? selected.replaceAll('-', '/') + ' ' + time : '未设日期')
  }
  function fill(time) {
    const [h = '', m = ''] = time.split(':')
    hour.value = h
    minute.value = m
  }
  for (const b of popup.querySelectorAll('[data-time]')) {
    b.onclick = () => {
      fill(b.dataset.time)
      if (b.dataset.time && !selected) pick(relativeDay(0))
      else update()
    }
  }
  for (const field of [hour, minute]) {
    field.onfocus = () => field.select()
    field.onblur = () => {
      if (field.value) field.value = pad(field.value)
    }
    field.oninput = (event) => {
      event.stopPropagation()
      if (!selected && readTime()) pick(relativeDay(0))
      else update()
      if (field === hour && /^\d\d$/.test(hour.value) && +hour.value < 24) minute.focus()
    }
    field.onkeydown = (event) => {
      if (event.isComposing) return
      if (event.key === 'Enter') {
        event.preventDefault()
        confirm.click()
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      const max = field === hour ? 24 : 60
      const step = event.key === 'ArrowUp' ? 1 : -1
      field.value = pad(((+field.value || 0) + step + max) % max)
      field.select()
      if (selected) update()
      else pick(relativeDay(0))
    }
  }
  find('.reset').onclick = () => {
    fill('')
    pick('')
  }
  function close() {
    if (popup.hidden) return
    if (popup.contains(document.activeElement)) trigger.focus({ preventScroll: true })
    popup.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
  }
  function set({ date = '', time = '' } = {}, locked = false) {
    close()
    saved = initial = { date, time }
    find('.alarms').hidden = locked
    find('.locked').hidden = !locked
  }
  confirm.onclick = () => {
    update()
    if (confirm.disabled) return
    saved = { date: selected, time: readTime() }
    close()
    onChange()
    document.getElementById('title').focus({ preventScroll: true })
  }
  trigger.onclick = () => {
    if (!popup.hidden) return close()
    fill(saved.time)
    pick(saved.date)
    popup.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    find('[tabindex="0"]').focus({ preventScroll: true })
  }
  function outside(event) {
    if (!popup.hidden && !popup.contains(event.target) && !trigger.contains(event.target)) close()
  }
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  // 点弹层内空白时焦点可能落在页面上，只收起月历，保留便签草稿
  document.addEventListener(
    'keydown',
    (event) => {
      if (popup.hidden || event.key !== 'Escape' || event.isComposing) return
      event.stopPropagation()
      event.preventDefault()
      close()
      trigger.focus({ preventScroll: true })
    },
    true,
  )
  return { get: () => ({ ...saved }), set, close }
}
