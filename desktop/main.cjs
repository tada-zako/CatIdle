const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  screen,
  protocol,
  ipcMain,
  nativeImage,
  powerMonitor,
  dialog,
  shell,
} = require('electron')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { settings, fit, petFrame, pick } = require('./window.cjs')
const { nativeMover, startDrag } = require('./drag.cjs')
const smoke = process.argv.includes('--pet-smoke')
const data = smoke
  ? fs.mkdtempSync(path.join(os.tmpdir(), 'CatIdle-test-'))
  : path.join(app.getPath('appData'), 'CatIdle')
fs.mkdirSync(data, { recursive: true })
app.setPath('userData', data)
app.setName('CatIdle')
const config = path.join(data, 'settings.json')
const quotes = path.join(data, 'quotes.txt')
const root = path.join(__dirname, '..')
const files = require('./files.cjs')
protocol.registerSchemesAsPrivileged([
  { scheme: 'catidle', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])
let companion,
  win,
  tray,
  menu,
  s,
  mover,
  dragTimer,
  drag,
  hover = false,
  skip,
  lastQuote,
  timer,
  visible = true,
  ready = false,
  sleeping = false
// The saved bounds describe the original pet + quote area, independent of notifications.
let baseBounds, frame
let wheelId
function wheel(action = 'close') {
  if (action === 'open') {
    if (!ready || !visible || s.pass || s.loop || drag || wheelId) return
    wheelId = require('node:crypto').randomUUID()
    companion.choosing(true)
    send('wheel', wheelId)
  } else if (wheelId) {
    const id = wheelId
    wheelId = null
    send('wheel', null)
    companion.choosing(false)
    if (!visible || s.pass || s.loop || drag) return
    if (action === 'todos') companion.tasks.open()
    else if (['hello', 'love', 'bonk', 'bye'].includes(action)) {
      send('gesture', action)
      companion.interact(action, id)
    }
  }
}
function petBounds() {
  const { x, y } = win.getBounds()
  // Avoid feeding fractional-DPI rounding back into the stored pet position.
  if (Math.abs(x - frame.bounds.x) < 3 && Math.abs(y - frame.bounds.y) < 3) return baseBounds
  return { ...baseBounds, x, y: y + frame.insets.above }
}
function layout(base, area = screen.getDisplayMatching(base).workArea) {
  baseBounds = base
  frame = petFrame(base, area)
  const current = win.getBounds()
  if (Object.entries(frame.bounds).some(([k, v]) => Math.abs(current[k] - v) > 2))
    win.setBounds(frame.bounds)
  send('layout', frame.insets)
}
function save() {
  clearTimeout(timer)
  if (!win || win.isDestroyed()) return
  const { x, y } = petBounds()
  Object.assign(s, { x, y })
  fs.writeFileSync(config, JSON.stringify(s, null, 2))
}
function persist() {
  clearTimeout(timer)
  timer = setTimeout(save, 300)
}
function send(channel, info) {
  if (ready && !win.isDestroyed()) win.webContents.send(channel, info)
}
function pointerPolicy() {
  const next = s.pass || (!drag && !hover)
  if (next !== skip) {
    skip = next
    win.setIgnoreMouseEvents(next)
  }
}
function show(value) {
  visible = value
  if (!value) wheel()
  if (value) {
    if (!smoke && ready) win.showInactive()
  } else {
    endDrag()
    win.hide()
  }
  companion.visible(value)
  send('visible', value)
  refresh()
}
function change(k) {
  s[k] = !s[k]
  if (s.pass || s.loop) wheel()
  if (s.pass) endDrag()
  if (k === 'top') win.setAlwaysOnTop(s.top)
  if (k === 'loop') sleeping = false
  pointerPolicy()
  send('settings', s)
  if (k === 'pass' || k === 'loop') companion.modeChanged(s.pass || s.loop)
  refresh()
  persist()
}
function resize(h) {
  const b = petBounds(),
    area = screen.getDisplayMatching(b).workArea
  s.height = settings({ height: h }).height
  const r = fit(s, area, b)
  s.height = r.height - 86
  layout(r)
  persist()
  refresh()
}
function reset() {
  delete s.x
  delete s.y
  s.height = 344
  s.pass = false
  companion.modeChanged(s.loop)
  layout(fit(s, screen.getPrimaryDisplay().workArea))
  show(true)
  pointerPolicy()
  send('settings', s)
  persist()
}
function refresh() {
  const toggle = (label, k, enabled = true) => ({
    label,
    type: 'checkbox',
    enabled,
    checked: s[k],
    click: () => change(k),
  })
  const reactions = [
    ['小恶魔笑', 'smirk'],
    ['眨眼吐舌', 'wink'],
    ['害羞挤眼', 'shy'],
    ['猫猫嘴', 'cat'],
    ['摸摸头', 'pet'],
    ['好奇张望', 'peek'],
    ['打个盹儿', 'nod'],
    ['摇摇脑袋', 'shake'],
  ]
  const divider = { type: 'separator' }
  menu = Menu.buildFromTemplate([
    { label: visible ? '隐藏猫猫' : '显示猫猫', click: () => show(!visible) },
    {
      label: '逗逗她',
      enabled: !s.loop && visible,
      submenu: [
        { label: '互动轮盘', enabled: !s.pass, click: () => wheel('open') },
        divider,
        ...reactions.map(([label, type]) => ({ label, click: () => send('react', type) })),
      ],
    },
    {
      label: '桌面与互动',
      submenu: [
        {
          label: '播放模式',
          submenu: [
            ['互动待机', false],
            ['完整 v3 循环 · 20 秒', true],
          ].map(([label, v]) => ({
            label,
            type: 'radio',
            checked: s.loop === v,
            click: () => {
              if (s.loop !== v) change('loop')
            },
          })),
        },
        divider,
        toggle('保持置顶', 'top'),
        toggle('全部点击穿透', 'pass'),
        toggle('目光跟随鼠标', 'follow', !s.loop),
        toggle('星光和爱心特效', 'sparkles', !s.loop),
        toggle('闲置三分钟后打盹', 'sleep', !s.loop),
        toggle('点击显示语录', 'bubbles'),
        { label: '编辑语录…', click: () => shell.openPath(quotes) },
        divider,
        {
          label: '大小 · ' + s.height + ' px',
          submenu: [196, 220, 280, 344, 440, 560, 720].map((h) => ({
            label: h + ' px',
            click: () => resize(h),
          })),
        },
        { label: '恢复默认大小和位置', click: reset },
      ],
    },
    ...(visible && !s.pass && companion.hasNotice()
      ? [{ label: '聚焦气泡', click: () => companion.focus() }]
      : []),
    { label: companion.tasks.label(), click: () => companion.tasks.open() },
    { label: '设置…', click: () => companion.open() },
    {
      label: '关于与署名',
      submenu: [
        { label: 'Gemini 娘 · 社区同人角色，非 Google 官方角色', enabled: false },
        {
          label: '角色原案 · ZipZipPipe',
          click: () => shell.openExternal('https://space.bilibili.com/4168597'),
        },
        {
          label: '参考图作者 · SHINO @shino_ojisan',
          click: () => shell.openExternal('https://x.com/shino_ojisan'),
        },
        {
          label: '查看 SHINO 的 AI 二创参考图',
          click: () => shell.openExternal('https://x.com/shino_ojisan/status/2135037455304982661'),
        },
        {
          label: 'GitHub · shino369',
          click: () => shell.openExternal('https://github.com/shino369'),
        },
        { label: 'AI 重绘与模型制作 · CatIdle', enabled: false },
      ],
    },
    { label: '退出 CatIdle', click: () => app.quit() },
  ])
  tray.setContextMenu(menu)
}
function cursor() {
  if (!ready || !visible || win.isDestroyed()) return
  const pos = screen.getCursorScreenPoint()
  const b = win.getBounds()
  send('cursor', { x: pos.x - b.x, y: pos.y - b.y, ...drag?.sample(), idle: s.sleep && sleeping })
}
function beginDrag() {
  if (s.pass || drag) return
  const scale = screen.getDisplayMatching(win.getBounds()).scaleFactor
  drag = startDrag(mover, scale)
  if (!drag) return
  companion.check()
  // Also sample independently if a long WebGL frame delays pointer dispatch.
  if (!smoke) dragTimer = setInterval(updateDrag, 8)
  pointerPolicy()
}
function updateDrag() {
  if (drag && !smoke && !win.isDestroyed()) drag.update()
}
function endDrag() {
  if (!drag) return
  clearInterval(dragTimer)
  const moved = drag.moved
  drag = null
  if (moved) {
    const b = petBounds()
    layout(fit({ ...s, x: b.x, y: b.y }, screen.getDisplayMatching(b).workArea))
    persist()
  }
  pointerPolicy()
  companion.check()
}
function trayImage() {
  const buf = require('./icon.cjs')(32)
  return nativeImage.createFromBitmap(buf, { width: 32, height: 32 })
}
function fail(message) {
  console.error(message)
  if (!smoke) dialog.showErrorBox('CatIdle 启动失败', String(message))
  app.exit(1)
}
async function start() {
  const upgrade = smoke && process.argv.includes('--pet-integration') && process.argv.includes('--pet-upgrade')
    ? await require('./selftest/upgrade.cjs')(data, require('electron').safeStorage)
    : null
  protocol.handle('catidle', async (req) => {
    const u = new URL(req.url),
      key = u.pathname.slice(1)
    if (u.host !== 'pet' || !Object.hasOwn(files, key)) return new Response(null, { status: 404 })
    const bytes = await fs.promises.readFile(path.join(root, key))
    return new Response(bytes, {
      headers: { 'Content-Type': files[key], 'Cache-Control': 'no-store' },
    })
  })
  if (!fs.existsSync(quotes)) fs.copyFileSync(path.join(__dirname, 'quotes.txt'), quotes)
  try {
    s = settings(JSON.parse(fs.readFileSync(config, 'utf8')))
  } catch {
    s = settings()
  }
  const area = (
    s.x == null
      ? screen.getPrimaryDisplay()
      : screen.getDisplayMatching({ x: s.x, y: s.y, width: 240, height: s.height })
  ).workArea
  const icon = trayImage()
  baseBounds = fit(s, area)
  frame = petFrame(baseBounds, area)
  win = new BrowserWindow({
    ...frame.bounds,
    title: 'CatIdle',
    icon,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    alwaysOnTop: s.top,
    show: false,
    hasShadow: false,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: !smoke,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mover = nativeMover(win)
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, answer) => answer(false))
  win.webContents.on('render-process-gone', (_, details) => {
    if (details.reason !== 'clean-exit') fail(details.reason)
  })
  if (smoke) win.webContents.on('console-message', (e) => console.log(e.message))
  win.setMenu(null)
  // Windows can widen a newly created hidden window at fractional DPI.
  // Apply the same bounds as a reset before the renderer measures its canvas.
  win.setBounds(frame.bounds)
  const mountCompanion = () => require('./companion.cjs')({
    win,
    data,
    send,
    smoke,
    show,
    blocked: () => !ready || !!drag || s.loop || s.pass,
    resting: () => !smoke && s.sleep && sleeping,
    menuChanged() {
      if (!ready || win.isDestroyed() || !tray || tray.isDestroyed()) return
      refresh()
    },
  })
  companion = mountCompanion()
  tray = new Tray(icon)
  tray.setToolTip('CatIdle · 右键设置，左键显示或隐藏')
  tray.on('click', () => show(!visible))
  refresh()
  pointerPolicy()
  ipcMain.handle('init', (e) =>
    e.sender === win.webContents && e.senderFrame === e.sender.mainFrame
      ? { ...s, smoke, insets: frame.insets }
      : null,
  )
  ipcMain.on('pet', (event, action, val) => {
    if (event.sender !== win.webContents || event.senderFrame !== event.sender.mainFrame) return
    switch (action) {
      case 'error':
        return fail(String(val))
      case 'lost':
        wheel()
        endDrag()
        ready = false
        hover = false
        pointerPolicy()
        win.webContents.reload()
        break
      case 'ready':
        ready = true
        send('layout', frame.insets)
        companion.deck.paint()
        if (!smoke && visible) win.showInactive()
        companion.modeChanged(s.pass || s.loop)
        companion.onReady()
        cursor()
        break
      case 'notice':
        if (!s.pass && visible && !wheelId && typeof val?.id === 'string')
          companion.deck.action(val.action, val.rev, val.id)
        break
      case 'marker':
        if (!s.pass && visible && !wheelId && typeof val === 'string')
          companion.deck.openMarker(val)
        break
      case 'wheel-open':
        wheel('open')
        break
      case 'wheel':
        if (wheelId && val?.id === wheelId) wheel(val.action)
        break
      case 'hover':
        hover = !!val
        pointerPolicy()
        break
      case 'down':
        beginDrag()
        break
      case 'move':
        updateDrag()
        break
      case 'up':
        if (val === true) updateDrag()
        if (val === true && drag?.moved && !s.loop) companion.touch('drag')
        endDrag()
        break
      case 'zoom':
        if (!drag && [1, -1].includes(val)) resize(s.height + val * 24)
        break
      case 'menu':
        endDrag()
        menu.popup({ window: win })
        break
      case 'quote': {
        if (!s.pass && !s.loop && visible) companion.touch('tap')
        if (!s.bubbles) break
        let lines
        try {
          lines = fs.readFileSync(quotes, 'utf8').split(/\r?\n/)
        } catch {
          lines = []
        }
        lastQuote = pick(lines, lastQuote)
        send('quote', lastQuote.slice(0, 42))
        break
      }
      case 'stroke':
        if (!s.pass && !s.loop && visible) companion.touch('stroke')
        break
    }
  })
  win.on('blur', endDrag)
  win.on('blur', () => wheel())
  const refit = () => {
    if (!win.isDestroyed()) resize(s.height)
  }
  screen.on('display-removed', refit)
  screen.on('display-metrics-changed', refit)
  const suspend = () => companion.suspend()
  const resume = () => companion.resume()
  powerMonitor.on('suspend', suspend)
  powerMonitor.on('resume', resume)
  setInterval(() => {
    sleeping = powerMonitor.getSystemIdleTime() >= 180
  }, 500)
  setInterval(cursor, 32)
  app.on('before-quit', () => {
    powerMonitor.removeListener('suspend', suspend)
    powerMonitor.removeListener('resume', resume)
    clearInterval(dragTimer)
    save()
    ready = false
    companion.dispose()
    tray.destroy()
  })
  await win.loadURL('catidle://pet/desktop/ui/index.html')
  if (smoke)
    await require('./selftest/index.cjs')({
      app,
      upgrade,
      win,
      tray,
      mover,
      toTop: () => layout({ ...baseBounds, y: area.y }),
      edge(height, where) {
        const box = where === 'short' ? { ...area, height: height + 182 } : area
        const far = where === 'bottom-right'
        s.height = height
        const x = box.x + (far ? box.width : 0)
        const y = box.y + (far ? box.height : 0)
        layout(fit({ height, x, y }, box), box)
        return { height: box.height, x: frame.bounds.x, y: frame.bounds.y }
      },
      resize,
      change,
      reset,
      save,
      config,
      menu,
      show,
      companion,
      restartCompanion() {
        companion.dispose()
        companion = mountCompanion()
        companion.onReady()
        return companion
      },
      ignoring: () => skip,
      ready: () => ready,
    })
}
if (!smoke && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (ready) show(true)
  })
  app
    .whenReady()
    .then(start)
    .catch((err) => fail(err.stack))
}
