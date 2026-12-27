import { createScene } from '../packages/core/player.mjs'
import { paintSky } from './sky.mjs'

const el = (id) => document.getElementById(id)
const canvas = el('pet'),
  stage = canvas.parentElement,
  dialog = document.querySelector('dialog')
const text = {
  zh: {
    guide: '互动指南',
    design: '角色原案',
    reference: '参考图',
    fan: 'Gemini 娘是社区同人角色，非 Google 官方角色。',
    source: '参考图作者 / 二创衍生设计来源',
    adaptation: 'CatIdle 基于 SHINO 的 AI 二创参考图进行 AI 重绘、分层和绑定。',
    post: 'SHINO 参考图 ↗',
    credits: '开源许可 ↗',
    tag: 'Gemini 娘，已就绪待摸头',
    tease: '逗逗她',
    download: '下载桌宠',
    loading: '猫猫正在醒来…',
    hint: '摸摸我的头呀',
    close: '关闭',
    pause: '暂停动画',
    play: '继续动画',
    pet: '摸摸猫猫',
    reload: '重新加载',
    offline: '免安装',
    error: '猫猫没能加载，请检查浏览器的 WebGL 设置。',
    missing: '模型文件缺失，请重新获取完整的 CatIdle 仓库。',
    tips: [
      ['移动鼠标', '她会先转动眼睛，再歪头看你。'],
      ['轻点或来回摸摸头', '试试让她闭上眼睛，冒出几颗爱心。'],
      ['点点猫耳和星星', '猫耳会轻弹，星星发饰里藏着一个眨眼。'],
      ['连续轻点', '连点两下或四下，看看她会做什么。'],
      ['用键盘玩', '用 Tab 选中猫猫，按空格或回车摸摸她。'],
    ],
  },
  en: {
    guide: 'How to play',
    design: 'Design',
    reference: 'Reference',
    fan: 'Gemini-chan is a fan character, not an official Google character.',
    source: 'Reference Artwork / Derivative Design Source',
    adaptation: 'CatIdle used AI to redraw SHINO’s AI fan artwork, then layered and rigged the model.',
    post: 'SHINO artwork ↗',
    credits: 'Licenses ↗',
    tag: 'Gemini-chan is ready for head pats!',
    tease: 'Play',
    download: 'Download',
    loading: 'Waking up…',
    hint: 'Pet me!',
    close: 'Close',
    pause: 'Pause animation',
    play: 'Resume animation',
    pet: 'Pet the cat',
    reload: 'Retry',
    offline: 'Portable',
    error: 'Could not load CatIdle. Check your WebGL settings.',
    missing: 'Missing model. Restore a complete copy of the CatIdle repository.',
    tips: [
      ['Move your cursor', 'Watch her eyes follow you before she turns her head.'],
      ['Pat her head', 'Tap or stroke her hair to make hearts float up.'],
      ['Tap her ears or star', 'Her ears twitch when tapped. Touch the star for a wink.'],
      ['Tap again', 'Try two or four quick taps for different reactions.'],
      ['Use a keyboard', 'Tab to the cat and press Space or Enter to pat her.'],
    ],
  },
}
const english = [
  'Were you watching me?',
  'Easy on the ears, please.',
  'Here, have a little starlight.',
  'I’m keeping an eye on you.',
  'Take a break. I’ll save your spot.',
  'I wasn’t waiting for you.',
  'I win the blinking contest!',
  'You code. I’ll be cute.',
  'Your keyboard sounds like rain.',
  'Just a little longer.',
  'Remember to save your work.',
  'Stuck? Try a stretch.',
  'This corner is mine!',
  'Can I chase your cursor?',
  'Even my star can dance.',
  'How many tabs is that now?',
]
let lang = 'zh',
  config = {},
  scene,
  loading = 'loading',
  talkTimer,
  frameId,
  last = 0,
  lastQuote = -1,
  actionIndex = 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let paused = reduced.matches,
  press,
  pointer = { x: 0, y: 0 },
  track = false,
  hover = false,
  lastMove = 0
const message = el('message'),
  hint = el('hint'),
  motion = el('motion')
