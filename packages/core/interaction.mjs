import { zone, clamp } from './motion.mjs'
import { rigPoint } from './effects.mjs'

// Client coordinates are viewport-relative for both Electron and browser hosts.
export function targetAt(player, x, y) {
  const [mx, my] = rigPoint(player, x, y)
  return { part: zone(mx, my), mx }
}
const speed = (v) => clamp((v || 0) / 24, -1, 1)
export function pointerMotion(player, pointer, { follow, dragging, hover }) {
  const { x, y, idle, dx, dy } = pointer
  const [mx, my] = rigPoint(player, x, y)
  const track = follow && !dragging
  return {
    gx: track ? Math.tanh((mx - 795) / 1030) : 0,
    gy: track ? Math.tanh((944 - my) / 1190) : 0,
    near: hover && follow,
    idle,
    drag: dragging ? speed(dx) : 0,
    dragY: dragging ? speed(dy) : 0,
  }
}
export function createInteraction(p, pet, sparks) {
  let rub = 0,
    prev = null,
    turns = 0,
    dir = 0,
    lastStroke = 0
  function burst(enabled, heart, x, y) {
    if (enabled && !pet.loop) sparks.burst(heart, x, y)
  }
  function stroke(now, x, y, hover, enabled) {
    const part = zone(...rigPoint(p, x, y))
    if (!hover || part !== 'head' || now - lastStroke > 470) {
      rub = turns = dir = 0
      prev = null
    }
    if (!hover || part !== 'head') return
    if (prev === null) lastStroke = now
    else {
      const d = x - prev
      if (Math.abs(d) < 2) return
      if (dir && Math.sign(d) !== dir) turns++
      dir = Math.sign(d)
      rub += Math.abs(d)
      lastStroke = now
      if (turns >= 1 && rub > p.canvas.clientHeight * 0.31) {
        if (pet.stroke()) burst(enabled, true, x, y)
        rub = turns = 0
      }
    }
    prev = x
  }

  return {
    stroke,
    tap({ part, mx }, x, y, enabled) {
      pet.tap(part, mx)
      if (part === 'star') burst(enabled, false, x, y)
      if (part === 'head' || pet.action?.kind === 'shy') burst(enabled, true, x, y)
    },
    drop({ dx, dy }) {
      pet.drop(speed(dx), speed(dy))
    },
  }
}
