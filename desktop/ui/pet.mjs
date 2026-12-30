import { mountNotice } from './notice.mjs'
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
  function playCue(cue) {
    if (
      cue &&
      cue !== 'none' &&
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
  const notice = mountNotice(settings.insets, (cue) => {
    clearTimeout(hideTimer)
    bubble.classList.remove('on')
    playCue(cue)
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
    // Pointer capture keeps the pet interactive throughout a gesture.
    // Skip the synchronous GPU readback until the button is up.
    if (down) return
    const onNotice = notice.hit(x, y)
    const hit = !settings.pass && (onNotice || opaque(x, y))
    if (hover !== hit) {
      hover = hit
      send('hover', hit)
    }
    input.stroke(now, x, y, hover && !onNotice, settings.sparkles)
  }
  on('cursor', (value) => {
    if (
      settings.follow &&
      !pet.loop &&
      !down &&
      Math.hypot(value.x - mouse.x, value.y - mouse.y) > 3 &&
      Math.abs(value.x - canvas.clientWidth / 2) < canvas.clientHeight * 1.4 &&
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
  })
  on('visible', (value) => {
    if (!value) {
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
  send('ready')
  if (!settings.smoke) animation = requestAnimationFrame(frame)
}
boot().catch((err) => send('error', String(err.stack || err)))
