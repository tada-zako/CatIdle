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
  const x = anchor ? anchor.x + (anchor.width - width) / 2 : (s.x ?? area.x + area.width - width - 24)
  const y = anchor ? anchor.y + anchor.height - height : (s.y ?? area.y + area.height - height - 8)
  return {
    x: clamp(Math.round(x), area.x, area.x + area.width - width),
    y: clamp(Math.round(y), area.y, area.y + area.height - height),
    width,
    height,
  }
}
function pick(lines, last, rng = Math.random) {
  const choices = lines.map((t) => t.trim()).filter((t) => t && !t.startsWith('#') && t !== last)
  return choices[Math.floor(rng() * choices.length)] || last || '喵？'
}
module.exports = { settings, fit, pick }
