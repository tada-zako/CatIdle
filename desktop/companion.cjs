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
const { generate } = require('./generate.cjs')

function companion({ win, data, send, smoke, menuChanged, show, blocked, resting }) {
  const prefs = preferences(data, safeStorage)
  let stop,
    settingsWindow,
    active,
    choosing = false,
    paused = false,
    visible = true,
    failed = false,
    lastKey = 0

  const history = require('./history.cjs').history(prefs.get().logging, () => {
    if (settingsWindow && !settingsWindow.isDestroyed())
      settingsWindow.webContents.send('history-changed')
  })
  const home = smoke
    ? path.join(data, 'test-home')
    : process.env.CODEX_HOME || path.join(require('node:os').homedir(), '.codex')
  const proof = new Map()
  const statuses = new Map()
  const statusesForView = () =>
    prefs.get().projects.map((project) => {
      const status = statuses.get(project.id)
      const info = inspect(project, prefs.get().global)
      if (info.install !== 'ok') status.trust = 'unknown'
      return { ...status, ...info, verified: proof.get(project.id)?.size === 2 }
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
  // Smoke exercises the same asynchronous write contract without touching the system clipboard.
  let copied, copyAck, observe
  const targetClipboard = smoke
    ? {
        async writeText(text) {
          copied = text
          await copyAck?.(text)
        },
      }
    : clipboard
  let suspended = false
  const recent = require('./lines.cjs').moments()
  function addMoment(type) {
    if (recent.add(type) && settingsWindow && !settingsWindow.isDestroyed())
      settingsWindow.webContents.send('recent-changed', recent.view())
  }
  const memory = require('./memory.cjs').memory({
    data,
    config: prefs.get,
    recent,
    notify() {
      if (settingsWindow && !settingsWindow.isDestroyed())
        settingsWindow.webContents.send('memory-changed')
    },
  })
  const { chatter, period } = require('./chatter.cjs')
  let tasks
  const canShow = () => visible && !choosing && !suspended && !blocked() && !tasks?.editing()
  const deck = notices({
    canShow,
    config: prefs.get,
    history,
    memory,
    async copy(text) {
      try {
        await targetClipboard.writeText(text)
        return true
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
    makeResult: (cfg, text, signal, record) =>
      generate(cfg, text, signal, prefs.secret, {
        record,
        report: (generation, detail = '') => {
          if (!signal.aborted) report(cfg.project.id, { generation, detail })
        },
      }),
    markers: (items) => send('markers', items),
    render(page) {
      const changed = !!active !== !!page
      active = page
      observe?.(page)
      if (!win.isDestroyed()) {
        if (!page || !win.isFocused()) win.setFocusable(false)
      }
      send('notice', page)
      shortcuts()
      if (changed) menuChanged?.()
    },
  })
  const daily = require('./daily.cjs').daily({
    config: prefs.get,
    history,
    deck,
    secret: prefs.secret,
    context: memory.snapshot,
    remember: (_event, cfg, result) => memory.commit(cfg.context.ticket, result),
  })
  let mockServer
  const guard = require('./quota.cjs').quota({
    data,
    deck,
    // 隔离冒烟仅允许启动本地替身，未装入替身时也不能连接个人账号
    start: smoke ? () => mockServer() : undefined,
    notify(state) {
      if (settingsWindow && !settingsWindow.isDestroyed())
        settingsWindow.webContents.send('quota-changed', state)
    },
  })
  const lines = require('./lines.cjs').lines()
  const allowed = (source) =>
    canShow() &&
    !resting() &&
    !settingsWindow &&
    win.isVisible() &&
    !daily.busy() &&
    deck.idle() &&
    (source !== 'idle' || !recent.resting())
  function automatic(event) {
    const { source } = event
    const local = lines(source, undefined, recent.view(), event.period)
    local.beats[0].cue = source === 'greeting' ? 'peek' : 'nod'
    return daily.dispatch(event, local, { valid: () => canShow() && !settingsWindow && !resting() })
  }
  const clock = chatter({ config: prefs.get, greetOnce: prefs.greetOnce, allowed, fire: automatic })
  tasks = require('./todo-panel.cjs').todoPanel({
    data,
    smoke,
    deck,
    daily,
    ready: canShow,
    resume: check,
    menuChanged,
    completed: () => addMoment('complete'),
  })
  function check() {
    if (!canShow()) {
      daily.cancel((e) => e.source === 'idle' || e.source === 'greeting')
      return
    }
    tasks.check()
    deck.resume()
    clock.check()
  }
  function shortcuts() {
    const prefix = prefs.get().keys
    const wanted = new Map()
    if (
      (!smoke || integration) &&
      visible &&
      !choosing &&
      !paused &&
      !suspended &&
      prefix &&
      active
    ) {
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
    const next = prefs.get()
    const { projects } = next
    const reroute =
      !prior ||
      resetId ||
      prior.global?.id !== next.global?.id ||
      JSON.stringify(prior.projects) !== JSON.stringify(projects)
    const changed =
      !prior || ['url', 'model', 'cipher', 'predict', 'detail'].some((k) => prior[k] !== next[k])
    if (prior) {
      if (prior.frequency !== next.frequency) daily.cancel((e) => e.source === 'idle')
      if (!next.greet) daily.cancel((e) => e.source === 'greeting')
      const service = ['url', 'model', 'cipher'].some((k) => prior[k] !== next[k])
      if (service || (prior.llm && !next.llm)) daily.cancel(() => true, true)
      else if (prior.todoText && !next.todoText) daily.cancel((e) => e.source === 'reminder', true)
    }
    const affected = (id) => {
      if (changed || id === resetId || !id) return true
      const p = projects.find((p) => p.id === id),
        old = prior.projects.find((p) => p.id === id)
      return (
        !p ||
        !old ||
        p.enabled !== old.enabled ||
        p.share !== old.share ||
        p.prompt !== old.prompt ||
        p.unified !== old.unified
      )
    }
    deck.clear(affected)
    deck.revoke()
    if (prior) daily.cancel((_e, ticket) => ticket && !memory.valid(ticket), true)
    for (const id of statuses.keys())
      if (!projects.some((p) => p.id === id)) {
        statuses.delete(id)
        history.clear(id)
      }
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
    guard.set(next.quota, next.quotaThreshold)
    clock.sync()
    shortcuts()
    if (!reroute) return
    stop?.()
    stop = null
    failed = false
    if (projects.some((p) => p.enabled))
      stop = listen(
        data,
        projects,
        deck.event,
        () => {
          failed = true
          for (const p of projects)
            if (p.enabled)
              report(p.id, { generation: 'failed', detail: '监听失败，请检查本机权限' })
        },
        next.global?.id,
        (id, name) => {
          if (!['UserPromptSubmit', 'Stop'].includes(name)) return
          if (!proof.has(id)) proof.set(id, new Set())
          proof.get(id).add(name)
          report(id, { verified: proof.get(id).size === 2 })
        },
      )
  }
  restart()
  function onReady() {
    tasks.start()
    guard.start()
    if (!smoke) clock.start()
  }
  const icon = require('./icon.cjs')(16)
  for (let i = 0; i < icon.length; i += 4) [icon[i], icon[i + 2]] = [icon[i + 2], icon[i]]
  function view() {
    return {
      ...prefs.view(),
      quotaState: guard.view(),
      home,
      globalStatus: prefs.get().global ? inspect(prefs.get().global) : null,
      icon: [...icon],
      failed,
      statuses: statusesForView(),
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
    if (op === 'refreshQuota') {
      guard.refresh()
      return guard.view()
    }
    if (op === 'memory') return memory.view()
    if (op === 'manageMemory') {
      if (busy) return { problem: '请等设置保存完成。' }
      try {
        memory.change(input)
        deck.revoke()
        daily.cancel((e) => e.source !== 'reminder')
        daily.cancel((e) => e.source === 'reminder', true)
        return memory.view()
      } catch (error) {
        return { ...memory.view(), problem: error.public || '记忆修改失败，请重新查看。' }
      }
    }
    if (op === 'history') return history.view()
    if (op === 'clearHistory') {
      history.clear()
      return history.view()
    }
    if (op === 'replay') {
      if (['idle', 'greeting'].includes(input?.sample)) {
        if (!visible) show(true)
        const result = require('./lines.cjs').lines()(
          input.sample,
          undefined,
          [],
          period(Date.now()),
        )
        result.beats[0].cue = input.sample === 'idle' ? 'nod' : 'peek'
        deck.enqueue({ kind: 'demo', result })
        return result.mode
      }
      if (!['chat', 'done', 'open', 'story'].includes(input?.sample)) return
      if (input.sample !== 'chat' && !visible) show(true)
      return deck.replay(input.sample, {
        predict: input.predict === true,
        detail: input.detail,
      })
    }
    if (busy) return { error: '正在保存，请稍后再试' }
    busy = true
    try {
      if (op === 'logging') {
        prefs.logging(input)
        history.set(input)
        return history.view()
      }
      let selected
      const existing = prefs.get().global
      if (op === 'install') {
        const { canceled, filePaths } = await dialog.showOpenDialog(settingsWindow, {
          title: '选择可信的 Node.js 运行程序 node.exe',
          properties: ['openFile'],
          filters: [{ name: 'Node.js', extensions: ['exe'] }],
        })
        if (canceled) return { canceled: true }
        const node = require('node:fs').realpathSync.native(filePaths[0])
        const target = existing?.path ?? home
        const cmd = require('./hooks.cjs').commandFor(existing?.id ?? '安装标识', node)
        const choice = await dialog.showMessageBox(settingsWindow, {
          type: 'warning',
          buttons: ['取消', '安装并手动审核'],
          defaultId: 0,
          cancelId: 0,
          message: '在用户级 hooks.json 写入两条异步命令？',
          detail:
            path.join(target, 'hooks.json') +
            '\n' +
            cmd +
            '\n即使未信任的项目也可能启动命令并传入原始事件。只转发已添加目录的事件。已有项目命令会保留。',
        })
        if (choice.response !== 1) return { canceled: true }
        prefs.install(target, node)
        proof.clear()
      } else if (op === 'uninstall') {
        prefs.uninstall()
        proof.clear()
      } else if (op === 'switchMode') {
        const p = prefs.get().projects.find((r) => r.id === input)
        if (!p || !existing) throw Error('Unknown root')
        if (
          !p.unified &&
          (proof.get(input)?.size !== 2 ||
            inspect(existing).install !== 'ok' ||
            (await checkTrust(p, existing)) !== 'trusted')
        )
          return { error: '请先审核统一命令并用不含私密内容的新会话验证两种事件。' }
        const answer = await dialog.showMessageBox(settingsWindow, {
          buttons: ['取消', '确认切换'],
          defaultId: 0,
          cancelId: 0,
          message: p.unified
            ? '重新安装项目命令并重新审核？'
            : '确认使用统一入口并移除本目录的旧命令？',
          detail: p.path,
        })
        if (answer.response !== 1) return { canceled: true }
        prefs.switchMode(input)
        proof.delete(input)
      } else if (op === 'batch') {
        if (!existing || inspect(existing).install !== 'ok')
          return { error: '请先安装或修复统一接入。' }
        const { filePaths, canceled } = await dialog.showOpenDialog(settingsWindow, {
          title: '添加统一接入根目录 · 默认仅本地',
          properties: ['openDirectory', 'multiSelections'],
        })
        if (canceled) return { canceled: true }
        selected = prefs.addUnified(filePaths)
      } else if (op === 'attach') {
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
        const trust =
          inspect(project, prefs.get().global).install === 'ok'
            ? await checkTrust(project, project.unified ? existing : null)
            : 'unknown'
        report(project.id, { trust })
        return view()
      } else return
      if (op === 'repair' && prefs.get().projects.find((p) => p.id === input)?.unified)
        proof.clear()
      restart(['switchMode', 'repair'].includes(op) ? input : undefined)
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
    daily.cancel((e) => ['idle', 'greeting'].includes(e.source))
    settingsWindow = new BrowserWindow({
      title: 'CatIdle · 听我说嘛',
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
      check()
    })
    await w.loadURL('catidle://pet/desktop/ui/settings.html')
    if (!smoke && !w.isDestroyed()) w.show()
    return w
  }
  return {
    open,
    onReady,
    deck,
    daily,
    tasks,
    choosing(value) {
      choosing = value
      deck.visible(visible && !choosing && !paused && !suspended)
      if (!value) tasks.check()
    },
    modeChanged(value) {
      paused = value
      deck.visible(visible && !paused && !choosing && !suspended)
      if (paused) daily.cancel((e) => e.source !== 'reminder')
      else check()
    },
    check,
    suspend() {
      suspended = true
      guard.suspend()
      clock.suspend()
      tasks.suspend()
      daily.cancel((e) => e.source !== 'reminder')
      deck.visible(false)
    },
    resume() {
      suspended = false
      tasks.start()
      guard.start()
      deck.visible(visible && !choosing && !paused)
      clock.resume()
      check()
    },
    touch: addMoment,
    interact(action, id) {
      addMoment(action)
      daily.dispatch(
        { id, source: 'wheel', at: Date.now(), action },
        lines(action, undefined, recent.view()),
      )
    },
    hasNotice: () => !!active,
    integration: integration ? { prefs, restart, copied: () => copied } : null,
    fixture: smoke
      ? {
          prefs,
          restart,
          history,
          recent,
          clock,
          automatic,
          allowed,
          current: () => active,
          observe(fn) {
            observe = fn
          },
          copyAck(fn) {
            copyAck = fn
          },
          memory,
          guard,
          quotaServer(start) {
            mockServer = start
          },
        }
      : null,
    focus() {
      if (active && visible) {
        win.setFocusable(true)
        win.focus()
      }
    },
    visible(value) {
      visible = value
      if (!value) daily.cancel((e) => e.source !== 'reminder')
      deck.visible(value && !choosing && !paused && !suspended)
      if (value) check()
    },
    dispose() {
      ipcMain.removeHandler('preferences')
      stop?.()
      visible = false
      guard.dispose()
      clock.dispose()
      tasks.dispose()
      daily.cancel()
      deck.clear()
    },
  }
}
module.exports = companion
