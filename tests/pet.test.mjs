import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { settings, fit, petFrame, pick } from '../desktop/window.cjs'
import { startDrag } from '../desktop/drag.cjs'
import { Pet, zone } from '../packages/core/motion.mjs'
import { springScale, rigPoint } from '../packages/core/effects.mjs'
import { P2LPlayer } from '../vendor/psd2live/p2l.js'

const modelURL = new URL('../assets/models/CatIdle/CatIdle.p2lrt', import.meta.url)
function model() {
  class OfflinePlayer extends P2LPlayer {
    setupGl() {}
  }
  const file = (k) => readFileSync(new URL('../vendor/psd2live/' + k, import.meta.url))
  const rt = new WebAssembly.Instance(new WebAssembly.Module(file('p2l_runtime.wasm')), {}).exports
  const p = new OfflinePlayer(null, rt, readFileSync(modelURL))
  return new Pet(p, () => 0.5)
}
const tick = (pet, n, opts) => {
  for (let i = 0; i < n; i++) pet.tick(1 / 30, opts)
}
// The WASM timeline interpolates single precision parameters, even for a held key.
const param = (pet, name) =>
  Number(pet.p.parameterValues()[pet.p.parameters.indexOf('Param' + name)].toFixed(5))

test('v3 live runtime, interactive overrides and release', () => {
  const pet = model()
  assert.equal(pet.p.parameters.length, 49)
  pet.setMode(true)
  tick(pet, 264)
  assert.equal(param(pet, 'Grin'), 1)
  tick(pet, 57)
  assert.equal(param(pet, 'Look'), 1)
  tick(pet, 54)
  assert.equal(param(pet, 'Look'), 2)
  pet.setMode(false)
  tick(pet, 1)
  assert.equal(param(pet, 'Look'), 0)
  assert.equal(param(pet, 'Grin'), 0)
  pet.tap('cheek')
  tick(pet, 16, { gx: 0.85 })
  assert.ok(param(pet, 'EyeBallX') > 0.28 && param(pet, 'Flush') > 0.6)
  pet.tap('cheek')
  tick(pet, 8)
  assert.equal(param(pet, 'Look'), 1)
  assert.equal(param(pet, 'EyeROpen'), 0)
  assert.ok(param(pet, 'EyeLOpen') > 0.9)
  pet.tap('cheek')
  pet.tap('cheek')
  tick(pet, 10)
  assert.equal(param(pet, 'Look'), 2)
  assert.equal(param(pet, 'EyeLOpen'), 0)
  tick(pet, 128, { idle: true })
  assert.equal(param(pet, 'Look'), 0)
  assert.equal(param(pet, 'EyeROpen'), 0)
  tick(pet, 15)
  assert.ok(param(pet, 'EyeROpen') > 0.9)
  pet.stroke()
  tick(pet, 10)
  assert.equal(param(pet, 'EyeLOpen'), 0)
  assert.ok(param(pet, 'Flush') > 0.5)
  tick(pet, 120)
  assert.equal(param(pet, 'Flush'), 0)
})
test('tilted model hit zones', () => {
  for (const [x, y, name] of [
    [219, 475, 'earR'],
    [1086, 327, 'earL'],
    [1170, 583, 'star'],
    [756, 559, 'head'],
    [550, 140, 'curl'],
    [1160, 466, 'star'],
    [702, 1280, 'hand'],
    [622, 1080, 'cheek'],
    [969, 990, 'cheek'],
    [977, 1450, 'body'],
  ])
    assert.equal(zone(x, y), name)
})
test('tap spring compresses, overshoots, and decays consistently across frame rates', () => {
  for (const fps of [30, 60, 120]) {
    const pet = model()
    pet.tap('head')
    const heights = []
    for (let i = 0; i < fps; i++) {
      pet.tick(1 / fps)
      heights.push(springScale(pet.bounce)[1])
    }
    assert.ok(heights[fps / 15 - 1] < 0.96)
    assert.ok(heights[fps / 5 - 1] > 1.01)
    assert.equal(pet.springActive, false)
    assert.deepEqual(springScale(pet.bounce), [1, 1])
    for (let i = 0; i < 100; i++) {
      pet.tap('cheek', i % 2 ? 570 : 990)
      const state = pet.tick(1 / fps)
      assert.ok(pet.bounce <= 1 && pet.bounce >= -0.42)
      assert.ok(Math.abs(state.AngleZ) <= 2.65)
    }
    tick(pet, 60)
    assert.equal(pet.springActive, false)
  }
})
test('composited hit coordinates stay on the ornament during compression and rebound', () => {
  for (const amount of [-0.42, 0, 1]) {
    const [sx, sy] = springScale(amount)
    const p = {
      width: 1728,
      height: 2304,
      view: { zoom: 1, x: 0, y: 0 },
      canvas: {
        clientWidth: 270,
        clientHeight: 360,
        getBoundingClientRect: () => ({
          width: 270 * sx,
          height: 360 * sy,
          left: 135 * (1 - sx),
          top: 446 - 360 * sy,
        }),
      },
    }
    const [x, y] = rigPoint(p, 135 + ((1160 - 864) * sx) / 6.4, 446 - ((2304 - 580) * sy) / 6.4)
    assert.ok(Math.abs(x - 1160) < 0.001 && Math.abs(y - 580) < 0.001)
    assert.equal(zone(x, y), 'star')
  }
})
test('eyes lead head, shoulders and hair; far stare relaxes, hovering keeps focus', () => {
  const pet = model()
  pet.tick(1 / 60, { gx: 1, gy: 1 })
  assert.ok(pet.x > pet.headX && pet.headX > pet.bodyX && pet.bodyX > pet.hairX && pet.hairX > 0)
  tick(pet, 65, { gx: 1, gy: 1 })
  assert.ok(param(pet, 'AngleX') > 2.4 && param(pet, 'EyeBallX') > 0.6)
  tick(pet, 160, { gx: 1, gy: 1 })
  assert.ok(pet.x < 0.22)
  tick(pet, 20, { gx: 1, gy: 1, near: true })
  assert.ok(pet.x > 0.99)
  tick(pet, 60, { idle: true })
  assert.equal(param(pet, 'EyeBallX'), 0)
})
test('cheek taps, drag momentum, hand glance and loop mode stay independent', () => {
  const pet = model()
  for (const x of [590, 980]) {
    pet.tap('cheek', x)
    tick(pet, 2)
    assert.equal(Math.sign(pet.tilt.x), x < 800 ? 1 : -1)
    tick(pet, 60)
  }
  pet.tap('hand')
  tick(pet, 12)
  assert.ok(param(pet, 'EyeBallY') < -0.3)
  tick(pet, 60)
  tick(pet, 10, { drag: 1, dragY: -1 })
  assert.ok(pet.sway > 0.8 && pet.lift < -0.8)
  pet.drop(1, -1)
  tick(pet, 2)
  assert.ok(pet.tilt.x > 0.6 && pet.bounce > 0)
  pet.setMode(true)
  pet.tap('star')
  pet.drop(1, 1)
  tick(pet, 10)
  assert.equal(pet.bounce, 0)
  assert.equal(pet.action, null)
  assert.equal(pet.springActive, false)
  pet.setMode(false)
  pet.react('nod')
  tick(pet, 35)
  assert.ok(param(pet, 'EyeLOpen') < 0.1)
  tick(pet, 25)
  assert.ok(param(pet, 'EyeLOpen') > 0.9)
})
test('hold, drag, pause and return never feed rounded window sizes back into movement', () => {
  for (const scale of [1, 1.25, 1.5, 1.995, 2]) {
    const moves = []
    const origin = { x: -250, y: 85 }
    let reads = 0
    const gesture = startDrag(
      {
        cursor: () => origin,
        bounds: () => {
          reads++
          return { x: -380, y: 21, width: 388, height: 540 }
        },
        move: (...args) => {
          moves.push(args)
          return true
        },
      },
      scale,
    )
    for (let i = 0; i < 512; i++) gesture.update()
    gesture.update({ x: origin.x + Math.ceil(scale * 5) - 1, y: origin.y })
    assert.equal(gesture.moved, false)
    assert.equal(moves.length, 0)
    const target = { x: origin.x + 38, y: origin.y - 60 }
    for (let i = 0; i < 512; i++) gesture.update(target)
    assert.equal(gesture.moved, true)
    assert.deepEqual(gesture.sample(), { dx: 38 / scale, dy: -60 / scale })
    assert.deepEqual(gesture.sample(), { dx: 0, dy: 0 })
    gesture.update(null)
    gesture.update(origin)
    assert.deepEqual(moves, [
      [-342, -39],
      [-380, 21],
    ])
    assert.equal(reads, 1)
  }
})
test('size, restored location, negative coordinates and disconnected monitor', () => {
  const a = { x: -1920, y: 0, width: 1920, height: 1040 }
  const b = fit(settings({ height: 344 }), a)
  assert.ok(b.x + b.width < 0)
  const c = fit(settings({ height: 520 }), a, b)
  assert.equal(b.y + b.height, c.y + c.height)
  assert.equal(c.x + c.width / 2 + (520 * 3) / 8, 0)
  const d = fit(settings({ ...c, height: 800 }), { x: 0, y: 0, width: 640, height: 480 })
  assert.equal(d.x + d.width / 2 - (388 * 3) / 8, 0)
  assert.ok(d.height <= 480 && d.y >= 0)
  assert.equal(settings({ top: 'yes', height: 1, pass: 'true' }).pass, false)
})
test('reserved space leaves the pet at its saved location above and below the bubble', () => {
  const area = { x: -1200, y: -90, width: 1200, height: 1000 }
  for (const y of [-90, -30, 200, 500]) {
    const base = fit(settings({ x: -450, y, height: 196 }), area)
    const {
      bounds,
      insets: { above, below },
    } = petFrame(base, area)
    assert.equal(below, y < 0 ? 200 : 0)
    assert.equal(above, y < 0 ? 0 : 114)
    assert.equal(bounds.y + above, base.y)
    assert.equal(bounds.y + bounds.height - below, base.y + base.height)
    assert.ok(bounds.y >= area.y && bounds.y + bounds.height <= area.y + area.height)
  }
})

test('X6 矮工作区选较宽裕的一端，保持原有画布起点、尺寸和完整窗口', () => {
  for (const height of [196, 344]) {
    for (const gap of [0, 8, 60, 86, 96, 149, 155, 190, 199, 201, 240]) {
      const area = { x: -1280, y: 8, width: 1280, height: height + 86 + gap }
      for (const distance of [0, 20, 37, 88, 110, 185]) {
        const base = fit(settings({ x: -500, y: area.y + distance, height }), area)
        const {
          bounds,
          insets: { above, below },
        } = petFrame(base, area)
        assert.equal(bounds.y + above + 86, base.y + 86)
        assert.equal(bounds.height - above - below, base.height)
        assert.ok(bounds.y >= area.y && bounds.y + bounds.height <= area.y + area.height)
        if (distance === 0 && gap >= 86) assert.equal(below, Math.min(200, gap))
      }
    }
  }
})
test('quotes ignore empty and comment lines, and rotate without adjacent duplicates', () => {
  assert.equal(
    pick(['', '# comment', 'one', 'two'], 'one', () => 0),
    'two',
  )
  assert.equal(pick(['  喵  '], null), '喵')
})
