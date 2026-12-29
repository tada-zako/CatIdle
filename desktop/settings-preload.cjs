const { contextBridge, ipcRenderer } = require('electron')
const request = (op, value) => ipcRenderer.invoke('preferences', op, value)
contextBridge.exposeInMainWorld('preferences', {
  get: () => request('get'),
  apply: (value) => request('apply', value),
  attach: () => request('attach'),
  detach: (id) => request('detach', id),
  repair: (id) => request('repair', id),
  check: (id) => request('check', id),
  replay: (sample, style, predict) => request('replay', { sample, style, predict }),
  onStatus: (fn) => ipcRenderer.on('hook-status', (_event, status) => fn(status)),
})
