// Static layers. Only the few bright glints use compositor animations.
export function paintSky(background, foreground, stage) {
  let seed = 874
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const w = background.clientWidth,
    h = background.clientHeight
  const scale = Math.min(devicePixelRatio, 2)
  function layer(canvas) {
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const c = canvas.getContext('2d')
    c.scale(scale, scale)
    return c
  }
  const bg = layer(background),
    front = layer(foreground)
  const rect = stage.getBoundingClientRect()
  const center = rect.left + rect.width / 2
  const baseline = rect.bottom - background.getBoundingClientRect().top
  const stacked = matchMedia(
    '(max-width:760px) and (min-height:540px), (max-aspect-ratio:9/10), (max-width:600px)',
  ).matches
  const gradient = (c, y, b, stops) => {
    const g = c.createLinearGradient(0, y, 0, b)
    for (const [i, color] of stops) g.addColorStop(i, color)
    return g
  }
  bg.fillStyle = gradient(bg, 0, h, [
    [0, '#0d102d'],
    [0.36, '#191e48'],
    [0.64, '#313467'],
    [0.82, '#6563a3'],
    [1, '#b58fbf'],
  ])
  bg.fillRect(0, 0, w, h)
  function glow(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  glow(bg, center, baseline - h * 0.29, Math.min(w * 0.5, h * 0.84), '#7b78cf6b')
  glow(bg, w * 0.05, h * 0.8, h * 0.6, '#7563b540')
  const unit = Math.min(w, h) / 800
  function dot(c, x, y, r, color) {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fillStyle = color
    c.fill()
  }
  function star(c, x, y, r, color) {
    glow(c, x, y, r * 3.7, '#b9caff38')
    c.save()
    c.translate(x, y)
    c.scale(r * 0.8, r)
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, -1)
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0.1, -0.1, 1, 0)
      c.rotate(Math.PI / 2)
    }
    c.fill()
    c.restore()
  }
  for (let i = 0; i < (w * h) / 1830; i++) {
    const x = random() * w,
      y = random() * h
    bg.globalAlpha = 0.14 + random() ** 2 * 0.78
    const radius = 0.35 + random() ** 5 * 1.08
    dot(bg, x, y, radius, i % 4 ? '#d7e1ff' : '#ffebc6')
    if (radius > 1.14) glow(bg, x, y, 6, '#c9d4ff4d')
  }
  bg.globalAlpha = 1
  const stars = [
    [0.075, 0.268, 6],
    [0.2, 0.211, 4],
    [0.287, 0.303, 6],
    [0.147, 0.772, 5],
    [0.42, 0.63, 7],
    [0.471, 0.381, 4],
    [0.52, 0.588, 9],
    [0.893, 0.158, 5],
    [0.944, 0.49, 8],
    [0.951, 0.623, 3],
    [0.82, 0.092, 5],
    [0.045, 0.55, 4],
    [0.62, 0.12, 5],
    [0.387, 0.765, 3],
    [0.882, 0.69, 6],
    [0.28, 0.72, 4],
  ]
  for (const [i, [x, y, r]] of stars.entries())
    if (!stacked || y > 0.42)
      star(bg, x * w, y * h, r * Math.max(0.72, unit), i % 3 ? '#dbe4ff' : '#ffe7a8')
  function meteor(x, y, size) {
    bg.save()
    bg.translate(x * w, y * h)
    bg.rotate(-0.44)
    const streak = bg.createLinearGradient(0, 0, size, 0)
    streak.addColorStop(0, '#fef5dd')
    streak.addColorStop(0.18, '#dcdfff88')
    streak.addColorStop(1, '#aabbff00')
    bg.fillStyle = streak
    bg.beginPath()
    bg.moveTo(0, -0.9)
    bg.lineTo(size, 0)
    bg.lineTo(0, 0.9)
    bg.fill()
    dot(bg, 0, 0, 1.6, '#ffeede')
    glow(bg, 0, 0, 10, '#a9c5ff88')
    bg.restore()
  }
  if (!stacked) meteor(0.118, 0.215, Math.min(193, w * 0.16))
  meteor(0.575, stacked ? 0.405 : 0.13, w * 0.095)
  meteor(0.909, 0.575, w * 0.11)
  const constellation = stacked
    ? []
    : [
        [0.018, 0.421],
        [0.057, 0.388],
        [0.075, 0.449],
        [0.039, 0.492],
        [0.057, 0.388],
      ]
  bg.strokeStyle = '#b9cbff38'
  bg.lineWidth = 0.8
  bg.beginPath()
  for (const [x, y] of constellation) bg.lineTo(x * w, y * h)
  bg.stroke()
  for (const [x, y] of constellation) dot(bg, x * w, y * h, 1.7, '#dee3ffad')

  // Each bank has a scalloped skyline, a moonlit rim and overlapping shadow lobes.
  const depth = Math.min(w * 0.27, h * 0.27)
  const desk = (x) => Math.exp(-(((x - center) / (rect.width * 0.48)) ** 4))
  function bank(c, base, amplitude, top, bottom, rim, near = false) {
    const bumps = []
    let x = -80
    while (x < w + 120) {
      const r = (0.25 + random() * 0.74) * amplitude
      const side = Math.min(1, Math.pow(Math.abs((x / w - 0.5) * 2), 4))
      const y = base - amplitude * (side * 1.7 + 0.28 * Math.cos((15 * x) / w) + random() * 0.44)
      const yy = near ? y + (baseline - rect.height * 0.021 - r * 0.025 - y) * desk(x) : y
      const ry = near ? r * (0.85 - 0.76 * desk(x)) : r * 0.85
      bumps.push([x, yy, r, ry])
      x += r * (0.55 + random() * 0.47)
    }
    const cloud = new Path2D()
    cloud.moveTo(-80, h + 8)
    for (const [cx, cy] of bumps) cloud.lineTo(cx, cy)
    cloud.lineTo(w + 120, h + 8)
    cloud.closePath()
    for (const [cx, cy, r, ry] of bumps) {
      cloud.moveTo(cx + r, cy)
      cloud.ellipse(cx, cy, r, ry, 0, 0, Math.PI * 2)
    }
    c.save()
    c.fillStyle = rim
    c.translate(0, -1.8 * unit)
    c.fill(cloud)
    c.translate(0, 1.8 * unit)
    c.fillStyle = gradient(c, base - amplitude * 2.5, base + amplitude, [
      [0, top],
      [1, bottom],
    ])
    c.fill(cloud)
    c.clip(cloud)
    for (const [x, y, r, ry] of bumps) {
      const g = c.createLinearGradient(x, y - ry, x, y + ry * 0.6)
      g.addColorStop(0, rim)
      g.addColorStop(0.55, top + '40')
      g.addColorStop(1, bottom + '00')
      c.fillStyle = g
      c.globalAlpha = 0.46
      c.beginPath()
      c.ellipse(x, y, r, ry, 0, 0, 2 * Math.PI)
      c.fill()
    }
    c.restore()
  }
  bank(bg, h * 0.92, depth * 0.41, '#7d78bb', '#514e8a', '#aca3d9')
  bank(bg, h * 0.982, depth * 0.48, '#504f91', '#353672', '#7774ae')
  bank(front, h * 1.045, depth * 0.47, '#393d79', '#222856', '#7770b1', true)
  bank(front, h * 1.13, depth * 0.48, '#282e5e', '#161c44', '#45487d')
  for (let i = 0; i < 75; i++) {
    const x = random() * w,
      y = h * (0.85 + 0.16 * random())
    if (y < baseline && Math.abs(x - center) < rect.width * 0.5) continue
    if (i % 12 === 0) star(front, x, y, random() * 4 + 3, '#ffdf99')
    else dot(front, x, y, 0.5 + random() * 0.95, '#ffeace9c')
  }
}
