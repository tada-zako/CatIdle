const $ = (id) => document.getElementById(id)
const dialog = document.querySelector('dialog')
const narrow = matchMedia('(max-width: 755px)')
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

for (const tab of document.querySelectorAll('[data-skin]')) {
  tab.onclick = () => {
    document.body.classList.toggle('paper', tab.dataset.skin === 'paper')
    for (const other of tab.parentElement.children) pressed(other, other === tab)
  }
}
$('day').onclick = () => {
  const light = document.body.classList.toggle('light')
  pressed($('day'), light)
  $('day').replaceChildren(icon(light ? 'moon' : 'sun'))
  $('day').title = light ? '夜景桌面' : '浅色桌面'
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
  if (narrow.matches) el.scrollIntoView({ block: 'center', behavior: still() ? 'instant' : 'smooth' })
}
function panel(id) {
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

let speechTimer
function wheel(open) {
  $('orbit').hidden = !open
  $('open').hidden = open
  pressed($('wheel'), open)
  if (open) {
    $('speech').hidden = true
    clearTimeout(speechTimer)
    reveal($('pet'))
  }
}
$('wheel').onclick = () => wheel($('orbit').hidden)
$('open').onclick = () => wheel(true)
$('fold').onclick = () => wheel(false)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || dialog.open || e.isComposing) return
  if (!$('orbit').hidden) wheel(false)
  else if (!$('speech').hidden) $('speech').hidden = true
  else panel(null)
})
function say(line, action) {
  wheel(false)
  window.reactToPet?.(action)
  $('speech').textContent = line
  $('speech').hidden = false
  clearTimeout(speechTimer)
  speechTimer = setTimeout(() => {
    $('speech').hidden = true
  }, 4400)
  reveal($('pet'))
}
let previous,
  knocks = 0
$('actor').onclick = () => {
  previous = 'touch'
  say('嘘，刚才有颗小星星掉在我头发里了。')
}
function choose(action) {
  wheel(false)
  if (action === 'todos') return panel('notes')
  const again = previous === 'bonk'
  knocks = action === 'bonk' && again ? knocks + 1 : 1
  const replies = {
    hello: previous === 'done' ? '刚划掉一件事，给你一颗小星星！' : '嗨，桌角这边，在等你呢！',
    love: '突然这么直白……我的耳朵都红了。',
    bonk: ['这里是猫猫脑袋，不是门铃呀。', '第二下！我可记着呢。', '再敲我要收摸头补偿啦！'][
      Math.min(knocks, 3) - 1
    ],
    bye: '回头见，我在这儿守着桌角。',
  }
  previous = action
  say(replies[action], action)
}

// 只改变图标与指示点，五个命中区始终留在半环上
const actions = { hello: '你好', love: '示爱', todos: '便签', bonk: '敲头', bye: '拜拜' }
for (const [i, action] of Object.keys(actions).entries()) {
  const angle = (i - 2) * 45
  const radians = (angle * Math.PI) / 180
  const b = document.createElement('button')
  b.className = 'choice'
  b.dataset.action = action
  b.style.left = 135 + 107 * Math.sin(radians) + 'px'
  b.style.top = 147 - 107 * Math.cos(radians) + 'px'
  b.style.setProperty('--lean', -angle / 15 + 'deg')
  b.style.setProperty('--delay', Math.abs(i - 2) * 24 + 'ms')
  const token = document.createElement('span')
  token.className = 'token'
  token.append(icon(action), actions[action])
  b.append(token)
  b.onpointerenter = b.onfocus = () => $('orbit').style.setProperty('--angle', angle + 'deg')
  b.onclick = () => choose(action)
  if (action === 'bye') b.title = '桌宠中会暂停主动搭话 15 分钟'
  $('orbit').append(b)
}
// 整圈刻度共用一条路径，渐变沿半环连续过渡
let ticks = ''
for (let i = -32; i <= 32; i++) {
  const a = (i * Math.PI) / 64
  const point = (r) => [135 + r * Math.sin(a), 147 - r * Math.cos(a)].join(' ')
  ticks += 'M' + point(71) + 'L' + point(i % 4 ? 74 : 77)
}
$('ticks').setAttribute('d', ticks)

const today = new Date()
const tomorrow = new Date(today)
tomorrow.setDate(today.getDate() + 1)
const dateKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((v) => String(v).padStart(2, '0'))
    .join('-')
$('today').textContent = today.toLocaleDateString('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
})
function due(date, time) {
  const day = date === dateKey(today) ? '今天' : date === dateKey(tomorrow) ? '明天' : date
  return time ? day + ' ' + time : day
}
const items = [
  { text: '给窗台的薄荷浇水', date: dateKey(tomorrow), time: '09:30', star: true },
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
function drawList(added) {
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
    text.textContent = item.text
    if (item.date) {
      const stamp = document.createElement('small')
      if (item.time) stamp.append(icon('bell'))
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
      row.classList.add('completed')
      check.setAttribute('aria-checked', 'true')
      check.disabled = true
      if (!still()) {
        check.animate([{ scale: 0.78 }, { scale: 1.17 }, { scale: 1 }], { duration: 230 })
        peek()
      }
      setTimeout(() => drawList(), still() ? 0 : 270)
    }
    $(item.done ? 'done' : 'active').append(row)
  }
  $('left').textContent = $('active').childElementCount
  $('empty').hidden = !!$('active').childElementCount
  $('count').textContent = $('done').childElementCount
  $('archive').hidden = !$('done').childElementCount
}
drawList()
function dates(show) {
  $('when').hidden = !show
  $('schedule').setAttribute('aria-expanded', show)
  $('schedule').classList.toggle('set', !!($('date').value || $('time').value))
}
$('schedule').onclick = () => dates($('when').hidden)
$('important').onclick = () =>
  pressed($('important'), $('important').getAttribute('aria-pressed') !== 'true')
$('composer').oninput = () => {
  const length = Array.from($('text').value).length
  $('feedback').textContent = length > 180 ? length + ' / 200' : ''
}
$('text').onkeydown = (e) => {
  if (e.key === 'Enter' && e.isComposing) e.preventDefault()
}
$('composer').onsubmit = (event) => {
  event.preventDefault()
  const text = $('text').value.trim(),
    date = $('date').value,
    time = $('time').value
  if (!text || Array.from(text).length > 200) {
    $('feedback').textContent = '写下 1 到 200 个字吧。'
    return
  }
  if (time && (!date || new Date(date + 'T' + time) <= new Date())) {
    dates(true)
    $('feedback').textContent = '提醒要选未来的日期和时间。'
    return
  }
  const note = { text, date, time, star: $('important').getAttribute('aria-pressed') === 'true' }
  items.unshift(note)
  $('composer').reset()
  pressed($('important'), false)
  dates(false)
  $('feedback').textContent = ''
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
$('sample').onclick = () => say('夜深啦，我把声音放轻一点。', 'nod')
