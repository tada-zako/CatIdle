import { mountNotice } from './notice.mjs'
import { mountWheel } from './wheel.mjs'
import { createScene } from '../../packages/core/player.mjs'
const canvas = document.querySelector('canvas')
const bubble = document.querySelector('#speech'),
  line = document.querySelector('#line')
const { send, on } = window.desktop

async function boot() {
  let settings = await window.desktop.init()
  const scene = await createScene({
    canvas,
    effects: document.querySelector('#effects'),
    modelUrl: new URL('../../assets/models/CatIdle/CatIdle.p2lrt', import.meta.url),
  })
  const { p, pet, sparks, input, opaque, draw } = scene
  pet.setMode(settings.loop)
  let mouse = { x: -999, y: -999, idle: false, dx: 0 },
    down,
    hover,
    last = performance.now(),
    active = true
  let animation,
    hideTimer,
    lastWheel = 0,
    activeUntil = 0
  let gestureUntil = 0
  let strokeEnd
  function playCue(cue) {
    if (
      cue &&
      cue !== 'none' &&
      pet.clock >= gestureUntil &&
      !down &&
      !pet.loop &&
      pet.clock - (pet.touch?.at ?? -10) > 1.5 &&
      !pet.springActive
    ) {
      pet.react(cue)
      return true
    }
    return false
  }
  const notice = mountNotice((cue) => {
    clearTimeout(hideTimer)
    bubble.classList.remove('on')
    playCue(cue)
  })
  const wheel = mountWheel(canvas, send, on)
  // 轮盘换边只改变窗口留白，角色与特效沿用同一个画布原点
  function layout({ above, below, left, width, hub }) {
    document.body.style.setProperty('--above', above + 'px')
    document.body.style.setProperty('--below', below + 'px')
    document.body.style.setProperty('--pet-left', left + 'px')
    document.body.style.setProperty('--pet-width', width + 'px')
    document.body.classList.toggle('mirrored', hub < 0)
    notice.position(above, below)
    wheel.position(hub)
  }
  layout(settings.insets)
  on('layout', layout)
  on('gesture', (action) => {
    if (!active || down || settings.pass || pet.loop) return
    const r = canvas.getBoundingClientRect()
    gestureUntil = pet.clock + 1.6
    sparks.clear()
    if (action === 'bonk') {
      pet.impact.hit(0.95)
      pet.tilt.hit(-0.22)
      pet.react('shake')
    } else if (action === 'love') {
      pet.react('shy')
      if (settings.sparkles) sparks.burst(true, r.left + r.width * 0.52, r.top + r.height * 0.39)
    } else if (action === 'hello') {
      pet.react('wink')
      if (settings.sparkles) sparks.burst(false, r.left + r.width * 0.62, r.top + r.height * 0.29)
    } else if (action === 'bye') pet.react('nod')
  })
  function frame(now) {
    if (!active) return
    animation = requestAnimationFrame(frame)
    update(now, mouse)
  }
  function update(now, pointer) {
    if (
      !down?.moved &&
      !pet.springActive &&
      !sparks.items.length &&
      now > activeUntil &&
      now - last < 1000 / 32
    )
      return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now

    const { x, y } = pointer
    scene.advance(dt, pointer, { follow: settings.follow, dragging: !!down, hover })
    // 指针捕获期间保持可交互，松开前不做同步像素读取
    if (down) return
    const onNotice = notice.hit(x, y)
    const body = !settings.pass && !onNotice && opaque(x, y)
    const onWheel = wheel.update(x, y, body, active && !pet.loop && !settings.pass)
    const hit = !settings.pass && (onNotice || body || onWheel)
    if (hover !== hit) {
      hover = hit
      send('hover', hit)
    }
    const before = pet.lastRub
    input.stroke(now, x, y, hover && !onNotice && !onWheel && !wheel.opened(), settings.sparkles)
    if (before !== pet.lastRub) {
      clearTimeout(strokeEnd)
      strokeEnd = setTimeout(() => send('stroke'), 3300)
    }
  }
  on('cursor', (value) => {
    if (
      settings.follow &&
      !pet.loop &&
      !down &&
      Math.hypot(value.x - mouse.x, value.y - mouse.y) > 3 &&
      Math.abs(value.x - canvas.offsetLeft - canvas.clientWidth / 2) < canvas.clientHeight * 1.4 &&
      Math.abs(value.y - canvas.offsetTop - canvas.clientHeight / 2) < canvas.clientHeight * 1.4
    )
      activeUntil = performance.now() + 260
    mouse = value
  })
  on('settings', (value) => {
    settings = value
    pet.setMode(value.loop)
    if (!value.sparkles || value.loop) sparks.clear()
    if (!value.bubbles) bubble.classList.remove('on')
    if (value.pass) release()
    if (value.loop || value.pass) wheel.cancel()
  })
  on('visible', (value) => {
    if (!value) {
      wheel.cancel()
      cancelAnimationFrame(animation)
      release()
      sparks.clear()
      bubble.classList.remove('on')
    }
    if (value && !active) {
      last = performance.now()
      animation = requestAnimationFrame(frame)
    }
    active = value
  })
  on('react', (kind) => pet.react(kind))
  on('quote', (text) => {
    if (notice.visible()) return
    clearTimeout(hideTimer)
    line.textContent = text
    bubble.classList.add('on')
    hideTimer = setTimeout(() => bubble.classList.remove('on'), Math.max(3200, text.length * 150))
  })
  function release(finish = false) {
    if (!down) return
    down = null
    send('up', finish === true)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || settings.pass || down) return
    if (wheel.opened()) return wheel.cancel()
    wheel.cancel()
    canvas.setPointerCapture(e.pointerId)

    down = {
      x: e.screenX,
      y: e.screenY,
      target: scene.targetAt(e.clientX, e.clientY),
      moved: false,
    }
    send('down')
  }
  canvas.onpointermove = (e) => {
    if (!down) return
    if (!down.moved && Math.hypot(e.screenX - down.x, e.screenY - down.y) < 5) return
    down.moved = true
    send('move')
  }
  canvas.onpointerup = (e) => {
    if (!down || e.button !== 0) return
    const tap = !down.moved && Math.hypot(e.screenX - down.x, e.screenY - down.y) < 5

    const { target } = down
    release(!tap)
    if (tap) {
      input.tap(target, e.clientX, e.clientY, settings.sparkles)
      send('quote')
    } else input.drop(mouse)
  }
  canvas.onlostpointercapture = canvas.onpointercancel = window.onblur = release
  window.oncontextmenu = (e) => {
    e.preventDefault()
    wheel.cancel()
    send('menu')
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!down && e.deltaY && performance.now() - lastWheel > 80) {
        send('zoom', -Math.sign(e.deltaY))
        lastWheel = performance.now()
      }
    },
    { passive: false },
  )
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    active = false
    release()
    send('lost')
  })
  if (settings.smoke)
    window.testPet = {
      cue: playCue,
      pet,
      p,
      sparks,
      draw,
      step: (pointer) => update(last + 34, pointer),
      opaque,
      render() {
        draw()
      },
      bubble,
      line,
    }
  pet.tick(0)
  draw()
  // 布局变化可能早于下一次动画帧，静止时也要按当前像素尺寸重画，防止旧画面被拉伸
  const size = new ResizeObserver(() => {
    if (!active) return
    const w = Math.round(canvas.clientWidth * devicePixelRatio)
    const h = Math.round(canvas.clientHeight * devicePixelRatio)
    if (w && h && (canvas.width !== w || canvas.height !== h)) draw()
  })
  size.observe(canvas)
  window.addEventListener('pagehide', () => size.disconnect(), { once: true })
  send('ready')
  if (!settings.smoke) animation = requestAnimationFrame(frame)
}
boot().catch((err) => send('error', String(err.stack || err)))
