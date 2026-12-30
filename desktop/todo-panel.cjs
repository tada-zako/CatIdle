const { BrowserWindow, ipcMain } = require('electron')
const { randomUUID } = require('node:crypto')
const path = require('node:path')
const { todoStore, dueAt } = require('./todos.cjs')
const { reminders } = require('./reminders.cjs')

function todoPanel({ data, smoke, deck, daily, ready, completed, resume, menuChanged }) {
  let panel,
    receipt,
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
      width: 438,
      height: 557,
      minWidth: 394,
      minHeight: 412,
      show: false,
      backgroundColor: '#fffdf8',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'todos-preload.cjs'),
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
