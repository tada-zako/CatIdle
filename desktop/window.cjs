const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const defaults = {
  height: 344,
  top: true,
  pass: false,
  follow: true,
  sparkles: true,
  bubbles: true,
  loop: false,
  sleep: true,
}
function settings(obj) {
  const s = { ...defaults }
  for (const [k, v] of Object.entries(s))
    if (typeof v === 'boolean' && typeof obj?.[k] === 'boolean') s[k] = obj[k]
  if (Number.isFinite(obj?.height)) s.height = clamp(Math.round(obj.height / 4) * 4, 196, 800)
  if (Number.isSafeInteger(obj?.x) && Number.isSafeInteger(obj?.y)) {
    s.x = obj.x
    s.y = obj.y
  }
  return s
}
// 保留旧版存档的画布原点和尺寸，窄角色仍有足够宽度排版气泡
function petSize(h) {
  return { width: Math.max(236, (h * 3) / 4 + 12), height: h + 86 }
}
// 按 3:4 的角色画幅贴边，留出发丝摆动的余量，不把气泡最小宽度算进来
const sidePadding = (width, h) => Math.floor((width - (h * 3) / 4) / 2)
function modelBounds(base) {
  const height = base.height - 86
  const pad = sidePadding(base.width, height)
  return { x: base.x + pad, y: base.y + 86, width: base.width - 2 * pad, height }
}
function fit(s, area, anchor) {
  const h = Math.min(
    s.height,
    Math.floor(Math.min(area.height - 92, ((area.width - 24) * 4) / 3) / 4) * 4,
  )
  const { width, height } = petSize(h)
  const pad = sidePadding(width, h)
  const left = area.x - pad
  const right = area.x + area.width - width + pad
  let x = s.x ?? area.x + area.width - width - 24
  if (anchor) {
    // 贴边缩放时保留该侧，其他位置绕角色底边中心缩放
    const prior = modelBounds(anchor)
    if (prior.x === area.x) x = left
    else if (prior.x + prior.width === area.x + area.width) x = right
    else x = anchor.x + (anchor.width - width) / 2
  }
  const y = anchor ? anchor.y + anchor.height - height : (s.y ?? area.y + area.height - height - 8)
  return {
    x: clamp(Math.round(x), left, right),
    y: clamp(Math.round(y), area.y, area.y + area.height - height),
    width,
    height,
  }
}
// 平时就预留气泡和轮盘的透明区域，避免开合时移动原生窗口
function petFrame(base, area) {
  const room = Math.max(0, base.y - area.y)
  // 低分辨率或大缩放时仍选能容纳更多内容的一侧，保持角色原来的上下边界
  const free = area.y + area.height - base.y - base.height
  const below = room < 110 && free >= 86 + room ? Math.min(200, free) : 0
  const above = below ? 0 : Math.min(114, room)
  // 入口相对模型中心向外移 15px，右侧放不下整个扇形时翻到左侧
  const h = base.height - 86
  const offset = Math.max(h * 0.26, h * 0.16 + 26) + 15
  const reach = offset + 84 + 21 + 5
  const leftRoom = base.x + base.width / 2 - area.x
  const rightRoom = area.width - leftRoom
  const mirrored = rightRoom < reach && leftRoom > rightRoom
  const extra = Math.max(0, Math.ceil(reach - base.width / 2))
  // 两边都预留空间，跨过换边位置时不突变窗口原点
  const width = Math.min(area.width, base.width + extra * 2)
  const x = clamp(base.x - extra, area.x, area.x + area.width - width)
  // 原生窗口留在工作区内，只有角色画布两侧的透明留白可以在窗口外
  const left = base.x - x
  return {
    bounds: {
      x,
      width,
      y: base.y - above,
      height: base.height + above + below,
    },
    insets: { above, below, left, width: base.width, hub: mirrored ? -offset : offset },
  }
}

const acrylic =
  process.platform === 'win32' && Number(require('node:os').release().split('.')[2]) >= 22621

function panelOptions() {
  return {
    frame: false,
    useContentSize: true,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: acrylic ? '#00000000' : '#282730',
    // 系统会在整个窗口上铺毛玻璃，不能在内容区外预留透明的缩放边框
    ...(acrylic ? { backgroundMaterial: 'acrylic', thickFrame: false } : {}),
  }
}

