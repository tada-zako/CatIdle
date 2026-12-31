const rad = (angle) => (angle * Math.PI) / 180

// 优先使用近耳扇形，工作区太窄时向上收拢，圆形命中区直径始终是 42
const fans = [
  { radius: 84, start: -42, step: 34 },
  { radius: 110, start: -60, step: 25 },
  { radius: 128, start: -64, step: 21 },
  { radius: 144, start: -67.5, step: 18.25 },
]

export function mountWheel(canvas, send, on) {
  const star = document.getElementById('star')
  const ring = document.getElementById('wheel')
  const close = document.getElementById('fold')
  const items = [...ring.querySelectorAll('[data-wheel]')]
  const todos = ring.querySelector('[data-wheel=todos]')
  let ticket, handle, press, hub

  function point(button, x, y) {
    button.style.left = x + 'px'
    button.style.top = y + 'px'
  }
  function position(offset) {
    hub = offset
    // 横向坐标以角色为准，贴右边时镜像整组位置，图标和文字仍保持正向
    const h = canvas.clientHeight
    const top = canvas.offsetTop
    const side = Math.sign(hub)
    const x = canvas.offsetLeft + canvas.clientWidth / 2 + hub
    // 向上移 16px，贴顶时给最上方的按钮及焦点描边留足间距
    const y = Math.max(fans[0].radius + 25, top + Math.min(14, Math.max(7, h * 0.087 - 16)))
    const room = side > 0 ? innerWidth - x : x
    point(star, x, y)
    point(close, x, y)
    const fan = fans.find(
      ({ radius, start, step }) =>
        y >= radius + 25 && radius * Math.sin(rad(start + 4 * step)) <= room - 25,
    )
    // 两侧和上方同时受限时，沿画布上方至少 86px 的留白排成浅弧
    const step = Math.min(46, (innerWidth - 48) / 4)
    const edge = 2 * step + 24
    const center = Math.min(innerWidth - edge, Math.max(edge, x - side * 52))
    items.forEach((b, i) => {
      const angle = fan && rad(fan.start + i * fan.step)
      const bx = fan ? x + side * Math.sin(angle) * fan.radius : center + side * (i - 2) * step
      // 极窄工作区将浅弧上下错开，保持相邻圆形按钮的间距
      const rise = step < 42 ? (i % 2) * 36 : 27 * Math.sin((i * Math.PI) / 4)
      const by = fan ? y - Math.cos(angle) * fan.radius : top - 26 - rise
      point(b, bx, by)
      const direction = Math.atan2(bx - x, y - by)
      const dx = Math.sin(direction)
      const dy = -Math.cos(direction)
      b.style.setProperty('--in-x', -46 * dx + 'px')
      b.style.setProperty('--in-y', -46 * dy + 'px')
      // 常规提示沿半径外放，越界则借用扇形内侧的留白
      const tx = bx + 51 * dx
      const ty = by + 43 * dy
      const outside = fan && tx >= 27 && tx <= innerWidth - 27 && ty >= 17
      const labelX = outside ? tx : fan ? x - side * 8 : center
      const labelY = outside ? ty : fan ? y - 42 : step < 42 ? top + 15 : top - 14
      b.style.setProperty('--label-x', labelX - bx + 'px')
      b.style.setProperty('--label-y', labelY - by + 'px')
    })
  }

  function hide(keepStar = false) {
    clearTimeout(handle)
    handle = undefined
    ticket = null
    press = null
    ring.inert = true
    ring.hidden = true
    star.hidden = !keepStar
    star.setAttribute('aria-expanded', 'false')
    document.body.classList.remove('choosing')
  }
  function select(action, keepStar = false) {
    if (!ticket) return
    const id = ticket
    hide(keepStar)
    send('wheel', { id, action })
  }
  function cancel() {
    if (ticket) select('close')
    else hide()
  }
  function bind(button, action) {
    button.onpointerdown = (e) => {
      if (e.button === 0) press = { button, x: e.screenX, y: e.screenY }
    }
    button.onpointermove = (e) => {
      if (press && Math.hypot(e.screenX - press.x, e.screenY - press.y) > 5) press.moved = true
    }
    button.onpointercancel = () => {
      press = null
    }
    button.onclick = (e) => {
      if (
        e.detail !== 0 &&
        (press?.button !== button ||
          press.moved ||
          Math.hypot(e.screenX - press.x, e.screenY - press.y) > 5)
      )
        return
      press = null
      if (action === 'open') send('wheel-open')
      else select(action, action === 'close')
    }
  }
  bind(star, 'open')
  bind(close, 'close')
  items.forEach((button, i) => {
    button.style.setProperty('--delay', i * 14 + 'ms')
    bind(button, button.dataset.wheel)
  })
  on('todo-badge', (badge) => {
    if (badge === 'due' || badge === 'pending') todos.dataset.badge = badge
    else delete todos.dataset.badge
    const hint = { due: '，有临期或逾期事项', pending: '，有待办' }
    todos.setAttribute('aria-label', '便签' + (hint[badge] || ''))
  })
  on('wheel', (id) => {
    if (!id && !ticket) return
    hide()
    if (!id) return
    ticket = id
    document.body.classList.add('choosing')
    ring.inert = false
    ring.hidden = false
    star.setAttribute('aria-expanded', 'true')
  })
  window.addEventListener(
    'keydown',
    (e) => {
      if (ticket && e.key === 'Escape' && document.hasFocus()) {
        e.preventDefault()
        e.stopImmediatePropagation()
        cancel()
      }
    },
    true,
  )
  window.addEventListener('blur', cancel)
  window.addEventListener('resize', () => position(hub))
  return {
    position,
    cancel,
    opened: () => !!ticket,
    update(x, y, body, enabled) {
      if (!enabled) {
        if (ticket || !star.hidden) cancel()
        return false
      }
      const target = document.elementFromPoint(x, y)?.closest('button')
      const hit = target === star || (!!ticket && !!target && ring.contains(target))
      if (hit || body || (ticket && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight)) {
        clearTimeout(handle)
        handle = undefined
        if (!ticket) star.hidden = false
      } else if (!handle && (!star.hidden || ticket)) {
        handle = setTimeout(cancel, ticket ? 600 : 320)
      }
      return hit
    },
  }
}
