// A DIP round trip through Electron's getBounds/setPosition enlarges the window
// at fractional scaling. Keep the entire gesture in native screen pixels.
function nativeMover(win) {
  const user32 = require('koffi').load('user32.dll')
  const getCursor = user32.func('int __stdcall GetCursorPos(void *point)')
  const getRect = user32.func('int __stdcall GetWindowRect(uintptr_t hwnd, void *rect)')
  const setPos = user32.func(
    'int __stdcall SetWindowPos(uintptr_t hwnd, uintptr_t after, int x, int y, int w, int h, unsigned int flags)',
  )
  const handle = win.getNativeWindowHandle()
  const hwnd = handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE()
  const point = Buffer.alloc(8),
    rect = Buffer.alloc(16)
  const SWP_NOSIZE = 1,
    SWP_NOZORDER = 4,
    SWP_NOACTIVATE = 16
  return {
    cursor() {
      if (!getCursor(point)) return null
      return { x: point.readInt32LE(), y: point.readInt32LE(4) }
    },
    bounds() {
      if (!getRect(hwnd, rect)) return null
      const x = rect.readInt32LE(),
        y = rect.readInt32LE(4)
      return { x, y, width: rect.readInt32LE(8) - x, height: rect.readInt32LE(12) - y }
    },
    move(x, y) {
      return !!setPos(hwnd, 0, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE)
    },
  }
}

function startDrag(mover, scale, origin = mover.cursor()) {
  const initial = mover.bounds()
  if (!origin || !initial) return null
  let lastX = 0,
    lastY = 0,
    sampledX = 0,
    sampledY = 0
  return {
    moved: false,
    update(pos = mover.cursor()) {
      if (!pos) return
      const x = pos.x - origin.x,
        y = pos.y - origin.y
      if (x === lastX && y === lastY) return
      if (!this.moved && Math.hypot(x, y) < 5 * scale) return
      if (!mover.move(initial.x + x, initial.y + y)) return
      this.moved = true
      lastX = x
      lastY = y
    },
    // Preserve the hair and star sway rate independently of window movement.
    sample() {
      const dx = (lastX - sampledX) / scale
      const dy = (lastY - sampledY) / scale
      sampledX = lastX
      sampledY = lastY
      return { dx, dy }
    },
  }
}
module.exports = { nativeMover, startDrag }
