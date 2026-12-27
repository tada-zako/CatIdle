import { P2LPlayer } from '../../vendor/psd2live/p2l.js'
import { Pet } from './motion.mjs'
import { Sparks, springScale } from './effects.mjs'
import { createInteraction, pointerMotion, targetAt } from './interaction.mjs'

const runtimeUrl = new URL('../../vendor/psd2live/p2l_runtime.wasm', import.meta.url)
async function bytes(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error('Could not load ' + url + ' (' + res.status + ')')
  return new Uint8Array(await res.arrayBuffer())
}

// One model canvas and a pointer-transparent effects canvas with the same bottom edge.
export async function createScene({ canvas, effects, modelUrl }) {
  const [wasm, model] = await Promise.all([bytes(runtimeUrl), bytes(modelUrl)])
  const { instance } = await WebAssembly.instantiate(wasm, {})
  const p = await P2LPlayer.fromBytes(canvas, instance.exports, model)
  p.view.zoom = 0.985
  const pet = new Pet(p)
  const sparks = new Sparks(effects, canvas)
  const input = createInteraction(p, pet, sparks)
  function draw(dt = 0) {
    const [sx, sy] = springScale(pet.bounce)
    canvas.style.transform = pet.bounce ? 'scale(' + sx + ',' + sy + ')' : ''
    p.draw()
    sparks.draw(dt)
  }
  const pixel = new Uint8Array(4)
  // Only sample the single pixel under the system pointer, immediately after drawing.
  function opaque(x, y) {
    const r = canvas.getBoundingClientRect()
    const i = Math.floor(((x - r.left) * canvas.width) / r.width),
      j = Math.floor(((y - r.top) * canvas.height) / r.height)
    if (i < 0 || j < 0 || i >= canvas.width || j >= canvas.height) return false
    p.gl.readPixels(i, canvas.height - j - 1, 1, 1, p.gl.RGBA, p.gl.UNSIGNED_BYTE, pixel)
    return pixel[3] > 38
  }

  return {
    pet,
    p,
    sparks,
    draw,
    opaque,
    input,
    targetAt: (x, y) => targetAt(p, x, y),
    advance(dt, pointer, options) {
      pet.tick(dt, pointerMotion(p, pointer, options))
      draw(dt)
    },
    dispose() {
      sparks.clear()
      canvas.style.transform = ''
      p.dispose()
    },
  }
}
