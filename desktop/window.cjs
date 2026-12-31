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
function fit(s, area, anchor) {
  const h = Math.min(
    s.height,
    Math.floor(Math.min(area.height - 92, ((area.width - 24) * 4) / 3) / 4) * 4,
  )
  const width = Math.max(236, (h * 3) / 4 + 12),
    height = h + 86
  const x = anchor
    ? anchor.x + (anchor.width - width) / 2
    : (s.x ?? area.x + area.width - width - 24)
  const y = anchor ? anchor.y + anchor.height - height : (s.y ?? area.y + area.height - height - 8)
  return {
    x: clamp(Math.round(x), area.x, area.x + area.width - width),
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
  const right = clamp(area.x + area.width - base.x - base.width, 0, 72)
  return {
    bounds: {
      ...base,
      width: base.width + right,
      y: base.y - above,
      height: base.height + above + below,
    },
    insets: { above, below, right, width: base.width },
  }
}

// 保留系统缩放和调整大小，旧版 Windows 沿用不透明的冷灰底
function panelOptions() {
  const acrylic =
    process.platform === 'win32' && Number(require('node:os').release().split('.')[2]) >= 22621
  return {
    frame: false,
    useContentSize: true,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: acrylic ? '#00000000' : '#282730',
    ...(acrylic ? { backgroundMaterial: 'acrylic' } : {}),
  }
}

function pick(lines, last, rng = Math.random) {
  const choices = lines.map((t) => t.trim()).filter((t) => t && !t.startsWith('#') && t !== last)
  return choices[Math.floor(rng() * choices.length)] || last || '喵？'
}
module.exports = { settings, fit, petFrame, panelOptions, pick }
