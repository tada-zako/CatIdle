const $ = (id) => document.getElementById(id)
const dialog = document.querySelector('dialog')
const narrow = matchMedia('(max-width: 819px)')
const pressed = (el, on) => el.setAttribute('aria-pressed', on)
const still = () => document.body.classList.contains('still')
const svgNS = 'http://www.w3.org/2000/svg'

function sizeIcon(svg) {
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  return svg
}
document.querySelectorAll('svg:not([viewBox]):not(.symbols)').forEach(sizeIcon)
function icon(name) {
  const svg = sizeIcon(document.createElementNS(svgNS, 'svg'))
  const use = document.createElementNS(svgNS, 'use')
  use.setAttribute('href', '#' + name)
  svg.append(use)
  return svg
}

for (const button of document.querySelectorAll('[data-desk]')) {
  button.onclick = () => {
    document.body.dataset.desk = button.dataset.desk
    for (const other of button.parentElement.children) pressed(other, other === button)
  }
}

function setMotion(reduce) {
  document.body.classList.toggle('still', reduce)
  pressed($('motion'), reduce)
  $('motion').replaceChildren(icon(reduce ? 'play' : 'pause'))
  $('motion').title = reduce ? '恢复动效' : '减少动效'
}
setMotion(matchMedia('(prefers-reduced-motion: reduce)').matches)
$('motion').onclick = () => setMotion(!still())
function showMode() {
  $('mode').textContent = $('actor').classList.contains('live')
    ? '当前使用 CatIdle 实时模型，可以试着来回摸摸她的头。'
    : '当前显示模型静帧，仍可操作轮盘和窗口。'
}
new MutationObserver(showMode).observe($('actor'), { attributeFilter: ['class'] })
$('guide').onclick = () => {
  showMode()
  dialog.showModal()
}
$('back').onclick = () => dialog.close()

// 矮窗口中把刚展开的内容带入视野，只滚动所在的列表
for (const details of document.querySelectorAll('#window details')) {
  details.ontoggle = () => {
    if (!details.open) return
    const list = details.parentElement
    const bounds = details.getBoundingClientRect()
    const area = list.getBoundingClientRect()
    const dy = Math.min(bounds.bottom - area.bottom, bounds.top - area.top)
    if (dy > 0) list.scrollBy({ top: dy, behavior: still() ? 'instant' : 'smooth' })
  }
}

function reveal(el) {
  if (!narrow.matches) return
  const behavior = still() ? 'instant' : 'smooth'
  if (el === $('pet')) window.scrollTo({ top: 0, behavior })
  else el.scrollIntoView({ block: 'center', behavior })
}
function panel(id) {
  schedule.close()
  $('window').hidden = !id
  $('notes').hidden = id !== 'notes'
  $('settings').hidden = id !== 'settings'
  pressed($('showNotes'), id === 'notes')
  pressed($('showSettings'), id === 'settings')
  if (id) reveal($('window'))
  if (id === 'notes') $('text').focus({ preventScroll: true })
}
$('dismiss').onclick = () => panel(null)
$('showNotes').onclick = () => panel($('notes').hidden ? 'notes' : null)
$('showSettings').onclick = () => panel($('settings').hidden ? 'settings' : null)

const orbit = $('orbit')
const speech = $('speech')
let speechTimer, pages, pageIndex

function quiet() {
  clearTimeout(speechTimer)
  speech.hidden = true
  pressed($('bubble'), false)
}

function wheel(open) {
  orbit.inert = !open
  orbit.hidden = !open
  $('open').setAttribute('aria-expanded', open)
  $('open').title = open ? '收起轮盘' : '展开轮盘'
  pressed($('wheel'), open)
  if (open) {
    quiet()
    reveal($('pet'))
  }
}
$('wheel').onclick = $('open').onclick = () => wheel(orbit.hidden)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || dialog.open || e.isComposing || e.defaultPrevented) return
  if (!orbit.hidden) {
    if (orbit.contains(document.activeElement)) $('open').focus()
    wheel(false)
  } else if (!speech.hidden) quiet()
  else panel(null)
})