const repaint = () => {
  paintSky(el('sky'), el('clouds'), stage)
  if (scene) scene.draw()
}
let layoutFrame
new ResizeObserver(() => {
  cancelAnimationFrame(layoutFrame)
  layoutFrame = requestAnimationFrame(repaint)
}).observe(document.querySelector('.night'))
repaint()
function language() {
  const t = text[lang]
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  document.title = 'CatIdle · ' + (lang === 'zh' ? 'Gemini 娘桌宠' : 'Gemini-chan desktop pet')
  document.querySelectorAll('[data-t]').forEach((node) => (node.textContent = t[node.dataset.t]))
  el('guide').setAttribute('aria-label', t.guide)
  el('close').setAttribute('aria-label', t.close)
  el('lang').setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换到中文')
  canvas.setAttribute('aria-label', t.pet)
  el('loading').firstElementChild.textContent = t[loading]
  el('meta').textContent = config.version
    ? 'v' + config.version + '   ·   Windows x64' + (config.download ? '   ·   ' + t.offline : '')
    : ''
  el('tips').replaceChildren(
    ...t.tips.flatMap(([a, b]) =>
      [a, b].map((line, i) => {
        const item = document.createElement(i ? 'dd' : 'dt')
        item.textContent = line
        return item
      }),
    ),
  )
  updateMotion()
}
function updateMotion() {
  document.documentElement.classList.toggle('still', paused || dialog.open)
  const label = text[lang][paused ? 'play' : 'pause']
  motion.title = label
  motion.setAttribute('aria-label', label)
  motion.querySelector('use').setAttribute('href', paused ? '#play' : '#pause')
}
function schedule() {
  cancelAnimationFrame(frameId)
  if (scene && !paused && !document.hidden && !dialog.open) frameId = requestAnimationFrame(frame)
}
function resume() {
  if (paused) {
    paused = false
    updateMotion()
    schedule()
  }
}
function frame(now) {
  frameId = requestAnimationFrame(frame)
  const busy = scene.pet.springActive || scene.sparks.items.length || now - lastMove < 380
  if (now - last < (busy ? 15 : 31)) return
  const dt = Math.min(0.08, (now - last) / 1000)
  last = now
  scene.advance(dt, pointer, { follow: track, hover, dragging: false })
  if (hover && (press || now - lastMove < 140)) {
    const hit = scene.opaque(pointer.x, pointer.y)
    canvas.style.cursor = hit ? 'pointer' : 'default'
    scene.input.stroke(now, pointer.x, pointer.y, hit, !reduced.matches)
  }
}
function quiet() {
  clearTimeout(talkTimer)
  message.hidden = true
  hint.hidden = !scene
}
function talk() {
  const lines = lang === 'zh' ? config.quotes : english
  if (!lines?.length) return
  lastQuote = (lastQuote + 1 + Math.floor(Math.random() * Math.max(1, lines.length - 1))) % lines.length
  clearTimeout(talkTimer)
  message.textContent = lines[lastQuote]
  hint.hidden = true
  message.hidden = false
  talkTimer = setTimeout(quiet, 2850)
}
function tap(target, x, y) {
  if (!scene) return
  resume()
  scene.input.tap(target, x, y, !reduced.matches)
  talk()
}
function pat() {
  const r = canvas.getBoundingClientRect()
  tap({ part: 'head', mx: 760 }, r.left + r.width * 0.45, r.top + r.height * 0.22)
}
function move(e) {
  if (!e.isPrimary) return
  pointer = { x: e.clientX, y: e.clientY }
  lastMove = performance.now()
  track = true
  hover = e.target === canvas
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.moved = true
}
function reset() {
  press = null
  hover = track = false
}
window.addEventListener('pointermove', move, { passive: true })
document.documentElement.addEventListener('pointerleave', reset)
window.addEventListener('blur', reset)
canvas.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0 || !scene) return
  move(e)
  scene.draw()
  if (!scene.opaque(e.clientX, e.clientY)) return
  resume()
  canvas.setPointerCapture(e.pointerId)
  press = { id: e.pointerId, target: scene.targetAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY }
}
canvas.onpointerup = (e) => {
  if (!press || e.pointerId !== press.id) return
  move(e)
  if (!press.moved) tap(press.target, e.clientX, e.clientY)
  press = null
  if (e.pointerType !== 'mouse') reset()
}
canvas.onpointercancel = reset
canvas.onlostpointercapture = () => {
  press = null
}
canvas.onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (!e.repeat) pat()
  }
}
el('tease').onclick = () => {
  if (!scene) return
  resume()
  const r = canvas.getBoundingClientRect()
  const [kind, x, y] = [
    ['wink', 0.67, 0.25],
    ['smirk', 0.33, 0.44],
    ['pet', 0.45, 0.22],
    ['shake', 0.65, 0.3],
    ['shy', 0.52, 0.28],
    ['earR', 0.18, 0.2],
  ][actionIndex++ % 6]
  scene.pet.react(kind)
  scene.pet.drop(x - 0.5, 0.35)
  if (!reduced.matches && ['wink', 'pet', 'shy'].includes(kind))
    scene.sparks.burst(kind !== 'wink', r.left + r.width * x, r.top + r.height * y)
  talk()
}
el('lang').onclick = () => {
  lang = lang === 'zh' ? 'en' : 'zh'
  quiet()
  language()
}
motion.onclick = () => {
  paused = !paused
  updateMotion()
  schedule()
}
el('guide').onclick = () => {
  reset()
  dialog.showModal()
  updateMotion()
  schedule()
}
el('close').onclick = () => dialog.close()
dialog.onclose = () => {
  updateMotion()
  schedule()
}
dialog.onclick = (e) => {
  const r = dialog.getBoundingClientRect()
  if (
    e.target === dialog &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    dialog.close()
}
el('reload').onclick = () => location.reload()
document.addEventListener('visibilitychange', schedule)
reduced.addEventListener('change', () => {
  paused = reduced.matches
  updateMotion()
  schedule()
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  cancelAnimationFrame(frameId)
  scene = null
  fail('error')
})
function fail(reason) {
  loading = reason
  quiet()
  language()
  el('loading').hidden = false
  el('reload').hidden = false
  canvas.tabIndex = -1
  el('tease').disabled = true
}
language()
async function start() {
  config = await (await fetch('./local.json')).json()
  if (config.download) {
    el('download').href = config.download
    el('download').hidden = false
  }
  if (config.repository) {
    el('repo').href = config.repository
    el('repo').hidden = false
  }
  language()
  if (!config.available) {
    fail('missing')
    return
  }
  scene = await createScene({
    canvas,
    effects: el('sparkles'),
    modelUrl: new URL('../assets/models/CatIdle/CatIdle.p2lrt', import.meta.url),
  })
  scene.pet.tick(0)
  scene.draw()
  el('loading').hidden = true
  hint.hidden = false
  el('tease').disabled = false
  schedule()
}
start().catch((error) => {
  console.error(error)
  fail('error')
})
