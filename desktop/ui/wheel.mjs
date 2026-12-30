const icons = {
  hello:
    'M5 13V7a1.5 1.5 0 0 1 3 0v4-7a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v8l2-2q3-1 2 2l-4 6c-3 4-11 3-13-2l-2-6q0-3 3-1z',
  love: 'M12 21S2 15 2 8.5C2 3 9 1.5 12 7c3-5.5 10-4 10 1.5C22 15 12 21 12 21Z',
  bonk: 'M7 5l4-3 9 9-3 4zM11 10L3 18q-2 3 2 3l9-8M16 19l-1 3m4-5 3 1M4 5 2 3',
  bye: 'M18 4A9.3 9.3 0 1 0 21 17 9.5 9.5 0 0 1 18 4ZM7 4l2 3-2 3-2-3z',
  todos: 'M5 3h14a1 1 0 0 1 1 1v11l-6 6H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM8 8h8M8 12h4M14 21v-6h6',
}
const labels = { hello: '你好', love: '示爱', bonk: '敲头', bye: '拜拜', todos: '便签' }
export function mountWheel(canvas, send, on) {
  const star = document.getElementById('star')
  const ring = document.getElementById('wheel')
  const close = document.getElementById('fold')
  let ticket, handle, press
  const items = []
  const arc = document.createElement('div')
  arc.className = 'arc'
  ring.append(arc)
  function position({ below }) {
    const height = below ? below : canvas.offsetTop
    const top = below ? innerHeight - height : 0
    const compact = height < 150
    ring.classList.toggle('compact', compact)
    const rx = Math.min(112, innerWidth / 2 - (compact ? 36 : 32))
    const cy = compact ? height - 22 : Math.min(height - 32, 145)
    const ry = compact ? cy - 21 : Math.min(103, cy - 34)
    arc.style.width = 2 * rx + 'px'
    arc.style.height = ry + 'px'
    arc.style.top = top + (below ? height - cy : cy - ry) + 'px'
    arc.classList.toggle('down', !!below)
    const point = (button, x, y) => {
      button.style.top = top + (below ? height - y : y) + 'px'
      button.style.left = innerWidth / 2 + x + 'px'
    }
    items.forEach((b, i) => {
      const theta = (Math.PI * i) / (items.length - 1)
      if (compact) point(b, rx * [-1, -0.8, 0, 0.8, 1][i], cy - ry * [0, 0.93, 1, 0.93, 0][i])
      else point(b, -rx * Math.cos(theta), cy - ry * Math.sin(theta))
    })
    point(close, 0, cy)
    star.style.top = canvas.offsetTop + 10 + 'px'
    star.style.right = Math.max(9, innerWidth / 2 - canvas.clientHeight * 0.36) + 'px'
  }
  function hide() {
    clearTimeout(handle)
    handle = undefined
    ticket = null
    press = null
    ring.hidden = true
    star.hidden = true
    star.setAttribute('aria-expanded', 'false')
    document.body.classList.remove('choosing')
  }
  function select(action) {
    if (!ticket) return
    const id = ticket
    hide()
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
      else select(action)
    }
  }
  bind(star, 'open')
  bind(close, 'close')
  for (const action of ['hello', 'love', 'todos', 'bonk', 'bye']) {
    const b = document.createElement('button')
    b.dataset.wheel = action
    b.title = labels[action]
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', icons[action])
    svg.append(path)
    b.append(svg, labels[action])
    bind(b, action)
    items.push(b)
    ring.append(b)
  }
  on('wheel', (id) => {
    hide()
    if (!id) return
    ticket = id
    document.body.classList.add('choosing')
    ring.hidden = false
    star.setAttribute('aria-expanded', 'true')
  })
  on('layout', position)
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
  window.addEventListener('resize', () =>
    position({ below: parseFloat(document.body.style.getPropertyValue('--below')) || 0 }),
  )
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
      const hit = target === star || (!!target && ring.contains(target))
      if (hit || body || (ticket && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight)) {
        clearTimeout(handle)
        handle = undefined
        if (!ticket) star.hidden = false
      } else if (!handle && (!star.hidden || ticket)) {
        handle = setTimeout(cancel, ticket ? 600 : 850)
      }
      return hit
    },
  }
}