// 多页对白等用户翻页，只有单句回应会自动淡出
function readPage() {
  const more = pageIndex < pages.length - 1
  $('words').textContent = pages[pageIndex]
  $('pageHint').textContent = more ? '下一句' : '收起气泡'
  $('line').classList.toggle('more', more)
  if (!still() && pageIndex) {
    $('words').animate(
      [
        { opacity: 0.3, transform: 'translateY(2px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 145 },
    )
  }
}
function say(line, action, scroll = true) {
  wheel(false)
  if (action) window.reactToPet?.(action)
  clearTimeout(speechTimer)
  pages = Array.isArray(line) ? line : [line]
  pageIndex = 0
  readPage()
  speech.hidden = false
  pressed($('bubble'), true)
  if (pages.length === 1) speechTimer = setTimeout(quiet, 4700)
  if (scroll) reveal($('pet'))
}
$('line').onclick = () => {
  if (pageIndex + 1 === pages.length) return quiet()
  pageIndex++
  readPage()
}
$('hideSpeech').onclick = quiet
const whisper = ['店长，稍微靠近一点点。\n有句话想悄悄告诉你。', '和你一起发呆的时候，\n我也很开心。']
$('bubble').onclick = () => {
  if (speech.hidden) say(whisper, 'nod')
  else quiet()
}
let previous,
  knocks = 0
wheel(true)
$('actor').onclick = () => {
  previous = 'touch'
  say('嘘，有颗小星星\n掉在我头发里了。')
}
function choose(action) {
  if (action === 'todos') {
    wheel(false)
    return panel('notes')
  }
  knocks = action === 'bonk' && previous === 'bonk' ? knocks + 1 : 1
  const replies = {
    hello: previous === 'done' ? '刚划掉一件事，\n给你一颗小星星！' : '嗨，桌角这边，在等你呢！',
    love: '突然这么直白……\n我的耳朵都红了。',
    bonk: ['这里是猫猫脑袋，\n不是门铃呀。', '第二下！我可记着呢。', '再敲我要收摸头补偿啦！'][
      Math.min(knocks, 3) - 1
    ],
    bye: '回头见，我在这儿守着桌角。',
  }
  previous = action
  say(replies[action], action)
}

// 以右耳旁的星钮为圆心，只有图形跟随开合动画
const actions = { hello: '你好', love: '示爱', todos: '便签', bonk: '敲头', bye: '拜拜' }
for (const [i, action] of Object.keys(actions).entries()) {
  const b = document.createElement('button')
  const label = document.createElement('span')
  label.textContent = actions[action]
  b.dataset.action = action
  b.setAttribute('aria-label', actions[action])
  b.style.setProperty('--slot', i)
  b.style.setProperty('--delay', i * 14 + 'ms')
  b.append(icon(action), label)
  b.onclick = () => choose(action)
  orbit.append(b)
}

function due(date, time) {
  const day = date === relativeDay(0) ? '今天' : date === relativeDay(1) ? '明天' : date
  return time ? day + ' ' + time : day
}
const items = [
  { text: '给窗台的薄荷浇水', date: relativeDay(1), time: '09:30', star: true },
  { text: '把今晚的月亮画下来' },
  { text: '睡前读两页书' },
  { text: '和猫猫说晚安', done: true },
]
let snooze
function peek() {
  const cat = document.querySelector('.sleeping')
  clearTimeout(snooze)
  cat.classList.add('peek')
  snooze = setTimeout(() => cat.classList.remove('peek'), 1350)
}
const noteButton = orbit.querySelector('[data-action="todos"]')
function syncCounts() {
  const pending = items.filter((item) => !item.done)
  const count = pending.length
  $('left').textContent = count
  $('count').textContent = items.length - count
  $('empty').hidden = count > 0
  $('noHistory').hidden = count < items.length
  // 日期按本地日历判断，预约提醒按实际时刻判断
  const soon = pending.some(
    ({ date, time }) =>
      date &&
      (time ? new Date(date + 'T' + time).getTime() <= Date.now() + 86400000 : date <= relativeDay(0)),
  )
  if (count) noteButton.dataset.badge = soon ? 'due' : 'pending'
  else delete noteButton.dataset.badge
  noteButton.setAttribute('aria-label', '便签，' + count + ' 条待办' + (soon ? '，有临期或逾期事项' : ''))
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
  if ($('active').querySelector('.completed')) drawList()
}
$('pendingTab').onclick = () => selectList(false)
$('doneTab').onclick = () => selectList(true)
document.querySelector('.note-tabs').onkeydown = (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const done = e.key === 'End' || (e.key !== 'Home' && e.target === $('pendingTab'))
  selectList(done)
  $(done ? 'doneTab' : 'pendingTab').focus()
}

function drawList(added) {
  // 只还原仍留在清单内的焦点，划线期间切到其他控件时不打断操作
  const focused = document.activeElement
  const list = focused.closest('.list')
  const rows = () => [...list.querySelectorAll('li:not(:has(.check:disabled))')]
  const index = list ? rows().indexOf(focused.closest('li')) : -1
  $('active').replaceChildren()
  $('done').replaceChildren()
  for (const item of items) {
    const row = document.createElement('li')
    const check = document.createElement('button')
    check.className = 'check'
    check.setAttribute('role', 'checkbox')
    check.setAttribute('aria-label', (item.done ? '恢复' : '完成') + item.text)
    check.setAttribute('aria-checked', !!item.done)
    check.append(icon('tick'))
    const text = document.createElement('div')
    const caption = document.createElement('span')
    caption.textContent = item.text
    text.append(caption)
    if (item.date) {
      const stamp = document.createElement('small')
      if (item.time) {
        stamp.className = 'reminder'
        stamp.append(icon('bell'))
      }
      stamp.append(due(item.date, item.time))
      text.append(stamp)
    }
    row.append(check, text)
    if (!item.done) {
      const pin = document.createElement('button')
      pin.className = 'pin'
      pin.setAttribute('aria-label', '标为重要 ' + item.text)
      pin.append(icon('flag'))
      pressed(pin, !!item.star)
      pin.onclick = () => {
        item.star = !item.star
        pressed(pin, item.star)
      }
      row.append(pin)
    }
    row.classList.toggle('completed', !!item.done)
    row.classList.toggle('new', item === added)
    check.onclick = () => {
      if (item.done) {
        item.done = false
        delete item.time
        previous = 'restore'
        drawList(item)
        return
      }
      previous = 'done'
      item.done = true
      if (document.activeElement === check) {
        const buttons = [...$('active').querySelectorAll('.check:enabled')]
        const i = buttons.indexOf(check)
        ;(buttons[i + 1] || buttons[i - 1] || $('pendingTab')).focus()
      }
      row.classList.add('completed')
      check.setAttribute('aria-checked', 'true')
      check.disabled = true
      if (!still()) {
        check.animate([{ scale: 0.78 }, { scale: 1.17 }, { scale: 1 }], { duration: 230 })
        peek()
        // 划线回弹后再合起整行，多行便签按实测高度收起
        const fold = row.animate(
          [
            { height: row.offsetHeight + 'px', opacity: 1 },
            { height: '0px', paddingBlock: '0px', opacity: 0 },
          ],
          { delay: 340, duration: 150, easing: 'ease-out', fill: 'forwards' },
        )
        fold.onfinish = () => {
          if (!row.isConnected) return
          // 连续划掉几项时，等最后一行收好再刷新，避免打断后一项的动画
          row.hidden = true
          if (!$('active').querySelector('.completed:not([hidden])')) drawList()
        }
      } else drawList()
    }
    $(item.done ? 'done' : 'active').append(row)
  }
  syncCounts()
  if (index >= 0) {
    const remaining = rows()
    const row = remaining[Math.min(index, remaining.length - 1)]
    const fallback = $(list.getAttribute('aria-labelledby'))
    ;(row?.querySelector(focused.classList.contains('pin') ? '.pin' : '.check') || fallback).focus()
  }
}
function showSchedule({ date, time }) {
  const text = date ? due(date, time) : ''
  $('stamp').hidden = !date
  $('stamp').textContent = text ? (time ? '提醒  ' : '日期  ') + text : ''
  $('stamp').toggleAttribute('data-alarm', !!time)
  $('schedule').classList.toggle('set', !!date)
  $('schedule').toggleAttribute('data-alarm', !!time)
  $('schedule').title = text || '日期与提醒'
  $('schedule').setAttribute('aria-label', '日期与提醒 ' + text)
  $('feedback').textContent = ''
}
const schedule = mountSchedule($('schedule'), showSchedule)
function refreshToday() {
  const now = new Date()
  if ($('today').dateTime === dateKey(now)) return syncCounts()
  $('today').dateTime = dateKey(now)
  $('today').textContent =
    `${now.getMonth() + 1} 月 ${now.getDate()} 日　${now.toLocaleDateString('zh-CN', { weekday: 'short' })}`
  showSchedule(schedule.get())
  drawList()
}
refreshToday()
setInterval(refreshToday, 60000)
window.addEventListener('focus', refreshToday)

$('important').onclick = () =>
  pressed($('important'), $('important').getAttribute('aria-pressed') !== 'true')
$('text').oninput = () => {
  const length = Array.from($('text').value).length
  $('feedback').textContent = length > 180 ? length + ' / 200' : ''
}
$('text').onkeydown = (e) => {
  if (e.key === 'Enter' && e.isComposing) e.preventDefault()
}
$('composer').onsubmit = (event) => {
  event.preventDefault()
  const text = $('text').value.trim()
  const { date, time } = schedule.get()
  if (!text || Array.from(text).length > 200) {
    $('feedback').textContent = '写下 1 到 200 个字吧。'
    return
  }
  if (time && (!date || new Date(date + 'T' + time) <= new Date())) {
    $('schedule').click()
    $('feedback').textContent = '提醒要选未来的日期和时间。'
    return
  }
  const note = { text, date, time, star: $('important').getAttribute('aria-pressed') === 'true' }
  items.unshift(note)
  $('composer').reset()
  pressed($('important'), false)
  schedule.set()
  selectList(false)
  drawList(note)
  document.querySelector('.list').scrollTop = 0
  $('text').focus()
}

const rhythms = [
  '不主动闲聊，问候和提醒照常。',
  '隔上好一阵才冒个泡，忙时跳过。',
  '有空就聊上两句，忙时跳过。',
  '常来桌角探探头，忙时跳过。',
]
function changed() {
  $('apply').disabled = !$('voice').value.trim()
  $('state').textContent = $('apply').disabled ? '请留下说话偏好' : '有改动 · 仅本次预览'
}
$('voice').oninput = $('greet').onchange = changed
$('pace').textContent = rhythms[1]
for (const [i, button] of Array.from($('freq').children).entries()) {
  button.onclick = () => {
    for (const other of $('freq').children) pressed(other, other === button)
    $('pace').textContent = rhythms[i]
    changed()
  }
}
$('apply').onclick = () => {
  $('state').textContent = '已保留在本次预览中'
  $('apply').disabled = true
}
$('sample').onclick = () =>
  say(['夜深啦，我把声音放轻一点。', '今天也辛苦了。\n我就在这里陪着你。'], 'nod')
