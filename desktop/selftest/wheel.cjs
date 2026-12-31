const assert = require('node:assert/strict')
const { setTimeout: wait } = require('node:timers/promises')
module.exports = async function ({
  win,
  mover,
  run,
  point,
  click,
  noticeText,
  companion,
  change,
  capture,
  dpi,
  h,
  menu,
  below,
}) {
  const native = mover.bounds()
  const history = companion.fixture.history
  const open = async () => {
    const [x, y] = await run(
      '(()=>{testPet.draw();const r=testPet.p.canvas.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height*.42]})()',
    )
    assert.equal(await point(x, y), false)
    assert.ok(await run("!document.getElementById('star').hidden"))
    await run("document.getElementById('star').click()")
    await wait(70)
    assert.ok(await run("!document.getElementById('wheel').hidden"))
  }
  await open()
  await serviceStar()
  async function serviceStar() {
    await run("document.querySelector('#fold').click()")
    await wait(70)
    await run(
      'testPet.step({x:testPet.p.canvas.offsetLeft+testPet.p.canvas.clientWidth/2,y:testPet.p.canvas.offsetTop+testPet.p.canvas.clientHeight*.42})',
    )
    await capture(win, 'daily-' + dpi + '-' + h + '-entry')
    const free = await run(`(()=>{
      const b=document.getElementById('star').getBoundingClientRect()
      return b.width>0&&!testPet.opaque(b.x+b.width/2,b.y+b.height/2)
    })()`)
    assert.ok(free, '独立入口不能覆盖模型发饰')
    await open()
  }
  await capture(win, 'daily-' + dpi + '-' + h + '-wheel' + (below ? '-below' : ''))
  const placement = await run(`(()=>{
    testPet.draw()
    const buttons=[...document.querySelectorAll('#wheel button')].map(b=>b.getBoundingClientRect())
    return buttons.map(b=>{
      const x=b.x+b.width/2, y=b.y+b.height/2
      const overlap=buttons.some(c=>c!==b && Math.hypot(c.x+c.width/2-x,c.y+c.height/2-y)<(c.width+b.width)/2)
      return {x,y,inside:b.x>=0&&b.y>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,overlap,clear:!testPet.opaque(x,y)}
    })
  })()`)
  assert.equal(placement.length, 6)
  assert.ok(
    placement.every((b) => b.inside && !b.overlap && b.clear),
    JSON.stringify(placement),
  )
  for (const { x, y } of placement) assert.equal(await point(x, y), false)
  assert.equal(await point(1, 1), true)
  assert.deepEqual(mover.bounds(), native)
  const select = async (action) => {
    await run(`document.querySelector('[data-wheel=${action}]').click()`)
    await wait(100)
    assert.equal(await run("document.getElementById('wheel').hidden"), true)
  }
  if (below) {
    await run("document.querySelector('#fold').click()")
    await wait(80)
    assert.equal(await point(placement[1].x, placement[1].y), true)
    return
  }
  await run(`(()=>{
    const button=document.querySelector('[data-wheel=hello]')
    for(const [name,x] of [['pointerdown',10],['pointermove',23],['click',10]])button.dispatchEvent(new PointerEvent(name,{button:0,screenX:x,detail:1,bubbles:true}))
  })()`)
  await wait(100)
  assert.ok(await run("!document.getElementById('wheel').hidden"))
  assert.equal(history.view().rows.length, 0)
  await run("window.dispatchEvent(new Event('blur'))")
  await wait(80)
  assert.ok(await run("document.getElementById('wheel').hidden"))
  for (const key of ['pass', 'loop']) {
    await open()
    change(key)
    await wait(80)
    assert.ok(await run("document.getElementById('wheel').hidden"))
    change(key)
    await wait(80)
  }
  menu.items.find((i) => i.label === '逗逗她').submenu.items[0].click()
  await wait(100)
  assert.ok(await run("!document.getElementById('wheel').hidden"))
  await run("document.querySelector('#fold').click()")
  await wait(80)
  for (const [action, kind] of [
    ['hello', 'wink'],
    ['love', 'shy'],
    ['bonk', 'shake'],
    ['bye', 'nod'],
  ]) {
    await open()
    await select(action)
    assert.equal(await run('testPet.pet.action.kind'), kind)
    assert.doesNotMatch(await noticeText(), /演示/)
    assert.ok(await run("getComputedStyle(testPet.bubble).display==='none'"))
    assert.ok((await noticeText()).length > 3)
    if (action === 'bonk')
      assert.ok(await run('testPet.pet.springActive&&!testPet.sparks.items.length'))
    if (action === 'love') assert.ok(await run('testPet.sparks.items.some(s=>s.heart)'))
    await run(`for(let i=0;i<${action === 'bonk' ? 2 : 12};i++)testPet.step({x:0,y:0})`)
    // 隐藏窗口只在请求合成帧时绘制，每个动作都取帧并等待显示回执
    await capture(win, 'daily-' + dpi + '-' + h + '-' + action)
    assert.equal(history.view().rows[0]?.display, 'displayed', action)
    await click('close')
    assert.deepEqual(mover.bounds(), native)
  }
  assert.ok(!win.isFocused())
  await open()
  await select('todos')
  await wait(240)
  const panel = companion.tasks.fixture.window()
  assert.ok(panel && !panel.isDestroyed())
  assert.equal(
    await panel.webContents.executeJavaScript("document.querySelector('#title').value"),
    '',
  )
  panel.close()
  await wait(80)
  assert.equal(history.view().rows.length, 4)
  assert.ok(
    history
      .view()
      .rows.every(
        (r) => r.source === 'wheel' && r.phase === 'not_called' && r.display === 'displayed',
      ),
    JSON.stringify(
      history.view().rows.map(({ phase, source, display }) => ({ phase, source, display })),
    ),
  )
  history.clear()
}
