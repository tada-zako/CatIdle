const assert = require('node:assert/strict')
const { setTimeout: wait } = require('node:timers/promises')
module.exports = async function ({ win, mover, edge, reset, run, click, capture, dpi, companion }) {
  const rows = []
  const openWheel = async () => {
    await run("document.getElementById('star').click()")
    await wait(100)
    assert.ok(await run("!document.getElementById('wheel').hidden"))
  }
  const geometry = () =>
    run(
      '(' +
        function () {
          const rect = (q) => document.querySelector(q).getBoundingClientRect()
          const surface = testPet.p.canvas
          testPet.draw()
          const canvas = surface.getBoundingClientRect()
          const buttons = [...document.querySelectorAll('#wheel button')].map((b) =>
            b.getBoundingClientRect(),
          )
          const box = rect('#notice')
          const fold = rect('#fold')
          const fit = (b) =>
            b.x >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight
          return {
            buttons: buttons.length,
            mirrored: fold.x + fold.width / 2 < canvas.left + canvas.width / 2,
            visible: buttons.every(fit),
            separate: buttons.every(
              (b) =>
                !buttons.some(
                  (c) =>
                    b !== c &&
                    Math.hypot(
                      c.x + c.width / 2 - b.x - b.width / 2,
                      c.y + c.height / 2 - b.y - b.height / 2,
                    ) <
                      (c.width + b.width) / 2,
                ),
            ),
            clear: buttons.every((b) => !testPet.opaque(b.x + b.width / 2, b.y + b.height / 2)),
            above: buttons.every((b) => b.bottom <= canvas.top + 1),
            below: buttons.every((b) => b.top >= canvas.bottom - 1),
            canvas: [canvas.top, canvas.bottom],
            buffer: [surface.width, surface.height],
            expected: [surface.clientWidth, surface.clientHeight].map((v) =>
              Math.round(v * devicePixelRatio),
            ),
            card: [box.top, box.bottom],
            complete:
              fit(box) &&
              document.querySelector('#notice').scrollWidth <=
                document.querySelector('#notice').clientWidth,
            noticeFree: box.top >= canvas.bottom - 2 || box.bottom <= canvas.top + 2,
            width: innerWidth,
            height: innerHeight,
          }
        }.toString() +
        ')()',
    )
  for (const height of [196, 344]) {
    for (const where of ['top-left', 'bottom-right', 'short']) {
      const location = edge(height, where)
      await wait(250)
      const native = mover.bounds()
      const actual = win.getBounds()
      assert.ok(
        Math.abs(actual.x - location.x) <= 2 && Math.abs(actual.y - location.y) <= 2,
        JSON.stringify({ actual, location }),
      )
      const screenshot = (name) =>
        capture(win, 'daily-' + dpi + '-' + height + '-' + where + '-' + name)
      assert.ok(Math.abs((await run('testPet.p.canvas.clientHeight')) - height) <= 2)
      companion.deck.replay('story', { predict: true })
      await wait(140)
      await click('jump')
      await click('adopt')
      const prior = companion.fixture.current()
      assert.equal(prior.stage, 'saved')
      await screenshot('saved')
      const box = await geometry()
      assert.deepEqual(box.buffer, box.expected, JSON.stringify({ where, height, box }))
      assert.ok(box.complete, JSON.stringify({ where, height, box }))
      assert.ok(box.noticeFree, JSON.stringify({ where, height, box }))
      await openWheel()
      await screenshot('wheel')
      const b = await geometry()
      assert.deepEqual(b.buffer, b.expected, JSON.stringify({ where, height, b }))
      assert.equal(b.buttons, 6)
      assert.equal(b.mirrored, where === 'bottom-right')
      assert.ok(b.visible && b.separate, JSON.stringify({ where, height, b }))
      // 近耳扇形可进入画布透明区域，每个圆心都要避开角色并能命中按钮
      assert.ok(b.clear, JSON.stringify({ where, height, b }))
      assert.ok(
        await run("getComputedStyle(document.querySelector('#notice')).visibility==='hidden'"),
      )
      assert.deepEqual(mover.bounds(), native)
      await run("document.querySelector('[data-wheel=todos]').click()")
      await wait(250)
      const panel = companion.tasks.fixture.window()
      assert.ok(panel && !panel.isDestroyed())
      panel.close()
      await wait(120)
      const current = companion.fixture.current()
      assert.equal(current.id, prior.id)
      assert.equal(current.stage, 'saved')
      assert.equal(current.playCue, false)
      assert.deepEqual(mover.bounds(), native)
      assert.equal(win.isFocused(), false)
      await click('close')
      assert.deepEqual(mover.bounds(), native)
      assert.ok(!companion.hasNotice())
      rows.push({
        height,
        where,
        workHeight: location.height,
        buffer: b.buffer,
        above: b.above,
        below: b.below,
        clear: b.clear,
        stable: true,
      })
    }
  }
  reset()
  await wait(120)
  console.log('Corners', JSON.stringify(rows))
  return rows
}
