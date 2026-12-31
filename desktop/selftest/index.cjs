// Explicit --pet-smoke only. The test instance uses a temporary profile and stays hidden.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
module.exports = async ({
  app,
  upgrade,
  win,
  mover,
  toTop,
  edge,
  tray,
  resize,
  change,
  reset,
  save,
  config,
  menu,
  ready,
  companion,
  restartCompanion,
  ignoring,
}) => {
  const folder = process.env.CATIDLE_SMOKE_DIR || ''
  if (
    folder &&
    (!/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(folder) ||
      /^(?:con|nul|aux|prn|com\d|lpt\d)$/i.test(folder))
  )
    throw Error('无效的 CATIDLE_SMOKE_DIR 子目录名')
  const out = path.resolve('smoke', folder)
  fs.mkdirSync(out, { recursive: true })
  const run = (code) => win.webContents.executeJavaScript(code)
  for (let i = 0; i < 100 && !ready(); i++) await wait(150)
  assert.ok(ready(), 'renderer did not start')
  const report = await run(`(()=>{
    const {pet,p,render,opaque}=testPet
    const r=p.canvas.getBoundingClientRect()
    render()
    return {parameters:p.parameters.length,meshes:p.meshes.length,clips:p.clipNames,
     head:opaque(r.left+r.width/2,r.top+r.height*.42),corner:opaque(r.left+1,r.top+1),air:opaque(40,20),alpha:p.gl.getContextAttributes().alpha}
  })()`)
  console.log(JSON.stringify(report))
  assert.equal(report.parameters, 49)
  assert.equal(report.meshes, 42)
  assert.ok(report.alpha && report.head && !report.corner && !report.air)
  assert.ok(
    !tray.isDestroyed() &&
      menu.items.length === 7 &&
      menu.items.some((i) => i.label.startsWith('便签')),
  )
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
  const { startDrag } = require('../drag.cjs')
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
  if (!app.isPackaged) await require('../../scripts/cue-probe.cjs').probeCue(run)
  if (!app.isPackaged && process.argv.includes('--pet-preview'))
    await require('../../scripts/preview.cjs')(run, out)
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
    canvas.dispatchEvent(new PointerEvent(name,{button:0,pointerId:1,clientX:canvas.offsetLeft+119,clientY:246}))})()`)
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
  const [top, bottom, viewport] = await run(`(()=>{
    const r=testPet.bubble.getBoundingClientRect()
    return [r.top,r.bottom,innerHeight]
  })()`)
  assert.ok(report.speech.y >= top)
  const speechTop = Math.round((height * top) / viewport)
  assert.ok(
    bubble
      .crop({
        x: 0,
        y: speechTop,
        width,
        height: Math.round((height * bottom) / viewport) - speechTop,
      })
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
    // 隐藏窗口在截图时才推进合成帧，静态截图取控件动画终态，逐帧检查单独执行
    if (w !== win || name.includes('wheel')) {
      await w.webContents.executeJavaScript(`(() => {
        const root = document.getElementById('wheel') || document.body
        for (const a of root.getAnimations({subtree:true})) {
          if (a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish()
        }
      })()`)
    }
    await wait(180)
    const image = await w.webContents.capturePage(undefined, { stayHidden: true })
    fs.writeFileSync(path.join(out, name + '.png'), image.toPNG())
  }
  const dpi = await run('window.devicePixelRatio')
  if (upgrade) {
    const checked = await upgrade({
      companion,
      win,
      run,
      click,
      noticeText,
      capture,
      dpi,
      restartCompanion,
    })
    report.upgrade = checked.result
    companion = checked.companion
  }
  if (companion.integration)
    report.edges = await require('./edge.cjs')({
      win,
      mover,
      edge,
      reset,
      run,
      click,
      capture,
      dpi,
      companion,
    })
  const checkCross = () =>
    require('./cross.cjs')({
      companion,
      restartCompanion,
      win,
      mover,
      config,
      run,
      click,
      noticeText,
      capture: (w, name) => capture(w, 'daily-' + dpi + '-' + name),
    })
  if (companion.integration && process.argv.includes('--pet-cross-only')) {
    const cross = await checkCross()
    fs.writeFileSync(path.join(out, 'cross.json'), JSON.stringify(cross, null, 2))
    app.quit()
    return
  }
  if (!app.isPackaged && process.argv.includes('--pet-menu'))
    await require('../../scripts/menu-preview.cjs')(menu, win, out, dpi)
  const shoot = (w, name) => capture(w, 'v05-' + dpi + '-' + name)
  const point = async (x, y) => {
    await run(`testPet.step({x:${x},y:${y}})`)
    await wait(75)
    return ignoring()
  }
  const checkWheel = (h, below = false) =>
    require('./wheel.cjs')({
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
    })
  for (const h of [344, 196]) {
    resize(h)
    await wait(200)
    const dims = await run('testPet.p.canvas.clientHeight')
    const native = mover.bounds()
    await checkWheel(h)
    companion.deck.replay('story', { predict: true })
    await wait(200)
    await run('testPet.draw()')
    await capture(win, 'v06-' + dpi + '-' + h + '-story')
    await click('close')
    assert.deepEqual(mover.bounds(), native)
    assert.equal(companion.deck.replay('chat'), 'quiet')
    assert.equal(companion.hasNotice(), false)
    companion.deck.replay('open')
    // A transient Win32 move can present the previous texture in the new
    // position even if the renderer catches up before the next screenshot.
    assert.deepEqual(mover.bounds(), native, 'replay moved the native pet window')
    await wait(220)
    assert.match(await noticeText(), /演示/)
    assert.equal(await run("testPet.bubble.classList.contains('on')"), false)
    const verify = async (label) => {
      await run('testPet.draw()')
      await shoot(win, h + '-' + label)
      const [height, top, bottom, y] = await run(
        "(()=>{const c=testPet.p.canvas,r=document.querySelector('#notice').getBoundingClientRect();return [c.clientHeight,r.top,r.bottom,c.getBoundingClientRect().top]})()",
      )
      console.log({ dpi, h, label, height, top, bottom, y })
      assert.ok(
        Math.abs(height - dims) <= 2 && top >= 0 && (bottom <= y + 4 || top >= y + height - 3),
      )
      assert.deepEqual(mover.bounds(), native)
      return top + 18
    }
    const hitY = await verify('line')
    const hitX = await run("document.querySelector('#notice').getBoundingClientRect().left+39")
    assert.equal(await point(hitX, hitY), false)
    assert.equal(await point(1, 1), true)
    change('pass')
    assert.equal(await point(hitX, hitY), true)
    change('pass')
    await click('next')
    assert.match(await noticeText(), /请验证高 DPI/)
    await verify('choice')
    await click('source')
    assert.match(await noticeText(), /拖动验证/)
    await click('source')
    await click('back')
    await click('next')
    await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab'}))")
    await wait(60)
    assert.doesNotMatch(await noticeText(), /已暂存/)
    await run(`(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>true})
      for(const repeat of [true,false,true])window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',repeat}))
      delete document.hasFocus})()`)
    await wait(100)
    assert.match(await noticeText(), /已暂存，未发送/)
    await verify('saved')
    const dueId = 'due-' + h
    let shown = 0
    companion.deck.offer({
      kind: 'reminder',
      id: dueId,
      single: true,
      result: {
        mode: 'bubble',
        beats: [{ text: '到点啦，记得给薄荷浇水。', cue: 'nod' }],
        suggestions: [],
      },
      onShown: () => shown++,
    })
    await wait(100)
    assert.match(await noticeText(), /已暂存/)
    assert.equal(shown, 0)
    await capture(win, 'daily-' + dpi + '-' + h + '-marker')
    await run("document.querySelector('#markers button').click()")
    await wait(160)
    assert.match(await noticeText(), /薄荷/)
    await capture(win, 'daily-' + dpi + '-' + h + '-reminder')
    assert.equal(shown, 1)
    await click('close')
    assert.match(await noticeText(), /已暂存/)
    assert.deepEqual(mover.bounds(), native)
    if (h === 196) {
      await run("document.querySelector('#notice .message').textContent='验'.repeat(45)")
      await wait(100)
      assert.ok(
        await run(
          "document.querySelector('#notice').getBoundingClientRect().bottom<=testPet.p.canvas.getBoundingClientRect().top+4",
        ),
      )
    }
    await click('cancel')
    assert.equal(await point(hitX, hitY), false)
    await click('close')
    assert.equal(await point(hitX, hitY), true)
    assert.ok(await run("document.querySelector('#notice').hidden"))
    assert.equal(await point(35, 20), true)
    for (let i = 0; i < 6; i++) {
      companion.deck.replay('done')
      assert.deepEqual(mover.bounds(), native)
      await wait(30)
      await click('close')
      assert.deepEqual(mover.bounds(), native)
    }
  }
  // Near the top the reserved area is below the canvas. Exercise long pages
  // through the same render callback without changing the pet's position.
  toTop()
  await wait(160)
  const upper = mover.bounds()
  await checkWheel(196, true)
  companion.deck.replay('story', { predict: true })
  await wait(200)
  await run('testPet.draw()')
  await capture(win, 'v06-' + dpi + '-below')
  assert.ok(
    await run(
      "document.querySelector('#notice').getBoundingClientRect().top>testPet.p.canvas.getBoundingClientRect().bottom-4",
    ),
  )
  for (const word of ['验', 'W']) {
    assert.ok(
      await run(`(()=>{const n=document.querySelector('#notice')
      n.querySelector('.message').textContent='${word}'.repeat(34)
      return n.scrollWidth<=n.clientWidth&&n.getBoundingClientRect().bottom<=innerHeight})()`),
    )
  }
  await click('close')
  assert.deepEqual(mover.bounds(), upper)
  reset()
  resize(196)
  await wait(180)
  report.todos = await require('./todos.cjs')({
    companion,
    menu,
    config,
    capture,
    dpi,
    win,
    click,
    noticeText,
  })
  const options = await companion.open()
  const setup = (code) => options.webContents.executeJavaScript(code)
  const panel = async (id) => {
    await setup(`document.querySelector('nav [data-panel="${id}"]').click()`)
    await wait(110)
  }
  await wait(250)
  assert.ok(await setup("document.querySelector('#predict').checked"))
  assert.equal(await setup("document.querySelectorAll('#persona').length"), 1)
  assert.equal(await setup("document.querySelectorAll('[name=style]').length"), 0)
  await panel('profile')
  const editPersona = async (value) =>
    setup(`(()=>{const box=document.getElementById('persona')
    box.value=${JSON.stringify(value)};box.dispatchEvent(new Event('input',{bubbles:true}))
    return [box.value,box.getAttribute('aria-invalid'),document.getElementById('apply').disabled]})()`)
  for (const bad of ['   ', '星'.repeat(2001)])
    assert.deepEqual(await editPersona(bad), [bad, 'true', true])
  const persona = '叫我店长。先说结论，再告诉我还有什么没有验证。'
  assert.deepEqual(await editPersona(persona), [persona, 'false', false])
  await panel('pet')
  assert.deepEqual(
    await setup(
      "window.preferences.get().then(p=>[p.greet, document.querySelector('#frequency [aria-pressed=true]').value,document.querySelector('#llm').checked])",
    ),
    [true, 'low', false],
  )
  for (const freq of ['high', 'off', 'medium']) {
    await setup(`document.querySelector('#frequency [value=${freq}]').click()`)
    assert.equal(await setup("document.getElementById('persona').value"), persona)
  }
  await setup("document.getElementById('apply').click()")
  await wait(180)
  assert.equal((await setup('window.preferences.get()')).persona, persona)
  assert.equal((await setup('window.preferences.get()')).frequency, 'medium')
  assert.ok(!companion.fixture.prefs.get().llm && !companion.fixture.prefs.get().url)
  await run("document.getElementById('star').click()")
  await wait(95)
  await run("document.querySelector('[data-wheel=hello]').click()")
  await wait(120)
  await capture(win, 'daily-' + dpi + '-offline-hello')
  const local = companion.fixture.history.view().rows
  assert.equal(local.length, 1)
  assert.equal(local[0].source, 'wheel')
  assert.equal(local[0].phase, 'not_called')
  assert.equal(local[0].display, 'displayed')
  const moments = (await setup('window.preferences.memory()')).recent
  assert.equal(moments.length, companion.fixture.recent.view().length)
  assert.equal(moments.at(-1).type, 'hello')
  await click('close')
  companion.fixture.history.clear()
  report.offline = { persona: true, frequency: true, requestCount: 0 }
  await shoot(options, 'pet')
  await panel('profile')
  await shoot(options, 'profile')
  const beforeSample = companion.fixture.recent.view().map((v) => v.at)
  for (const sample of ['idle', 'greeting']) {
    const result = require('../lines.cjs').lines()(
      sample,
      undefined,
      [],
      require('../chatter.cjs').period(Date.now()),
    )
    result.beats[0].cue = sample === 'idle' ? 'nod' : 'peek'
    companion.deck.enqueue({ kind: 'demo', result })
    await wait(110)
    assert.match(await noticeText(), /演示/)
    await capture(win, 'daily-' + dpi + '-demo-' + sample)
    await click('close')
  }
  assert.deepEqual(
    companion.fixture.recent.view().map((v) => v.at),
    beforeSample,
  )
  assert.equal(companion.fixture.history.view().rows.length, 0)
  assert.equal(companion.fixture.prefs.get().greeted, '')
  assert.equal(companion.deck.replay('chat'), 'quiet')
  await wait(80)
  assert.equal(await setup("document.querySelectorAll('[data-sample]').length"), 0)
  assert.equal(companion.hasNotice(), false)
  if (companion.integration) {
    // 固定样例只从隔离自检注入，逐帧检查小号角色和原生窗口
    win.showInactive()
    const native = mover.bounds()
    const record = process.argv.includes('--pet-replay-frames')
    const dir = record && fs.mkdtempSync(path.join(out, 'replay-'))
    const clipped = [],
      shifted = []
    const { isDeepStrictEqual } = require('node:util')
    let frames = 0
    await run(`(()=>{
      const tick=()=>{
        testPet.step({x:-500,y:-500})
        testPet.frame=requestAnimationFrame(tick)
      }
      tick()
    })()`)
    await wait(150)
    const center = await run(
      '(testPet.p.canvas.offsetLeft + testPet.p.canvas.clientWidth / 2) / innerWidth',
    )
    win.webContents.beginFrameSubscription((image) => {
      const { width, height } = image.getSize()
      const pixels = image.toBitmap()
      // At the default bottom-right location the torso fills the center near
      // the bottom edge. A stale, shifted or clipped texture leaves it empty.
      const index = (Math.floor(height * 0.95) * width + Math.floor(width * center)) * 4
      if (!(pixels[index + 3] >= 128)) clipped.push(frames)
      if (!isDeepStrictEqual(mover.bounds(), native)) shifted.push(frames)
      if (record) fs.writeFileSync(path.join(dir, frames + '.png'), image.toPNG())
      frames++
    })
    try {
      assert.equal(await setup("document.getElementById('persona').value"), persona)
      for (const sample of ['done', 'open', 'story']) {
        companion.deck.replay(sample)
        await wait(record ? 750 : 250)
        assert.match(await noticeText(), /演示/)
        assert.deepEqual(mover.bounds(), native)
        if (sample === 'story') {
          await capture(win, 'v06-' + dpi + '-story')
          await click('jump')
          await click('back')
          assert.match(await noticeText(), /两个项目/)
          for (let i = 0; i < 3; i++) {
            await click('next')
            await wait(record ? 950 : 80)
          }
          await click('next')
          assert.match(await noticeText(), /请在 150% 缩放下复现并修复菜单截断/)
          if (record) await wait(600)
        }
        if (sample === 'open') {
          await click('next')
          await click('adopt')
          assert.match(await noticeText(), /已暂存/)
          if (record) await wait(600)
        }
        await click('close')
        assert.deepEqual(mover.bounds(), native)
        await wait(record ? 450 : 120)
      }
    } finally {
      win.webContents.endFrameSubscription()
      await run('cancelAnimationFrame(testPet.frame)')
      win.hide()
    }
    report.replay = { frames, clipped: clipped.length, shifted: shifted.length }
    console.log('Replay', report.replay, dir || '')
    assert.ok(frames >= 4)
    assert.deepEqual(clipped, [])
    assert.deepEqual(shifted, [])
  }
  resize(344)
  await panel('roots')
  await shoot(options, 'empty')
  await panel('service')
  await setup(`(()=>{const get=id=>document.getElementById(id);get('predict').click()
   get('url').value='https://fixture.invalid/test';get('model').value='demo';get('key').value='test-only'
   get('model').dispatchEvent(new Event('input',{bubbles:true}))
   get('apply').click()})()`)
  await wait(400)
  const publicView = await setup('window.preferences.get()')
  assert.ok(publicView.hasKey && !publicView.predict && !publicView.cipher && !publicView.key)
  assert.equal(await setup("document.querySelector('#key').value"), '')
  assert.ok(
    !fs
      .readFileSync(path.join(path.dirname(config), 'companion.json'), 'utf8')
      .includes('test-only'),
  )
  await shoot(options, 'service')
  if (companion.integration) {
    win.showInactive()
    companion.fixture.clock.start()
    companion.fixture.clock.check()
    assert.equal(companion.fixture.prefs.get().greeted, '')
  }
  options.close()
  await wait(120)
  if (companion.integration) {
    companion.fixture.clock.start()
    companion.fixture.clock.check()
    await run('testPet.draw()')
    await capture(win, 'daily-' + dpi + '-greeting')
    const { rows } = companion.fixture.history.view()
    assert.deepEqual(
      rows.map((r) => [r.source, r.phase, r.display]),
      [['greeting', 'not_called', 'displayed']],
    )
    assert.ok(companion.fixture.prefs.get().greeted)
    assert.doesNotMatch(await noticeText(), /演示/)
    await click('close')
    companion.fixture.clock.dispose()
    companion.fixture.history.clear()
    win.hide()
  }
  companion.deck.replay('done')
  await wait(100)
  assert.doesNotMatch(await noticeText(), /看建议/)
  await click('close')
  const { prefs, restart } = companion.fixture
  const ids = []
  for (const name of ['CatIdle', 'MyProject']) {
    const dir = path.join(path.dirname(config), name)
    fs.mkdirSync(dir)
    ids.push(prefs.attach(dir))
  }
  restart()
  const view = async (stale) => {
    const w = await companion.open()
    const js = (code) => w.webContents.executeJavaScript(code)
    await wait(160)
    await js(`document.querySelector('nav [data-panel="roots"]').click()
    document.querySelector('#list [data-id]').click()
    document.querySelector('#path').textContent='D:/Demo/CatIdle'`)
    await shoot(w, stale ? 'stale' : 'normal')
    w.setSize(450, 500)
    await wait(150)
    await shoot(w, stale ? 'repair-small' : 'roots-small')
    if (stale) {
      await js(
        "document.querySelector('#predict').click();document.querySelector('#repair').click()",
      )
      await wait(250)
      assert.ok(
        await js(
          "document.querySelector('#problem').hidden&&document.querySelector('#predict').checked",
        ),
      )
    }
    w.close()
    await wait(120)
  }
  await view(false)
  const file = path.join(path.dirname(config), 'CatIdle', '.codex', 'hooks.json')
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('hook.cjs', 'previous.cjs'))
  await view(true)
  for (const id of ids) prefs.detach(id)
  restart()
  report.companion = { demo: true, passThrough: true, settings: true, encryption: true }
  if (companion.integration) {
    const integration = await require('./integration.cjs')({
      out,
      win,
      config,
      click,
      run,
      noticeText,
      open: companion.open,
      fixture: companion.fixture,
      capture: (w, name) => capture(w, 'daily-' + dpi + '-' + name),
      ...companion.integration,
    })
    report.companion.integration = true
    report.companion.gatewayCalls = integration.calls
    report.quota = integration.quota
    report.cross = await checkCross()
  }
  console.log(report.companion)
  resize(440)
  // At fractional DPI a transparent window's native bounds can round outwards.
  report.resized = win.getBounds()
  await wait(130)
  assert.ok(Math.abs((await run('testPet.p.canvas.clientHeight')) - 440) <= 3)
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
  await wait(130)
  assert.ok(Math.abs((await run('testPet.p.canvas.clientHeight')) - 344) <= 3)
  assert.deepEqual(mover.bounds(), before)
  assert.ok(await run('testPet.pet.loop'))
  fs.writeFileSync(
    path.join(out, 'result.json'),
    JSON.stringify({ ...report, settings: true, quotes: true, passed: true }, null, 2),
  )
  console.log('CatIdle smoke OK')
  app.quit()
}
