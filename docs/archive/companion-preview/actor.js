// 草稿只使用共享角色和示例动作，不连接桌宠进程
;(() => {
  const playerUrl = '../../../packages/core/player.mjs'
  const modelUrl = '../../../assets/models/CatIdle/CatIdle.p2lrt'
  const actor = document.getElementById('actor')
  const canvas = document.getElementById('model')
  const effects = document.getElementById('effects')
  let scene,
    frameId,
    last = 0
  let pointer = { x: 0, y: 0 },
    tracking = false,
    hovering = false

  window.reactToPet = (action) => {
    if (!scene || !frameId) return
    const { pet, sparks } = scene
    const r = canvas.getBoundingClientRect()
    sparks.clear()
    if (action === 'bonk') {
      pet.impact.hit(0.95)
      pet.tilt.hit(-0.22)
      pet.react('shake')
    } else if (action === 'love') {
      pet.react('shy')
      sparks.burst(true, r.left + r.width * 0.52, r.top + r.height * 0.39)
    } else if (action === 'hello') {
      pet.react('wink')
      sparks.burst(false, r.left + r.width * 0.62, r.top + r.height * 0.29)
    } else if (action === 'bye' || action === 'nod') pet.react('nod')
  }

  actor.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (!e.repeat) actor.click()
  })
  // 直接打开源码时浏览器会拦截本地模块，保留同一姿势的透明静帧
  if (location.protocol === 'file:' && !playerUrl.startsWith('data:')) return

  actor.addEventListener(
    'click',
    (e) => {
      if (!frameId) return
      const r = canvas.getBoundingClientRect()
      const x = e.detail ? e.clientX : r.left + r.width * 0.45
      const y = e.detail ? e.clientY : r.top + r.height * 0.22
      // 只在点击时读取单个像素，略过透明区域
      scene.draw()
      if (e.detail && !scene.opaque(x, y)) {
        e.stopImmediatePropagation()
        return
      }
      scene.input.tap(scene.targetAt(x, y), x, y, true)
    },
    true,
  )

  function forgetPointer() {
    tracking = hovering = false
  }
  window.addEventListener('blur', forgetPointer)
  document.documentElement.addEventListener('pointerleave', forgetPointer)
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!e.isPrimary || !frameId) return
      pointer = { x: e.clientX, y: e.clientY }
      tracking = true
      hovering = actor.contains(e.target)
      scene.input.stroke(performance.now(), pointer.x, pointer.y, hovering, true)
    },
    { passive: true },
  )

  function frame(now) {
    frameId = requestAnimationFrame(frame)
    const busy = hovering || scene.pet.springActive || scene.sparks.items.length
    if (now - last < (busy ? 15 : 31)) return
    const dt = Math.min(0.08, (now - last) / 1000)
    last = now
    scene.advance(dt, pointer, {
      follow: tracking,
      hover: hovering,
      dragging: false,
    })
  }
  function sync() {
    if (!scene || document.hidden || document.body.classList.contains('still')) {
      cancelAnimationFrame(frameId)
      frameId = null
      forgetPointer()
      scene?.sparks.clear()
      actor.classList.remove('live')
    } else if (!frameId) {
      scene.draw()
      actor.classList.add('live')
      last = performance.now()
      frameId = requestAnimationFrame(frame)
    }
  }
  function fallback() {
    scene?.dispose()
    scene = null
    sync()
  }
  async function boot() {
    const { createScene } = await import(playerUrl)
    scene = await createScene({ canvas, effects, modelUrl })
    scene.pet.tick(0)
    canvas.addEventListener('webglcontextlost', fallback)
    document.addEventListener('visibilitychange', sync)
    new MutationObserver(sync).observe(document.body, {
      attributeFilter: ['class'],
    })
    window.addEventListener('pagehide', (e) => {
      if (!e.persisted) fallback()
    })
    sync()
  }
  boot().catch(fallback)
})()
