function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((v) => String(v).padStart(2, '0'))
    .join('-')
}
function relativeDay(days) {
  const now = new Date()
  now.setDate(now.getDate() + days)
  return dateKey(now)
}

// 月历和时分只改弹层中的草稿，确认后再交回便签
function mountSchedule(trigger, onChange) {
  const popup = document.createElement('div')
  popup.id = 'when'
  popup.hidden = true
  popup.setAttribute('role', 'dialog')
  popup.setAttribute('aria-label', '日期与提醒')
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-controls', popup.id)
  trigger.setAttribute('aria-expanded', 'false')
  popup.innerHTML = `
    <div class="month-bar">
      <button type="button" data-move="-1" aria-label="上个月"><svg viewBox="0 0 24 24"><use href="#down"/></svg></button>
      <span class="month" aria-live="polite"></span>
      <button type="button" data-move="1" aria-label="下个月"><svg viewBox="0 0 24 24"><use href="#down"/></svg></button>
      <button type="button" data-offset="0">今天</button>
      <button type="button" data-offset="1">明天</button>
    </div>
    <div class="week" aria-hidden="true">${[...'一二三四五六日'].map((d) => '<span>' + d + '</span>').join('')}</div>
    <div class="days" role="group" aria-label="选择日期"></div>
    <div class="alarms" role="group" aria-label="提醒时间">
      <button type="button" data-time="">不提醒</button>
      <button type="button" data-time="09:00">09:00</button>
      <button type="button" data-time="14:00">14:00</button>
      <button type="button" data-time="21:00">21:00</button>
      <div class="clock">
        <svg viewBox="0 0 24 24"><use href="#bell"/></svg>
        <input aria-label="小时" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="时">:
        <input aria-label="分钟" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="分">
      </div>
    </div>
    <div class="decide">
      <button type="button" class="reset" title="清除日期和提醒">重置</button>
      <span role="status"></span>
      <button type="button" class="confirm">确定</button>
    </div>`
  trigger.closest('form').append(popup)

  const find = (selector) => popup.querySelector(selector)
  const [hour, minute] = popup.querySelectorAll('input')
  const confirm = find('.confirm')
  const status = find('[role="status"]')
  const dateLabel = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full' })
  const pad = (v) => String(v).padStart(2, '0')
  const local = (date) => new Date(date + 'T12:00')
  let saved = { date: '', time: '' }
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
    find('.month').textContent = `${month.getFullYear()} 年 ${month.getMonth() + 1} 月`
    const start = 1 - ((month.getDay() + 6) % 7)
    for (const [i, day] of days.entries()) {
      const d = new Date(month)
      d.setDate(start + i)
      const date = dateKey(d)
      day.textContent = d.getDate()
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
    status.textContent = error || (selected ? selected.replaceAll('-', '/') + ' ' + time : '未设日期')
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
  function set({ date = '', time = '' } = {}) {
    close()
    saved = { date, time }
    onChange({ ...saved })
  }
  confirm.onclick = () => {
    update()
    if (confirm.disabled) return
    set({ date: selected, time: readTime() })
    trigger.closest('form').querySelector('#text').focus({ preventScroll: true })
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
  // 点弹层内空白时焦点可能落在页面上，先收月历，保留便签和轮盘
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
