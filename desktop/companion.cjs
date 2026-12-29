const {
  BrowserWindow,
  dialog,
  ipcMain,
  globalShortcut,
  clipboard,
  safeStorage,
} = require('electron')
const path = require('node:path')
const { preferences } = require('./preferences.cjs')
const { notices, available } = require('./notices.cjs')
const { checkTrust } = require('./trust.cjs')
const { listen, inspect } = require('./hooks.cjs')
const { generate, demo, styles } = require('./generate.cjs')

function companion({ win, data, send, smoke, menuChanged, show }) {
  const prefs = preferences(data, safeStorage)
  let stop,
    settingsWindow,
    active,
    visible = true,
    failed = false,
    lastKey = 0

  const statuses = new Map()
  const statusesForView = () =>
    prefs.get().projects.map((project) => {
      const status = statuses.get(project.id)
      const info = inspect(project)
      if (info.install !== 'ok') status.trust = 'unknown'
      return { ...status, ...info }
    })
  function report(id, changes) {
    const status = statuses.get(id)
    if (!status) return
    Object.assign(status, changes)
    if (settingsWindow && !settingsWindow.isDestroyed())
      settingsWindow.webContents.send('hook-status', status)
  }
  const registered = new Map()
  const integration = smoke && process.argv.includes('--pet-integration')
  const deck = notices({
    config: prefs.get,
    copy(text) {
      try {
        clipboard.writeText(text)
        return clipboard.readText() === text
      } catch {
        return false
      }
    },

    received: (id, stop) =>
      report(id, {
        lastEvent: { name: stop ? 'Stop' : 'UserPromptSubmit', at: Date.now() },
        generation: 'idle',
        detail: '',
      }),
    makeResult: (cfg, text, signal) =>
      generate(cfg, text, signal, prefs.secret, {
        report: (generation, detail = '') => {
          if (!signal.aborted) report(cfg.project.id, { generation, detail })
        },
      }),
    render(page) {
      const changed = !!active !== !!page
      active = page
      if (!win.isDestroyed()) {
        if (!page) win.setFocusable(true)
        else if (!win.isFocused()) win.setFocusable(false)
      }
      send('notice', page)
      shortcuts()
      if (changed) menuChanged?.()
    },
  })
  function shortcuts() {
    const prefix = prefs.get().keys
    const wanted = new Map()
    if ((!smoke || integration) && visible && prefix && active) {
      const allowed = available(active)
      for (const [key, name] of [
        ['Right', 'next'],
        ['Left', 'back'],
        ['G', 'adopt'],
        ['C', 'copy'],
        ['X', allowed.includes('cancel') ? 'cancel' : 'close'],
      ]) {
        if (allowed.includes(name)) wanted.set(prefix + '+' + key, name)
      }
    }
    for (const key of registered.keys()) {
      if (wanted.has(key)) continue
      globalShortcut.unregister(key)
      registered.delete(key)
    }
    const conflicts = []
    for (const [key, action] of wanted) {
      if (registered.has(key)) {
        registered.set(key, action)
        continue
      }
      try {
        if (
          globalShortcut.register(key, () => {
            const now = Date.now(),
              gap = now - lastKey
            lastKey = now
            if (gap > 350 && active && visible) deck.action(registered.get(key), active.rev)
          })
        ) {
          registered.set(key, action)
          continue
        }
      } catch {}
      conflicts.push(key)
    }
    send('conflicts', conflicts)
  }

  let prior
  function restart(resetId) {
    stop?.()
    stop = null
    failed = false
    const next = prefs.get()
    const { projects } = next
    const changed =
      !prior || ['url', 'model', 'cipher', 'predict', 'style'].some((k) => prior[k] !== next[k])
    const affected = (id) => {
      if (changed || id === resetId || !id) return true
      const p = projects.find((p) => p.id === id),
        old = prior.projects.find((p) => p.id === id)
      return !p || !old || p.enabled !== old.enabled || p.share !== old.share
    }
    deck.clear(affected)
    for (const id of statuses.keys()) if (!projects.some((p) => p.id === id)) statuses.delete(id)
    for (const p of projects) {
      if (!statuses.has(p.id) || p.id === resetId)
        statuses.set(p.id, {
          rootId: p.id,
          trust: 'unknown',
          lastEvent: null,
          generation: 'idle',
          detail: '',
        })
      else if (affected(p.id) && statuses.get(p.id).generation === 'running')
        report(p.id, { generation: 'idle' })
    }
    prior = next
    if (projects.some((p) => p.enabled))
      stop = listen(data, projects, deck.event, () => {
        failed = true
        for (const p of projects)
          if (p.enabled) report(p.id, { generation: 'failed', detail: '监听失败，请检查本机权限' })
      })
  }
  restart()
  const icon = require('./icon.cjs')(16)
  for (let i = 0; i < icon.length; i += 4) [icon[i], icon[i + 2]] = [icon[i + 2], icon[i]]
  function view() {
    return {
      ...prefs.view(),
      icon: [...icon],
      failed,
      statuses: statusesForView(),
      previews: Object.fromEntries(
        Object.keys(styles).map((style) => [style, demo({ style }).line]),
      ),
    }
  }
  let busy = false
  ipcMain.handle('preferences', async (event, op, input) => {
    if (
      event.sender !== settingsWindow?.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      return
    if (op === 'get') return view()
    if (op === 'replay') {
      if (!['chat', 'done', 'open'].includes(input?.sample) || !Object.hasOwn(styles, input.style))
        return
      if (input.sample !== 'chat' && !visible) show(true)
      return deck.replay(input.sample, { style: input.style, predict: input.predict === true })
    }
    if (busy) return { error: '正在保存，请稍后再试' }
    busy = true
    try {
      let selected
      if (op === 'attach') {
        const { filePaths, canceled } = await dialog.showOpenDialog(settingsWindow, {
          title: '添加可信的会话根目录',
          properties: ['openDirectory'],
        })
        if (canceled) return { canceled: true }
        selected = prefs.attach(filePaths[0])
      } else if (op === 'detach') prefs.detach(input)
      else if (op === 'repair') prefs.repair(input)
      else if (op === 'apply') await prefs.apply(input)
      else if (op === 'check') {
        const project = prefs.get().projects.find((p) => p.id === input)
        if (!project) throw Error('Missing project')
        const trust = inspect(project).install === 'ok' ? await checkTrust(project) : 'unknown'
        report(project.id, { trust })
        return view()
      } else return
      restart(op === 'repair' ? input : undefined)
      return { ...view(), selected }
    } catch (err) {
      return {
        error: err.duplicate
          ? '这个目录已经接入。'
          : err.recovery
            ? '文件同时被修改，请检查项目 .codex/hooks.json 中的 CatIdle 命令。'
            : op === 'apply'
              ? '保存失败，请检查地址、模型和系统加密。'
              : '操作失败，请检查目录、Hook 格式和写权限。',
      }
    } finally {
      busy = false
    }
  })
  async function open() {
    if (settingsWindow) {
      if (!smoke) settingsWindow.focus()
      return settingsWindow
    }
    settingsWindow = new BrowserWindow({
      title: 'CatIdle · 一句就好',
      width: 514,
      height: 656,
      minWidth: 450,
      minHeight: 500,
      show: false,
      backgroundColor: '#fffaf6',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'settings-preload.cjs'),
        sandbox: true,
        nodeIntegration: false,
        contextIsolation: true,
      },
    })
    const w = settingsWindow
    w.setMenu(null)
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    w.on('closed', () => {
      settingsWindow = null
    })
    await w.loadURL('catidle://pet/desktop/ui/settings.html')
    if (!smoke && !w.isDestroyed()) w.show()
    return w
  }
  return {
    open,
    deck,
    hasNotice: () => !!active,
    integration: integration ? { prefs, restart } : null,
    fixture: smoke ? { prefs, restart } : null,
    focus() {
      if (active && visible) {
        win.setFocusable(true)
        win.focus()
      }
    },
    visible(value) {
      visible = value
      deck.visible(value)
    },
    dispose() {
      stop?.()
      visible = false
      deck.clear()
    },
  }
}
module.exports = companion
