// Explicit --pet-smoke only. The test instance uses a temporary profile and stays hidden.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({
  app,
  win,
  mover,
  tray,
  resize,
  change,
  reset,
  save,
  config,
  menu,
  ready,
  companion,
  ignoring,
}) => {
  const out = path.resolve('smoke')
  fs.mkdirSync(out, { recursive: true })
  const run = (code) => win.webContents.executeJavaScript(code)
  for (let i = 0; i < 100 && !ready(); i++) await wait(150)
  assert.ok(ready(), 'renderer did not start')
  const report = await run(`(()=>{
    const {pet,p,render,opaque}=testPet
    const r=p.canvas.getBoundingClientRect()
    render()
    return {parameters:p.parameters.length,meshes:p.meshes.length,clips:p.clipNames,
     head:opaque(r.width/2,r.top+r.height*.42),corner:opaque(1,r.top+1),air:opaque(40,20),alpha:p.gl.getContextAttributes().alpha}
  })()`)
  console.log(JSON.stringify(report))
  assert.equal(report.parameters, 49)
  assert.equal(report.meshes, 42)
  assert.ok(report.alpha && report.head && !report.corner && !report.air)
  assert.ok(!tray.isDestroyed() && menu.items.length > 8)
  const frameProbe = async () =>
    run(`(()=>{
    const {step,pet}=testPet
    for(let i=0;i<16;i++)step({x:-120,y:92})
    return [pet.headX,pet.headY]
  })()`)
  const [left, up] = await frameProbe()
  assert.ok(left < -0.8 && up > 0.5)
  change('follow')
  assert.ok((await frameProbe()).every((v) => Math.abs(v) < 0.05))
  change('follow')
  // Exercise actual Win32 moves on the isolated hidden pet without touching the cursor.
  const { startDrag } = require('./drag.cjs')
  const scale = require('electron').screen.getDisplayMatching(win.getBounds()).scaleFactor
  const before = mover.bounds(),
    origin = mover.cursor()
  assert.ok(origin && before)
  const gesture = startDrag(mover, scale, origin)
  let boundsNotifications = 0
  const countResize = () => boundsNotifications++
  const readCanvas = () => run('testPet.p.draw();[testPet.p.canvas.width,testPet.p.canvas.height]')
  const canvasSize = await readCanvas()
  win.on('resize', countResize)
  for (let i = 0; i < 120; i++) {
    const dx = -Math.round((1 - Math.cos((i * Math.PI) / 60)) * 40)
    const dy = -Math.round((1 - Math.cos((i * Math.PI) / 60)) * 20)
    const pos = { x: origin.x + dx, y: origin.y + dy }
    gesture.update(pos)
    if (i === 60) for (let j = 0; j < 512; j++) gesture.update(pos)
    const b = mover.bounds()
    assert.equal(b.width, before.width)
    assert.equal(b.height, before.height)
    if (gesture.moved) assert.deepEqual([b.x, b.y], [before.x + dx, before.y + dy])
    if (i % 10 === 0) {
      await wait(10)
      assert.deepEqual(await readCanvas(), canvasSize)
    }
  }
  gesture.update(origin)
  await wait(50)
  win.removeListener('resize', countResize)
  assert.ok(gesture.moved)
  assert.deepEqual(mover.bounds(), before)
  assert.deepEqual(await readCanvas(), canvasSize)
  report.drag = {
    scale,
    movesTested: 120,
    holdSamples: 512,
    boundsNotifications,
    canvasSize,
    unchangedSize: true,
  }
  console.log(report.drag)
  // Run the same hit handlers and composited animation used on the desktop.
  await run(`window.hitRig=(x,y)=>{
    const {p}=testPet
    const c=p.canvas, r=c.getBoundingClientRect()
    const scale=Math.min(c.clientWidth/p.width,c.clientHeight/p.height)*p.view.zoom
    const clientX=r.left+r.width*(.5+(x-p.width/2)*scale/c.clientWidth)
    const clientY=r.top+r.height*(.5+(y-p.height/2)*scale/c.clientHeight)
    for(const name of ['pointerdown','pointerup']) c.dispatchEvent(
      new PointerEvent(name,{button:0,pointerId:1,clientX,clientY}))
  };void 0`)
  const initialHeight = await run('testPet.p.canvas.getBoundingClientRect().height')
  const pose = async (label, setup) => {
    const data = await run(`(()=>{
      const {pet,p,draw,sparks}=testPet
      const advance=(n,opts)=>{for(let i=0;i<n;i++){pet.tick(1/60,opts);draw(1/60)}}
      ${setup}
      const r=p.canvas.getBoundingClientRect()
      return {part:pet.touch?.part, count:sparks.items.length, h:r.height/${initialHeight},
        backing:[p.canvas.width,p.canvas.height], action:pet.action?.kind}
    })()`)
    await win.webContents.capturePage(undefined, { stayHidden: true })
    await wait(100)
    const image = await win.webContents.capturePage(undefined, { stayHidden: true })
    fs.writeFileSync(path.join(out, label + '.png'), image.toPNG())
    assert.deepEqual(data.backing, canvasSize)
    assert.deepEqual(mover.bounds(), before)
    return data
  }
  const press = await pose('press', 'hitRig(720,505);advance(4)')
  assert.equal(press.part, 'head')
  assert.ok(press.h < 0.96 && press.count === 4)
  const rebound = await pose('rebound', 'advance(8)')
  assert.ok(rebound.h > 1.01)
  const sparkle = await pose('sparkle', 'hitRig(1155,575);advance(20)')
  assert.equal(sparkle.part, 'star')
  assert.equal(sparkle.action, 'wink')
  assert.ok(sparkle.count >= 7)
  const rest = await pose(
    'follow-left',
    'for(let i=0;i<120;i++)pet.tick(1/30,{gx:-1,gy:1,near:true});draw(4)',
  )
  assert.equal(rest.count, 0)
  assert.ok(Math.abs(rest.h - 1) < 0.001)
  await pose('follow-right', 'for(let i=0;i<30;i++)pet.tick(1/30,{gx:1,gy:-1,near:true});draw(1)')
  report.spring = { press: press.h, rebound: rebound.h, rest: rest.h, star: sparkle.part }
  console.log(report.spring)
  if (!app.isPackaged && process.argv.includes('--pet-preview'))
    await require('../scripts/preview.cjs')(run)
  await run(
    'testPet.pet.setMode(true);testPet.pet.setMode(false);testPet.bubble.classList.remove("on")',
  )
  const snapshot = async (name, setup) => {
    const image = await run(
      `(()=>{const {p,pet}=testPet; ${setup}; p.draw(); return p.canvas.toDataURL()})()`,
    )
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(image.split(',')[1], 'base64'))
  }
  await snapshot('rest', 'pet.tick(.03)')
  for (const kind of ['smirk', 'wink', 'shy', 'pet']) {
    await snapshot(kind, `pet.react('${kind}');for(let i=0;i<20;i++)pet.tick(.04)`)
  }
  await snapshot('sleep', 'for(let i=0;i<110;i++)pet.tick(.04,{idle:true})')
  await snapshot('loop', 'pet.setMode(true);for(let i=0;i<264;i++)pet.tick(1/30)')
  await run('testPet.pet.setMode(false)')
  win.webContents.send('react', 'wink')
  await wait(80)
  assert.equal(await run('testPet.pet.action.kind'), 'wink')
  await run(`(()=>{const canvas=testPet.p.canvas; for(const name of ['pointerdown','pointerup'])
    canvas.dispatchEvent(new PointerEvent(name,{button:0,pointerId:1,clientX:119,clientY:246}))})()`)
  await wait(120)
  await run('testPet.draw()')
  assert.ok(
    await run("testPet.line.textContent.length>0 && testPet.bubble.classList.contains('on')"),
  )
  await win.webContents.capturePage(undefined, { stayHidden: true })
  await wait(350)
  report.speech = await run(`(()=>{
    const {bubble,line,pet,p}=testPet
    for(const anim of bubble.getAnimations())anim.finish()
    pet.tick(.06)
    p.draw()
    return {opacity:getComputedStyle(bubble).opacity,y:line.getBoundingClientRect().top,caption:line.textContent}
  })()`)
  console.log(report.speech)
  await wait(100)
  const bubble = await win.webContents.capturePage(undefined, { stayHidden: true })
  assert.ok(!bubble.isEmpty())
  fs.writeFileSync(path.join(out, 'quote.png'), bubble.toPNG())
  const { width, height } = bubble.getSize()
  assert.ok(
    bubble
      .crop({ x: 0, y: 0, width, height: Math.round(height * 0.19) })
      .toBitmap()
      .some((v, i) => i % 4 === 3 && v > 0),
    'speech bubble not drawn',
  )
  const click = async (name) => {
    await run(`document.querySelector('#notice [data-action="${name}"]').click()`)
    await wait(100)
  }
  const noticeText = () => run("document.querySelector('#notice').innerText")
  const capture = async (w, name) => {
    await w.webContents.capturePage(undefined, { stayHidden: true })
    await wait(180)
    const image = await w.webContents.capturePage(undefined, { stayHidden: true })
    fs.writeFileSync(path.join(out, name + '.png'), image.toPNG())
  }
  companion.deck.replay()
  await wait(100)
  assert.match(await noticeText(), /演示/)
  assert.equal(await run("testPet.bubble.classList.contains('on')"), false)
  const point = async (x, y) => {
    await run(`testPet.step({x:${x},y:${y}})`)
    await wait(65)
    return ignoring()
  }
  assert.equal(await point(40, 20), false)
  assert.equal(await point(1, 1), true)
  assert.equal(await point(40, 20), false)
  change('pass')
  assert.equal(await point(40, 20), true)
  change('pass')
  await click('auto')
  await click('next')
  await click('next')
  assert.match(await noticeText(), /不同缩放/)
  await capture(win, 'suggestion')
  await click('next')
  assert.match(await noticeText(), /滚轮/)
  await click('back')
  await click('adopt')
  assert.match(await noticeText(), /已暂存，未发送/)
  await capture(win, 'adopt')
  await click('cancel')
  await click('adopt')
  await click('confirm')
  assert.match(await noticeText(), /已模拟发送/)
  await click('close')
  assert.ok(await run("document.querySelector('#notice').hidden"))
  const options = await companion.open()
  const setup = (code) => options.webContents.executeJavaScript(code)
  await wait(250)
  assert.equal(await setup("document.querySelector('#predict').checked"), true)
  await capture(options, 'preferences')
  await setup(
    "document.querySelector('#predict').click();document.querySelector('#url').value='https://fixture.invalid/test';document.querySelector('#key').value='test-only';document.querySelector('#apply').click()",
  )
  await wait(300)
  const publicView = await setup('window.preferences.get()')
  assert.ok(publicView.hasKey && !publicView.predict && !publicView.cipher && !publicView.key)
  assert.equal(await setup("document.querySelector('#key').value"), '')
  assert.ok(
    !fs
      .readFileSync(path.join(path.dirname(config), 'companion.json'), 'utf8')
      .includes('test-only'),
  )
  options.close()
  companion.deck.replay()
  await wait(100)
  await click('next')
  assert.doesNotMatch(await noticeText(), /采纳/)
  await click('close')
  report.companion = { demo: true, passThrough: true, settings: true, encryption: true }
  if (companion.integration) {
    await require('./integration.cjs')({
      win,
      config,
      click,
      run,
      noticeText,
      open: companion.open,
      ...companion.integration,
    })
    report.companion.integration = true
  }
  console.log(report.companion)
  resize(440)
  // At fractional DPI a transparent window's native bounds can round outwards.
  report.resized = win.getBounds()
  assert.ok(Math.abs(report.resized.height - 526) <= 3)
  change('pass')
  change('sparkles')
  change('top')
  change('loop')
  save()
  const settings = JSON.parse(fs.readFileSync(config, 'utf8'))
  assert.ok(
    settings.pass &&
      !settings.top &&
      settings.loop &&
      settings.height === 440 &&
      settings.sparkles === false,
  )
  reset()
  assert.ok(Math.abs(win.getBounds().height - 430) <= 3)
  await wait(100)
  assert.ok(await run('testPet.pet.loop'))
  fs.writeFileSync(
    path.join(out, 'result.json'),
    JSON.stringify({ ...report, settings: true, quotes: true, passed: true }, null, 2),
  )
  console.log('CatIdle smoke OK')
  app.quit()
}
