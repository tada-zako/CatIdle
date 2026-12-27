import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createScene } from '../packages/core/player.mjs'
import { createInteraction, pointerMotion, targetAt } from '../packages/core/interaction.mjs'
import files from '../desktop/files.cjs'

test('core loads without Electron, the DOM or loading the model', () => {
  assert.equal(typeof createScene, 'function')
  for (const file of ['motion', 'interaction', 'effects', 'player']) {
    const source = readFileSync(new URL('../packages/core/' + file + '.mjs', import.meta.url), 'utf8')
    assert.doesNotMatch(source, /window\.desktop|node:|from ['"]electron|\.\.\/desktop\//)
  }
})
test('v4.0.0 runtime and player match the original Web export', async () => {
  for (const [name, hash] of Object.entries({
    'p2l.js': 'ecd8aa4ce453b088ce92c73abcfb5246e12d246b385a27a4f557d8052a73a835',
    'p2l_runtime.wasm': '5a5538ef608002ac283ca79f850e3e66cc18b42f8e4dbabc42565979897687eb',
  })) {
    const bytes = readFileSync(new URL('../vendor/psd2live/' + name, import.meta.url))
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash)
    if (name.endsWith('.wasm')) {
      const { instance } = await WebAssembly.instantiate(bytes, {})
      assert.equal(typeof instance.exports.p2l_set_parameter, 'function')
    }
  }
  assert.deepEqual(
    Object.keys(files).filter((f) => f.endsWith('.p2lrt')),
    ['assets/models/CatIdle/CatIdle.p2lrt'],
  )
})
test('a stage offset in a page supports the same hit zones and normalized drag', () => {
  const p = {
    canvas: {
      clientWidth: 432,
      clientHeight: 576,
      getBoundingClientRect: () => ({ width: 432, height: 576, left: 230, top: 80 }),
    },
    width: 1728,
    height: 2304,
    view: { zoom: 1, x: 0, y: 0 },
  }
  const point = { x: 520, y: 225, dx: 48, dy: -12 }
  const target = targetAt(p, point.x, point.y)
  assert.equal(target.part, 'star')
  const pointer = pointerMotion(p, point, { follow: true, dragging: true })
  assert.equal(pointer.gx, 0)
  assert.equal(pointer.drag, 1)
  assert.equal(pointer.dragY, -0.5)
  const events = []
  const interaction = createInteraction(
    p,
    { tap: (part) => events.push(part), stroke: () => true },
    { burst: (heart) => events.push(heart) },
  )
  interaction.tap(target, point.x, point.y, true)
  interaction.tap(target, point.x, point.y, false)
  for (const [i, x] of [360, 470, 375].entries()) interaction.stroke(100 + i * 20, x, 235, true, true)
  assert.deepEqual(events, ['star', false, 'star', true])
})