function glassFrame(user, hwnd) {
  // 保留 Windows 拖边缩放，Electron 仍将整个窗口作为内容区
  const get = user.func('long __stdcall GetWindowLongW(uintptr_t, int)')
  const set = user.func('long __stdcall SetWindowLongW(uintptr_t, int, long)')
  const refresh = user.func(
    'int __stdcall SetWindowPos(uintptr_t, uintptr_t, int, int, int, int, unsigned int)',
  )
  const GWL_STYLE = -16
  const WS_THICKFRAME = 0x40000
  const style = get(hwnd, GWL_STYLE)
  if (style && !(style & WS_THICKFRAME)) {
    const SWP_NOSIZE = 1,
      SWP_NOMOVE = 2,
      SWP_NOZORDER = 4,
      SWP_NOACTIVATE = 16,
      SWP_FRAMECHANGED = 32
    const flags = SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOZORDER
    if (set(hwnd, GWL_STYLE, style | WS_THICKFRAME)) refresh(hwnd, 0, 0, 0, 0, 0, flags)
  }

  // 让 DWM 对内容、遮罩、材质一次性裁圆，避免两种圆角之间露出底层
  const attribute = require('koffi')
    .load('dwmapi.dll')
    .func('long __stdcall DwmSetWindowAttribute(uintptr_t, unsigned int, void *, unsigned int)')
  const DWMWA_WINDOW_CORNER_PREFERENCE = 33
  const DWMWA_BORDER_COLOR = 34
  const DWMWCP_ROUND = 2
  const DWMWA_COLOR_NONE = 0xfffffffe
  attribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, new Uint32Array([DWMWCP_ROUND]), 4)
  attribute(hwnd, DWMWA_BORDER_COLOR, new Uint32Array([DWMWA_COLOR_NONE]), 4)
}

function shapePanel(win) {
  if (process.platform !== 'win32') return
  const koffi = require('koffi')
  const user = koffi.load('user32.dll')
  const handle = win.getNativeWindowHandle()
  const hwnd = handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE()
  if (acrylic) return glassFrame(user, hwnd)

  // 旧系统使用不透明底色，仍按内容区裁切窗口
  const gdi = koffi.load('gdi32.dll')
  const getRect = user.func('int __stdcall GetWindowRect(uintptr_t, void *)')
  const getClient = user.func('int __stdcall GetClientRect(uintptr_t, void *)')
  const toScreen = user.func('int __stdcall ClientToScreen(uintptr_t, void *)')
  const setRegion = user.func('int __stdcall SetWindowRgn(uintptr_t, void *, int)')
  const rounded = gdi.func('void * __stdcall CreateRoundRectRgn(int,int,int,int,int,int)')
  const dispose = gdi.func('int __stdcall DeleteObject(void *)')
  let lastSize
  function update() {
    if (win.isDestroyed() || win.isMinimized()) return
    // 可缩放的无框窗口仍有不可见的调整边框，区域原点以整个窗口为准
    const outer = new Int32Array(4)
    const client = new Int32Array(4)
    const origin = new Int32Array(2)
    if (!getRect(hwnd, outer) || !getClient(hwnd, client) || !toScreen(hwnd, origin)) return
    const x = origin[0] - outer[0]
    const y = origin[1] - outer[1]
    const [, , width, height] = client
    if (!width || !height) return
    const diameter = Math.round((44 * width) / win.getContentSize()[0])
    const size = [x, y, width, height, diameter].join(':')
    if (lastSize === size) return
    const region = rounded(x, y, x + width + 1, y + height + 1, diameter, diameter)
    if (!region) return
    lastSize = size
    // 成功后区域归系统管理，失败时由调用方释放
    if (!setRegion(hwnd, region, 1)) {
      lastSize = undefined
      dispose(region)
    }
  }
  // 修改窗口区域会再次触发窗口消息，等系统完成本次调整再统一裁切
  let pending
  function schedule() {
    pending ??= setImmediate(() => {
      pending = undefined
      update()
    })
  }
  win.on('resize', schedule)
  win.on('restore', schedule)
  win.on('moved', schedule)
  win.on('show', schedule)
  update()
}

function pick(lines, last, rng = Math.random) {
  const choices = lines.map((t) => t.trim()).filter((t) => t && !t.startsWith('#') && t !== last)
  return choices[Math.floor(rng() * choices.length)] || last || '喵？'
}
module.exports = { settings, fit, petSize, modelBounds, petFrame, panelOptions, shapePanel, pick }
