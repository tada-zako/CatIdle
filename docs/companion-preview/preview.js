const $ = (id) => document.getElementById(id)
const dialog = document.querySelector('dialog')
const narrow = matchMedia('(max-width: 819px)')
const pressed = (el, on) => el.setAttribute('aria-pressed', on)
const still = () => document.body.classList.contains('still')
const experimenting = () => document.body.classList.contains('trial')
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

const menuButtons = document.querySelectorAll('[data-menu]')
const orbit = $('orbit')
const speech = $('speech')
let layout = 'fan'
let speechTimer, pages, pageIndex

function quiet() {
  clearTimeout(speechTimer)
  speech.hidden = true
  pressed($('bubble'), false)
}

function wheel(open, nextLayout = layout) {
  layout = nextLayout
  orbit.dataset.layout = layout
  orbit.inert = !open
  orbit.hidden = !open
  $('open').setAttribute('aria-expanded', open)
  $('open').title = open ? '收起轮盘' : '展开轮盘'
  for (const b of menuButtons) pressed(b, open && layout === b.dataset.menu)
  if (open) {
    quiet()
    reveal($('pet'))
  }
}
for (const b of menuButtons) {
  b.onclick = () => wheel(orbit.hidden || layout !== b.dataset.menu, b.dataset.menu)
}
$('open').onclick = () => wheel(orbit.hidden)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || dialog.open || e.isComposing) return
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
// 对比时只切换样式，保留草稿、对白页码和同一份模型
if (
  document.body.hasAttribute('data-comparison') ||
  new URLSearchParams(location.search).has('experiment')
) {
  document.title = 'CatIdle · 第二版与实验版'
  $('compare').hidden = false
  document.querySelector('[data-menu="stack"]').hidden = true
  $('menuHelp').textContent =
    '顶部切换第二版和实验版。点右耳旁的星星开合扇形轮盘，悬停查看动作名。试试勾掉一条便签，或换到夜景桌面观察面板的透光。'
  function compare(trial) {
    document.body.classList.toggle('trial', trial)
    pressed($('baseline'), !trial)
    pressed($('trial'), trial)
  }
  $('baseline').onclick = () => compare(false)
  $('trial').onclick = () => compare(true)
  compare(true)
  wheel(true)
} else say(whisper, null, false)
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

// 右耳旁的入口是两种布局共同的原点，扇形从 11 点到 3 点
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

const today = new Date()
const tomorrow = new Date(today)
tomorrow.setDate(today.getDate() + 1)
const dateKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((v) => String(v).padStart(2, '0'))
    .join('-')
$('today').dateTime = dateKey(today)
const weekday = today.toLocaleDateString('zh-CN', { weekday: 'short' })
$('today').textContent = `${today.getMonth() + 1} 月 ${today.getDate()} 日　${weekday}`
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
      row.classList.add('completed')
      check.setAttribute('aria-checked', 'true')
      check.disabled = true
      if (!still()) {
        check.animate([{ scale: 0.78 }, { scale: 1.17 }, { scale: 1 }], { duration: 230 })
        peek()
      }
      if (experimenting() && !still()) {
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
      } else setTimeout(() => drawList(), still() ? 0 : 270)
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
$('sample').onclick = () =>
  say(['夜深啦，我把声音放轻一点。', '今天也辛苦了。\n我就在这里陪着你。'], 'nod')
