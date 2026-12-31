const { BrowserWindow, ipcMain } = require('electron')
const { randomUUID } = require('node:crypto')
const path = require('node:path')
const { todoStore, dueAt } = require('./todos.cjs')
const { reminders } = require('./reminders.cjs')
const { panelOptions, shapePanel } = require('./window.cjs')

function todoPanel({ data, smoke, deck, daily, ready, completed, resume, menuChanged, badge }) {
  let panel,
    receipt,
    lastBadge,
    label = '便签…',
    stopped = false
  let testTime
  const store = todoStore(data, smoke ? { now: () => testTime ?? Date.now() } : undefined)
  const editing = () => !!panel && !panel.isDestroyed() && !panel.isMinimized()
  const clock = reminders({ store, deck, daily, ready, open, completed, changed })
  function view() {
    const snapshot = store.view()
    const due = dueAt(snapshot.items, snapshot.now)
    receipt = due.length ? { id: randomUUID(), refs: store.refs(due) } : null
    return { ...snapshot, ticket: receipt?.id }
  }
  function changed() {
    if (stopped) return
    const { error, items, now } = store.view()
    const n = dueAt(items, now).length
    // 日期按本地日历计算，提醒按绝对时间计算，桌宠只收到角标状态
    const today = new Date(now).toLocaleDateString('sv-SE')
    const pending = items.filter((item) => !item.done)
    const soon = pending.some(({ date, reminder }) =>
      reminder ? reminder.at <= now + 86400000 : date && date <= today,
    )
    const state = soon ? 'due' : pending.length ? 'pending' : ''
    if (lastBadge !== state) {
      lastBadge = state
      badge(state)
    }
    const next = error ? '便签 · 保存异常…' : n ? '便签 · ' + n + ' 条到期…' : '便签…'
    if (label !== next) {
      label = next
      menuChanged()
    }
    if (editing()) panel.webContents.send('todos-changed')
  }
  function check() {
    clock.check()
    changed()
  }
  ipcMain.handle('todos', (event, op, input) => {
    if (
      stopped ||
      event.sender !== panel?.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      return
    if (op === 'get') return view()
    if (op === 'minimize') return panel.minimize()
    if (op === 'seen') {
      if (receipt && input === receipt.id && panel.isVisible() && !panel.isMinimized()) {
        const { refs } = receipt
        receipt = null
        clock.acknowledge(refs)
      }
      return
    }
    try {
      if (op === 'save') store.save(input)
      else if (op === 'toggle') {
        if (store.toggle(input).done) completed()
      } else if (op === 'remove') store.remove(input)
      else if (op === 'reload') store.reload()
      else return
      clock.check()
      changed()
      return view()
    } catch (error) {
      changed()
      return { ...view(), problem: error.public || '无法保存，请检查内容并重试。' }
    }
  })
  async function open() {
    if (stopped) return
    if (panel) {
      if (panel.isMinimized()) panel.restore()
      if (!smoke) panel.show()
      panel.webContents.send('todos-open')
      return panel
    }
    daily.cancel((e) => ['idle', 'greeting'].includes(e.source))
    panel = new BrowserWindow({
      title: 'CatIdle · 便签',
      ...panelOptions(),
      width: 400,
      height: 494,
      minWidth: 364,
      minHeight: 412,
      webPreferences: {
        preload: path.join(__dirname, 'todos-preload.cjs'),
        backgroundThrottling: !smoke,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    const w = panel
    w.setMenu(null)
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (event) => event.preventDefault())
    w.on('closed', () => {
      panel = null
      receipt = null
      if (!stopped) resume()
    })
    w.on('minimize', resume)
    await w.loadURL('catidle://pet/desktop/ui/todos.html')
    if (!w.isDestroyed()) await shapePanel(w)
    if (!w.isDestroyed()) {
      if (!smoke) w.show()
      w.webContents.send('todos-open')
    }
    return w
  }
  return {
    label: () => label,
    editing,
    open,
    check,
    start() {
      lastBadge = undefined
      clock.resume()
      changed()
    },
    suspend: clock.suspend,
    dispose() {
      stopped = true
      clock.dispose()
      ipcMain.removeHandler('todos')
    },
    fixture: smoke
      ? {
          store,
          clock,
          window: () => panel,
          time(value) {
            testTime = value
          },
        }
      : undefined,
  }
}
module.exports = { todoPanel }
