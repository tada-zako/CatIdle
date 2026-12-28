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
const { notices } = require('./notices.cjs')
const { listen, installationIssue } = require('./hooks.cjs')
const { generate } = require('./generate.cjs')

function companion({ win, data, send, smoke }) {
  const prefs = preferences(data, safeStorage)
  let stop,
    settingsWindow,
    active,
    visible = true,
    failed = false,
    lastKey = 0
  let status = ''
  function report(message) {
    status = new Date().toLocaleTimeString('zh-CN', { hour12: false }) + ' · ' + message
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
    onPrompt: () => report('已收到 UserPromptSubmit，等待本轮结束'),
    makeResult: (cfg, text, signal) =>
      generate(cfg, text, signal, prefs.secret, {
        report: (message) => report('已收到 Stop · ' + message),
      }),
    render(page) {
      active = page
      if (!win.isDestroyed()) {
        if (!page) win.setFocusable(true)
        else if (!win.isFocused()) win.setFocusable(false)
      }
      send('notice', page)
      shortcuts()
    },
  })
  function shortcuts() {
    const prefix = prefs.get().keys
    const wanted = new Map()
    if ((!smoke || integration) && visible && prefix && active) {
      const add = (key, action) => wanted.set(prefix + '+' + key, action)
      if (!active.stage) {
        if (active.index) add('Left', 'back')
        if (active.index + 1 < active.total) add('Right', 'next')
        if (active.choice) add('G', 'adopt')
      }
      if (active.choice) add('C', 'copy')
      if (active.stage === 'saved' && active.demo) add('Enter', 'confirm')
      add('X', active.stage === 'saved' ? 'cancel' : 'close')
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
  function restart() {
    stop?.()
    stop = null
    failed = false
    status = ''
    deck.clear()
    const { project } = prefs.get()
    if (project?.enabled)
      stop = listen(data, project, deck.event, () => {
        failed = true
        report('监听失败，请重新保存设置')
      })
  }
  restart()
  function view() {
    const { project } = prefs.get()
    return { ...prefs.view(), failed, status, issue: project ? installationIssue(project) : '' }
  }
  ipcMain.handle('preferences', async (event, op, input) => {
    if (
      event.sender !== settingsWindow?.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      return
    if (op === 'get') return view()
    try {
      if (op === 'attach') {
        const { filePaths, canceled } = await dialog.showOpenDialog(settingsWindow, {
          title: '选择可信的 Codex 项目',
          properties: ['openDirectory'],
        })
        if (canceled) return view()
        prefs.attach(filePaths[0])
      } else if (op === 'detach') prefs.detach()
      else if (op === 'apply') await prefs.apply(input)
      else return
      restart()
      return view()
    } catch {
      return {
        error:
          op === 'apply'
            ? '保存失败。请检查服务地址、模型和系统加密功能。'
            : '无法更新项目。请检查 .codex/hooks.json 格式、路径与写权限。',
      }
    }
  })
  async function open() {
    if (settingsWindow) {
      if (!smoke) settingsWindow.focus()
      return settingsWindow
    }
    settingsWindow = new BrowserWindow({
      title: '猫猫猜到了 · CatIdle',
      width: 500,
      height: 735,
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
    integration: integration ? { prefs, restart } : null,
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
