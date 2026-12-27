import { clamp } from './motion.mjs'

// The canvas keeps its original backing store. Only the composited layer springs.
export function springScale(bounce) {
  return [1 + 0.022 * bounce, 1 - 0.051 * bounce]
}

// Invert the composite transform before resolving a hit in the fitted rig.
export function rigPoint(p, x, y) {
  const c = p.canvas,
    r = c.getBoundingClientRect()
  const fit = Math.min(c.clientWidth / p.width, c.clientHeight / p.height) * p.view.zoom
  return [
    p.width / 2 + (((x - r.left) / r.width - 0.5) * c.clientWidth - p.view.x) / fit,
    p.height / 2 + (((y - r.top) / r.height - 0.5) * c.clientHeight - p.view.y) / fit,
  ]
}

const colors = ['#ffe38b', '#ffaddb', '#8ff9ef', '#d6bcff']
export class Sparks {
  constructor(canvas, modelCanvas) {
    this.modelCanvas = modelCanvas
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.items = []
    this.star = new Path2D('M0 -1 L.31 -.32 1 0 .31 .31 0 1 -.31 .31 -1 0 -.31 -.32Z')
    this.heart = new Path2D(
      'M0 .91 C-.36 .57 -1 .14 -1 -.36 C-1 -.98 -.27 -1.11 0 -.57 C.27 -1.11 1 -.98 1 -.36 C1 .14 .36 .57 0 .91Z',
    )
  }
  burst(heart, x, y) {
    const r = this.canvas.getBoundingClientRect(),
      w = r.width,
      h = this.modelCanvas.clientHeight
    const count = heart ? 4 : 7
    for (let i = 0; i < count; i++) {
      const s = (i / (count - 1) - 0.5) * 2
      const angle = s * 1.95 - 0.16
      const speed = 0.14 + (i % 3) * 0.037
      this.items.push({
        heart,
        x: (x - r.left) / w,
        y: (y - r.bottom + h) / h,
        age: -i * (heart ? 0.085 : 0.022),
        life: heart ? 0.92 : 0.66 + (i % 3) * 0.056,
        dx: heart ? 0.139 * s : Math.sin(angle) * speed,
        dy: heart ? -0.23 - 0.03 * (i % 2) : -Math.cos(angle) * speed,
        spin: s,
        radius: i % 2 ? 0.019 : 0.029,
        color: heart ? (i % 2 ? '#ffb9dc' : '#ff79ac') : colors[i % 4],
      })
    }
    this.items = this.items.slice(-20)
  }
  clear() {
    this.items = []
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
  draw(dt) {
    if (!this.items.length) return
    const c = this.canvas,
      g = this.ctx,
      ratio = window.devicePixelRatio
    const w = c.clientWidth,
      h = this.modelCanvas.clientHeight
    if (c.width !== Math.round(w * ratio) || c.height !== Math.round(c.clientHeight * ratio)) {
      c.width = Math.round(w * ratio)
      c.height = Math.round(c.clientHeight * ratio)
    }
    g.clearRect(0, 0, c.width, c.height)
    for (const item of this.items) {
      item.age += dt
      const t = item.age / item.life
      if (t <= 0 || t >= 1) continue
      const flight = 1 - (1 - t) ** (item.heart ? 1.4 : 2.7)
      const radius = h * item.radius * Math.min(1, t * 7) * (1 - t ** 3)
      const x = item.x * w + h * (item.dx * flight + (item.heart ? 0.014 * Math.sin(t * 7) : 0))
      const y = c.clientHeight - h + h * (item.y + item.dy * flight + (item.heart ? 0 : 0.066 * t * t))
      g.save()
      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      g.translate(clamp(x, radius, w - radius), y)
      g.rotate(item.spin * (item.heart ? 0.29 : 0.25 + 1.75 * t))
      g.scale(radius, radius)
      g.globalAlpha = Math.min(1, (1 - t) * 3)
      g.lineJoin = 'round'
      g.lineWidth = 0.15
      g.strokeStyle = '#46294e'
      g.fillStyle = item.color
      const path = item.heart ? this.heart : this.star
      g.fill(path)
      g.stroke(path)
      g.fillStyle = '#fffdf6'
      g.beginPath()
      g.ellipse(item.heart ? -0.55 : 0, item.heart ? -0.48 : 0, 0.12, 0.18, 0.65, 0, 2 * Math.PI)
      g.fill()
      g.restore()
    }
    this.items = this.items.filter((i) => i.age < i.life)
  }
}
